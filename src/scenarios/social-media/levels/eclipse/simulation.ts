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
import { BUILDERS, capacity, get, isFrozen, kit, limits, PEAKS, RUSH, servesFrom, shedsExtras, usesCdn, type EclipseMetrics } from './kit';

const BEFORE = 8000;
const AFTER = 14_000;
const RUSH_WARNING = 20;
const RUSH_SECONDS = 55;
/** What is left when suggestions, counters and profiles are gone. */
const ONLY_FEEDS = 0.6;
/** Feeds to write into each second: on a normal day, once it is dark, and when everybody posts a photo. */
const NORMAL_WRITES = 60_000;
const BUSY_WRITES = 100_000;
const PHOTOS = 500_000;
const PHOTO_SECONDS = 40;
const NEVER = 1200;

/** Everything from the levels before, in the few minutes of an eclipse. */
export class EclipseRun extends IncidentRun<EclipseMetrics> {
  private readonly scaling = new Scaling();
  /** Feeds that still wait for a post. */
  private waiting = 0;

  protected readonly complaintTexts = {
    speed: '“It got dark, it got light again, and my feed is still loading.”',
    errors: '“My photo would not go out, and the next eclipse is in 58 years!”',
    posts: '“I took the best photo of my life. Nobody has seen it.”',
    region: '“The lights went out over there, and my feed went with them.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    shadow: {
      on: 'people',
      title: 'The sun is about to go dark',
      detail: 'In a few seconds, five million people take off their glasses and pick up their phone. That is 50,000 requests per second, six times as many as now.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: RUSH_WARNING,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.databaseLoad >= 0.95,
      detour: { name: 'Restart the servers, so that they are fresh', seconds: 18, result: 'While they started, the others got even more.' },
      answers: [{ action: 'extrasOff', name: 'Switch off suggestions, counters and profiles', seconds: 8, price: 'and the app is plain for a while' }],
      changes: () => this.moreServers(),
    },
    photos: {
      on: 'builders',
      title: 'Everybody posts the same black sun',
      detail: 'Each photo goes into the feed of every follower. There are far more to write than your feed builders can handle, and the queue is growing.',
      seenBy: ['postDelay', 'builderLoad'],
      hurts: () => this.metrics.postDelay > limits.postDelay,
      detour: { name: 'Empty the queue', seconds: 12, result: 'You have thrown away photos that nobody can take again, and new ones pour in.' },
      answers: [{ action: 'closeFriends', name: 'Write to close friends now, and to all others in an hour', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'builders', BUILDERS, 'machines', WORKER_PRICE),
    },
    wrongHour: {
      on: 'app',
      title: 'New posts are an hour old',
      detail:
        'Code from an AI assistant saves the time on the clock of the phone, and not where that clock is. Half of the shadow is in another time zone. Photos from there seem to be an hour old, and lie far down in every feed.',
      seenBy: ['postDelay'],
      warning: 15,
      detour: { name: 'Set the clocks of all servers again', seconds: 12, result: 'The clocks were right. The code forgets where they are.' },
      answers: [{ action: 'rightHour', name: 'Use the time when a post reached your servers, which is the same for everybody', seconds: 7 }],
    },
    newFeature: {
      on: 'app',
      title: 'Somebody released a moving shadow, an hour ago',
      detail: 'A little moon that crosses every feed, made in one hour with an AI assistant. Each phone now asks your servers where it is, every second.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 14,
      exposed: () => !isFrozen(this.live),
      detour: { name: 'Ask the developer for a quick repair', seconds: 20, result: 'The developer is looking at the sky. The repair makes a new mistake.' },
      answers: [
        preparedAnswer('featureOff', () => has(this.live, 'releases'), ['Go back to the version of this morning', 6], ['Find the new code on every server, and remove it', 38]),
      ],
    },
    region: {
      on: 'app',
      title: 'The region with your servers has no power',
      detail: 'Without the sun, it had to come from a power station, and that has failed. Everything that you run there is dark as well.',
      seenBy: ['errors', 'speed', 'postDelay', 'serverLoad'],
      exposed: () => servesFrom(this.live) === 'one',
      detour: { name: 'Call the people who run it', seconds: 15, result: 'They know. They are waiting for the power company, like everybody else.' },
      answers: [{ action: 'otherRegion', name: 'Start everything again in another region, from last night’s copy', seconds: 30 }],
    },
    nextCountry: {
      on: 'people',
      title: 'The shadow reaches the next country',
      detail: 'It was quiet for a while, so automatic scaling has removed what it had added. Four million people over there are looking at the sky.',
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
      detail: 'The posts that they were working on had already left the queue. Nobody else knows about them.',
      seenBy: ['postDelay', 'builderLoad'],
      warning: 8,
      exposed: () => get(this.live, 'queue', 'remove') === 'taken',
      detour: { name: 'Ask people to post again', seconds: 12, result: 'Some of them do, and their followers get everything twice.' },
      answers: [{ action: 'readAgain', name: 'Read the posts of the last minutes from the database, and queue them again', seconds: 14 }],
      changes: () => setting(this.target, 'queue', { remove: 'finished' }, 'Remove a post from the queue only when it is in all feeds'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private moreServers() {
    return startServers(this.target, this.pending, PEAKS, 'the eclipse');
  }

  /** Requests per second at this moment. */
  private get arriving() {
    const shadow = this.event('shadow');
    let requests = AFTER;
    if (shadow) {
      const since = this.time - shadow.at - RUSH_WARNING;
      if (since < 0) requests = BEFORE;
      else if (since < RUSH_SECONDS) requests = BEFORE + (RUSH - BEFORE) * Math.min(1, since / 8);
    }
    if (this.striking('nextCountry') && this.strikingFor('nextCountry') < 50) requests += 26_000;
    if (this.striking('newFeature')) requests += Math.min(60_000, this.strikingFor('newFeature') * 4000);
    if (this.striking('robots')) requests += Math.min(60_000, this.strikingFor('robots') * 10_000);
    return requests;
  }

  /** Feeds that need a new entry each second. */
  private get writes() {
    const shadow = this.event('shadow');
    const isDarkOutside = !shadow || this.time > shadow.at + RUSH_WARNING;
    const since = this.strikingFor('photos');
    return (isDarkOutside ? BUSY_WRITES : NORMAL_WRITES) + (this.striking('photos') && since < PHOTO_SECONDS ? PHOTOS : 0);
  }
  private get isDark() {
    return this.striking('region');
  }

  protected advance() {
    const { live, time } = this;
    if (this.active('nextCountry') && time < this.event('nextCountry')!.at + 1) this.scaling.shrink();
    this.scaling.step(settingsOf(kit, live, 'app'), this.metrics.serverLoad, time);
    const room = this.isDark ? 0 : capacity(live);
    this.waiting = Math.max(0, this.waiting + (this.writes - room) / TICKS_PER_SECOND);
    // Posts to people who are not close wait on purpose, so they are not late.
    if (this.solved('photos')) this.waiting = Math.min(this.waiting, capacity(live) * 10);
  }

  protected measure(): EclipseMetrics {
    const { live, isDark } = this;
    const requests = this.arriving;
    const servers = this.scaling.servers(settingsOf(kit, live, 'app'));
    // Without a CDN, your own servers also send every photo.
    const work = requests * (usesCdn(live) ? 1 : 1.7);
    const full = servers * SERVER_REQUESTS;
    const isPlain = this.solved('shadow') || this.solved('nextCountry') || (shedsExtras(live) && work > 0.8 * full);
    const serverLoad = (work * (isPlain ? ONLY_FEEDS : 1)) / full;
    const dataLoad = databaseLoad(kit, live, 'database', { reads: Math.min(requests, RUSH) * 0.02, writes: 200, searches: 10 });
    const room = capacity(live);
    const isLost = this.striking('wrongHour') || this.striking('builderStops');
    return {
      requests,
      speedMs: isDark ? TIMEOUT_MS : Math.min(TIMEOUT_MS, 30 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(dataLoad))),
      errorRate: isDark ? 1 : 1 - served(serverLoad) * (1 - 0.6 * (1 - served(dataLoad))),
      postDelay: isDark || isLost ? NEVER : Math.min(NEVER, 2 + this.waiting / room),
      servers: isDark ? 0 : servers,
      serverLoad: isDark ? 0 : serverLoad,
      builderLoad: isDark ? 0 : Math.max(this.waiting > 0 ? 1 : 0, this.writes / room),
      databaseLoad: isDark ? 0 : dataLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, postDelay } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      postDelay > limits.postDelay && 'posts',
      // Before it gets dark, somebody pulls the plug of one region, to see what happens.
      this.time > 10 && this.time < 20 && servesFrom(this.live) === 'one' && 'region',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
