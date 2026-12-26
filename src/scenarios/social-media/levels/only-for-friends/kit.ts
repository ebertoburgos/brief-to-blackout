import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { cdn } from '../../../../components/regions';
import { changeFeed, searchIndex } from '../../../../components/search-index';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { addLinks, checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { feedStore, MANY, reader, records } from '../../network';

export interface PrivateMetrics extends Metrics {
  /** Seconds until something that was deleted is gone everywhere. */
  goneSeconds: number;
  /** The share of private posts and photos that strangers can open. */
  leaks: number;
  serverLoad: number;
  databaseLoad: number;
}

export const FEEDS = 12_000;
export const SEARCHES = 300;
export const DAY = 86_400;
/** For how long an address made for one person works. */
export const SIGNED_SECONDS = 60;
export const limits = { speedMs: 300, goneSeconds: 60, blockSeconds: 10 };
export const SERVERS = [4, 6, 8, 10, 12];
export const lasting = (seconds: number) => (seconds >= DAY ? 'a day' : seconds >= 3600 ? `${Math.round(seconds / 3600)} hours` : seconds > 90 ? `${Math.round(seconds / 60)} min` : `${Math.round(seconds)} s`);

const signals: Record<string, Signal<PrivateMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  gone: {
    name: 'Time until a deleted post is gone',
    short: 'Gone in',
    on: 'app',
    value: (m) => Math.min(m.goneSeconds, 3 * limits.goneSeconds),
    text: (m) => lasting(m.goneSeconds),
    limit: () => limits.goneSeconds,
  },
  leaks: {
    name: 'Private things that strangers opened',
    short: 'Leaks',
    on: MANY,
    value: (m) => m.leaks,
    text: (m) => `${(m.leaks * 100).toFixed(1)}%`,
    limit: () => 0.001,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'Some of their posts are for everybody, and most are only for friends.', '12,000 feeds per second'),
    cdn: cdn({
      summary: 'Keeps copies of photos in hundreds of places, close to people. It fetches what it does not have yet.',
      describe: ({ address }) => (address === 'signed' ? 'Addresses for one person' : 'Addresses for everybody'),
      defaults: { address: 'open', remove: 'expire' },
      fields: [
        choice('address', 'The address of a private photo', { open: 'Works for everybody who has it', signed: 'Is made for one person, and works for a minute' }),
        choice('remove', 'When a photo is deleted', { expire: 'Copies stay until they are a day old', clear: 'Remove all copies at once' }),
      ],
      spot: { x: 220, y: 300 },
    }),
    app: serverGroup(SERVERS, {
      defaults: { count: 8, check: 'posting' },
      fields: [
        choice('check', 'Check who may see a post', { posting: 'Once, when it is added to the feeds of friends', reading: 'Each time somebody opens their feed' }),
      ],
      spot: { x: 220, y: 120 },
    }),
    cache: cache({
      summary: 'Remembers who is friends with whom. A change replaces the old answer at once.',
      price: () => 2.8,
      priceNote: '$2.80',
      describe: () => 'Who knows whom',
      spot: { x: 430, y: 0 },
    }),
    database: records({
      summary: 'Holds accounts, posts, friends, and who has blocked whom.',
      chooserTitle: 'Choose a database for posts, friends and blocked people',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      sends: true,
      spot: { x: 430, y: 130 },
    }),
    storage: fileStorage({ summary: 'Holds the photos.', describe: () => 'Photos', spot: { x: 430, y: 380 } }),
    changes: changeFeed({ spot: { x: 640, y: 130 } }),
    feeds: feedStore({ spot: { x: 850, y: 20 } }),
    search: searchIndex({
      summary: 'Finds posts by their words. It holds a copy, so something has to tell it what was changed or deleted.',
      describe: () => 'Posts, by their words',
      spot: { x: 850, y: 220 },
    }),
    monitoring: monitoring(['speed', 'gone'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('people', 'cdn', 'the requests for photos'),
    way('people', 'app', 'feeds, posts and searches'),
    way('cdn', 'storage', 'photos that it does not have yet'),
    way('app', 'cache', 'who is friends with whom'),
    way('app', 'database', 'posts, friends and blocked people'),
    way('app', 'storage', 'the photos'),
    way('app', 'feeds', 'the finished feeds', 'taken'),
    way('app', 'search', 'words to look for', 'taken'),
    way('database', 'changes', 'every change', 'taken'),
    way('changes', 'feeds', 'what was deleted or blocked'),
    way('changes', 'search', 'what was written or deleted'),
  ],
  connected(design, { from, to }) {
    if (from === 'people' && to === 'cdn' && has(design, 'storage')) return addLinks(design, [['cdn', 'storage']]);
    return design;
  },
  holdsData: (design, id) => ['database', 'storage'].includes(id) && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for posts and friends' },
      { link: ['app', 'storage'], text: 'Your servers need file storage for the photos' },
      { link: ['app', 'feeds'], text: 'Your servers need a feed store, so feeds are ready when people come' },
      { link: ['people', 'cdn'], text: 'People need a CDN for the photos' },
      { link: ['cdn', 'storage'], text: 'Your CDN cannot fetch photos from the file storage' },
    ]);
    if (check.blocking || !connected(design, 'database', 'changes')) return check;
    if (usesSearch(design) && !follows(design, 'search')) return { blocking: false, text: 'Your search index does not hear what was deleted' };
    if (!checksEachTime(design) && !follows(design, 'feeds')) return { blocking: false, text: 'Your feed store does not hear what was deleted or blocked' };
    return check;
  },
};

export const get = reader(kit);
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const usesSearch = (design: Design) => connected(design, 'app', 'search');
export const checksEachTime = (design: Design) => get(design, 'app', 'check') === 'reading';
export const follows = (design: Design, copy: 'feeds' | 'search') => connected(design, 'database', 'changes') && connected(design, 'changes', copy);
export const isSigned = (design: Design) => get(design, 'cdn', 'address') === 'signed';

/** Seconds until something deleted is gone from each place that has a copy. `lag` is how far the change feed is behind. */
export function goneFrom(design: Design, lag = 0): Record<'feeds' | 'search' | 'photos', number> {
  return {
    feeds: checksEachTime(design) ? 1 : follows(design, 'feeds') ? 3 + lag : DAY,
    search: !usesSearch(design) ? 1 : follows(design, 'search') ? 5 + lag : DAY / 2,
    photos: get(design, 'cdn', 'remove') === 'clear' ? 5 : isSigned(design) ? SIGNED_SECONDS : DAY,
  };
}
