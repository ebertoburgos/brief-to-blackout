import { batchJob, dataLake, scheduler } from '../../../../components/batch';
import { database, type DatabaseType } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { users } from '../../../../components/users';
import type { Kit } from '../../../../engine/component';
import { connected, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, speedSignal } from '../../site';

export interface ReportMetrics extends Metrics {
  /** How much of the job is done, from 0 to 1. */
  progress: number;
  /** The second of the run at which the report will be ready, at the current speed. */
  finish: number;
  /** The share by which the payouts are wrong. */
  off: number;
  /** The load of the machine with the most work, compared to an equal share. */
  busiest: number;
  warehouseLoad: number;
  databaseLoad: number;
}

/** The run stands for the night: one second is two minutes, from 23:00 to 07:00. */
export const HOUR = 30;
const START_HOUR = 23;
export const timeOfNight = (second: number) => {
  const minutes = Math.floor((START_HOUR * 60 + (second / HOUR) * 60) % (24 * 60));
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
/** 06:00, when the money has to go out. */
export const DEADLINE = 7 * HOUR;
export const NEVER = 9999;
export const finishText = (second: number) => (second >= NEVER ? 'never' : second > 24 * HOUR ? 'tomorrow night' : timeOfNight(second));

export const GB = { rows: 200, columns: 20 };
/** What one machine gets through in an hour, with everything a job has to do. */
export const GB_PER_HOUR = 1;
export const DAYS_KEPT = 30;
export const limits = { speedMs: 2000, off: 0.001 };
export const MACHINES = [2, 5, 10, 20, 40];

const signals: Record<string, Signal<ReportMetrics>> = {
  finish: {
    name: 'Report will be ready at',
    short: 'Ready',
    on: 'job',
    value: (m) => Math.min(m.finish, 1.5 * DEADLINE),
    text: (m) => finishText(m.finish),
    limit: () => DEADLINE,
  },
  progress: { name: 'Job done', short: 'Done', on: 'job', value: (m) => m.progress, text: (m) => `${Math.round(m.progress * 100)}%` },
  busiest: {
    name: 'Busiest machine, compared to the others',
    short: 'Busiest',
    on: 'job',
    value: (m) => m.busiest,
    text: (m) => `${m.busiest.toFixed(1)}× the work`,
    limit: () => 2,
  },
  off: {
    name: 'Payouts that differ from the events',
    short: 'Off by',
    on: 'viewers',
    value: (m) => m.off,
    text: (m) => `${(m.off * 100).toFixed(1)}%`,
    limit: () => limits.off,
  },
  speed: { ...speedSignal<ReportMetrics>(limits.speedMs), name: 'Time to open the report', short: 'Opens in' },
  warehouseLoad: load('Load of the report database', 'Load', 'warehouse', (m) => m.warehouseLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

const types: DatabaseType[] = ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'];
const withoutSpace = (type: ReturnType<typeof database>) => ({ ...type, fields: type.fields.filter((field) => field.key !== 'space') });

export const kit: Kit = {
  components: {
    stream: {
      ...users('Event stream', 'Everything that viewers did yesterday. It is still coming in from the level before.', '2 billion events a day'),
      icon: 'stream',
      rank: 1,
      spot: { x: 0, y: 100 },
    },
    viewers: users('Finance team', 'They open the report at 06:00 and pay the creators.', 'Pays at 06:00', { spot: { x: 420, y: 380 }, rank: 38 }),
    lake: dataLake(),
    scheduler: scheduler(),
    job: batchJob({
      counts: MACHINES,
      summary: 'Many machines that add up all events of a day together, as Spark does.',
      keys: { creator: 'By creator', spread: 'By creator, and split the largest ones' },
      facts: () => [{ name: 'One machine', value: `Gets through ${GB_PER_HOUR} GB per hour` }],
    }),
    warehouse: withoutSpace(
      database({
        name: 'Report database',
        summary: 'Holds what every video earned, for every day and every country.',
        chooserTitle: 'Choose a database for the reports',
        types,
        icon: 'columns',
        rank: 45,
        spot: { x: 640, y: 160 },
      }),
    ),
    database: withoutSpace(
      database({
        summary: 'Holds accounts and orders, and is busy with viewers all night.',
        chooserTitle: 'Choose a database for accounts and orders',
        types,
        rank: 45,
        spot: { x: 640, y: 300 },
      }),
    ),
    monitoring: monitoring(['finish', 'speed', 'progress'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('stream', 'lake', 'the events of a whole day'),
    way('lake', 'job', 'the events to add up', 'needed'),
    way('scheduler', 'job', 'the signal to start', 'needed'),
    way('job', 'warehouse', 'the finished report'),
    way('job', 'database', 'the finished report', 'optional'),
    way('viewers', 'warehouse', 'the questions of the finance team', 'optional'),
    way('viewers', 'database', 'the questions of the finance team', 'optional'),
  ],
  connected(design, { from, to }) {
    // Whoever reads the reports needs them where the job writes them.
    const place = from === 'job' ? to : undefined;
    return place && !connected(design, 'viewers', place) && design.connections.every((link) => link.from !== 'viewers')
      ? { ...design, connections: [...design.connections, { from: 'viewers', to: place }] }
      : design;
  },
  holdsData: (design, id) => ['warehouse', 'database'].includes(id) && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(kit, design, [{ link: ['database'], text: 'Your accounts and orders need a database' }], ['database', 'scheduler']);
    if (check.blocking) return check;
    const place = reportIn(design);
    if (!place) return { blocking: false, text: 'For now, nobody makes the report' };
    return connected(design, 'viewers', place) ? check : { blocking: false, text: 'The finance team cannot open the report where the job writes it' };
  },
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
/** Where the job writes the report, or undefined if there is no complete way from the events to a database. */
export const reportIn = (design: Design): 'warehouse' | 'database' | undefined =>
  connected(design, 'stream', 'lake') && connected(design, 'lake', 'job')
    ? (['warehouse', 'database'] as const).find((id) => connected(design, 'job', id))
    : undefined;
export const isScheduled = (design: Design) => connected(design, 'scheduler', 'job');
/** Everything the job has to read for one day. */
export const gigabytes = (design: Design) =>
  GB[get<'rows' | 'columns'>(design, 'lake', 'format')] * (get(design, 'lake', 'folders') === 'day' ? 1 : DAYS_KEPT);
