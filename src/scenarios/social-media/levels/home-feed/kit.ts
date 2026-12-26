import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { errorSignal, speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { feedBuilders, feedStore, MANY, PER_BUILDER, reader, records } from '../../network';

export interface FeedMetrics extends Metrics {
  /** Seconds until a new post is in every feed. */
  feedDelay: number;
  /** The share of feeds in which a post is missing or appears twice. */
  mistakes: number;
  serverLoad: number;
  databaseLoad: number;
}

export const FEEDS = 5000;
export const POSTS = 250;
export const FOLLOWERS = 200;
/** One server that writes feeds itself manages this many per second, and has less time for people. */
export const PER_SERVER = 4000;
export const limits = { speedMs: 300, errorRate: 0.01, feedDelay: 10, mistakes: 0.001 };
export const SERVERS = [2, 3, 4, 6, 8];
export const BUILDERS = [2, 4, 6, 8, 12, 16, 24];
const LONGEST = 600;
export const waiting = (seconds: number) => (seconds >= LONGEST ? 'over 10 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<FeedMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  errors: errorSignal(MANY, limits.errorRate),
  feedDelay: {
    name: 'Time until a post is in all feeds',
    short: 'In feeds',
    on: 'app',
    value: (m) => Math.min(m.feedDelay, 3 * limits.feedDelay),
    text: (m) => waiting(m.feedDelay),
    limit: () => limits.feedDelay,
  },
  mistakes: {
    name: 'Feeds with a missing or double post',
    short: 'Wrong',
    on: 'feeds',
    value: (m) => m.mistakes,
    text: (m) => `${(m.mistakes * 100).toFixed(1)}%`,
    limit: () => limits.mistakes,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'They open their feed many times a day, and hardly ever post.', '5,000 per second'),
    app: serverGroup(SERVERS, {
      defaults: { count: 3, own: 'wait' },
      fields: [choice('own', 'Somebody’s own new post', { wait: 'Appears when their feed has it', add: 'Is added to their feed right away' })],
      spot: { x: 220, y: 80 },
    }),
    database: records({
      summary: 'Holds accounts, posts, likes, and who follows whom.',
      chooserTitle: 'Choose a database for posts and who follows whom',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 440, y: 0 },
    }),
    storage: fileStorage({ summary: 'Holds the photos and sends them straight to phones.', describe: () => 'Photos', spot: { x: 440, y: 140 } }),
    feeds: feedStore({
      price: ({ keep }) => (keep === 'all' ? 3 : 1.5),
      priceNote: 'from $1.50',
      describe: ({ keep }) => (keep === 'all' ? 'For everybody' : 'For active people'),
      defaults: { keep: 'all' },
      fields: [choice('keep', 'Keep a finished feed for', { all: 'Everybody with an account', active: 'People who came this month, $1.50 less per hour' }, 5)],
      spot: { x: 860, y: 40 },
    }),
    queue: queue({ summary: 'Holds new posts until a feed builder is free, so nobody has to wait after posting.', describe: () => 'New posts', turns: 'One post per person in turn', spot: { x: 440, y: 260 } }),
    builders: feedBuilders(BUILDERS, {
      defaults: { repeats: 'add' },
      fields: [choice('repeats', 'When the same post comes twice', { add: 'Add it again', skip: 'Skip it if the feed has it already' })],
      spot: { x: 640, y: 260 },
    }),
    monitoring: monitoring(['speed', 'errors', 'feedDelay'], { spot: { x: 0, y: 300 } }),
  },
  signals,
  ways: [
    way('people', 'app', 'feeds and new posts'),
    way('app', 'database', 'posts and who follows whom'),
    way('app', 'storage', 'the photos'),
    way('app', 'feeds', 'the finished feeds', 'taken'),
    way('app', 'queue', 'new posts'),
    way('queue', 'builders', 'new posts'),
    way('builders', 'feeds', 'a new post for each follower'),
  ],
  holdsData: (design, id) => ['database', 'storage'].includes(id) && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for posts and who follows whom' },
      { link: ['app', 'storage'], text: 'Your servers need file storage for the photos' },
    ]);
    if (check.blocking) return check;
    if (!has(design, 'feeds')) return { blocking: false, text: 'For now, each feed is looked up when somebody opens it' };
    return check;
  },
};

export const get = reader(kit);
export const usesFeeds = (design: Design) => connected(design, 'app', 'feeds');
/** What adds new posts to the feeds: builders behind a queue, or the servers themselves. */
export const builtBy = (design: Design): 'builders' | 'servers' =>
  connected(design, 'app', 'queue') && connected(design, 'queue', 'builders') && connected(design, 'builders', 'feeds') ? 'builders' : 'servers';
export const capacity = (design: Design) =>
  builtBy(design) === 'builders' ? get<number>(design, 'builders', 'count') * PER_BUILDER : get<number>(design, 'app', 'count') * PER_SERVER;
