import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { database } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { cdn } from '../../../../components/regions';
import { releasePipeline } from '../../../../components/safety';
import { serverSizes } from '../../../../components/server';
import { users } from '../../../../components/users';
import type { ComponentType, Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, errorSignal, putInFront, serverGroup, speedSignal } from '../../site';

export interface FinalMetrics extends Metrics {
  /** The share of viewers who can see the match. */
  playing: number;
  servers: number;
  serverLoad: number;
  databaseLoad: number;
}

export const JOINS = 50_000;
export const limits = { speedMs: 500, errorRate: 0.01, stopped: 0.005 };
export const SERVERS = [4, 6, 8, 10];
export const PEAKS = [12, 16, 20, 24, 28];
/** Servers that only run during the match cost less, because you pay for them by the minute. */
const EXTRA_PRICE = { none: 0, auto: 0.8, ahead: 1.2 };
type Scale = keyof typeof EXTRA_PRICE;

const signals: Record<string, Signal<FinalMetrics>> = {
  playing: {
    name: 'Viewers without the match',
    short: 'No match',
    on: 'viewers',
    value: (m) => 1 - m.playing,
    text: (m) => (m.playing > 0.999 ? '0%' : `${((1 - m.playing) * 100).toFixed(0)}%`),
    limit: () => limits.stopped,
  },
  speed: speedSignal(limits.speedMs),
  errors: errorSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  traffic: { name: 'Requests per second', short: 'Requests', on: 'viewers', value: (m) => m.requests, text: (m) => Math.round(m.requests).toLocaleString('en') },
};

const app = serverGroup(SERVERS);
const encoder: ComponentType = {
  name: 'Live encoder',
  summary: 'Takes the pictures from the stadium, and turns them into video for every kind of screen.',
  icon: 'processor',
  rank: 2,
  sends: true,
  spot: { x: 200, y: 360 },
  startSeconds: 10,
  price: ({ lines }) => (lines === 'two' ? 2 : 1),
  priceNote: 'from $1.00',
  describe: ({ lines }) => (lines === 'two' ? '2, on separate lines' : '1 line'),
  defaults: { lines: 'one' },
  fields: [choice('lines', 'Pictures arrive over', { one: 'One line', two: 'Two lines, by different routes, $1.00 more per hour' }, 8)],
};
const shedder: ComponentType = {
  name: 'Load shedder',
  summary: 'Stands in front of your servers. When they are nearly full, it refuses part of the requests, so the rest gets through.',
  icon: 'gateway',
  rank: 10,
  sends: true,
  spot: { x: 200, y: 120 },
  startSeconds: 5,
  price: () => 0.8,
  priceNote: '$0.80',
  describe: ({ order }) => (order === 'match' ? 'Extras go first' : 'Refuses at random'),
  defaults: { order: 'alike' },
  fields: [choice('order', 'What it refuses first', { alike: 'Any request, by chance', match: 'Comments, previews and suggestions, and never the match' })],
};
const mainDatabase = database({
  summary: 'Holds accounts, and checks who may watch.',
  chooserTitle: 'Choose a database for accounts',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
  spot: { x: 640, y: 160 },
});

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'Three million people. They all arrive in the last minute before the match.', '3 million at 20:00'),
    stadium: { ...users('Stadium', 'Sends the pictures of the match. There is no second take.', 'Live at 20:00', { rank: 1, spot: { x: 0, y: 360 } }), icon: 'video' },
    encoder,
    cdn: cdn({
      rank: 3,
      sends: false,
      spot: { x: 420, y: 360 },
      price: ({ regions }) => (regions === 'two' ? 5 : 3),
      priceNote: 'from $3.00',
      describe: ({ regions }) => (regions === 'two' ? 'Two companies' : 'One company'),
      defaults: { regions: 'one' },
      fields: [choice('regions', 'Video goes out through', { one: 'One company', two: 'Two companies, who can replace each other, $2.00 more per hour' }, 10)],
    }),
    shedder,
    app: {
      ...app,
      startSeconds: 20,
      price: (settings) => app.price(settings) + Math.max(0, (settings.peak as number) - (settings.count as number)) * EXTRA_PRICE[settings.scale as Scale],
      describe: ({ count, peak, scale }) => (scale === 'none' ? `${count} servers` : `${count} to ${peak} servers`),
      defaults: { count: 6, scale: 'none', peak: PEAKS[0], signIn: 'always' },
      fields: [
        { ...app.fields[0], seconds: 45 } as (typeof app.fields)[number],
        choice(
          'scale',
          'When it gets busy',
          { none: 'Nothing changes', auto: 'Add servers when the load is above 70%', ahead: 'Add servers an hour before the match' },
          10,
        ),
        {
          type: 'select',
          key: 'peak',
          label: 'Up to',
          changing: 'Starting servers',
          seconds: 15,
          shown: ({ scale }) => scale !== 'none',
          choices: ({ count, scale }) =>
            PEAKS.map((value) => ({
              value,
              name: `${value} servers, $${((value - (count as number)) * EXTRA_PRICE[scale as Scale]).toFixed(2)} more per hour`,
            })),
        },
        choice('signIn', 'Ask who somebody is', { always: 'With every request, so also during the match', remember: 'Once, and trust their ticket until the match is over' }),
      ],
      facts: () => [
        { name: 'One server', value: `${serverSizes.requestsPerSecond.L.toLocaleString('en')} requests per second` },
        { name: 'A new server', value: 'Needs about 45 seconds to start' },
      ],
      spot: { x: 420, y: 120 },
    },
    cache: cache({ summary: 'Remembers recent answers on several machines.', price: () => 2.8, priceNote: '$2.80', spot: { x: 640, y: 40 } }),
    database: { ...mainDatabase, fields: mainDatabase.fields.filter((field) => field.key !== 'space') },
    releases: releasePipeline({
      summary: 'Brings new code to your servers, and keeps the version before it. It can also refuse to do so for an evening.',
      price: () => 1,
      priceNote: '$1.00',
      describe: ({ tonight }) => (tonight === 'closed' ? 'Closed tonight' : 'Open tonight'),
      defaults: { tonight: 'open' },
      fields: [choice('tonight', 'During the match', { open: 'Developers can release', closed: 'Nobody can release anything' })],
      spot: { x: 640, y: 280 },
    }),
    monitoring: monitoring(['playing', 'speed', 'errors'], { spot: { x: 640, y: 380 } }),
  },
  signals,
  ways: [
    way('stadium', 'encoder', 'the pictures of the match'),
    way('encoder', 'cdn', 'the video, ready for every screen', 'needed'),
    way('viewers', 'cdn', 'the requests for the match', 'needed'),
    way('viewers', 'shedder', 'all requests for pages'),
    way('viewers', 'app', 'all requests for pages'),
    way('shedder', 'app', 'the requests it lets through'),
    way('app', 'cache', 'recent answers', 'optional'),
    way('app', 'database', 'accounts'),
  ],
  connected: (design, { from, to }) => (from === 'viewers' && to === 'shedder' ? putInFront(design, 'shedder', ['cdn']) : design),
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check: (design) =>
    checkWiring(kit, design, [
      { link: connected(design, 'shedder', 'app') ? ['viewers', 'shedder'] : ['viewers', 'app'], text: 'Viewers cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers cannot check who may watch' },
      { link: ['stadium', 'encoder'], text: 'Nobody takes the pictures from the stadium' },
      { link: ['encoder', 'cdn'], text: 'The match has no way to millions of screens' },
      { link: ['viewers', 'cdn'], text: 'Viewers cannot get the match' },
    ]),
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const sheds = (design: Design) => connected(design, 'viewers', 'shedder') && connected(design, 'shedder', 'app');
export const shedsExtras = (design: Design) => sheds(design) && get(design, 'shedder', 'order') === 'match';
/** Nothing changes during the match, unless somebody decides that it must. */
export const isFrozen = (design: Design) => has(design, 'releases') && get(design, 'releases', 'tonight') === 'closed';
/** The match does not need anything that a crowd can break. */
export const standsApart = (design: Design) => get(design, 'app', 'signIn') === 'remember';
export const matchServers = (design: Design) =>
  get(design, 'app', 'scale') === 'ahead' ? Math.max(get<number>(design, 'app', 'count'), get<number>(design, 'app', 'peak')) : get<number>(design, 'app', 'count');
