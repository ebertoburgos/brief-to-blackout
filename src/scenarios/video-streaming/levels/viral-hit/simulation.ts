import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { addMachines, SERVER_REQUESTS, setting } from '../../site';
import { serverSizes } from '../../../../components/server';
import {
  FOLLOWERS,
  get,
  kit,
  limits,
  notifiedBy,
  PEAK_REQUESTS,
  PER_NOTIFIER,
  SERVERS,
  spreadsPopular,
  usesCache,
  usesCdn,
  usesHistory,
  type ViralMetrics,
} from './kit';

const SHARE = { browse: 0.7, save: 0.1, video: 0.2 };
/** The share of page views that want the popular video. */
const POPULAR = 0.9;
const CACHE = { hits: 0.95, machines: 4, perMachine: 9000 };
const MEMORY_HITS = 0.85;
/** One server that also sends notifications can do this many per second, and loses this share of its power. */
const SERVER_NOTIFY = { perSecond: 300, share: 0.35 };
const EVEN_BIGGER = 0.7;

/** Nearly everyone wants the same video, so work that is easy to share out in total piles up in one place. */
export class ViralRun extends IncidentRun<ViralMetrics> {
  protected readonly complaintTexts = {
    errors: '“Everyone talks about this video, and I only get errors.”',
    speed: '“The page of that one video never loads.”',
    notify: '“I follow this channel, and I heard about the video from a friend.”',
    twice: '“Why did I get the same notification three times?”',
    count: '“This video has had 301 views for ten minutes.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    hotKey: {
      on: 'cache',
      title: 'One cache machine gets nearly all requests',
      detail: 'The popular video is kept on a single machine. The other three have almost nothing to do.',
      seenBy: ['cacheLoad', 'speed', 'errors'],
      exposed: () => usesCache(this.live) && !spreadsPopular(this.live),
      answers: [],
      changes: () => [
        ...setting(this.target, 'cache', { popular: 'all' }, 'Keep popular answers on all four machines', 'free. Uses more memory'),
        ...setting(this.target, 'app', { memory: 'second' }, 'Let each server remember them for a second', 'free. Answers can be a second old'),
      ],
    },
    stampede: {
      on: 'database',
      title: 'Thousands of requests ask the database the same thing',
      detail: 'The popular answer keeps expiring. Each time, every request that wanted it goes to the database at once.',
      seenBy: ['databaseLoad', 'speed', 'errors'],
      exposed: () => !usesCache(this.live) || get(this.live, 'cache', 'expired') === 'everyone',
      hurts: () => this.metrics.databaseLoad >= 0.95,
      answers: [],
      changes: () => setting(this.target, 'cache', { expired: 'one' }, 'Let one request ask, and give the others the old answer', 'free'),
    },
    evenBigger: {
      on: 'app',
      title: 'The video is on the evening news',
      detail: 'Even more people open it. In about 20 seconds, there will be 70% more requests than now.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 20,
      hurts: () => this.metrics.serverLoad >= 0.9 || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'simplePage', name: 'Show a simpler page, without comments and suggestions', seconds: 5 }],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    counter: {
      on: 'database',
      title: 'Every view waits for the same row',
      detail: 'The view count is one number in one row. Each view locks it for a moment, and a long line has formed behind it.',
      seenBy: ['databaseLoad', 'speed'],
      warning: 12,
      answers: [{ action: 'splitCounter', name: 'Count in 100 separate rows, and add them up', seconds: 6 }],
    },
    slowReceiver: {
      on: 'notifier',
      title: 'Notifications are getting slower',
      detail: 'The company that delivers messages to phones is slow today. Workers wait for it, and everything behind them waits as well.',
      seenBy: ['notify'],
      warning: 15,
      hurts: () => this.metrics.notifySeconds > limits.notifySeconds,
      answers: [{ action: 'giveUpFaster', name: 'Wait less for an answer, and try again later', seconds: 6 }],
    },
    carelessRetry: {
      on: 'app',
      title: 'Your servers are flooding themselves',
      detail: 'A developer released code that an AI assistant wrote. When a call fails, it tries again at once, forever. Each failure now causes more requests.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 15,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  /** Requests per second that a database can take, in its own units of work. */
  private room(id: string) {
    return databaseSizes.operationsPerSecond[get<Size>(this.live, id, 'size')];
  }

  protected measure(): ViralMetrics {
    const { live, time } = this;
    let requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * time) / 45);
    if (this.striking('evenBigger') || (this.active('evenBigger') && time >= this.event('evenBigger')!.at + 20 && time < this.event('evenBigger')!.at + 70))
      requests *= 1 + EVEN_BIGGER;
    if (this.striking('carelessRetry')) requests *= 1 + Math.min(1.5, this.strikingFor('carelessRetry') / 8);

    const by = notifiedBy(live);
    const servers = get<number>(live, 'app', 'count');
    const lighter = this.solved('evenBigger') ? 0.55 : 1;
    const power = servers * SERVER_REQUESTS * (by === 'servers' ? 1 - SERVER_NOTIFY.share : 1);
    const serverLoad = (requests * (usesCdn(live) ? 1 - SHARE.video : 1.6) * lighter) / power;

    const views = requests * SHARE.browse;
    const afterMemory = views * (1 - (get(live, 'app', 'memory') === 'second' ? POPULAR * MEMORY_HITS : 0));
    const popular = afterMemory - views * (1 - POPULAR);
    const others = (views * (1 - POPULAR)) / CACHE.machines;
    const cached = usesCache(live);
    const cacheLoad = cached ? (others + (get(live, 'cache', 'popular') === 'all' ? popular / CACHE.machines : popular)) / CACHE.perMachine : 0;

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const saves = requests * SHARE.save;
    const separate = usesHistory(live);
    let misses = cached ? afterMemory * (1 - CACHE.hits) : afterMemory;
    if (this.striking('stampede')) misses += popular * 0.3;
    const databaseLoad =
      (misses * type.readCost + (separate ? 0 : saves * type.writeCost) + 20 * type.searchCost) /
      (this.room('database') * get<number>(live, 'database', 'shards'));
    const historyType = databaseTypes[get<DatabaseType | null>(live, 'history', 'type') ?? 'wideColumn'];
    const historyLoad = separate ? (saves * historyType.writeCost) / this.room('history') : 0;

    const lines = this.striking('counter') ? 1 / (1 + this.strikingFor('counter')) : 1;
    const failing =
      1 - served(serverLoad) * (1 - SHARE.browse * (1 - served(cacheLoad))) * (1 - 0.3 * (1 - served(databaseLoad))) * (1 - 0.1 * (1 - served(historyLoad)));
    const average = 25 * slowdown(serverLoad) + 4 * slowdown(cacheLoad) + 10 * slowdown(databaseLoad) + 2 * slowdown(historyLoad);
    let pace = by === 'servers' ? servers * SERVER_NOTIFY.perSecond : get<number>(live, 'notifier', 'count') * PER_NOTIFIER;
    // Servers that wait for the workers can only hand over as much as they have hands for.
    if (by === 'workers') pace *= 0.6;
    if (this.striking('slowReceiver')) pace *= 0.4;

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, (average * 1.4) / lines),
      errorRate: failing,
      serverLoad,
      cacheLoad,
      databaseLoad,
      historyLoad,
      notifySeconds: FOLLOWERS / pace,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, notifySeconds } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      notifySeconds > limits.notifySeconds && 'notify',
      this.sendsTwice && 'once',
    ].filter((breach) => breach !== false);
  }
  /** Messages do come twice now and then, so without a check some followers are notified again. */
  private get sendsTwice() {
    return this.time > 20 && (notifiedBy(this.live) === 'servers' || get(this.live, 'notifier', 'repeats') === 'send');
  }

  protected feelings(breaches: string[]) {
    const feeling = breaches.map((breach) => (breach === 'once' ? 'twice' : breach));
    if (this.striking('counter')) feeling.push('count');
    return feeling;
  }
}
