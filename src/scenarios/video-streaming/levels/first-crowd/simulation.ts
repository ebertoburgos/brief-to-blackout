import { databaseSizes, databaseTypes, type DatabaseSettings } from '../../../../components/database';
import { largerSize, serverSizes, type Size } from '../../../../components/server';
import { configure, connected, has, settingsOf, type Design } from '../../../../engine/design';
import { Recent, served, slowdown } from '../../../../engine/flow';
import type { RunPlan } from '../../../../engine/plan';
import { Run, TICKS_PER_SECOND, type Fix, type Problem } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { kit, limits, reachable, type CrowdMetrics } from './kit';

export const PEAK_REQUESTS = 2000;

const SHARE = { browse: 0.7, save: 0.1, search: 0.01, film: 0.19 };
/** The cache answers this share of page visits once it has seen the popular pages. */
const HITS = { normal: 0.9, longer: 0.97 };
const WARM_UP_SECONDS = 25;
/** Longer than the time a late fix gets, so waiting for the server to come back is not a fix. */
const CRASH_SECONDS = 45;
const RESTART_SERVER_SECONDS = 8;
const PREMIERE = { rampSeconds: 15, seconds: 60, extra: 0.5 };
const CACHE_WARNING = 25;
const SPARE_SECONDS = 10;

/** A busy video site: several servers, a cache, and the three problems that come with a crowd. */
export class CrowdRun extends Run<CrowdMetrics> {
  protected readonly complaintTexts = {
    down: '“The whole site is gone.”',
    errors: '“Every second page is an error.”',
    slow: '“I gave up waiting for the home page.”',
    search: '“Support says their system is slow too.”',
  };

  private crashed: string | null = null;
  private backAt = -1;
  private keepsLonger = false;
  /** When a filled spare cache is ready to take over. */
  private spareAt: number | null = null;
  private cacheEmptiedAt = -Infinity;
  private cacheRestarted = false;
  private recentErrors = new Recent(3 * TICKS_PER_SECOND);

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  act(action: string) {
    if (action === 'startAgain') this.backAt = Math.min(this.backAt, this.time + RESTART_SERVER_SECONDS);
    if (action === 'keepLonger') this.keepsLonger = true;
    if (action === 'fillSpare') this.spareAt ??= this.time + SPARE_SECONDS;
  }

  private get usesCache() {
    return reachable(this.live).some((id) => connected(this.live, id, 'cache'));
  }

  get problems(): Problem[] {
    const found: Problem[] = [];
    const { databaseLoad, servers } = this.metrics;
    if (this.crashed && has(this.live, this.crashed) && this.watching('servers')) {
      const alone = servers <= 1;
      const starting = this.backAt - this.time <= RESTART_SERVER_SECONDS;
      found.push({
        kind: 'crash',
        on: this.crashed,
        title: 'A server crashed',
        detail: alone
          ? 'It was the only server that viewers could reach, so nobody can use the site.'
          : 'The load balancer sends its requests to the other servers. Check whether they can carry them.',
        failing: alone,
        secondsLeft: null,
        fixes: [{ name: 'Start it again now', cost: `${RESTART_SERVER_SECONDS} s, free`, used: starting, action: 'startAgain' }],
      });
    }
    const premiere = this.active('premiere');
    if (premiere && this.time < premiere.at + PREMIERE.seconds && databaseLoad > 0.75 && this.watching('databaseLoad')) {
      const full = databaseLoad >= 1;
      found.push({
        kind: 'premiere',
        on: 'database',
        title: full ? 'The database cannot keep up' : 'The database is getting busy',
        detail: 'A premiere brings half as many viewers again, and most of them open the same few pages.',
        failing: full,
        secondsLeft: null,
        fixes: [
          ...(this.usesCache
            ? [{ name: 'Keep popular pages in the cache for longer', cost: 'Instant, free. New films show up a minute late', used: this.keepsLonger, action: 'keepLonger' }]
            : []),
          ...this.resizeDatabase(),
        ],
      });
    }
    const restart = this.active('cacheRestart');
    if (restart && this.usesCache && !this.cacheRestarted && this.watching('cacheMemory')) {
      found.push({
        kind: 'cacheRestart',
        on: 'cache',
        title: 'The cache is running out of memory',
        detail: 'It restarts when its memory is full, and then it is empty. Every page visit would go to the database until it has filled up again.',
        failing: false,
        secondsLeft: Math.max(0, Math.ceil(restart.at + CACHE_WARNING - this.time)),
        fixes: [{ name: 'Fill a spare cache first', cost: `${SPARE_SECONDS} s, free`, used: this.spareAt !== null, action: 'fillSpare' }],
      });
    }
    return found;
  }

  private resizeDatabase(): Fix[] {
    const { size, type } = settingsOf<DatabaseSettings>(kit, this.target, 'database');
    if (this.pending.some((item) => item.key === 'database.size')) return [{ name: `Resize the database to ${size}`, cost: '', used: true }];
    const bigger = largerSize[size];
    if (!bigger) return [];
    const { price } = databaseTypes[type ?? 'relational'];
    return [
      {
        name: `Resize the database to ${bigger}`,
        cost: `15 s, $${(price[bigger] - price[size]).toFixed(2)} more per hour`,
        used: false,
        change: (design) => configure(design, 'database', { size: bigger }),
      },
    ];
  }

  protected advance() {
    const crash = this.event('crash');
    if (crash && this.crashed === null && this.backAt < 0 && this.time >= crash.at) {
      this.crashed = reachable(this.live)[0] ?? null;
      this.backAt = this.time + CRASH_SECONDS;
    }
    if (this.crashed !== null && (this.time >= this.backAt || !has(this.live, this.crashed))) this.crashed = null;

    const restart = this.active('cacheRestart');
    if (restart && !this.cacheRestarted && this.time >= restart.at + CACHE_WARNING) {
      this.cacheRestarted = true;
      const spareReady = this.spareAt !== null && this.time >= this.spareAt;
      if (!spareReady) this.cacheEmptiedAt = this.time;
    }
  }

  private cacheHits() {
    const best = this.keepsLonger ? HITS.longer : HITS.normal;
    return best * Math.min(1, (this.time - this.cacheEmptiedAt) / WARM_UP_SECONDS);
  }

  protected measure(): CrowdMetrics {
    const { live, time } = this;
    const { size, type } = settingsOf<DatabaseSettings>(kit, live, 'database');
    const info = databaseTypes[type ?? 'relational'];
    let requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * time) / 45);
    const premiere = this.active('premiere');
    if (premiere) {
      const since = time - premiere.at;
      if (since < PREMIERE.seconds) requests *= 1 + PREMIERE.extra * Math.min(1, since / PREMIERE.rampSeconds);
    }

    const servers = reachable(live);
    const running = servers.filter((id) => id !== this.crashed);
    const capacity = (id: string) => serverSizes.requestsPerSecond[live.parts[id].settings.size as Size];
    const total = running.reduce((sum, id) => sum + capacity(id), 0);
    // The load balancer gives each server a share that fits its size, so all of them are equally busy.
    const serverLoad = total > 0 ? requests / total : 0;
    let answered = 0;
    let databaseWork = 0;
    for (const id of running) {
      const share = capacity(id) / total;
      const usesDatabase = connected(live, id, 'database');
      const hits = connected(live, id, 'cache') ? this.cacheHits() : 0;
      let works = 1;
      if (usesDatabase) databaseWork += requests * share * (SHARE.browse * (1 - hits) + SHARE.save + SHARE.search * info.searchCost);
      else works -= SHARE.browse + SHARE.save + SHARE.search;
      if (!connected(live, id, 'storage')) works -= SHARE.film;
      answered += works * share * served(serverLoad);
    }
    const databaseLoad = databaseWork / databaseSizes.operationsPerSecond[size];
    const reached = running.length > 0;

    const average = 25 * slowdown(serverLoad) + 10 * slowdown(databaseLoad);
    // Requests that the cache answers never reach a full database.
    const needsDatabase = 1 - SHARE.film - SHARE.browse * (this.usesCache ? this.cacheHits() : 0);
    const errorRate = 1 - answered * (1 - needsDatabase * (1 - served(databaseLoad)));
    const memory = this.active('cacheRestart');

    return {
      requests,
      speedMs: reached ? Math.min(TIMEOUT_MS, average * 1.6) : TIMEOUT_MS,
      errorRate: this.recentErrors.add(reached ? errorRate : 1),
      searchMs: reached
        ? Math.min(TIMEOUT_MS, (info.searchMs / databaseSizes.searchSpeed[size]) * slowdown(databaseLoad) + 25 * slowdown(serverLoad))
        : TIMEOUT_MS,
      serverLoad,
      servers: servers.length,
      serversDown: servers.length - running.length,
      databaseLoad,
      cacheHits: this.usesCache ? this.cacheHits() : 0,
      cacheMemory: memory && !this.cacheRestarted ? Math.min(0.99, 0.5 + (0.49 * (time - memory.at)) / CACHE_WARNING) : 0.5,
    };
  }

  protected judge() {
    const { serverLoad, databaseLoad, servers, serversDown } = this.metrics;
    const hurtByCrash = serversDown > 0 && (servers === serversDown || serverLoad >= 1);
    this.follow('crash', hurtByCrash, CRASH_SECONDS);
    if (this.event('crash')?.hurtAt != null) this.failed.add('alive');
    this.follow('premiere', databaseLoad >= 1 || (serversDown === 0 && serverLoad >= 1), PREMIERE.seconds);
    // An empty cache fills up by itself, so only what the player did before the restart counts.
    const restart = this.active('cacheRestart');
    if (restart?.outcome === 'waiting' && this.time - this.cacheEmptiedAt < WARM_UP_SECONDS && databaseLoad >= 1) {
      restart.hurtAt = this.time;
      restart.outcome = 'missed';
    }
    this.follow('cacheRestart', false, CACHE_WARNING + WARM_UP_SECONDS);
  }

  protected breaches() {
    const { speedMs, errorRate, searchMs } = this.metrics;
    return [speedMs > limits.speedMs && 'speed', errorRate > limits.errorRate && 'errors', searchMs > limits.searchMs && 'search'].filter(
      (breach) => breach !== false,
    );
  }

  protected feelings(breaches: string[]) {
    const { servers, serversDown } = this.metrics;
    if (servers === serversDown) return ['down'];
    const feeling: string[] = [];
    if (breaches.includes('errors')) feeling.push('errors');
    if (breaches.includes('speed')) feeling.push('slow');
    if (breaches.includes('search')) feeling.push('search');
    return feeling;
  }
}
