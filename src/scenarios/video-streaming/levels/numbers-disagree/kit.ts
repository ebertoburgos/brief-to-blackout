import { choice } from '../../../../components/choice';
import { batchJob, dataLake, scheduler } from '../../../../components/batch';
import { database } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { qualityChecks, schemaRegistry } from '../../../../components/trust';
import { users } from '../../../../components/users';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import type { Metrics, Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring } from '../../site';

export interface TruthMetrics extends Metrics {
  /** The share by which the payouts are wrong. */
  off: number;
  /** The share by which the live counts and the report differ. */
  gap: number;
  /** Hours that tonight’s job takes. */
  hours: number;
  /** Results wait for somebody to look at them. */
  held: boolean;
}

/** One second of the run is one hour, so a run is ten days. */
export const dayAndHour = (second: number) => `Day ${Math.floor(second / 24) + 1}, ${String(Math.floor(second % 24)).padStart(2, '0')}:00`;
export const limits = { off: 0.001, gap: 0.01, hours: 5 };
export const MACHINES = [5, 10, 20, 40];
export const COUNTERS = [10, 15];
/** What creators earn on a day, in dollars. */
export const PAID_PER_DAY = 4_000_000;

const share = (value: number) => `${(value * 100).toFixed(value < 0.01 ? 2 : 1)}%`;
const signals: Record<string, Signal<TruthMetrics>> = {
  off: { name: 'Payouts that differ from a hand count', short: 'Off by', on: 'warehouse', value: (m) => m.off, text: (m) => share(m.off), limit: () => limits.off },
  gap: { name: 'Live counts and report differ by', short: 'Differs', on: 'live', value: (m) => m.gap, text: (m) => share(m.gap), limit: () => limits.gap },
  hours: {
    name: 'Time the job takes',
    short: 'Takes',
    on: 'job',
    value: (m) => Math.min(m.hours, 3 * limits.hours),
    text: (m) => (m.held ? 'Held back' : `${m.hours.toFixed(1)} hours`),
    limit: () => limits.hours,
  },
};

const REPEATS = {
  count: 'Count every event',
  similar: 'Drop events that look the same',
  number: 'Drop events with a number that was seen before',
};
const lake = dataLake();
const warehouse = database({
  name: 'Report database',
  summary: 'Holds what every video earned. The payment is made from it.',
  chooserTitle: 'Choose a database for the reports',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
  icon: 'columns',
  rank: 45,
  spot: { x: 640, y: 160 },
});

export const kit: Kit = {
  components: {
    stream: { ...users('Event stream', 'Everything that viewers do. Every event has its own number.', '2 billion events a day'), icon: 'stream', rank: 1, spot: { x: 0, y: 100 } },
    viewers: users('Creators', 'They compare the live counts with what you pay them.', '40,000 paid each day', { rank: 50, sends: false, spot: { x: 640, y: 380 } }),
    live: {
      ...users('Live counts', 'The counting from two levels ago. It follows the stream, and is always there.', '', { rank: undefined, sends: false, spot: { x: 200, y: 380 } }),
      icon: 'chart',
      alone: 'It follows the event stream by itself.',
      describe: ({ late }) => (late === 'moment' ? 'By when it happened' : 'By when it arrived'),
      defaults: { repeats: 'count', late: 'arrival' },
      fields: [
        choice('repeats', 'Events that come twice', REPEATS),
        choice('late', 'A play belongs to the day', { arrival: 'When it arrived', moment: 'When it happened' }),
      ],
    },
    registry: schemaRegistry(),
    lake: {
      ...lake,
      price: ({ raw }) => 0.6 + (raw === 'keep' ? 0.4 : 0),
      defaults: { ...lake.defaults, format: 'columns', folders: 'day', raw: 'clean' },
      fields: [...lake.fields, choice('raw', 'When you correct events', { clean: 'Change them in place', keep: 'Keep the originals as well, $0.40 more per hour' })],
    },
    scheduler: scheduler({ defaults: { start: 'complete' } }),
    job: batchJob({
      counts: MACHINES,
      summary: 'Many machines that add up all events of a day together, as Spark does.',
      keys: { creator: 'By creator', spread: 'By creator, and split the largest ones' },
      defaults: { key: 'spread', write: 'replace', repeats: 'count' },
      fields: [choice('repeats', 'Events that come twice', REPEATS)],
    }),
    quality: qualityChecks(),
    warehouse: { ...warehouse, fields: warehouse.fields.filter((field) => field.key !== 'space') },
    monitoring: monitoring(['off', 'gap', 'hours'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('stream', 'lake', 'the events of a whole day'),
    way('lake', 'job', 'the events to add up', 'needed'),
    way('scheduler', 'job', 'the signal to start', 'needed'),
    way('job', 'quality', 'results to check'),
    way('job', 'warehouse', 'the finished report'),
    way('quality', 'warehouse', 'results that passed the checks'),
  ],
  connected(design, { from, to }) {
    const passes = connected(design, 'job', 'quality') && connected(design, 'quality', 'warehouse');
    return passes && (from === 'quality' || to === 'quality')
      ? { ...design, connections: design.connections.filter((link) => !(link.from === 'job' && link.to === 'warehouse')) }
      : design;
  },
  holdsData: (design, id) => id === 'warehouse' && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(
      kit,
      design,
      [
        { link: ['stream', 'lake'], text: 'The events have to be kept somewhere' },
        { link: ['lake', 'job'], text: 'Nobody reads the events in your data lake' },
        { link: ['warehouse'], text: 'The results need a report database' },
        ...(connected(design, 'job', 'warehouse') ? [] : [{ link: ['quality', 'warehouse'] as [string, string], text: 'The results of the job do not reach your report database' }]),
      ],
      ['scheduler'],
    );
    return !check.blocking && has(design, 'quality') && connected(design, 'job', 'warehouse')
      ? { blocking: false, text: 'Results can go around your data quality checks' }
      : check;
  },
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
/** Checks only help if every result passes through them. */
export const usesChecks = (design: Design) =>
  connected(design, 'job', 'quality') && connected(design, 'quality', 'warehouse') && !connected(design, 'job', 'warehouse');
export const comparesTotals = (design: Design) => usesChecks(design) && get(design, 'quality', 'test') === 'compare';
export const holdsBack = (design: Design) => usesChecks(design) && get(design, 'quality', 'then') === 'hold';
export const refuses = (design: Design) => has(design, 'registry') && get(design, 'registry', 'mode') === 'refuse';
export const jobHours = (design: Design) => {
  const gigabytes = (get(design, 'lake', 'format') === 'columns' ? 20 : 200) * (get(design, 'lake', 'folders') === 'day' ? 1 : 30);
  // Finding repeats means that machines compare every event with the others, which costs time.
  const extra = get(design, 'job', 'repeats') === 'count' ? 1 : 1.5;
  return (gigabytes * extra) / get<number>(design, 'job', 'count');
};
