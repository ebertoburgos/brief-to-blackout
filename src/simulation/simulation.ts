import {
  app as appSpec,
  databaseSizes,
  databaseTypes,
  delays,
  type ComponentKind,
  type Signal,
} from '../components/catalog';
import { connected, has, hourlyCost, type Connection, type Design, type Settings } from '../design/design';
import type { EdgeCase, Scenario } from './scenario';

/**
 * Traffic moves as flows, not single requests: each step works out how many requests of each kind
 * reach each component. Nothing here reads the clock or uses unseeded randomness, so the same design,
 * actions and run code always give the same result.
 */
export const TICKS_PER_SECOND = 10;
export const PEAK_REQUESTS = 20;
export const targets = { speedMs: 300, errorRate: 0.01, searchMs: 1000 };

const SHARE = { browse: 0.55, save: 0.2, search: 0.05, video: 0.2 };
const DATABASE_WORK = { browse: 1, save: 1, video: 40 };
const VIDEO_LIBRARY_GB = 8;
const RESTART_WARNING = 20;
const RESTART_SECONDS = 2;
const REUPLOAD_SECONDS = 40;
const SPIKE = { rampSeconds: 20, seconds: 60, extraMbps: 300 };
const LOG_FLOOD = { seconds: 60, gbPerSecond: 0.15 };
const ARCHIVE = { seconds: 25, freesGb: 5 };
const LATE_FIX_SECONDS = 40;
/** Viewers take this long to report a problem, and as long to notice that it is solved. */
const COMPLAINT_DELAY = 15;
const TIMEOUT_MS = 3000;

const complaintTexts: Record<ComplaintKind, string> = {
  lost: '“Everything I saved is gone. Is this a joke?”',
  save: '“It forgot where I stopped watching.”',
  video: '“The film keeps freezing.”',
  errors: '“I keep getting an error page.”',
  slow: '“Why is everything so slow tonight?”',
  search: '“I have been on hold with support for ages.”',
};

export type Outcome = 'waiting' | 'handled' | 'late' | 'missed';
export type Action = 'restartNow' | 'limitQuality' | 'archiveHistory';
export type Breach = 'speed' | 'errors' | 'search';

export interface Pending {
  key: string;
  on: ComponentKind;
  label: string;
  /** The value being applied, so asking for a different one restarts the wait. */
  value: string;
  readyAt: number;
  total: number;
}
export interface Metrics {
  requests: number;
  speedMs: number;
  errorRate: number;
  searchMs: number;
  serverLoad: number;
  networkLoad: number;
  memory: number;
  databaseLoad: number;
  spaceUsedGb: number;
  spaceGb: number;
}
export interface Problem {
  kind: EdgeCase;
  on: ComponentKind;
  title: string;
  detail: string;
  failing: boolean;
  secondsLeft: number | null;
}
export type ComplaintKind = 'lost' | 'save' | 'video' | 'errors' | 'slow' | 'search';
export interface Complaint {
  kind: ComplaintKind;
  text: string;
  /** When viewers started to complain. */
  at: number;
  /** When they stopped, or null while it is still happening. */
  solvedAt: number | null;
}
export interface Moment {
  at: number;
  outcome: Exclude<Outcome, 'waiting'>;
  kind: EdgeCase;
}
export interface Second {
  metrics: Metrics;
  breaches: Breach[];
}
interface EventState {
  kind: EdgeCase;
  at: number;
  outcome: Outcome;
  hurtAt: number | null;
}

type Change = { key: string; on: ComponentKind; label: string; value?: string; delay: number; apply: () => boolean };

const clone = (design: Design): Design => structuredClone(design);
const sameLink = (a: Connection, b: Connection) => a.from === b.from && a.to === b.to;

export class Simulation {
  readonly scenario: Scenario;
  tick = 0;
  /** What is running now. */
  live: Design;
  /** What the player asked for. It becomes live when each change is ready. */
  target: Design;
  pending: Pending[] = [];
  complaints: Complaint[] = [];
  seconds: Second[] = [];
  dataLost = false;
  metrics: Metrics;

  private events: EventState[];
  private databaseGb = 4;
  private restartAt: number | null = null;
  private downUntil = -1;
  private excusedUntil = -1;
  private filesMissingUntil = -1;
  private accountsMissingUntil = -1;
  private qualityLimited = false;
  private archiveReadyAt: number | null = null;
  private recentErrors: number[] = [];
  private felt = new Set<ComplaintKind>();
  private reports: { at: number; kind: ComplaintKind; solved: boolean }[] = [];
  private costSum = 0;

  constructor(design: Design, scenario: Scenario) {
    this.live = clone(design);
    this.target = clone(design);
    this.scenario = scenario;
    this.events = scenario.events.map((event) => ({ ...event, outcome: 'waiting', hurtAt: null }));
    this.metrics = this.measure();
  }

  get time() {
    return this.tick / TICKS_PER_SECOND;
  }
  get finished() {
    return this.time >= this.scenario.duration;
  }
  get averageCost() {
    return this.tick === 0 ? hourlyCost(this.target) : this.costSum / this.tick;
  }
  get moments(): Moment[] {
    return this.events
      .filter((event) => event.outcome !== 'waiting')
      .map((event) => ({ at: event.hurtAt ?? event.at, kind: event.kind, outcome: event.outcome as Moment['outcome'] }));
  }

  /** Asks for a new design. Each difference becomes live after its own delay. */
  request(design: Design) {
    this.target = clone(design);
    const changes = this.differences();
    this.pending = changes.map((change) => {
      const running = this.pending.find((item) => item.key === change.key);
      const value = change.value ?? '';
      if (running && running.value === value) return running;
      return { key: change.key, on: change.on, label: change.label, value, total: change.delay, readyAt: this.time + change.delay };
    });
    this.live.positions = Object.fromEntries(
      Object.entries(this.live.positions).map(([kind, at]) => [kind, design.positions[kind as ComponentKind] ?? at]),
    );
  }

  act(action: Action) {
    if (action === 'restartNow' && this.restartAt !== null) this.restartAt = this.time;
    if (action === 'limitQuality') this.qualityLimited = true;
    if (action === 'archiveHistory' && this.archiveReadyAt === null) this.archiveReadyAt = this.time + ARCHIVE.seconds;
  }

  /** Seconds until the server is back, or null when it is running. */
  get restartSecondsLeft() {
    return this.time < this.downUntil ? Math.ceil(this.downUntil - this.time) : null;
  }

  /** Seconds until lost data is restored, or null when nothing is missing. */
  get restoreSecondsLeft() {
    const { videos, accounts } = this.live.settings.app;
    const until = Math.max(
      videos === 'disk' ? this.filesMissingUntil : -1,
      accounts === 'disk' ? this.accountsMissingUntil : -1,
    );
    return this.time < until ? Math.ceil(until - this.time) : null;
  }

  canAct(action: Action) {
    if (action === 'restartNow') return this.restartAt !== null;
    if (action === 'limitQuality') return !this.qualityLimited;
    return this.archiveReadyAt === null;
  }

  watching(signal: Signal) {
    return has(this.live, 'monitoring') && this.live.settings.monitoring.signals.includes(signal);
  }

  /** The problems the player can see, which depends on what they chose to watch. */
  get problems(): Problem[] {
    const found: Problem[] = [];
    const { networkLoad, spaceUsedGb, spaceGb } = this.metrics;
    if (this.restartAt !== null && this.watching('memory')) {
      const left = Math.ceil(this.restartAt - this.time);
      found.push({
        kind: 'restart',
        on: 'app',
        title: 'Server memory is leaking',
        detail: this.restartWarning(),
        failing: false,
        secondsLeft: left,
      });
    }
    const spike = this.active('popularVideo');
    if (spike && networkLoad > 0.7 && this.watching('network')) {
      const full = networkLoad >= 1;
      found.push({
        kind: 'popularVideo',
        on: 'app',
        title: full ? 'Server network is full' : 'Server network is filling up',
        detail: 'Many people are watching the same new film through your server.',
        failing: full,
        secondsLeft: null,
      });
    }
    const flood = this.active('fullDatabase');
    if (flood && spaceUsedGb / spaceGb > 0.5 && this.watching('space') && this.live.settings.app.accounts === 'database') {
      const full = spaceUsedGb >= spaceGb;
      const growing = this.time < flood.at + LOG_FLOOD.seconds;
      if (full || growing) {
        found.push({
          kind: 'fullDatabase',
          on: 'database',
          title: full ? 'The database is full' : 'The database is filling up',
          detail: full ? 'Nothing new can be saved.' : 'Watch history is growing much faster than usual.',
          failing: full,
          secondsLeft: full ? null : Math.max(0, Math.ceil((spaceGb - spaceUsedGb) / LOG_FLOOD.gbPerSecond)),
        });
      }
    }
    return found;
  }

  private restartWarning() {
    const { videos, accounts } = this.live.settings.app;
    const onDisk = [videos === 'disk' && 'videos', accounts === 'disk' && 'accounts'].filter(Boolean).join(' and ');
    return onDisk
      ? `The server restarts when memory runs out, and that wipes its disk. Your ${onDisk} are on that disk.`
      : 'The server restarts when memory runs out. Your videos and accounts are kept elsewhere, so nothing will be lost.';
  }

  step() {
    if (this.finished) return;
    this.tick++;
    this.finishChanges();
    this.runEvents();
    this.metrics = this.measure();
    this.costSum += hourlyCost(this.target);
    this.followEvents();
    if (this.tick % TICKS_PER_SECOND === 0) this.closeSecond();
    if (this.finished) {
      for (const event of this.events) if (event.outcome === 'waiting') event.outcome = event.hurtAt === null ? 'handled' : 'missed';
    }
  }

  private event(kind: EdgeCase) {
    return this.events.find((event) => event.kind === kind);
  }
  private active(kind: EdgeCase) {
    const event = this.event(kind);
    return event && this.time >= event.at ? event : undefined;
  }

  private differences(): Change[] {
    const { live, target } = this;
    const changes: Change[] = [];
    const kinds: ComponentKind[] = ['app', 'storage', 'database', 'monitoring'];
    const addDelay = {
      viewers: 0,
      app: delays.addServer,
      storage: delays.addStorage,
      database: delays.addDatabase,
      monitoring: delays.addMonitoring,
    };

    for (const kind of kinds) {
      const wanted = has(target, kind) && !(kind === 'database' && !target.settings.database.type);
      if (wanted && !has(live, kind)) {
        changes.push({
          key: `add ${kind}`,
          on: kind,
          label: 'Starting',
          delay: addDelay[kind],
          apply: () => {
            live.positions[kind] = target.positions[kind];
            // Where the app keeps its data changes separately, because data takes time to move.
            if (kind === 'database') live.settings.database = structuredClone(target.settings.database);
            if (kind === 'monitoring') live.settings.monitoring = structuredClone(target.settings.monitoring);
            if (kind === 'app') live.settings.app.size = target.settings.app.size;
            return true;
          },
        });
      } else if (!has(target, kind) && has(live, kind)) {
        changes.push({
          key: `remove ${kind}`,
          on: kind,
          label: 'Removing',
          delay: delays.setting,
          apply: () => {
            delete live.positions[kind];
            return true;
          },
        });
      }
    }

    const setting = <K extends keyof Settings>(kind: K, field: keyof Settings[K], label: string, delay: number, ready = () => true) => {
      if (!has(live, kind) || !has(target, kind)) return;
      if (JSON.stringify(live.settings[kind][field]) === JSON.stringify(target.settings[kind][field])) return;
      changes.push({
        key: `${kind}.${String(field)}`,
        on: kind,
        label,
        value: JSON.stringify(target.settings[kind][field]),
        delay,
        apply: () => {
          if (!ready()) return false;
          live.settings[kind][field] = structuredClone(target.settings[kind][field]);
          return true;
        },
      });
    };
    const storeReady = (store: string) => () => store === 'disk' || connected(live, 'app', store as ComponentKind);
    setting('app', 'size', 'Resizing', delays.resizeServer);
    setting('app', 'videos', 'Moving videos', delays.moveData, storeReady(target.settings.app.videos));
    setting('app', 'accounts', 'Moving accounts', delays.moveData, storeReady(target.settings.app.accounts));
    if (target.settings.database.type) setting('database', 'type', 'Moving data', delays.changeDatabaseType);
    setting('database', 'size', 'Resizing', delays.resizeDatabase);
    setting('database', 'space', 'Adding space', delays.setting);
    setting('monitoring', 'signals', 'Updating signals', delays.setting);

    for (const link of target.connections) {
      if (live.connections.some((other) => sameLink(link, other))) continue;
      changes.push({
        key: `connect ${link.from} ${link.to}`,
        on: link.to,
        label: 'Connecting',
        delay: delays.connection,
        apply: () => {
          if (!has(live, link.from) || !has(live, link.to)) return false;
          live.connections.push({ ...link });
          return true;
        },
      });
    }
    for (const link of live.connections) {
      if (target.connections.some((other) => sameLink(link, other))) continue;
      changes.push({
        key: `disconnect ${link.from} ${link.to}`,
        on: link.to,
        label: 'Disconnecting',
        delay: delays.connection,
        apply: () => {
          live.connections = live.connections.filter((other) => !sameLink(link, other));
          return true;
        },
      });
    }
    return changes;
  }

  private finishChanges() {
    if (this.pending.length === 0) return;
    const changes = this.differences();
    this.pending = this.pending.filter((item) => {
      if (this.time < item.readyAt) return true;
      const change = changes.find((candidate) => candidate.key === item.key);
      return change ? !change.apply() : false;
    });
  }

  private runEvents() {
    const restart = this.event('restart');
    if (restart && restart.outcome === 'waiting' && restart.hurtAt === null && this.restartAt === null && this.time >= restart.at) {
      this.restartAt = restart.at + RESTART_WARNING;
    }
    if (restart && this.restartAt !== null && this.time >= this.restartAt) {
      const { videos, accounts } = this.live.settings.app;
      this.restartAt = null;
      this.downUntil = this.time + RESTART_SECONDS;
      // Level 1 has no second server, so the restart itself is not held against the player.
      this.excusedUntil = this.downUntil + 4;
      if (videos === 'disk') this.filesMissingUntil = this.time + REUPLOAD_SECONDS;
      if (accounts === 'disk') {
        this.accountsMissingUntil = this.time + REUPLOAD_SECONDS;
        this.databaseGb = 1;
      }
      if (videos === 'disk' || accounts === 'disk') {
        this.dataLost = true;
        restart.hurtAt = this.time;
      } else restart.outcome = 'handled';
    }

    const perTick = 1 / TICKS_PER_SECOND;
    const flood = this.active('fullDatabase');
    const flooding = flood && this.time < flood.at + LOG_FLOOD.seconds;
    this.databaseGb += perTick * (flooding ? LOG_FLOOD.gbPerSecond : 0.004);
    if (this.archiveReadyAt !== null && this.time >= this.archiveReadyAt) {
      this.databaseGb = Math.max(2, this.databaseGb - ARCHIVE.freesGb);
      this.archiveReadyAt = null;
    }
    const room = this.space() - (this.videosShareSpace() ? VIDEO_LIBRARY_GB : 0);
    this.databaseGb = Math.min(this.databaseGb, Math.max(room, 0));
  }

  private space() {
    const { app, database } = this.live.settings;
    return app.accounts === 'database' ? database.space : appSpec.diskGb[app.size];
  }
  private videosShareSpace() {
    const { videos, accounts } = this.live.settings.app;
    return videos === accounts;
  }

  private measure(): Metrics {
    const { live, time } = this;
    const { app, database } = live.settings;
    const requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * time) / 45);
    const reachesApp = has(live, 'app') && connected(live, 'viewers', 'app');
    const usesDatabase = app.accounts === 'database' && has(live, 'database') && connected(live, 'app', 'database');
    const type = databaseTypes[database.type ?? 'relational'];

    const streamsThroughServer = app.videos !== 'storage';
    let videoMbps = 4 * requests;
    const spike = this.active('popularVideo');
    if (spike) {
      const since = time - spike.at;
      if (since < SPIKE.seconds) videoMbps += SPIKE.extraMbps * Math.min(1, since / SPIKE.rampSeconds);
    }
    if (this.qualityLimited) videoMbps *= 0.6;
    const serverMbps = requests * 0.5 + (streamsThroughServer ? videoMbps : 0);
    const networkLoad = serverMbps / appSpec.networkMbps[app.size];
    const serverLoad = requests / appSpec.requestsPerSecond[app.size];

    let work = 0;
    if (usesDatabase) {
      work += requests * (SHARE.browse * DATABASE_WORK.browse + SHARE.save * DATABASE_WORK.save + SHARE.search * type.searchCost);
    }
    if (app.videos === 'database') work += requests * SHARE.video * DATABASE_WORK.video;
    const databaseLoad = work / databaseSizes.operationsPerSecond[database.size];

    const slowdown = (load: number) => (load >= 1 ? Infinity : 1 / (1 - load));
    const served = (load: number) => (load > 1 ? 1 / load : 1);
    const server = Math.max(networkLoad, serverLoad);
    const average = 40 * slowdown(server) + (usesDatabase ? 12 * slowdown(databaseLoad) : 15);
    const searchMs = Math.min(
      TIMEOUT_MS,
      usesDatabase
        ? (type.searchMs / databaseSizes.searchSpeed[database.size]) * slowdown(databaseLoad) + 40 * slowdown(server)
        : 1400 + 40 * slowdown(server),
    );

    const spaceGb = this.space();
    const spaceUsedGb = Math.min(spaceGb, this.databaseGb + (this.videosShareSpace() ? VIDEO_LIBRARY_GB : 0));
    let failed = 0;
    if (spaceUsedGb >= spaceGb) failed += SHARE.save;
    if (time < this.filesMissingUntil && app.videos === 'disk') failed += SHARE.video;
    if (time < this.accountsMissingUntil && app.accounts === 'disk') failed += 0.1;
    if (app.videos === 'storage' && !connected(live, 'app', 'storage')) failed += SHARE.video;
    if (app.accounts === 'database' && !usesDatabase) failed += SHARE.browse + SHARE.save + SHARE.search;
    let errorRate = 1 - (1 - Math.min(1, failed)) * served(server) * (usesDatabase ? served(databaseLoad) : 1);
    if (!reachesApp || time < this.downUntil) errorRate = 1;

    this.recentErrors.push(errorRate);
    if (this.recentErrors.length > 3 * TICKS_PER_SECOND) this.recentErrors.shift();
    const restart = this.event('restart');
    const leak =
      this.restartAt !== null && restart ? Math.min(0.59, (0.59 * (time - restart.at)) / RESTART_WARNING) : 0;

    return {
      requests,
      // Viewers notice the slowest pages, so speed is the time 95% of requests stay under.
      speedMs: reachesApp ? Math.min(TIMEOUT_MS, average * 1.6) : TIMEOUT_MS,
      errorRate: this.recentErrors.reduce((sum, rate) => sum + rate, 0) / this.recentErrors.length,
      searchMs,
      serverLoad,
      networkLoad,
      memory: 0.4 + leak,
      databaseLoad,
      spaceUsedGb,
      spaceGb,
    };
  }

  /** Decides whether each edge case was handled, fixed late or missed. */
  private followEvents() {
    const restart = this.event('restart');
    if (restart?.outcome === 'waiting' && restart.hurtAt !== null) {
      const { videos, accounts } = this.live.settings.app;
      if (videos !== 'disk' && accounts !== 'disk') restart.outcome = 'late';
      else if (this.time > restart.hurtAt + LATE_FIX_SECONDS) restart.outcome = 'missed';
    }
    this.follow('popularVideo', this.metrics.networkLoad >= 1, SPIKE.seconds);
    this.follow('fullDatabase', this.metrics.spaceUsedGb >= this.metrics.spaceGb, LOG_FLOOD.seconds);
  }

  private follow(kind: EdgeCase, hurting: boolean, lasts: number) {
    const event = this.active(kind);
    if (!event || event.outcome !== 'waiting') return;
    if (event.hurtAt === null) {
      if (hurting) event.hurtAt = this.time;
      else if (this.time >= event.at + lasts) event.outcome = 'handled';
    } else if (this.time > event.hurtAt + LATE_FIX_SECONDS) event.outcome = 'missed';
    else if (!hurting) event.outcome = 'late';
  }

  private closeSecond() {
    const { speedMs, errorRate, searchMs, networkLoad, spaceUsedGb, spaceGb } = this.metrics;
    const breaches: Breach[] = [];
    if (this.time > this.excusedUntil) {
      if (speedMs > targets.speedMs) breaches.push('speed');
      if (errorRate > targets.errorRate) breaches.push('errors');
      if (searchMs > targets.searchMs) breaches.push('search');
    }
    this.seconds.push({ metrics: this.metrics, breaches });

    // A short restart does not solve anything, so whatever viewers felt before it stays open.
    const feeling = new Set<ComplaintKind>(this.time <= this.excusedUntil ? this.felt : []);
    if (this.restoreSecondsLeft !== null) feeling.add('lost');
    if (breaches.includes('errors')) {
      if (spaceUsedGb >= spaceGb) feeling.add('save');
      if (networkLoad >= 1) feeling.add('video');
      if (feeling.size === 0) feeling.add('errors');
    }
    if (breaches.includes('speed')) feeling.add('slow');
    if (breaches.includes('search')) feeling.add('search');
    this.updateComplaints(feeling);
  }

  private updateComplaints(feeling: Set<ComplaintKind>) {
    const at = Math.round(this.time) + COMPLAINT_DELAY;
    for (const kind of feeling) if (!this.felt.has(kind)) this.reports.push({ at, kind, solved: false });
    for (const kind of this.felt) if (!feeling.has(kind)) this.reports.push({ at, kind, solved: true });
    this.felt = feeling;

    while (this.reports.length > 0 && this.reports[0].at <= this.time) {
      const { at: reportedAt, kind, solved } = this.reports.shift()!;
      const open = this.complaints.find((complaint) => complaint.kind === kind && complaint.solvedAt === null);
      if (solved && open) open.solvedAt = reportedAt;
      if (!solved && !open) this.complaints.push({ kind, text: complaintTexts[kind], at: reportedAt, solvedAt: null });
    }
  }
}
