import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { cdn } from '../../../../components/regions';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { addLinks, checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { errorSignal, speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { feedBuilders, feedStore, MANY, PER_BUILDER, reader, records } from '../../network';

export interface StarMetrics extends Metrics {
  /** Seconds until all followers of the star have the post. */
  starDelay: number;
  /** Seconds until a post of anybody else is in the feeds of their friends. */
  friendDelay: number;
  serverLoad: number;
  databaseLoad: number;
}

export const FEEDS = 12_000;
/** What everybody else posts, counted in feeds to write into. */
export const NORMAL_WRITES = 40_000;
export const STAR_FOLLOWERS = 10_000_000;
export const limits = { speedMs: 300, errorRate: 0.01, starDelay: 60, friendDelay: 10 };
export const SERVERS = [4, 6, 8, 10, 12, 14];
export const BUILDERS = [2, 4, 6, 8, 12, 16, 24, 32];
const LONGEST = 1200;
export const waiting = (seconds: number) => (seconds >= LONGEST ? 'over 20 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<StarMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  errors: errorSignal(MANY, limits.errorRate),
  starDelay: {
    name: 'Time until all fans have a post of the star',
    short: 'All fans',
    on: 'builders',
    value: (m) => Math.min(m.starDelay, 3 * limits.starDelay),
    text: (m) => waiting(m.starDelay),
    limit: () => limits.starDelay,
  },
  friendDelay: {
    name: 'Time until friends have any other post',
    short: 'Friends',
    on: 'feeds',
    value: (m) => Math.min(m.friendDelay, 3 * limits.friendDelay),
    text: (m) => waiting(m.friendDelay),
    limit: () => limits.friendDelay,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'Ten million of them follow the same singer. Most of the others follow their friends.', '12,000 feeds per second'),
    cdn: cdn({
      summary: 'Keeps copies of photos in hundreds of places, close to people. It fetches what it does not have yet.',
      describe: () => 'Photos',
      defaults: {},
      fields: [],
      spot: { x: 220, y: 300 },
    }),
    app: serverGroup(SERVERS, {
      defaults: { count: 8, holds: 'copies' },
      fields: [
        choice('holds', 'A feed keeps of each post', { copies: 'Everything: the text, and the name and photo of the author', numbers: 'Only its number, and the rest is looked up' }),
      ],
      spot: { x: 220, y: 120 },
    }),
    cache: cache({
      summary: 'Several machines that remember recent posts, so the database is not asked for the same ones again.',
      price: () => 2.8,
      priceNote: '$2.80',
      describe: () => 'Recent posts',
      spot: { x: 640, y: 0 },
    }),
    database: records({
      summary: 'Holds accounts, posts, comments, and who follows whom.',
      chooserTitle: 'Choose a database for posts and who follows whom',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 430, y: 0 },
    }),
    storage: fileStorage({ summary: 'Holds the photos.', describe: () => 'Photos', spot: { x: 430, y: 380 } }),
    feeds: feedStore({ spot: { x: 830, y: 100 } }),
    queue: queue({ summary: 'Holds new posts until a feed builder is free.', describe: ({ order }) => (order === 'fair' ? 'Authors take turns' : 'Oldest post first'), turns: 'A little of each author’s work in turn', spot: { x: 430, y: 240 } }),
    builders: feedBuilders(BUILDERS, {
      defaults: { stars: 'push' },
      fields: [
        choice('stars', 'Posts of people with over 100,000 followers', {
          push: 'Write them into the feed of every follower',
          pull: 'Leave them out, and add them when somebody opens a feed',
        }),
      ],
      spot: { x: 640, y: 260 },
    }),
    monitoring: monitoring(['speed', 'errors', 'starDelay'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('people', 'cdn', 'the requests for photos'),
    way('people', 'app', 'feeds and new posts'),
    way('cdn', 'storage', 'photos that it does not have yet'),
    way('app', 'cache', 'recent posts'),
    way('app', 'database', 'posts, comments and who follows whom'),
    way('app', 'storage', 'the photos'),
    way('app', 'feeds', 'the finished feeds', 'taken'),
    way('app', 'queue', 'new posts'),
    way('queue', 'builders', 'new posts'),
    way('builders', 'feeds', 'a new post for each follower'),
  ],
  connected(design, { from, to }) {
    if (from === 'people' && to === 'cdn' && has(design, 'storage')) return addLinks(design, [['cdn', 'storage']]);
    return design;
  },
  holdsData: (design, id) => ['database', 'storage'].includes(id) && connected(design, 'app', id),
  check: (design) =>
    checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for posts and who follows whom' },
      { link: ['app', 'storage'], text: 'Your servers need file storage for the photos' },
      { link: ['app', 'feeds'], text: 'Your servers need a feed store, so feeds are ready when people come' },
      { link: ['app', 'queue'], text: 'New posts have no way to the feeds' },
      { link: ['queue', 'builders'], text: 'Nobody takes new posts from the queue' },
      { link: ['builders', 'feeds'], text: 'Your feed builders cannot reach the feeds' },
    ]),
};

export const get = reader(kit);
export const usesCdn = (design: Design) => connected(design, 'people', 'cdn') && connected(design, 'cdn', 'storage');
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const pulls = (design: Design) => get(design, 'builders', 'stars') === 'pull';
export const isFair = (design: Design) => get(design, 'queue', 'order') === 'fair';
/** Feeds that all builders together write into each second. */
export const capacity = (design: Design) => get<number>(design, 'builders', 'count') * PER_BUILDER;
/** Seconds for one post of the star, while the builders also do their normal work. */
export const starSeconds = (design: Design) => (pulls(design) ? 2 : STAR_FOLLOWERS / Math.max(1, capacity(design) - NORMAL_WRITES));
