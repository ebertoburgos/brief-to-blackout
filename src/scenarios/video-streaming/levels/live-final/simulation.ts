import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { configure, has, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import type { Fix } from '../../../../engine/run';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { SERVER_REQUESTS, setting } from '../../site';
import { get, isFrozen, JOINS, kit, limits, matchServers, PEAKS, sheds, shedsExtras, standsApart, usesCache, type FinalMetrics } from './kit';

const BEFORE = 5000;
const DURING = 12000;
const CROWD_WARNING = 20;
const CROWD_SECONDS = 55;
const CACHE_HITS = 0.97;
/** What is left when comments, previews and suggestions are gone. */
const ONLY_THE_MATCH = 0.6;
/** A server that is asked for now starts to help after this long. */
const START_SECONDS = 45;

/** Everything from the levels before, in four minutes. */
export class FinalRun extends IncidentRun<FinalMetrics> {
  /** Servers that automatic scaling has added so far. */
  private added = 0;
  private busySince: number | null = null;

  protected readonly complaintTexts = {
    match: '“THE PICTURE IS GONE! WHAT IS HAPPENING?”',
    speed: '“It keeps loading. I can hear my neighbours cheering.”',
    errors: '“I cannot get in, and the match has started!”',
    apart: '“I was watching, and suddenly I had to sign in again.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    crowd: {
      on: 'viewers',
      title: 'The match is about to start',
      detail: 'Three million people open the app in the same minute. That is 50,000 requests per second, ten times as many as now.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: CROWD_WARNING,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.databaseLoad >= 0.95,
      detour: { name: 'Restart the servers, so that they are fresh', seconds: 20, result: 'While they start, the others get even more.' },
      answers: [{ action: 'extrasOff', name: 'Switch off comments, previews and suggestions', seconds: 8, price: 'and the app is plain for a while' }],
      changes: () => this.moreServers(),
    },
    feed: {
      on: 'encoder',
      title: 'The pictures from the stadium have stopped',
      detail: 'A digger went through the cable. Three million people are looking at a wheel that turns.',
      seenBy: ['playing'],
      exposed: () => get(this.live, 'encoder', 'lines') === 'one',
      detour: { name: 'Restart the encoder', seconds: 20, result: 'It works perfectly. It has no pictures to work with.' },
      answers: [{ action: 'secondFeed', name: 'Call the broadcaster, and take their pictures', seconds: 30 }],
    },
    signIn: {
      on: 'database',
      title: 'Nobody can sign in anymore',
      detail: () =>
        standsApart(this.live)
          ? 'The table with accounts is locked. Whoever is watching can go on, but nobody new gets in.'
          : 'The table with accounts is locked. Even people who are watching are asked who they are, and get no answer.',
      seenBy: ['errors', 'playing'],
      warning: () => (standsApart(this.live) ? 15 : 0),
      detour: { name: 'Add servers', seconds: 20, result: 'More servers now ask the same locked table.' },
      answers: [{ action: 'letIn', name: 'Let everybody in without asking, until it works', seconds: 6, price: 'some people watch without paying' }],
      changes: () => (standsApart(this.live) ? [] : setting(this.target, 'app', { signIn: 'remember' }, 'Trust the tickets of people who are watching')),
    },
    halfTime: {
      on: 'app',
      title: 'Your servers went home at half-time',
      detail: 'It was quiet for ten minutes, so automatic scaling removed what it had added. The second half is about to start.',
      seenBy: ['serverLoad', 'traffic', 'speed', 'errors'],
      exposed: () => get(this.live, 'app', 'scale') !== 'ahead',
      warning: 12,
      hurts: () => this.metrics.serverLoad >= 0.95,
      detour: { name: 'Wait for automatic scaling to notice', seconds: 23, result: 'It has noticed. Its servers need another minute.' },
      answers: [{ action: 'extrasStayOff', name: 'Leave out comments and previews until the servers are back', seconds: 8 }],
      changes: () => this.moreServers(),
    },
    goal: {
      on: 'viewers',
      title: 'Goal! And your app is about to tell everybody',
      detail: 'A message goes to 10 million phones at once. In 15 seconds, a million people will open the app to see it.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 15,
      hurts: () => this.metrics.serverLoad >= 0.95,
      detour: { name: 'Switch off the message for next time', seconds: 18, result: 'This one is already on its way to 10 million phones.' },
      answers: [{ action: 'waves', name: 'Send the message in waves, over a few minutes', seconds: 5 }],
    },
    cdnRegion: {
      on: 'cdn',
      title: 'Your CDN is down in half of the country',
      detail: 'Their engineers are looking into it. A quarter of your viewers have a black screen.',
      seenBy: ['playing'],
      exposed: () => get(this.live, 'cdn', 'regions') === 'one',
      detour: { name: 'Empty the copies, and load them again', seconds: 20, result: 'The copies were fine. The machines that hold them are down.' },
      answers: [{ action: 'otherRegion', name: 'Send these viewers to copies in the next country', seconds: 25 }],
    },
    newFeature: {
      on: 'app',
      title: 'Somebody released a new feature, during the match',
      detail: 'Live reactions, made in one evening with an AI assistant. Each phone now asks your servers for news every second.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 15,
      exposed: () => !isFrozen(this.live),
      detour: { name: 'Ask the developer for a quick repair', seconds: 23, result: 'The repair is ready, and it makes a new mistake.' },
      answers: [this.withoutFeature()],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** With the version of this morning at hand, it is a matter of seconds. */
  private withoutFeature() {
    const run = this;
    return {
      action: 'featureOff',
      get name() {
        return has(run.live, 'releases') ? 'Go back to the version of this morning' : 'Find the new code on every server, and remove it';
      },
      get seconds() {
        return has(run.live, 'releases') ? 6 : 40;
      },
    };
  }

  private moreServers(): Fix[] {
    if (!has(this.target, 'app')) return [];
    const { scale, peak } = this.target.parts.app.settings;
    const next = scale === 'ahead' ? PEAKS.find((value) => value > (peak as number)) : (peak as number);
    if (this.pending.some(({ key }) => key === 'app.peak' || key === 'app.scale')) return [{ name: 'More servers for the match', cost: '', used: true }];
    return next
      ? [
          {
            name: `Start servers now, up to ${next}`,
            cost: '15 s, $1.20 per hour for each',
            used: false,
            change: (design) => configure(design, 'app', { scale: 'ahead', peak: next }),
          },
        ]
      : [];
  }

  /** Requests per second at this moment. */
  private get arriving() {
    const { time } = this;
    let requests = time < 30 && this.event('crowd') ? BEFORE : DURING;
    const crowd = this.event('crowd');
    if (crowd) {
      const since = time - crowd.at - CROWD_WARNING;
      if (since < 0) requests = BEFORE;
      else if (since < CROWD_SECONDS) requests = BEFORE + (JOINS - BEFORE) * Math.min(1, since / 8);
    }
    if (this.striking('halfTime') && this.strikingFor('halfTime') < 50) requests += 26000;
    if (this.striking('goal') && this.strikingFor('goal') < 50) requests += 40000;
    if (this.striking('newFeature')) requests += Math.min(60000, this.strikingFor('newFeature') * 4000);
    return requests;
  }

  private get servers() {
    const normal = get<number>(this.live, 'app', 'count');
    return get(this.live, 'app', 'scale') === 'auto' ? normal + this.added : matchServers(this.live);
  }

  protected advance() {
    if (get(this.live, 'app', 'scale') !== 'auto') return;
    const most = Math.max(0, get<number>(this.live, 'app', 'peak') - get<number>(this.live, 'app', 'count'));
    if (this.active('halfTime') && this.time < this.event('halfTime')!.at + 1) {
      this.added = 0;
      this.busySince = null;
    }
    if (this.metrics.serverLoad > 0.7) this.busySince ??= this.time;
    if (this.busySince !== null && this.time > this.busySince + START_SECONDS) this.added = Math.min(most, this.added + 1 / TICKS_PER_SECOND);
  }

  protected measure(): FinalMetrics {
    const { live, servers } = this;
    const requests = this.arriving;
    const capacity = servers * SERVER_REQUESTS;
    const plain = this.solved('crowd') || this.solved('halfTime') || (shedsExtras(live) && requests > 0.8 * capacity);
    const serverLoad = (requests * (plain ? ONLY_THE_MATCH : 1)) / capacity;

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const work = requests * (usesCache(live) ? 1 - CACHE_HITS : 1) * type.readCost;
    const databaseLoad = work / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    const full = served(serverLoad) * served(databaseLoad);
    let errorRate = 1 - full;
    const signInFails = this.striking('signIn');
    if (signInFails) errorRate = Math.max(errorRate, 0.08);

    let playing = 1;
    // With every request checked, a full server or a locked table reaches people who are already watching.
    if (!standsApart(live)) playing *= sheds(live) ? 0.5 + 0.5 * full : full;
    if (signInFails && !standsApart(live)) playing *= 0.4;
    if (this.striking('feed')) playing = 0;
    if (this.striking('cdnRegion')) playing *= 0.75;

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, (25 * slowdown(serverLoad) + 10 * slowdown(databaseLoad)) * 1.4),
      errorRate,
      playing,
      servers,
      serverLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, playing } = this.metrics;
    return [
      1 - playing > limits.stopped && 'match',
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      // Before the match, somebody pulls the plug of the account system, to see what happens.
      this.time > 10 && this.time < 20 && !standsApart(this.live) && 'apart',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
