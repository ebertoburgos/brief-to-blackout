import { database, type DatabaseSettings } from '../../components/database';
import { fileStorage } from '../../components/file-storage';
import { monitoring } from '../../components/monitoring';
import { server, type Size } from '../../components/server';
import { users } from '../../components/users';
import type { Check, Choice, Field, Kit, Settings } from '../../engine/component';
import { configure, connected, has, isComplete, settingsOf, type Design } from '../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../engine/signal';
import { way } from '../../engine/wiring';

export interface ServerSettings extends Settings {
  size: Size;
  videos: 'disk' | 'storage' | 'database';
  accounts: 'disk' | 'database';
}

export interface VideoMetrics extends Metrics {
  searchMs: number;
  serverLoad: number;
  networkLoad: number;
  memory: number;
  databaseLoad: number;
  spaceUsedGb: number;
  spaceGb: number;
}

export const limits = { speedMs: 300, errorRate: 0.01, searchMs: 1000 };

const signals = {
  speed: { name: 'Page speed', short: 'Pages', on: 'viewers', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  errors: {
    name: 'Errors',
    short: 'Errors',
    on: 'viewers',
    value: (m) => m.errorRate,
    text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
    limit: () => limits.errorRate,
  },
  traffic: { name: 'Requests', short: 'Requests', on: 'viewers', value: (m) => m.requests, text: (m) => `${Math.round(m.requests)}/s` },
  search: {
    name: 'Search speed',
    short: 'Searches',
    on: 'database',
    value: (m) => m.searchMs,
    text: (m) => milliseconds(m.searchMs),
    limit: () => limits.searchMs,
  },
  serverLoad: load('Server load', 'Load', 'app', (m: VideoMetrics) => m.serverLoad),
  memory: load('Server memory', 'Memory', 'app', (m) => m.memory),
  network: load('Server network', 'Network', 'app', (m) => m.networkLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  space: {
    name: 'Database space',
    short: 'Space',
    on: 'database',
    value: (m) => m.spaceUsedGb,
    text: (m) => `${m.spaceUsedGb.toFixed(1)} of ${m.spaceGb} GB`,
    limit: (m) => m.spaceGb,
    brokenAt: 0.95,
  },
} satisfies Record<string, Signal<VideoMetrics>>;

const places: Record<string, string> = { storage: 'In file storage', database: 'In the database' };

/** Where the server keeps something: on its own disk, or in a store it is connected to. */
const keepIn = (key: string, label: string, changing: string, stores: string[]): Field => ({
  type: 'select',
  key,
  label,
  changing,
  seconds: 10,
  movesData: true,
  ready: (live, store) => store === 'disk' || connected(live, 'app', String(store)),
  choices: (_, design, id): Choice[] => [
    { value: 'disk', name: 'On this server’s disk' },
    ...stores.filter((store) => connected(design, id, store)).map((store) => ({ value: store, name: places[store] })),
  ],
});

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'The people using your app. All requests start here.', '100 at once'),
    app: server({
      defaults: { videos: 'disk', accounts: 'disk' },
      fields: [
        keepIn('videos', 'Keep videos', 'Moving videos', ['storage', 'database']),
        keepIn('accounts', 'Keep accounts and history', 'Moving accounts', ['database']),
      ],
      staysClosed: true,
      locked: { name: '1 server', note: 'Running several copies unlocks in level 2' },
    }),
    storage: fileStorage({
      summary: 'Holds large files and sends them straight to viewers.',
      describe: (_, design) => (videoSettings(design).app.videos === 'storage' ? 'Videos' : 'Empty'),
    }),
    database: database({
      summary: 'Holds records, such as accounts and watch history.',
      chooserTitle: 'Choose a database for accounts and watch history',
      note: 'Accounts and history use about 4 GB today.',
    }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('viewers', 'app', 'the requests for pages and videos'),
    way('app', 'storage', 'the videos', 'optional'),
    way('app', 'database', 'accounts and watch history', 'optional'),
  ],
  // Connecting a store starts using it, so a line on the canvas always means something.
  connected(design, { from, to }) {
    if (from !== 'app') return design;
    return configure(design, 'app', to === 'storage' ? { videos: 'storage' } : { accounts: 'database' });
  },
  disconnected(design, { from, to }) {
    if (from !== 'app') return design;
    const { videos, accounts } = videoSettings(design).app;
    return configure(design, 'app', { videos: videos === to ? 'disk' : videos, accounts: accounts === to ? 'disk' : accounts });
  },
  holdsData(design, id) {
    const { videos, accounts } = videoSettings(design).app;
    return connected(design, 'app', id) && (videos === id || accounts === id);
  },
  check: checkWiring,
};

export const videoSettings = (design: Design) => ({
  app: settingsOf<ServerSettings>(kit, design, 'app'),
  database: settingsOf<DatabaseSettings>(kit, design, 'database'),
});

function checkWiring(design: Design): Check {
  if (!has(design, 'app')) return { blocking: true, text: 'Viewers need something to connect to' };
  if (!connected(design, 'viewers', 'app')) return { blocking: true, text: 'Viewers cannot reach your app server' };
  if (has(design, 'database') && !isComplete(kit, design, 'database')) return { blocking: true, text: 'Choose a type for your database' };
  for (const store of ['database', 'storage']) {
    if (has(design, store) && !connected(design, 'app', store))
      return { blocking: false, text: `Your ${store === 'storage' ? 'file storage' : 'database'} is not connected` };
  }
  return { blocking: false, text: 'Everything is connected' };
}
