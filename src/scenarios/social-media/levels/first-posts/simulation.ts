import { serverSizes, type Size } from '../../../../components/server';
import { resizeDatabase } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad, resizeServer } from '../../network';
import { FEEDS, get, kit, limits, PHOTO_MB, POSTS_SHOWN, usesStorage, type PostMetrics } from './kit';

const LIKES = 20;
const POSTS = 5;
/** Making a small copy of a photo keeps a server as busy as this many feeds. */
const COPY_WORK = 12;
/** The part of a full search that it takes to find the posts of one feed. */
const FEED_SEARCH = 0.3;
/** How much more the database reads if a feed has every post. */
const EVERY_POST = 6;
const POPULAR = 3;
const FESTIVAL = 18;

/** A small network in one town. Everything still fits on one server, if each request is small. */
export class PostsRun extends IncidentRun<PostMetrics> {
  protected readonly complaintTexts = {
    speed: '“My feed only shows a wheel that turns.”',
    errors: '“I cannot post anything!”',
    light: '“I looked at your app for five minutes, and my data for this month is gone.”',
    once: '“My post has 40 likes, and I only have 12 friends.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    askEach: {
      on: 'app',
      title: 'Each feed asks the database many times',
      detail: 'A developer released code from an AI assistant. It looks up the author of each post one by one, instead of all at once.',
      seenBy: ['databaseLoad', 'speed', 'errors'],
      warning: 18,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 6 }],
    },
    doubleTap: {
      on: 'app',
      title: 'Phones on the train send each like again',
      detail: 'The connection is bad, so a phone gets no answer and tries again. Your server adds 1 each time.',
      seenBy: ['likesEach'],
      warning: 18,
      exposed: () => get(this.live, 'app', 'likes') === 'add',
      answers: [],
      changes: () => setting(this.target, 'app', { likes: 'once' }, 'Save who liked it, and count each person once'),
    },
    festival: {
      on: 'app',
      title: 'Everybody posts photos of the town festival',
      detail: 'Your server makes a small copy of each photo before it answers. There are 18 times as many photos as usual.',
      seenBy: ['serverLoad', 'speed', 'errors'],
      warning: 18,
      exposed: () => get(this.live, 'app', 'photos') === 'small',
      hurts: () => this.metrics.serverLoad >= 0.95,
      answers: [{ action: 'copyLater', name: 'Save the photo first, and make the small copy a minute later', seconds: 6 }],
      changes: () => resizeServer(this.target, this.pending),
    },
    popularPost: {
      on: 'database',
      title: 'Everyone comes to see the lost dog',
      detail: 'A post about a lost dog is shared all over town. Three times as many people open the app.',
      seenBy: ['databaseLoad', 'serverLoad', 'speed', 'errors'],
      warning: 18,
      hurts: () => this.metrics.databaseLoad >= 0.95 || this.metrics.serverLoad >= 0.95 || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'refreshLess', name: 'Let phones ask for a new feed less often', seconds: 6 }],
      changes: () => resizeDatabase(kit, this.target, this.pending),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): PostMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.5 + this.time / 60);
    const feeds = FEEDS * busy * (this.striking('popularPost') ? POPULAR : 1);
    const posts = POSTS * busy * (this.striking('festival') ? FESTIVAL : 1);
    const likes = LIKES * busy;

    const page = get<'all' | 'twenty'>(live, 'app', 'page');
    const photos = get<'original' | 'small'>(live, 'app', 'photos');
    const inDatabase = !usesStorage(live);
    const copyWork = photos === 'small' && !this.solved('festival') ? COPY_WORK : 1;
    const work = feeds * (page === 'all' ? 3 : 1) + likes + posts * copyWork;
    const serverLoad = work / serverSizes.requestsPerSecond[get<Size>(live, 'app', 'size')];

    const perFeed = FEED_SEARCH * (page === 'all' ? EVERY_POST : 1) * (this.striking('askEach') ? 6 : 1);
    const full = databaseLoad(kit, live, 'database', {
      searches: feeds * perFeed,
      writes: likes + posts,
      // Each photo is one more record to fetch, and a very large one.
      reads: inDatabase ? feeds * 20 : 0,
    });

    return {
      requests: feeds + posts + likes,
      speedMs: Math.min(TIMEOUT_MS, 60 + 1.4 * (30 * slowdown(serverLoad) + 40 * slowdown(full))),
      errorRate: 1 - served(serverLoad) * served(full),
      feedMb: POSTS_SHOWN[page] * PHOTO_MB[photos],
      likesEach: this.striking('doubleTap') ? 3 : 1,
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, feedMb, likesEach } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      feedMb > limits.feedMb && 'light',
      likesEach > 1 && 'once',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
