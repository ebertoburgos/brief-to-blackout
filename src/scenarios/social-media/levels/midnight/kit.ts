import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { loadShedder } from '../../../../components/load-shedder';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { cdn } from '../../../../components/regions';
import { releaseGate } from '../../../../components/safety';
import { readyServers, scalingGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { addLinks, allPass, checkWiring, putInFront } from '../../../../engine/building';
import type { ComponentType, Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { errorSignal, speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { feedBuilders, feedStore, MANY, PER_BUILDER, reader, records } from '../../network';

export interface MidnightMetrics extends Metrics {
  /** Seconds until a wish is in the feeds of all friends. */
  wishDelay: number;
  servers: number;
  serverLoad: number;
  builderLoad: number;
  databaseLoad: number;
}

/** Requests per second when the year ends. */
export const RUSH = 50_000;
export const limits = { speedMs: 500, errorRate: 0.01, wishDelay: 60 };
export const SERVERS = [4, 6, 8, 10];
export const PEAKS = [12, 16, 20, 24, 28];
export const BUILDERS = [4, 8, 12, 16, 24, 32];
const SECOND_REGION = 6;
const LONGEST = 1200;
export const waiting = (seconds: number) => (seconds >= LONGEST ? 'over 20 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<MidnightMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  errors: errorSignal(MANY, limits.errorRate),
  wishDelay: {
    name: 'Time until friends have a wish',
    short: 'Wishes',
    on: 'feeds',
    value: (m) => Math.min(m.wishDelay, 3 * limits.wishDelay),
    text: (m) => waiting(m.wishDelay),
    limit: () => limits.wishDelay,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  builderLoad: load('Load of the feed builders', 'Load', 'builders', (m) => m.builderLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  traffic: { name: 'Requests per second', short: 'Requests', on: MANY, value: (m) => m.requests, text: (m) => Math.round(m.requests).toLocaleString('en') },
};

const servers = scalingGroup(SERVERS, PEAKS, 'midnight', {
  defaults: { count: 6, places: 'one' },
  fields: [
    choice('places', 'Your servers and data are in', { one: 'One region', two: `Two regions that can replace each other, $${SECOND_REGION.toFixed(2)} more per hour` }, 10),
  ],
  spot: { x: 420, y: 120 },
});
const app: ComponentType = {
  ...servers,
  price: (settings) => servers.price(settings) + (settings.places === 'two' ? SECOND_REGION : 0),
};

export const kit: Kit = {
  components: {
    people: users('People', 'Five million of them will look at their phone when the year ends.', '8,000 requests per second now'),
    shedder: loadShedder({ first: 'feeds', extras: 'Suggestions, counters and profiles, and never feeds or wishes' }),
    cdn: cdn({
      summary: 'Keeps copies of photos in hundreds of places, close to people. It fetches what it does not have yet.',
      describe: () => 'Photos',
      defaults: {},
      fields: [],
      spot: { x: 200, y: 300 },
    }),
    app,
    database: records({
      summary: 'Holds accounts, posts, and who follows whom.',
      chooserTitle: 'Choose a database for posts and who follows whom',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 640, y: 0 },
    }),
    feeds: feedStore({ spot: { x: 850, y: 100 } }),
    queue: queue({ summary: 'Holds new posts until a feed builder is free.', describe: () => 'New posts', turns: 'One post per person in turn', spot: { x: 640, y: 250 } }),
    builders: feedBuilders(BUILDERS, { spot: { x: 850, y: 250 } }),
    storage: fileStorage({ summary: 'Holds the photos.', describe: () => 'Photos', spot: { x: 420, y: 380 } }),
    releases: releaseGate('On New Year’s Eve', { spot: { x: 640, y: 380 } }),
    monitoring: monitoring(['speed', 'errors', 'wishDelay'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('people', 'cdn', 'the requests for photos'),
    way('people', 'shedder', 'feeds and wishes'),
    way('people', 'app', 'feeds and wishes'),
    way('shedder', 'app', 'the requests it lets through'),
    way('cdn', 'storage', 'photos that it does not have yet'),
    way('app', 'database', 'posts and who follows whom'),
    way('app', 'storage', 'the photos'),
    way('app', 'feeds', 'the finished feeds', 'taken'),
    way('app', 'queue', 'new wishes'),
    way('queue', 'builders', 'new wishes'),
    way('builders', 'feeds', 'a new wish for each friend'),
  ],
  connected(design, { from, to }) {
    if (from === 'people' && to === 'shedder') return putInFront(design, 'people', 'shedder', ['cdn']);
    if (from === 'people' && to === 'cdn' && has(design, 'storage')) return addLinks(design, [['cdn', 'storage']]);
    return design;
  },
  holdsData: (design, id) => ['database', 'storage'].includes(id) && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: connected(design, 'shedder', 'app') ? ['people', 'shedder'] : ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for posts and who follows whom' },
      { link: ['app', 'storage'], text: 'Your servers need file storage for the photos' },
      { link: ['app', 'feeds'], text: 'Your servers need a feed store, so feeds are ready when people come' },
      { link: ['app', 'queue'], text: 'New wishes have no way to the feeds' },
      { link: ['queue', 'builders'], text: 'Nobody takes new wishes from the queue' },
      { link: ['builders', 'feeds'], text: 'Your feed builders cannot reach the feeds' },
    ]);
    if (!check.blocking && connected(design, 'people', 'shedder') && !sheds(design)) return { blocking: false, text: 'Some requests go around your load shedder' };
    return check;
  },
};

export const get = reader(kit);
export const usesCdn = (design: Design) => connected(design, 'people', 'cdn') && connected(design, 'cdn', 'storage');
export const sheds = (design: Design) => allPass(design, 'people', 'shedder', 'app');
export const shedsExtras = (design: Design) => sheds(design) && get(design, 'shedder', 'order') === 'feeds';
/** Nothing changes tonight, unless somebody decides that it must. */
export const isFrozen = (design: Design) => has(design, 'releases') && get(design, 'releases', 'tonight') === 'closed';
export const servesFrom = (design: Design) => get<'one' | 'two'>(design, 'app', 'places');
export const midnightServers = (design: Design) => readyServers(settingsOf(kit, design, 'app'));
/** Feeds that all builders together write into each second. */
export const capacity = (design: Design) => get<number>(design, 'builders', 'count') * PER_BUILDER;
