import { batchJob, scheduler } from '../../../../components/batch';
import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { qualityChecks } from '../../../../components/trust';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { percent, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { reader, records } from '../../company';

export interface MatchMetrics extends Metrics {
  /** The share of the work that is done. */
  progress: number;
  /** The second at which the report is ready, at the current speed. */
  finish: number;
  /** The share of payments that nobody has to look at. */
  matched: number;
  /** Differences that nobody can explain. */
  open: number;
  busiest: number;
}

/** The run stands for a morning: one second is a minute, from 05:30 to 09:30. */
export const MINUTES = 60;
export const timeOfDay = (second: number) => {
  const minutes = 5 * 60 + 30 + Math.floor(second);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
/** 09:00. */
export const DEADLINE = 3.5 * MINUTES;
export const NEVER = 9999;
export const finishText = (second: number) => (second >= NEVER ? 'never' : second > 6 * MINUTES ? 'after 11:30' : timeOfDay(second));
export const PAYMENTS = 8_000_000;
export const MACHINES = [2, 5, 10, 15, 20];
export const limits = { matched: 0.999 };

const signals: Record<string, Signal<MatchMetrics>> = {
  finish: {
    name: 'The report is ready at',
    short: 'Ready at',
    on: 'finance',
    value: (m) => Math.min(m.finish, 1.5 * DEADLINE),
    text: (m) => finishText(m.finish),
    limit: () => DEADLINE,
  },
  progress: { name: 'Matching done', short: 'Done', on: 'job', value: (m) => m.progress, text: (m) => percent(m.progress) },
  unmatched: {
    name: 'Payments that a person has to look at',
    short: 'By hand',
    on: 'finance',
    value: (m) => 1 - m.matched,
    text: (m) => `${((1 - m.matched) * 100).toFixed(2)}%`,
    limit: () => 1 - limits.matched,
  },
  open: {
    name: 'Differences that nobody can explain',
    short: 'Unexplained',
    on: 'reports',
    value: (m) => m.open,
    text: (m) => Math.round(m.open).toLocaleString('en'),
    limit: () => 0.9,
  },
  busiest: { name: 'Busiest machine, compared to the others', short: 'Busiest', on: 'job', value: (m) => m.busiest, text: (m) => `${m.busiest.toFixed(1)}× the work`, limit: () => 2 },
};

const job = batchJob({
  counts: MACHINES,
  name: 'Matching job',
  summary: 'Many machines that look for a partner for each payment, in the books and in the file of the bank.',
  keys: { shop: 'By shop', payment: 'By payment number' },
  facts: () => [{ name: '10 machines', value: 'Need about 80 minutes' }],
  defaults: { match: 'single', open: 'error', compare: 'bank' },
  fields: [
    choice('match', 'Compare', { single: 'Each payment with one line of the bank', group: 'All payments of a day with one sum of the bank, and its costs separately' }),
    choice('open', 'A payment without a partner', { error: 'Is a mistake', later: 'Goes on a list of money that is still on its way' }),
    choice('compare', 'Look for a partner for', { bank: 'Every line of the bank', both: 'Every line of the bank, and every line of our books' }),
  ],
  spot: { x: 430, y: 80 },
});
const reports = records({
  name: 'Report database',
  summary: 'Holds the result: what matches, what does not, and why.',
  chooserTitle: 'Choose a database for the reports',
  types: ['relational', 'keyValue', 'timeSeries', 'columnar'],
  icon: 'columns',
  rank: 50,
  sends: true,
  spot: { x: 640, y: 80 },
});

export const kit: Kit = {
  components: {
    books: {
      ...users('Our books', 'The ledger, with all payments of yesterday. It comes from the levels before.', '8 million payments', { spot: { x: 0, y: 40 }, rank: 10 }),
      icon: 'ledger',
    },
    bank: {
      ...users('The bank', 'Sends a file every morning, usually before 05:50. It decides alone what is in it.', 'One file a day', { spot: { x: 0, y: 220 } }),
      icon: 'partner',
    },
    finance: {
      ...users('Finance team', 'Has to know at 09:00 if all the money is there.', '20 people', { spot: { x: 860, y: 80 }, rank: 60 }),
      sends: false,
      icon: 'viewers',
    },
    storage: fileStorage({
      summary: 'Holds the files of the bank, as they arrived.',
      describe: ({ again }) => (again === 'replace' ? 'One file per day' : 'All files'),
      rank: 20,
      sends: true,
      defaults: { again: 'add' },
      fields: [choice('again', 'When another file arrives', { add: 'Add it to the others', replace: 'If it is for the same day, it replaces the one before' })],
      spot: { x: 210, y: 220 },
    }),
    scheduler: scheduler({
      describe: ({ start }) => (start === 'complete' ? 'When the file is there' : 'At 06:00'),
      fields: [choice('start', 'Start the job', { clock: 'Every morning at 06:00', complete: 'As soon as the file of the bank is complete' })],
      spot: { x: 430, y: 250 },
    }),
    job: { ...job, fields: job.fields.filter(({ key }) => key !== 'memory' && key !== 'write') },
    quality: qualityChecks({
      describe: ({ test, then }) => `${test === 'compare' ? 'Totals' : 'Empty fields'}, ${then === 'hold' ? 'can stop' : 'warns'}`,
      summary: 'Look at the result before the finance team gets it.',
      fields: [
        choice('test', 'Test', { empty: 'Are there empty fields?', compare: 'Empty fields, and if the total of the bank is close to ours' }),
        choice('then', 'If a test fails', { warn: 'Send a warning, and go on', hold: 'Hold the result back until somebody has looked' }),
      ],
      spot: { x: 640, y: 250 },
    }),
    // Its size plays no part here, because it only gets the result.
    reports: { ...reports, fields: reports.fields.filter(({ key }) => key === 'type') },
    monitoring: monitoring(['finish', 'progress', 'unmatched'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('bank', 'storage', 'one file each morning'),
    way('storage', 'job', 'the lines of the bank', 'needed'),
    way('books', 'job', 'the lines of our ledger', 'needed'),
    way('scheduler', 'job', 'the signal to start', 'needed'),
    way('job', 'quality', 'the result to check'),
    way('job', 'reports', 'the result'),
    way('quality', 'reports', 'the result that passed'),
    way('reports', 'finance', 'the report of the day'),
  ],
  holdsData: (design, id) => id === 'reports' && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(
      kit,
      design,
      [
        { link: ['storage', 'job'], text: 'Your job has no file of the bank to compare with' },
        { link: ['bank', 'storage'], text: 'The bank has no place to put its file' },
        { link: ['books', 'job'], text: 'Your job does not know what is in our own books' },
        { link: ['scheduler', 'job'], text: 'Nobody starts your matching job' },
        { link: ['reports', 'finance'], text: 'The finance team gets no report' },
      ],
      ['scheduler'],
    );
    if (check.blocking) return check;
    if (!delivers(design)) return { blocking: true, text: 'The result of your job does not reach the report database' };
    if (has(design, 'quality') && connected(design, 'job', 'reports')) return { blocking: false, text: 'Results can go around your data quality checks' };
    return check;
  },
};

export const get = reader(kit);
function delivers(design: Design) {
  return connected(design, 'job', 'reports') || (connected(design, 'job', 'quality') && connected(design, 'quality', 'reports'));
}
export const works = (design: Design) =>
  connected(design, 'bank', 'storage') && connected(design, 'storage', 'job') && connected(design, 'books', 'job') && connected(design, 'scheduler', 'job') && delivers(design) && connected(design, 'reports', 'finance');
/** Whether every result is compared with the total, before anybody sees it. */
export const checked = (design: Design) =>
  connected(design, 'job', 'quality') && connected(design, 'quality', 'reports') && !connected(design, 'job', 'reports') && get(design, 'quality', 'test') === 'compare';
export const holds = (design: Design) => checked(design) && get(design, 'quality', 'then') === 'hold';
