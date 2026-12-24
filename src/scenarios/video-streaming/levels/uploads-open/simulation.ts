import { databaseSizes, databaseTypes, type DatabaseSettings } from '../../../../components/database';
import type { QueueSettings } from '../../../../components/queue';
import { serverSizes, type Size } from '../../../../components/server';
import { WORKER_PRICE, type WorkerSettings } from '../../../../components/workers';
import { configure, connected, settingsOf, type Design } from '../../../../engine/design';
import { Recent, served, slowdown } from '../../../../engine/flow';
import type { RunPlan } from '../../../../engine/plan';
import { Run, TICKS_PER_SECOND, type Fix, type Problem } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import {
  encodesOn,
  ENCODES_PER_WORKER,
  kit,
  limits,
  limitsCreators,
  LONGEST_WAIT,
  PEAK_REQUESTS,
  reachable,
  workersWork,
  type UploadMetrics,
} from './kit';

const UPLOADS_PER_SECOND = 5;
export const ENCODE_SECONDS = 20;
export const PEAK_ENCODES = UPLOADS_PER_SECOND * ENCODE_SECONDS;

const SHARE = { browse: 0.7, save: 0.1, video: 0.2 };
const SEARCHES_PER_SECOND = 20;
const CACHE_HITS = 0.9;
/** How many page requests a server could answer with the power that one encode takes, or that waiting for one takes. */
const ENCODE_WEIGHT = 250;
const WAITING_WEIGHT = 15;
/** The same for receiving one upload. */
const UPLOAD_WEIGHT = 20;

const CRASH = { warning: 20, share: 2 / 3, rollback: 8 };
const CORRUPT = { every: 5, most: 8, tries: 3, byHand: 10 };
const BULK = { seconds: 40, perSecond: 15, allowedPerSecond: 0.25 };
const LONG_FILMS = { lostPerSecond: 1.5, most: 0.8, fix: 5 };
const TWICE_FIX = 5;
/** Long enough for an unanswered problem to reach the creators. */
const WATCHED_SECONDS = 75;

type Kind = 'crash' | 'corrupt' | 'bulk' | 'longFilms' | 'twice';

/** Uploads arrive while people watch, and each one needs slow work before anyone can see it. */
export class UploadRun extends Run<UploadMetrics> {
  protected readonly complaintTexts = {
    down: '“The whole site is gone.”',
    errors: '“Every second page is an error.”',
    slow: '“Pages take forever since uploads opened.”',
    waiting: '“I uploaded my video ages ago, and it is still not there.”',
    unfair: '“One channel uploads hundreds of videos, and the rest of us wait.”',
    lost: '“My upload said it worked. The video never appeared.”',
    twice: '“My video is on my page twice.”',
  };

  /** Jobs in the queue from the many small creators, and from the one with hundreds of videos. */
  private waiting = 0;
  private waitingBulk = 0;
  private crashed = false;
  private corruptOver = false;
  /** The problems that made uploads disappear. */
  private lostBy = new Set<string>();
  /** When each answer of the player takes effect. */
  private doneAt: Record<string, number> = {};
  private recentErrors = new Recent(3 * TICKS_PER_SECOND);

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  act(action: string) {
    const wait = { rollback: CRASH.rollback, setAside: CORRUPT.byHand, stillBusy: LONG_FILMS.fix, uploadId: TWICE_FIX }[action];
    if (wait !== undefined) this.doneAt[action] ??= this.time + wait;
  }
  private done = (action: string) => this.time >= (this.doneAt[action] ?? Infinity);

  private get queue() {
    return settingsOf<QueueSettings>(kit, this.live, 'queue');
  }
  private get mode() {
    return encodesOn(this.live);
  }
  private get keepsJobs() {
    return this.mode === 'queue' && this.queue.remove === 'finished';
  }
  private get machines() {
    return workersWork(this.live) ? settingsOf<WorkerSettings>(kit, this.live, 'worker').count : 0;
  }

  /** Whether something is going wrong now, before anyone may have noticed. */
  private causes: Record<Kind, () => boolean> = {
    crash: () => this.crashed && !this.done('rollback'),
    corrupt: () => this.active('corrupt') !== undefined && !this.corruptOver && this.mode === 'queue',
    bulk: () =>
      this.active('bulk') !== undefined &&
      (this.mode === 'queue' ? this.waitingBulk > 1 && this.queue.order === 'arrival' : this.bulkPerSecond() > BULK.allowedPerSecond),
    longFilms: () => this.active('longFilms') !== undefined && !this.done('stillBusy') && this.keepsJobs,
    twice: () => this.active('twice') !== undefined && !this.done('uploadId'),
  };

  private machinesDown() {
    const { machines } = this;
    let down = 0;
    if (this.causes.crash()) down += Math.ceil(machines * CRASH.share);
    const corrupt = this.active('corrupt');
    if (corrupt && this.causes.corrupt()) down += Math.min(CORRUPT.most, 1 + Math.floor((this.time - corrupt.at) / CORRUPT.every));
    return Math.min(down, Math.max(0, machines - 1));
  }

  /** How many videos the workers finish each second. */
  private pace() {
    const slots = (this.machines - this.machinesDown()) * ENCODES_PER_WORKER;
    const longFilms = this.active('longFilms');
    const lost = longFilms && this.causes.longFilms() ? (this.time - longFilms.at) * LONG_FILMS.lostPerSecond : 0;
    return Math.max(slots * (1 - LONG_FILMS.most), slots - lost) / ENCODE_SECONDS;
  }

  private growth = () => Math.min(1, 0.4 + (0.6 * this.time) / 45);
  private uploadsPerSecond = () => UPLOADS_PER_SECOND * this.growth() * (this.causes.twice() ? 2 : 1);
  private bulkPerSecond() {
    const bulk = this.active('bulk');
    if (!bulk || this.time >= bulk.at + BULK.seconds) return 0;
    return limitsCreators(this.live) ? BULK.allowedPerSecond : BULK.perSecond;
  }

  get problems(): Problem[] {
    const found: Problem[] = [];
    const seesJobs = this.watching('waiting') || this.watching('ready');
    const seesWorkers = this.watching('workers') || seesJobs;
    const slow = this.metrics.readySeconds > limits.readySeconds;
    const { machines, metrics } = this;

    const crash = this.active('crash');
    if (crash && machines > 0 && !this.done('rollback') && seesWorkers) {
      found.push({
        kind: 'crash',
        on: 'worker',
        title: this.crashed ? 'Most workers have stopped' : 'Workers are becoming unstable',
        detail: this.crashed
          ? `${metrics.workersDown} of ${metrics.workers} workers stopped in the middle of their jobs.`
          : 'A developer released code that an AI assistant wrote, and nobody reviewed it. The workers’ memory has been filling up ever since. What happens to a job when its worker stops?',
        failing: this.crashed,
        secondsLeft: this.crashed ? null : Math.max(0, Math.ceil(crash.at + CRASH.warning - this.time)),
        fixes: [
          { name: 'Go back to the version before the update', cost: `${CRASH.rollback} s, free`, used: 'rollback' in this.doneAt, action: 'rollback' },
          ...this.keepJobs(),
        ],
      });
    }
    if (this.causes.corrupt() && machines > 0 && seesWorkers) {
      const givesUp = settingsOf<QueueSettings>(kit, this.target, 'queue').tries === 'three';
      const keepsFailed = connected(this.target, 'queue', 'failedJobs');
      found.push({
        kind: 'corrupt',
        on: 'worker',
        title: 'The same job crashes one worker after another',
        detail: `The video file is damaged. Each worker that tries it stops, and the job goes back to the queue. ${
          keepsFailed ? '' : 'Without a failed-job queue, a job that the queue gives up on is gone.'
        }`.trim(),
        failing: slow,
        secondsLeft: null,
        fixes: [
          { name: 'Take the job out by hand', cost: `${CORRUPT.byHand} s, free`, used: 'setAside' in this.doneAt, action: 'setAside' },
          {
            name: 'Give up on a job after 3 tries',
            cost: '2 s, free',
            used: givesUp,
            change: (design) => configure(design, 'queue', { tries: 'three' }),
          },
        ],
      });
    }
    if (this.causes.bulk() && this.mode === 'queue' && seesJobs) {
      found.push({
        kind: 'bulk',
        on: 'queue',
        title: 'One creator is uploading hundreds of videos',
        detail: 'A film school is uploading its whole archive. Everyone who uploads now waits behind it.',
        failing: slow,
        secondsLeft: null,
        fixes: [
          {
            name: 'Let each creator have a turn',
            cost: '2 s, free',
            used: settingsOf<QueueSettings>(kit, this.target, 'queue').order === 'fair',
            change: (design) => configure(design, 'queue', { order: 'fair' }),
          },
          ...this.moreWorkers(),
        ],
      });
    }
    if (this.causes.longFilms() && machines > 0 && seesJobs) {
      found.push({
        kind: 'longFilms',
        on: 'queue',
        title: 'Workers are encoding the same films twice',
        detail: 'A festival uploads films of three hours. The queue thinks those jobs have failed, because they take so long, and gives them to a second worker.',
        failing: slow,
        secondsLeft: null,
        fixes: [
          { name: 'Let workers report that they are still busy', cost: `${LONG_FILMS.fix} s, free`, used: 'stillBusy' in this.doneAt, action: 'stillBusy' },
          ...this.moreWorkers(),
        ],
      });
    }
    if (this.causes.twice() && seesJobs) {
      found.push({
        kind: 'twice',
        on: 'viewers',
        title: 'Every upload arrives twice',
        detail: 'On slow networks, phones do not wait for the answer and send the video again. Your system treats it as a new one.',
        failing: slow,
        secondsLeft: null,
        fixes: [
          { name: 'Give each upload its own ID, and ignore repeats', cost: `${TWICE_FIX} s, free`, used: 'uploadId' in this.doneAt, action: 'uploadId' },
          ...this.moreWorkers(),
        ],
      });
    }
    return found;
  }

  private keepJobs(): Fix[] {
    if (this.mode !== 'queue' || this.crashed || this.queue.remove === 'finished') return [];
    return [
      {
        name: 'Remove jobs only when they are finished',
        cost: '2 s, free',
        used: settingsOf<QueueSettings>(kit, this.target, 'queue').remove === 'finished',
        change: (design) => configure(design, 'queue', { remove: 'finished' }),
      },
    ];
  }

  private moreWorkers(): Fix[] {
    if (!workersWork(this.target)) return [];
    const { count } = settingsOf<WorkerSettings>(kit, this.target, 'worker');
    if (this.pending.some((item) => item.key === 'worker.count')) return [{ name: `Change to ${count} workers`, cost: '', used: true }];
    if (count >= 16) return [];
    return [
      {
        name: 'Add 2 workers',
        cost: `5 s, $${(2 * WORKER_PRICE).toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'worker', { count: count < 8 ? 8 : count + 2 }),
      },
    ];
  }

  private lose(kind: Kind) {
    this.lostBy.add(kind);
    const event = this.event(kind);
    if (event && event.hurtAt === null && event.outcome === 'waiting') event.hurtAt = this.time;
  }

  protected advance() {
    const crash = this.active('crash');
    if (crash && this.machines > 0 && !this.crashed && !this.done('rollback') && this.time >= crash.at + CRASH.warning) {
      const busy = Math.min(this.machines * ENCODES_PER_WORKER, this.uploadsPerSecond() * ENCODE_SECONDS);
      this.crashed = true;
      if (this.keepsJobs) this.waiting += busy * CRASH.share;
      else if (this.mode !== 'servers') this.lose('crash');
    }

    const corrupt = this.active('corrupt');
    if (corrupt && !this.corruptOver && this.mode === 'queue' && this.machines > 0) {
      if (!this.keepsJobs) {
        // The queue has already forgotten the job, so it is tried once and nobody hears about it.
        this.corruptOver = true;
        this.lose('corrupt');
      } else if (this.done('setAside')) this.corruptOver = true;
      else if (this.queue.tries === 'three' && this.time >= corrupt.at + CORRUPT.tries * CORRUPT.every) {
        this.corruptOver = true;
        if (!connected(this.live, 'queue', 'failedJobs')) this.lose('corrupt');
      }
    }

    if (this.mode === 'queue') {
      const step = 1 / TICKS_PER_SECOND;
      this.waiting += this.uploadsPerSecond() * step;
      this.waitingBulk += this.bulkPerSecond() * step;
      const room = this.pace() * step;
      const total = this.waiting + this.waitingBulk;
      const own = this.queue.order === 'fair' ? Math.min(this.waiting, room) : total > 0 ? Math.min(this.waiting, (room * this.waiting) / total) : 0;
      this.waiting -= own;
      this.waitingBulk = Math.max(0, this.waitingBulk - (room - own));
    }
  }

  private readySeconds(serverLoad: number) {
    if (this.mode === 'servers') return Math.min(LONGEST_WAIT, ENCODE_SECONDS * slowdown(serverLoad));
    const pace = this.pace();
    if (pace === 0) return LONGEST_WAIT;
    // Without a queue, an upload that finds no free worker fails.
    if (this.mode === 'workers') return served((this.uploadsPerSecond() + this.bulkPerSecond()) / pace) < 0.98 ? LONGEST_WAIT : ENCODE_SECONDS;
    const ahead = this.queue.order === 'fair' ? this.waiting : this.waiting + this.waitingBulk;
    return Math.min(LONGEST_WAIT, ENCODE_SECONDS + ahead / pace);
  }

  protected measure(): UploadMetrics {
    const { live } = this;
    const { size, type } = settingsOf<DatabaseSettings>(kit, live, 'database');
    const info = databaseTypes[type ?? 'relational'];
    const requests = PEAK_REQUESTS * this.growth();
    const servers = reachable(live);
    const capacity = (id: string) => serverSizes.requestsPerSecond[live.parts[id].settings.size as Size];
    const total = servers.reduce((sum, id) => sum + capacity(id), 0);

    const uploads = this.uploadsPerSecond() + this.bulkPerSecond();
    const encodes = uploads * ENCODE_SECONDS;
    const extra = { servers: encodes * ENCODE_WEIGHT, workers: encodes * WAITING_WEIGHT, queue: 0 }[this.mode];
    const serverLoad = total > 0 ? (requests + uploads * UPLOAD_WEIGHT + extra) / total : 0;

    let works = 0;
    let hits = 0;
    let databaseWork = SEARCHES_PER_SECOND * info.searchCost + uploads * info.writeCost;
    for (const id of servers) {
      const share = capacity(id) / total;
      const hit = connected(live, id, 'cache') ? CACHE_HITS : 0;
      hits += share * hit;
      if (connected(live, id, 'database')) {
        works += share * (SHARE.browse + SHARE.save);
        databaseWork += requests * share * (SHARE.browse * (1 - hit) * info.readCost + SHARE.save * info.writeCost);
      }
      if (connected(live, id, 'storage')) works += share * SHARE.video;
    }
    const databaseLoad = databaseWork / databaseSizes.operationsPerSecond[size];
    const needsDatabase = SHARE.browse * (1 - hits) + SHARE.save;
    const reached = servers.length > 0;
    const errorRate = 1 - works * served(serverLoad) * (1 - needsDatabase * (1 - served(databaseLoad)));
    const { machines } = this;

    return {
      requests,
      speedMs: reached ? Math.min(TIMEOUT_MS, (25 * slowdown(serverLoad) + 10 * slowdown(databaseLoad)) * 1.6) : TIMEOUT_MS,
      errorRate: this.recentErrors.add(reached ? errorRate : 1),
      readySeconds: this.readySeconds(serverLoad),
      serverLoad,
      databaseLoad,
      waitingJobs: this.waiting + this.waitingBulk,
      workers: machines,
      workersDown: this.machinesDown(),
    };
  }

  private latestStarted(kind: string) {
    const started = this.events.filter((event) => this.time >= event.at);
    return started.at(-1)?.kind === kind;
  }

  protected judge() {
    const slow = this.metrics.readySeconds > limits.readySeconds;
    for (const kind of Object.keys(this.causes) as Kind[]) {
      const event = this.event(kind);
      // Losing an upload hurts at once. It counts as fixed when the next one would not be lost.
      if (this.lostBy.has(kind)) {
        const kept = this.keepsJobs && (kind === 'crash' || (this.queue.tries === 'three' && connected(this.live, 'queue', 'failedJobs')));
        this.followDamage(kind, kept && !this.causes[kind]());
        continue;
      }
      const hurt = event?.hurtAt != null;
      // Once a problem has hurt, it lasts until its cause is gone and the jobs that piled up are done.
      const hurting = this.causes[kind]() ? slow || hurt : hurt && slow && this.latestStarted(kind);
      this.follow(kind, hurting, WATCHED_SECONDS);
    }
  }

  protected breaches() {
    const { speedMs, errorRate, readySeconds } = this.metrics;
    const slow = readySeconds > limits.readySeconds;
    const others = (['crash', 'corrupt', 'longFilms', 'twice'] as const).some((kind) => this.causes[kind]());
    const unfair = slow && this.causes.bulk();
    // When there are enough workers for everyone else, only the one busy creator explains the wait.
    const onlyUnfair = unfair && !others && this.mode !== 'servers' && this.pace() >= this.uploadsPerSecond();
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      slow && !onlyUnfair && 'ready',
      unfair && 'fair',
    ].filter((breach) => breach !== false);
  }

  protected feelings(breaches: string[]) {
    if (reachable(this.live).length === 0) return ['down'];
    const names: Record<string, string> = { errors: 'errors', speed: 'slow', ready: 'waiting', fair: 'unfair' };
    const feeling = breaches.map((breach) => names[breach]);
    if (this.causes.twice()) feeling.push('twice');
    if (this.events.some(({ kind, outcome }) => this.lostBy.has(kind) && outcome !== 'late')) feeling.push('lost');
    return feeling;
  }
}
