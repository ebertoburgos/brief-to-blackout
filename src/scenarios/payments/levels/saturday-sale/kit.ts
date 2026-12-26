import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { failedJobs, queue } from '../../../../components/queue';
import { serverGroup } from '../../../../components/server-group';
import { workers } from '../../../../components/workers';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { cardCompany, failedSignal, HOLDS, paySignal, plainLink, reader, records, shoppers, waiting } from '../../company';

export interface SaleMetrics extends Metrics {
  /** How full the servers are with payments that wait for the card company. */
  openLoad: number;
  /** Approved payments that are never collected, per minute. */
  lost: number;
  /** Seconds until a payment is collected, and the shopper has a receipt. */
  delay: number;
  workerLoad: number;
  databaseLoad: number;
}

/** At the busiest moment, per second. */
export const PAYMENTS = 100;
/** One job collects the money, another one sends the receipt. */
export const JOBS = 2;
export const PER_WORKER = 15;
export const limits = { speedMs: 3000, errorRate: 0.01, delay: 60 };
export const SERVERS = [2, 3, 4, 5, 6, 8];
export const WORKERS = [5, 10, 15, 20, 30];

const signals: Record<string, Signal<SaleMetrics>> = {
  speed: paySignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  openLoad: load('Servers that wait for an answer', 'Waiting', 'app', (m) => m.openLoad),
  lost: {
    name: 'Approved payments that nobody collects',
    short: 'Lost',
    on: 'database',
    value: (m) => m.lost,
    text: (m) => `${Math.round(m.lost).toLocaleString('en')} per minute`,
    limit: () => 0.9,
  },
  delay: {
    name: 'Time until a receipt is there',
    short: 'Receipts',
    on: 'queue',
    value: (m) => Math.min(m.delay, 3 * limits.delay),
    text: (m) => waiting(m.delay),
    limit: () => limits.delay,
  },
  workerLoad: load('Load of the payment workers', 'Load', 'workers', (m) => m.workerLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    shoppers: shoppers('100 payments per second'),
    app: serverGroup(SERVERS, {
      summary: 'Large servers that take payments. A load balancer in front of them shares the work, and skips a server that stops.',
      defaults: { wait: 'all', limit: 'wait' },
      fields: [
        choice('wait', 'The shopper waits until', { all: 'The money is collected, and the receipt is sent', approval: 'The card company says yes. The rest is a job for later' }),
        choice('limit', 'If the card company is slow', { wait: 'Wait until it answers', short: 'After 2.5 seconds, promise an email, and ask again later' }),
      ],
      facts: ({ count }) => [
        { name: 'One server', value: `Holds ${HOLDS} open payments` },
        { name: 'Together', value: `${(count as number) * HOLDS} open payments` },
      ],
      spot: { x: 220, y: 120 },
    }),
    link: plainLink({ spot: { x: 460, y: 0 } }),
    cards: cardCompany({ summary: 'Says yes or no in about 2 seconds. A yes only holds the money. You still have to collect it.', spot: { x: 860, y: 0 } }),
    database: records({
      summary: 'Holds shops, orders and payments.',
      chooserTitle: 'Choose a database for orders and payments',
      spot: { x: 460, y: 130 },
    }),
    queue: queue({
      summary: 'Holds approved payments until a worker is free to collect the money and send the receipt.',
      describe: () => 'Money to collect',
      turns: 'Collecting, receipts and offers in turn',
      spot: { x: 460, y: 270 },
    }),
    workers: workers({
      counts: WORKERS,
      name: 'Payment workers',
      summary: 'Machines that collect approved payments and send receipts, while nobody waits.',
      facts: ({ count }) => [{ name: 'Together', value: `${(count as number) * PER_WORKER} jobs per second` }],
      spot: { x: 670, y: 200 },
    }),
    failed: failedJobs({ spot: { x: 670, y: 380 } }),
    monitoring: monitoring(['speed', 'errors'], { spot: { x: 0, y: 320 } }),
  },
  signals,
  ways: [
    way('shoppers', 'app', 'the payments'),
    way('app', 'link', 'the payments to approve', 'needed'),
    way('app', 'database', 'orders and payments', 'needed'),
    way('app', 'queue', 'approved payments, to finish later'),
    way('queue', 'workers', 'one job at a time'),
    way('queue', 'failed', 'jobs that keep failing'),
    way('workers', 'link', 'the money to collect'),
    way('link', 'cards', 'one call for each payment'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['shoppers', 'app'], text: 'Shoppers cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database to save payments' },
      { link: ['app', 'link'], text: 'Your servers cannot ask for any money yet' },
      { link: ['link', 'cards'], text: 'Nobody calls the card company yet' },
    ]);
    if (check.blocking) return check;
    if (later(design) && !finishes(design)) return { blocking: false, text: 'Payments are approved, and nobody collects the money' };
    if (!later(design) && has(design, 'queue')) return { blocking: false, text: 'Your servers finish everything themselves, so the queue stays empty' };
    return check;
  },
};

export const get = reader(kit);
/** Whether the shopper can go once the card company has said yes. */
export const later = (design: Design) => get(design, 'app', 'wait') === 'approval';
/** Whether jobs reach a worker, and the worker reaches the card company. */
export const finishes = (design: Design) => connected(design, 'app', 'queue') && connected(design, 'queue', 'workers') && connected(design, 'workers', 'link');
export const queues = (design: Design) => later(design) && finishes(design);
/** What a queue gives up on is still somewhere. */
export const keepsFailed = (design: Design) => get(design, 'queue', 'tries') === 'forever' || connected(design, 'queue', 'failed');
