import { scheduler } from '../../../../components/batch';
import { choice } from '../../../../components/choice';
import { partnerConnector } from '../../../../components/delivery';
import { monitoring } from '../../../../components/monitoring';
import { payoutApproval } from '../../../../components/payments';
import { users } from '../../../../components/users';
import { workers } from '../../../../components/workers';
import { checkWiring } from '../../../../engine/building';
import type { ComponentType, Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { percent, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dollars, reader } from '../../company';

export interface PaydayMetrics extends Metrics {
  /** The share of the payouts that have been sent. */
  progress: number;
  /** The second at which the last one is sent, at the current speed. */
  finish: number;
  /** Shops per minute that get too much, too little, or everything twice. */
  wrong: number;
  /** Dollars per minute that leave, although a person should have looked. */
  unseen: number;
  /** Dollars per minute that shoppers get back, and that no shop pays for. */
  uncovered: number;
}

/** The run stands for an afternoon: one second is a minute, from 13:00 to 17:00. */
export const MINUTES = 60;
export const timeOfDay = (second: number) => {
  const minutes = 13 * 60 + Math.floor(second);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
/** 16:00, when the bank closes. */
export const DEADLINE = 3 * MINUTES;
export const NEVER = 9999;
export const finishText = (second: number) => (second >= NEVER ? 'never' : second > 6 * MINUTES ? 'after 19:00' : timeOfDay(second));
export const PAYOUTS = 50_000;
/** Payouts that one machine prepares in a minute, and that the bank accepts from you. */
export const PER_MACHINE = 120;
export const BANK_LIMIT = 800;
export const MACHINES = [2, 4, 6, 8, 12];

const signals: Record<string, Signal<PaydayMetrics>> = {
  finish: {
    name: 'The last payout is sent at',
    short: 'Done at',
    on: 'bank',
    value: (m) => Math.min(m.finish, 1.5 * DEADLINE),
    text: (m) => finishText(m.finish),
    limit: () => DEADLINE,
  },
  progress: { name: 'Payouts sent', short: 'Sent', on: 'payout', value: (m) => m.progress, text: (m) => percent(m.progress) },
  wrong: {
    name: 'Shops that get a wrong amount',
    short: 'Wrong',
    on: 'bank',
    value: (m) => m.wrong,
    text: (m) => `${Math.round(m.wrong)} per minute`,
    limit: () => 0.9,
  },
  unseen: {
    name: 'Odd payouts that nobody looked at',
    short: 'Unseen',
    on: 'bankLink',
    value: (m) => m.unseen,
    text: (m) => `${dollars(m.unseen)} per minute`,
    limit: () => 0.9,
  },
  uncovered: {
    name: 'Refunds that no shop pays for',
    short: 'Uncovered',
    on: 'ledger',
    value: (m) => m.uncovered,
    text: (m) => `${dollars(m.uncovered)} per minute`,
    limit: () => 0.9,
  },
};

/** The money leaves here, so what is sent has to be right the first time. */
const link: ComponentType = partnerConnector({
  name: 'Bank link',
  summary: `Gives the payouts to the bank, one at a time. The bank accepts ${BANK_LIMIT} a minute from you.`,
  icon: 'partner',
  rank: 50,
  defaults: { pace: 'fast', id: 'none' },
  fields: [
    choice('pace', 'Send payouts', { fast: 'As fast as possible', limit: 'Just below the limit of the bank' }),
    choice('id', 'Send along with each payout', { none: 'Only the amount and the account', order: 'A number for this shop and this day' }),
  ],
  spot: { x: 650, y: 200 },
});

const machines = workers({ counts: MACHINES });

export const kit: Kit = {
  components: {
    ledger: {
      ...users('Ledger', 'Knows what belongs to each shop. It comes from the levels before.', '50,000 shops', { spot: { x: 0, y: 200 }, rank: 10 }),
      icon: 'ledger',
    },
    bank: {
      ...users('The bank', 'Sends the money to the shops. What it has sent, it can hardly get back.', 'Closes at 16:00', { spot: { x: 860, y: 200 }, rank: 60 }),
      sends: false,
      icon: 'partner',
    },
    scheduler: scheduler({
      describe: ({ start }) => (start === 'runs' ? 'Four small runs' : 'One run at 14:00'),
      fields: [choice('start', 'Pay out', { clock: 'Everything at once, at 14:00', runs: 'A quarter at a time: 13:05, 13:45, 14:25 and 15:05' })],
      spot: { x: 220, y: 340 },
    }),
    payout: {
      ...machines,
      fields: [
        ...machines.fields,
        choice('reserve', 'Of each payout', { none: 'Send everything that the shop has', part: 'Keep 2% for refunds, until next month' }),
        choice('again', 'If the job stops and starts again', { start: 'Begin with the first shop', last: 'Go on after the last shop that was paid' }),
      ],
      name: 'Payout job',
      summary: 'Works out what each shop gets today, and prepares one payout after the other.',
      describe: ({ count, reserve }) => `${count} machines${reserve === 'part' ? ', keeps a part' : ''}`,
      facts: ({ count }) => [{ name: 'Together', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} payouts a minute` }],
      defaults: { count: MACHINES[0], reserve: 'none', again: 'start' },
      spot: { x: 220, y: 200 },
    },
    approval: payoutApproval({ spot: { x: 430, y: 60 } }),
    bankLink: link,
    monitoring: monitoring(['finish', 'progress', 'wrong'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('ledger', 'payout', 'the balance of each shop', 'needed'),
    way('scheduler', 'payout', 'the signal to start', 'needed'),
    way('payout', 'approval', 'payouts that a person may have to see'),
    way('payout', 'bankLink', 'payouts, straight away'),
    way('approval', 'bankLink', 'payouts that may leave'),
    way('bankLink', 'bank', 'payouts, one call at a time'),
  ],
  check(design) {
    const check = checkWiring(
      kit,
      design,
      [
        { link: ['ledger', 'payout'], text: 'Nobody works out what each shop gets' },
        { link: ['scheduler', 'payout'], text: 'Nobody starts your payout job' },
        { link: ['bankLink', 'bank'], text: 'Your payouts have no way to the bank' },
      ],
      ['scheduler'],
    );
    if (check.blocking) return check;
    if (!sends(design)) return { blocking: true, text: 'Payouts are prepared, and never reach the bank link' };
    if (has(design, 'approval') && !isWatched(design)) return { blocking: false, text: 'Payouts can go around your approval' };
    return check;
  },
};

export const get = reader(kit);
/** Whether every payout passes a person, if it has to. */
export const isWatched = (design: Design) => connected(design, 'payout', 'approval') && connected(design, 'approval', 'bankLink') && !connected(design, 'payout', 'bankLink');
export const sends = (design: Design) => connected(design, 'payout', 'bankLink') || (connected(design, 'payout', 'approval') && connected(design, 'approval', 'bankLink'));
export const works = (design: Design) => connected(design, 'ledger', 'payout') && connected(design, 'scheduler', 'payout') && sends(design) && connected(design, 'bankLink', 'bank');
/** A new account gets no money until somebody has asked the owner. */
export const asksOwners = (design: Design) => isWatched(design) && get(design, 'approval', 'fresh') === 'wait';
