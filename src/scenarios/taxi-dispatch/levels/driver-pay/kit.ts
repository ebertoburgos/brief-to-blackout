import { batchJob, scheduler } from '../../../../components/batch';
import { choice } from '../../../../components/choice';
import { database, type DatabaseType } from '../../../../components/database';
import { partnerConnector } from '../../../../components/delivery';
import { monitoring } from '../../../../components/monitoring';
import { qualityChecks } from '../../../../components/trust';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, percent, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { reader, withoutSpace } from '../../city';

export interface PayMetrics extends Metrics {
  /** The share of the calculation that is done. */
  progress: number;
  paid: number;
  /** The second at which the last driver has the money, at the current speed. */
  finish: number;
  /** The share of drivers who get a wrong amount. */
  wrong: number;
  ledgerLoad: number;
  busiest: number;
}

/** The run stands for the night: one second is a minute and a half, from 00:00 to 06:00. */
export const HOUR = 40;
export const timeOfNight = (second: number) => {
  const minutes = Math.floor((second / HOUR) * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
/** 05:30, half an hour before the banks open. */
export const DEADLINE = 5.5 * HOUR;
export const NEVER = 9999;
export const finishText = (second: number) => (second >= NEVER ? 'never' : second > 6 * HOUR ? 'after 06:00' : timeOfNight(second));
export const RIDES = 1_500_000;
export const MACHINES = [2, 5, 10, 15, 20];
export const limits = { wrong: 0.0001 };
/** Types that can change several records together, or not at all. */
export const EXACT: (DatabaseType | null)[] = ['relational', 'document', null];

const signals: Record<string, Signal<PayMetrics>> = {
  finish: {
    name: 'Everybody is paid at',
    short: 'Paid at',
    on: 'partner',
    value: (m) => Math.min(m.finish, 1.5 * DEADLINE),
    text: (m) => finishText(m.finish),
    limit: () => DEADLINE,
  },
  progress: { name: 'Calculation done', short: 'Done', on: 'job', value: (m) => m.progress, text: (m) => percent(m.progress) },
  wrong: {
    name: 'Drivers with a wrong amount',
    short: 'Wrong',
    on: 'bank',
    value: (m) => m.wrong,
    text: (m) => `${(m.wrong * 100).toFixed(1)}%`,
    limit: () => limits.wrong,
  },
  busiest: { name: 'Busiest machine, compared to the others', short: 'Busiest', on: 'job', value: (m) => m.busiest, text: (m) => `${m.busiest.toFixed(1)}× the work`, limit: () => 2 },
  ledgerLoad: load('Load of the ledger', 'Load', 'ledger', (m) => m.ledgerLoad),
};

const checks = qualityChecks();

export const kit: Kit = {
  components: {
    rides: {
      ...users('Rides database', 'All rides of all cities, with what each rider paid. It comes from the levels before.', '1.5 million rides a day', { spot: { x: 0, y: 60 }, rank: 10 }),
      icon: 'database',
    },
    bank: {
      ...users('Payment company', 'Sends the money to the drivers. Now and then, a call to it gets no answer.', 'Pays 100,000 drivers', { spot: { x: 840, y: 280 }, rank: 60, sends: false }),
      icon: 'partner',
    },
    scheduler: scheduler({
      describe: ({ start }) => (start === 'complete' ? 'When every city is done' : 'At 00:30'),
      fields: [choice('start', 'Start the job', { clock: 'Every night at 00:30', complete: 'When the day is over in the last city' })],
      spot: { x: 210, y: 220 },
    }),
    job: batchJob({
      counts: MACHINES,
      summary: 'Many machines that add up the rides of each driver together, as Spark does.',
      keys: { company: 'By taxi company', driver: 'By driver' },
      facts: () => [{ name: '10 machines', value: 'Need about 2 hours' }],
      defaults: { cents: 'each' },
      fields: [choice('cents', 'Round to whole cents', { each: 'After each ride', total: 'Once, in the total of each driver' })],
      spot: { x: 210, y: 60 },
    }),
    quality: {
      ...checks,
      summary: 'Look at the amounts before anybody is paid.',
      describe: ({ test, then }) => `${test === 'compare' ? 'Compares totals' : 'Looks for empty fields'}, ${then === 'hold' ? 'can stop it' : 'warns'}`,
      fields: [
        choice('test', 'Test', { empty: 'Are there empty fields?', compare: 'Empty fields, and if all pay together matches what riders paid' }),
        choice('then', 'If a test fails', { warn: 'Send a warning, and go on', hold: 'Hold the payments back until somebody has looked' }),
      ],
      spot: { x: 420, y: 60 },
    },
    ledger: withoutSpace(
      database({
        name: 'Ledger',
        summary: 'The book with everything that drivers earned and got.',
        chooserTitle: 'Choose a database for the ledger',
        types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
        icon: 'ledger',
        rank: 45,
        sends: true,
        spot: { x: 630, y: 60 },
      }),
    ),
    partner: partnerConnector({
      summary: 'Calls the payment company, one driver at a time, and remembers how far it got.',
      rank: 50,
      spot: { x: 630, y: 280 },
    }),
    monitoring: monitoring(['finish', 'progress', 'wrong'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('rides', 'job', 'the rides of a day', 'needed'),
    way('scheduler', 'job', 'the signal to start', 'needed'),
    way('job', 'quality', 'the amounts to check'),
    way('job', 'ledger', 'what each driver earned'),
    way('quality', 'ledger', 'the amounts that passed'),
    way('ledger', 'partner', 'the payments to make'),
    way('partner', 'bank', 'the payments, one call at a time'),
  ],
  holdsData: (design, id) => id === 'ledger' && design.connections.some((link) => link.to === id),
  check(design) {
    const check = checkWiring(kit, design, [], ['scheduler']);
    if (check.blocking) return check;
    if (!pays(design)) return { blocking: false, text: 'For now, no driver gets any money' };
    if (has(design, 'quality') && connected(design, 'job', 'ledger')) return { blocking: false, text: 'Amounts can go around your data quality checks' };
    return check;
  },
};
/** The ledger decides how it writes, whatever type of database it is. */
const ledger = kit.components.ledger;
kit.components.ledger = {
  ...ledger,
  defaults: { ...ledger.defaults, entries: 'change' },
  fields: [...ledger.fields, choice('entries', 'When an amount changes', { change: 'Replace the old amount', append: 'Add a line, and never change an old one' })],
};

export const get = reader(kit);
/** Whether amounts reach the ledger, and only through the checks if there are any. */
export const checked = (design: Design) =>
  connected(design, 'job', 'quality') && connected(design, 'quality', 'ledger') && !connected(design, 'job', 'ledger') && get(design, 'quality', 'test') === 'compare';
export const holds = (design: Design) => checked(design) && get(design, 'quality', 'then') === 'hold';
export const calculates = (design: Design) =>
  connected(design, 'rides', 'job') &&
  connected(design, 'scheduler', 'job') &&
  (connected(design, 'job', 'ledger') || (connected(design, 'job', 'quality') && connected(design, 'quality', 'ledger')));
export const pays = (design: Design) => calculates(design) && connected(design, 'ledger', 'partner') && connected(design, 'partner', 'bank');
