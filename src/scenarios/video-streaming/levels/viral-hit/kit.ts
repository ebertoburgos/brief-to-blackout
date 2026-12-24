import { choice } from '../../../../components/choice';
import { cache } from '../../../../components/cache';
import { database } from '../../../../components/database';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { cdn } from '../../../../components/regions';
import { topic } from '../../../../components/topic';
import { users } from '../../../../components/users';
import { workers } from '../../../../components/workers';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { addLinks, checkWiring, errorSignal, serverGroup, speedSignal } from '../../site';

export interface ViralMetrics extends Metrics {
  serverLoad: number;
  /** The busiest cache machine. */
  cacheLoad: number;
  databaseLoad: number;
  historyLoad: number;
  /** Seconds from publishing until the last follower knows. */
  notifySeconds: number;
}

export const PEAK_REQUESTS = 20000;
export const FOLLOWERS = 2_000_000;
export const limits = { speedMs: 300, errorRate: 0.01, notifySeconds: 120 };
export const SERVERS = [4, 6, 8, 10, 12, 14];
export const NOTIFIERS = [4, 8, 12, 14, 16, 20];
export const NOTIFIER_PRICE = 0.3;
/** Followers that one worker can notify each second. */
export const PER_NOTIFIER = 1500;
const LONGEST = 1200;
export const minutes = (seconds: number) => (seconds >= LONGEST ? 'over 20 min' : seconds < 100 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<ViralMetrics>> = {
  speed: speedSignal(limits.speedMs),
  errors: errorSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  cacheLoad: load('Busiest cache machine', 'Busiest', 'cache', (m) => m.cacheLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  historyLoad: load('Load of the watch history', 'Load', 'history', (m) => m.historyLoad),
  notify: {
    name: 'Time to notify all followers',
    short: 'All in',
    on: 'notifier',
    value: (m) => Math.min(m.notifySeconds, 3 * limits.notifySeconds),
    text: (m) => minutes(m.notifySeconds),
    limit: () => limits.notifySeconds,
  },
};

const mainDatabase = database({
  summary: 'Holds accounts, the list of videos and who follows whom.',
  chooserTitle: 'Choose a database for accounts and the list of videos',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
  spot: { x: 620, y: 110 },
});
const historyDatabase = database({
  name: 'Watch-history database',
  summary: 'Holds what every viewer watched, and where they stopped. Without it, that goes to the main database.',
  chooserTitle: 'Choose a database for the watch history',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
  icon: 'history',
  spot: { x: 620, y: 200 },
});
const SHARD_NOTE = { 1: '1 machine', 2: '2 machines, each with half the data', 4: '4 machines, each with a quarter of the data' };

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'The people watching. Most of them want the same video.', '200,000 at once'),
    cdn: cdn(),
    app: serverGroup(SERVERS, {
      defaults: { memory: 'none' },
      fields: [choice('memory', 'Remember popular answers in each server', { none: 'No', second: 'For one second' })],
    }),
    cache: cache({
      summary: 'Four machines that remember recent answers. Each answer is kept on one of them.',
      price: () => 2.8,
      priceNote: '$2.80',
      describe: ({ popular }) => (popular === 'all' ? 'Popular answers on all 4' : '4 machines'),
      defaults: { popular: 'one', expired: 'everyone' },
      fields: [
        choice('popular', 'Keep a popular answer on', { one: 'One machine', all: 'All four machines' }),
        choice('expired', 'When an answer expires', { everyone: 'Every request asks the database', one: 'One request asks, the others get the old answer' }),
      ],
      spot: { x: 620, y: 20 },
    }),
    database: {
      ...mainDatabase,
      defaults: { ...mainDatabase.defaults, shards: 1 },
      price: (settings) => mainDatabase.price(settings) * (settings.shards as number),
      describe: (settings, design, id) =>
        `${mainDatabase.describe(settings, design, id)}${(settings.shards as number) > 1 ? ` × ${settings.shards}` : ''}`,
      fields: [
        ...mainDatabase.fields.filter((field) => field.key !== 'space'),
        {
          type: 'select',
          key: 'shards',
          label: 'Divide the data over',
          changing: 'Dividing the data',
          seconds: 40,
          choices: () => Object.entries(SHARD_NOTE).map(([value, name]) => ({ value: Number(value), name })),
        },
      ],
    },
    history: { ...historyDatabase, fields: historyDatabase.fields.filter((field) => field.key !== 'space') },
    storage: fileStorage({ summary: 'Holds the videos.', describe: () => 'Videos', spot: { x: 410, y: 340 } }),
    topic: topic({ describe: () => 'New videos' }),
    notifier: workers({
      name: 'Notification workers',
      summary: 'Send a message to every follower of a creator who published something.',
      counts: NOTIFIERS,
      defaults: { count: NOTIFIERS[0], repeats: 'send' },
      facts: ({ count }) => [{ name: 'Notify', value: `${((count as number) * PER_NOTIFIER).toLocaleString('en')} followers per second` }],
      fields: [
        ...workers({ counts: NOTIFIERS }).fields,
        choice('repeats', 'When a message comes twice', { send: 'Notify the follower again', skip: 'Skip who has been notified already' }),
      ],
      spot: { x: 830, y: 380 },
    }),
    monitoring: monitoring(['speed', 'errors', 'notify'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('viewers', 'cdn', 'the requests for videos'),
    way('viewers', 'app', 'the requests for pages'),
    way('cdn', 'storage', 'videos that it does not have yet'),
    way('app', 'cache', 'recent answers', 'optional'),
    way('app', 'database', 'accounts and the list of videos'),
    way('app', 'history', 'the watch history'),
    way('app', 'storage', 'new videos'),
    way('app', 'topic', 'the news of a new video'),
    way('app', 'notifier', 'a message for each follower'),
    way('topic', 'notifier', 'the news of a new video'),
  ],
  connected(design, { from, to }) {
    if (from === 'viewers' && to === 'cdn' && has(design, 'storage')) return addLinks(design, [['cdn', 'storage']]);
    return design;
  },
  holdsData: (design, id) => ['database', 'history', 'storage'].includes(id) && design.connections.some((link) => link.to === id),
  check: (design) =>
    checkWiring(kit, design, [
      { link: ['viewers', 'app'], text: 'Viewers cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for accounts and the list of videos' },
      { link: ['app', 'storage'], text: 'Your servers need file storage for the videos' },
    ]),
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
export const usesCdn = (design: Design) => connected(design, 'viewers', 'cdn') && connected(design, 'cdn', 'storage');
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const usesHistory = (design: Design) => connected(design, 'app', 'history');
/** What sends the notifications: workers behind a topic, workers that the servers wait for, or the servers themselves. */
export const notifiedBy = (design: Design): 'topic' | 'workers' | 'servers' =>
  connected(design, 'app', 'topic') && connected(design, 'topic', 'notifier') ? 'topic' : connected(design, 'app', 'notifier') ? 'workers' : 'servers';
export const spreadsPopular = (design: Design) =>
  get(design, 'app', 'memory') === 'second' || (usesCache(design) && get(design, 'cache', 'popular') === 'all');
