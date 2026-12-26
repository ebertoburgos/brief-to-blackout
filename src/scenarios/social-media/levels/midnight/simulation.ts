import { flood, preparedAnswer } from '../../../../components/attacks';
import { addMachines, Scaling, SERVER_REQUESTS, startServers } from '../../../../components/server-group';
import { WORKER_PRICE } from '../../../../components/workers';
import { setting } from '../../../../engine/building';
import { has, settingsOf, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import { BUILDERS, capacity, get, isFrozen, kit, limits, PEAKS, RUSH, servesFrom, shedsExtras, usesCdn, type MidnightMetrics } from './kit';

const BEFORE = 8000;
const AFTER = 14_000;
const RUSH_WARNING = 20;
const RUSH_SECONDS = 55;
/** What is left when suggestions, counters and profiles are gone. */
const ONLY_FEEDS = 0.6;
/** Feeds to write into each second: on a normal evening, in the first hour, and when everybody sends a wish. */
const NORMAL_WRITES = 60_000;
const PARTY_WRITES = 100_000;
const WISHES = 500_000;
const WISH_SECONDS = 40;
const NEVER = 1200;

/** Everything from the levels before, in the four minutes around midnight. */
export class MidnightRun extends IncidentRun<MidnightMetrics> {
  private readonly scaling = new Scaling();
  /** Feeds that still wait for a wish. */
  private waiting = 0;

  protected readonly complaintTexts = {
    speed: '“Happy new year! My feed is still loading the old one.”',
    errors: '“My wish would not go out, and now the moment is over.”',
    wishes: '“I wished everybody a happy new year. Nobody has seen it.”',
    region: '“The lights went out over there, and my feed went with them.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    midnight: {
      on: 'people',
      title: 'It is nearly midnight',
      detail: 'In a few seconds, five million people pick up their phone. That is 50,000 requests per second, six times as many as now.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: RUSH_WARNING,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.databaseLoad >= 0.95,
      detour: { name: 'Restart the servers, so that they are fresh', seconds: 18, result: 'While they started, the others got even more.' },
      answers: [{ action: 'extrasOff', name: 'Switch off suggestions, counters and profiles', seconds: 8, price: 'and the app is plain for a while' }],
      changes: () => this.moreServers(),
    },
    wishes: {
      on: 'builders',
      title: 'Everybody wishes everybody a happy new year',
      detail: 'Each wish goes into the feed of every friend. There are far more to write than your feed builders can handle, and the queue is growing.',
      seenBy: ['wishDelay', 'builderLoad'],
      hurts: () => this.metrics.wishDelay > limits.wishDelay,
      detour: { name: 'Empty the queue', seconds: 12, result: 'You have thrown away wishes that nobody will send again, and new ones pour in.' },
      answers: [{ action: 'closeFriends', name: 'Write to close friends now, and to all others in an hour', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'builders', BUILDERS, 'machines', WORKER_PRICE),
    },
    wrongYear: {
      on: 'app',
      title: 'New posts are a year old',
      detail:
        'Code from an AI assistant asks for the year of the current week, instead of the year of today. This week began in the old year. Every post since midnight is dated a year ago, and lies at the bottom of all feeds.',
      seenBy: ['wishDelay'],
      warning: 15,
      detour: { name: 'Set the clocks of all servers again', seconds: 12, result: 'The clocks were right. The code asks them the wrong question.' },
      answers: [{ action: 'rightYear', name: 'Let the servers use the time when a post arrived, and ignore that code', seconds: 7 }],
    },
    newFeature: {
      on: 'app',
      title: 'Somebody released fireworks, an hour ago',
      detail: 'They were made in one evening with an AI assistant. While they burn, each phone asks your servers for new sparks every second.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 14,
      exposed: () => !isFrozen(this.live),
      detour: { name: 'Ask the developer for a quick repair', seconds: 20, result: 'The developer is at a party. The repair makes a new mistake.' },
      answers: [
        preparedAnswer('fireworksOff', () => has(this.live, 'releases'), ['Go back to the version of this morning', 6], ['Find the new code on every server, and remove it', 38]),
      ],
    },
    region: {
      on: 'app',
      title: 'The region with your servers has no power',
      detail: 'A rocket hit the power station next to it. Everything that you run there is dark.',
      seenBy: ['errors', 'speed', 'wishDelay', 'serverLoad'],
      exposed: () => servesFrom(this.live) === 'one',
      detour: { name: 'Call the people who run it', seconds: 15, result: 'They know. They are waiting for the power company, like everybody else.' },
      answers: [{ action: 'otherRegion', name: 'Start everything again in another region, from last night’s copy', seconds: 30 }],
    },
    nextZone: {
      on: 'people',
      title: 'Midnight reaches the next country',
      detail: 'It was quiet for a while, so automatic scaling has removed what it had added. A country with four million people is about to celebrate.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 14,
      exposed: () => get(this.live, 'app', 'scale') !== 'ahead',
      hurts: () => this.metrics.serverLoad >= 0.95,
      detour: { name: 'Wait for automatic scaling to notice', seconds: 20, result: 'It has noticed. Its servers need another minute.' },
      answers: [{ action: 'extrasStayOff', name: 'Leave out suggestions and counters until the servers are there', seconds: 7 }],
      changes: () => this.moreServers(),
    },
    robots: flood({ on: 'people', seenBy: ['traffic', 'serverLoad', 'speed', 'errors'], warning: 24, hurts: () => this.metrics.serverLoad >= 0.95 }),
    builderStops: {
      on: 'queue',
      title: 'Half of your feed builders have stopped',
      detail: 'The wishes that they were working on had already left the queue. Nobody else knows about them.',
      seenBy: ['wishDelay', 'builderLoad'],
      warning: 8,
      exposed: () => get(this.live, 'queue', 'remove') === 'taken',
      detour: { name: 'Ask people to send their wishes again', seconds: 12, result: 'Some of them do, and their friends get everything twice.' },
      answers: [{ action: 'readAgain', name: 'Read the wishes of the last minutes from the database, and queue them again', seconds: 14 }],
      changes: () => setting(this.target, 'queue', { remove: 'finished' }, 'Remove a wish from the queue only when it is in all feeds'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private moreServers() {
    return startServers(this.target, this.pending, PEAKS, 'midnight');
  }

  /** Requests per second at this moment. */
  private get arriving() {
    const midnight = this.event('midnight');
    let requests = AFTER;
    if (midnight) {
      const since = this.time - midnight.at - RUSH_WARNING;
      if (since < 0) requests = BEFORE;
      else if (since < RUSH_SECONDS) requests = BEFORE + (RUSH - BEFORE) * Math.min(1, since / 8);
    }
    if (this.striking('nextZone') && this.strikingFor('nextZone') < 50) requests += 26_000;
    if (this.striking('newFeature')) requests += Math.min(60_000, this.strikingFor('newFeature') * 4000);
    if (this.striking('robots')) requests += Math.min(60_000, this.strikingFor('robots') * 10_000);
    return requests;
  }

  /** Feeds that need a new entry each second. */
  private get writes() {
    const midnight = this.event('midnight');
    const party = !midnight || this.time > midnight.at + RUSH_WARNING;
    const since = this.strikingFor('wishes');
    return (party ? PARTY_WRITES : NORMAL_WRITES) + (this.striking('wishes') && since < WISH_SECONDS ? WISHES : 0);
  }
  private get isDark() {
    return this.striking('region');
  }

  protected advance() {
    const { live, time } = this;
    if (this.active('nextZone') && time < this.event('nextZone')!.at + 1) this.scaling.shrink();
    this.scaling.step(settingsOf(kit, live, 'app'), this.metrics.serverLoad, time);
    const room = this.isDark ? 0 : capacity(live);
    this.waiting = Math.max(0, this.waiting + (this.writes - room) / TICKS_PER_SECOND);
    // Wishes to people who are not close wait on purpose, so they are not late.
    if (this.solved('wishes')) this.waiting = Math.min(this.waiting, capacity(live) * 10);
  }

  protected measure(): MidnightMetrics {
    const { live, isDark } = this;
    const requests = this.arriving;
    const servers = this.scaling.servers(settingsOf(kit, live, 'app'));
    // Without a CDN, your own servers also send every photo.
    const work = requests * (usesCdn(live) ? 1 : 1.7);
    const full = servers * SERVER_REQUESTS;
    const isPlain = this.solved('midnight') || this.solved('nextZone') || (shedsExtras(live) && work > 0.8 * full);
    const serverLoad = (work * (isPlain ? ONLY_FEEDS : 1)) / full;
    const dataLoad = databaseLoad(kit, live, 'database', { reads: Math.min(requests, RUSH) * 0.02, writes: 200, searches: 10 });
    const room = capacity(live);
    const isLost = this.striking('wrongYear') || this.striking('builderStops');
    return {
      requests,
      speedMs: isDark ? TIMEOUT_MS : Math.min(TIMEOUT_MS, 30 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(dataLoad))),
      errorRate: isDark ? 1 : 1 - served(serverLoad) * (1 - 0.6 * (1 - served(dataLoad))),
      wishDelay: isDark || isLost ? NEVER : Math.min(NEVER, 2 + this.waiting / room),
      servers: isDark ? 0 : servers,
      serverLoad: isDark ? 0 : serverLoad,
      builderLoad: isDark ? 0 : Math.max(this.waiting > 0 ? 1 : 0, this.writes / room),
      databaseLoad: isDark ? 0 : dataLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, wishDelay } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      wishDelay > limits.wishDelay && 'wishes',
      // Before midnight, somebody pulls the plug of one region, to see what happens.
      this.time > 10 && this.time < 20 && servesFrom(this.live) === 'one' && 'region',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
