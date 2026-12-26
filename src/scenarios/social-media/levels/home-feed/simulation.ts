import { serverSizes } from '../../../../components/server';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { WORKER_PRICE } from '../../../../components/workers';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import { BUILDERS, builtBy, capacity, FEEDS, FOLLOWERS, get, kit, limits, POSTS, SERVERS, usesFeeds, type FeedMetrics } from './kit';

/** Likes, profiles and other pages. */
const OTHER = 1000;
const FEED_SEARCH = 0.3;
/** The share of followers who came this month. */
const ACTIVE = 0.5;
/** People who come back after a long time need a feed that has to be looked up. */
const RETURNING = 20;
const MATCH = 3;
/** What is left to do if only the people who are online now get their feed first. */
const ONLINE = 0.3;

/** Everybody reads and few people post, so the work moves from reading to posting. */
export class FeedRun extends IncidentRun<FeedMetrics> {
  /** Entries that still have to be written into feeds. */
  private backlog = 0;

  protected readonly complaintTexts = {
    speed: '“Why does it take so long to show me the same thing as five minutes ago?”',
    errors: '“It says: something went wrong.”',
    fresh: '“My sister posted a photo of her baby, and I never saw it.”',
    own: '“I posted something and it disappeared. So I posted it again. Now it is there twice.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    builderStops: {
      on: 'queue',
      title: 'Some posts never reach a feed',
      detail: 'A feed builder stopped in the middle of its work. The post it was working on had already left the queue, so nobody else picks it up.',
      seenBy: ['mistakes'],
      warning: 10,
      exposed: () => usesFeeds(this.live) && builtBy(this.live) === 'builders' && get(this.live, 'queue', 'remove') === 'taken',
      answers: [{ action: 'compareFeeds', name: 'Compare the feeds with the database, and add what is missing', seconds: 18 }],
      changes: () => setting(this.target, 'queue', { remove: 'finished' }, 'Remove a post from the queue only when it is in all feeds'),
    },
    match: {
      on: 'app',
      title: 'Everybody posts about the match',
      detail: 'Three times as many posts arrive as usual, and each one goes into hundreds of feeds. New posts are piling up.',
      seenBy: ['feedDelay'],
      warning: 13,
      exposed: () => usesFeeds(this.live),
      hurts: () => this.metrics.feedDelay > limits.feedDelay,
      answers: [{ action: 'onlineFirst', name: 'First write the feeds of people who are online now', seconds: 6 }],
      changes: () => (builtBy(this.live) === 'builders' ? addMachines(this.target, this.pending, 'builders', BUILDERS, 'feed builders', WORKER_PRICE) : []),
    },
    emptyStore: {
      on: 'feeds',
      title: 'Your feed store restarted, and it is empty',
      detail: 'It keeps everything in memory. Now each person who opens the app sends a heavy question to the database.',
      seenBy: ['databaseLoad', 'speed', 'errors'],
      warning: 13,
      exposed: () => usesFeeds(this.live),
      answers: [{ action: 'fillSlowly', name: 'Show popular posts for a moment, and fill the feeds bit by bit', seconds: 7 }],
    },
    impatientApp: {
      on: 'app',
      title: 'Phones ask for a new feed every few seconds',
      detail: 'The new version of the app was written with an AI assistant, and nobody looked at how often it asks. There are twice as many requests, and still more phones to update.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 12,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'askLess', name: 'Tell phones to wait a minute between two questions', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'app', SERVERS, 'servers', serverSizes.price.L),
    },
    twice: {
      on: 'builders',
      title: 'People see the same post twice',
      detail: 'A builder was too slow to say that it had finished. So another one did the same work again.',
      seenBy: ['mistakes'],
      warning: 13,
      exposed: () => usesFeeds(this.live) && builtBy(this.live) === 'builders' && get(this.live, 'builders', 'repeats') === 'add',
      answers: [],
      changes: () => setting(this.target, 'builders', { repeats: 'skip' }, 'Skip a post that the feed has already'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get busy() {
    return Math.min(1, 0.6 + this.time / 75);
  }
  private get posts() {
    return POSTS * this.busy * (this.striking('match') || this.solved('match') ? MATCH : 1);
  }

  protected advance() {
    if (!usesFeeds(this.live)) return;
    const wanted = this.posts * FOLLOWERS * (get(this.live, 'feeds', 'keep') === 'active' ? ACTIVE : 1) * (this.solved('match') ? ONLINE : 1);
    this.backlog = Math.max(0, this.backlog + (wanted - capacity(this.live)) / TICKS_PER_SECOND);
  }

  protected measure(): FeedMetrics {
    const { live } = this;
    const ready = usesFeeds(live);
    const feeds = FEEDS * this.busy * (this.striking('impatientApp') ? 1 + Math.min(1.5, this.strikingFor('impatientApp') / 12) : 1);
    const requests = feeds + OTHER * this.busy + this.posts;
    const writing = ready && builtBy(live) === 'servers' ? 0.6 : 1;
    const serverLoad = requests / (get<number>(live, 'app', 'count') * SERVER_REQUESTS * writing);

    let lookedUp = ready ? 0 : feeds;
    if (ready && get(live, 'feeds', 'keep') === 'active') lookedUp += RETURNING;
    if (this.striking('emptyStore')) lookedUp = feeds;
    const full = databaseLoad(kit, live, 'database', { searches: lookedUp * FEED_SEARCH, reads: 200, writes: this.posts * 0.4 });

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 30 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(full))),
      errorRate: 1 - served(serverLoad) * (1 - 0.8 * (1 - served(full))),
      // A feed that is looked up on the spot has every post.
      feedDelay: ready ? 1 + this.backlog / capacity(live) : 1,
      mistakes: this.striking('builderStops') ? 0.02 : this.striking('twice') ? 0.05 : 0,
      serverLoad,
      databaseLoad: full,
    };
  }

  /** Until the feed has it, somebody who posted does not see their own post. */
  private get hidesOwn() {
    return this.time > 20 && usesFeeds(this.live) && get(this.live, 'app', 'own') === 'wait';
  }

  protected breaches() {
    const { speedMs, errorRate, feedDelay, mistakes } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      (feedDelay > limits.feedDelay || mistakes > limits.mistakes) && 'fresh',
      this.hidesOwn && 'own',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
