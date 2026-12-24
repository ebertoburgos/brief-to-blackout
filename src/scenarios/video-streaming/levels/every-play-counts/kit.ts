import { choice } from '../../../../components/choice';
import { database } from '../../../../components/database';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { eventStream, streamProcessor } from '../../../../components/stream';
import { users } from '../../../../components/users';
import type { Kit } from '../../../../engine/component';
import { connected, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, serverGroup, speedSignal } from '../../site';

export interface CountingMetrics extends Metrics {
  /** Seconds from watching until it is counted. */
  delay: number;
  /** How far the counts are from the truth, as a share. */
  off: number;
  serverLoad: number;
  processorLoad: number;
  databaseLoad: number;
  countsLoad: number;
}

export const EVENTS = 50000;
/** Phones send five events at a time. */
export const REQUESTS = EVENTS / 5;
export const PER_MACHINE = 5000;
export const limits = { speedMs: 500, delay: 10, off: 0.01 };
export const MACHINES = [2, 5, 10, 15, 20];
const LONGEST = 600;
export const lateness = (seconds: number) => (seconds >= LONGEST ? 'over 10 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<CountingMetrics>> = {
  delay: {
    name: 'Delay of the counts',
    short: 'Behind',
    on: 'processor',
    value: (m) => Math.min(m.delay, 3 * limits.delay),
    text: (m) => lateness(m.delay),
    limit: () => limits.delay,
  },
  off: {
    name: 'Difference with a sample',
    short: 'Off by',
    on: 'counts',
    value: (m) => m.off,
    text: (m) => `${(m.off * 100).toFixed(1)}%`,
    limit: () => limits.off,
  },
  speed: speedSignal(limits.speedMs),
  processorLoad: load('Busiest machine of the processor', 'Busiest', 'processor', (m) => m.processorLoad),
  countsLoad: load('Load of the counts database', 'Load', 'counts', (m) => m.countsLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
};

const types = ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'] as const;
const mainDatabase = database({
  summary: 'Holds accounts and orders. Without a better place, the counts go here as well.',
  chooserTitle: 'Choose a database for accounts and orders',
  types: [...types],
  spot: { x: 410, y: 60 },
});
const countsDatabase = database({
  name: 'Counts database',
  summary: 'Holds how often each video was played, for every minute.',
  chooserTitle: 'Choose a database for plays per minute',
  types: [...types],
  icon: 'chart',
  spot: { x: 830, y: 220 },
});
const withoutSpace = (type: typeof mainDatabase) => ({ ...type, fields: type.fields.filter((field) => field.key !== 'space') });

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'The people watching. Their phones tell you what they play, five events at a time.', '50,000 events/s'),
    app: serverGroup([4, 5, 6, 8], { summary: 'Large servers that receive the events from all phones.', defaults: { count: 5 }, spot: { x: 200, y: 120 } }),
    database: withoutSpace(mainDatabase),
    stream: eventStream({ keys: { video: 'The same video', viewer: 'The same viewer' } }),
    processor: streamProcessor({
      counts: MACHINES,
      summary: 'A group of machines that counts plays per minute. Each partition of a stream is read by one machine.',
      defaults: { late: 'arrival', position: 'apart' },
      facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} events per second with ease` }],
      fields: [
        choice('late', 'Events that arrive hours late', {
          arrival: 'Count when they arrive',
          ignore: 'Leave out',
          moment: 'Count when they happened',
        }),
        choice('position', 'Remember what has been counted', { apart: 'Every minute, separately', together: 'Together with the counts' }),
      ],
    }),
    counts: withoutSpace(countsDatabase),
    storage: fileStorage({
      summary: 'Cheap space for files. It can keep a copy of every event.',
      describe: (_, design) => (connected(design, 'stream', 'storage') ? 'Every event, for years' : 'Files'),
      spot: { x: 620, y: 400 },
    }),
    monitoring: monitoring(['delay', 'speed', 'processorLoad'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('viewers', 'app', 'all requests and events'),
    way('app', 'database', 'accounts and the list of videos'),
    way('app', 'stream', 'every event'),
    way('stream', 'processor', 'every event'),
    way('stream', 'storage', 'every event, to keep'),
    way('processor', 'counts', 'the counts'),
    way('processor', 'database', 'the counts', 'optional'),
  ],
  holdsData: (design, id) => ['database', 'counts'].includes(id) && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['viewers', 'app'], text: 'Events cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for accounts and orders' },
    ]);
    return check.blocking || countsIn(design) ? check : { blocking: false, text: 'For now, nobody counts the plays' };
  },
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
/** Where the processor writes, or undefined if events do not reach it or go nowhere from there. */
export const countsIn = (design: Design): 'counts' | 'database' | undefined =>
  connected(design, 'app', 'stream') && connected(design, 'stream', 'processor')
    ? (['counts', 'database'] as const).find((id) => connected(design, 'processor', id))
    : undefined;
export const keepsEvents = (design: Design) =>
  connected(design, 'app', 'stream') && (get(design, 'stream', 'keep') === 'week' || connected(design, 'stream', 'storage'));
/** The machines that have something to do. */
export const readers = (design: Design) => Math.min(get<number>(design, 'processor', 'count'), get<number>(design, 'stream', 'partitions'));
