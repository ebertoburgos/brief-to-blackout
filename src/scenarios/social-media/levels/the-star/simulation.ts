import { serverSizes } from '../../../../components/server';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import {
  capacity,
  FEEDS,
  get,
  isFair,
  kit,
  limits,
  NORMAL_WRITES,
  pulls,
  SERVERS,
  STAR_FOLLOWERS,
  starSeconds,
  usesCache,
  usesCdn,
  type StarMetrics,
} from './kit';

const OTHER = 2000;
const CACHE_HITS = 0.96;
/** The star posts again after this long. */
const AGAIN_SECONDS = 70;
const FIRST_POST = 12;
const CONCERT = 0.6;

/** One account with ten million followers, and a design that was made for people with 200. */
export class StarRun extends IncidentRun<StarMetrics> {
  /** Feeds that still wait for a post of the star. */
  private fans = 0;
  /** Feeds that wait for posts of everybody else. */
  private friends = 0;

  protected readonly complaintTexts = {
    speed: '“Everybody is talking about her, and my feed will not open.”',
    errors: '“I only get an error. Is it because of her?”',
    star: '“I am her biggest fan, and I heard about it from my grandmother.”',
    friends: '“I told my friends where we meet tonight. Nobody saw it.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    starPost: {
      on: 'builders',
      title: 'One post has to go into ten million feeds',
      detail: 'The singer has posted. Your feed builders are busy with her fans, and the posts of everybody else wait behind hers.',
      seenBy: ['starDelay', 'friendDelay'],
      exposed: () => !pulls(this.live) && (!isFair(this.live) || starSeconds(this.live) > limits.starDelay),
      hurts: () => this.metrics.starDelay > limits.starDelay || this.metrics.friendDelay > limits.friendDelay,
      answers: [],
      changes: () => [
        ...setting(this.target, 'builders', { stars: 'pull' }, 'Leave her posts out, and add them when somebody opens a feed'),
        ...setting(this.target, 'queue', { order: 'fair' }, 'Let the builders do a little of each author’s work in turn'),
      ],
    },
    comments: {
      on: 'database',
      title: 'A post with 400,000 comments',
      detail: 'Everybody opens it, and each time your servers load all the comments, to put them in order.',
      seenBy: ['databaseLoad', 'speed', 'errors'],
      warning: 12,
      detour: { name: 'Add more servers', seconds: 15, result: 'More servers now ask the same database for all the comments.' },
      answers: [{ action: 'bestComments', name: 'Show the 50 best comments, and load more when somebody asks', seconds: 7 }],
    },
    concert: {
      on: 'app',
      title: 'She sings live, and everybody comes to talk about it',
      detail: 'In a few seconds, there will be 60% more requests than now.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 15,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'simpleFeed', name: 'Show a simpler feed, without suggestions and counters', seconds: 6 }],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    newName: {
      on: 'feeds',
      title: 'The star has a new name, and feeds still show the old one',
      detail: 'She got married. Her name and photo are copied into every feed that has one of her posts, so there are millions of copies to change.',
      seenBy: ['friendDelay', 'starDelay'],
      warning: 8,
      exposed: () => get(this.live, 'app', 'holds') === 'copies',
      answers: [{ action: 'newestOnly', name: 'Change the newest posts, and leave the old ones as they are', seconds: 10 }],
      changes: () => setting(this.target, 'app', { holds: 'numbers' }, 'Keep only the number of a post in a feed, and look up the rest'),
    },
    repeatedJobs: {
      on: 'queue',
      title: 'The queue is full of the same posts',
      detail: 'A developer released code from an AI assistant. If the queue does not answer within a moment, it adds the same post again, and again.',
      seenBy: ['friendDelay', 'starDelay'],
      warning: 10,
      detour: { name: 'Empty the queue', seconds: 12, result: 'The real posts are gone as well, and the copies keep coming.' },
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 7 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {
    const { live } = this;
    const step = 1 / TICKS_PER_SECOND;
    const posts = Math.round(this.time * TICKS_PER_SECOND) - FIRST_POST * TICKS_PER_SECOND;
    if (posts >= 0 && posts % (AGAIN_SECONDS * TICKS_PER_SECOND) === 0 && !pulls(live)) this.fans += STAR_FOLLOWERS;
    if (pulls(live)) this.fans = 0;

    const repeats = this.striking('repeatedJobs') ? 10 : 1;
    const renames = this.striking('newName') ? 500_000 : 0;
    this.friends += (NORMAL_WRITES * repeats + renames) * step;
    let room = capacity(live) * step;
    // In turns, everybody else is done first, because each of them needs so little.
    const first = isFair(live) || this.fans === 0 ? this.friends : this.friends * (this.friends / (this.friends + this.fans));
    const done = Math.min(room, first);
    this.friends = Math.max(0, this.friends - done);
    room -= done;
    this.fans = Math.max(0, this.fans - room);
    if (this.solved('repeatedJobs') || this.solved('newName')) this.friends = Math.min(this.friends, NORMAL_WRITES * 2);
  }

  protected measure(): StarMetrics {
    const { live, time } = this;
    const crowd = this.striking('concert') ? 1 + CONCERT * Math.min(1, this.strikingFor('concert') / 8) : 1;
    const busy = Math.min(1, 0.6 + time / 75) * crowd;
    const feeds = FEEDS * busy;
    const requests = feeds + OTHER * busy;
    const looksUp = get(live, 'app', 'holds') === 'numbers';
    // Putting a feed together from two places takes a little longer.
    const work = requests * (usesCdn(live) ? 1 : 1.7) * (pulls(live) ? 1.1 : 1) * (this.solved('concert') ? 0.6 : 1);
    const serverLoad = work / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    const asked = (pulls(live) ? feeds : 0) + (looksUp ? feeds : 0) + feeds * 0.1;
    const cached = usesCache(live);
    const full =
      databaseLoad(kit, live, 'database', { reads: asked * (cached ? 1 - CACHE_HITS : 1), writes: 200, searches: 10 }) +
      (this.striking('comments') ? 1.2 : 0);

    const room = capacity(live);
    const fanDelay = pulls(live) ? 2 : 2 + (this.fans + this.friends) / Math.max(1, room - (isFair(live) ? NORMAL_WRITES : 0));
    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 30 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(full))),
      errorRate: 1 - served(serverLoad) * (1 - 0.6 * (1 - served(full))),
      starDelay: fanDelay,
      friendDelay: 1 + (isFair(live) ? this.friends : this.friends + this.fans) / room,
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, starDelay, friendDelay } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      starDelay > limits.starDelay && 'star',
      friendDelay > limits.friendDelay && 'friends',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
