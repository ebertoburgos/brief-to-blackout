import { choice } from '../../../../components/choice';
import { cache } from '../../../../components/cache';
import { database } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { backups, releasePipeline } from '../../../../components/safety';
import { users } from '../../../../components/users';
import { workers } from '../../../../components/workers';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, errorSignal, serverGroup, speedSignal } from '../../site';

export interface BadDayMetrics extends Metrics {
  serverLoad: number;
  databaseLoad: number;
  /** Payments each minute that went wrong: lost, or charged twice. */
  wrongPayments: number;
}

export const PEAK_REQUESTS = 20000;
export const limits = { speedMs: 300, errorRate: 0.01 };
export const SERVERS = [10, 12, 15, 18, 20, 24];
const WITNESS_PRICE = 0.6;

const signals: Record<string, Signal<BadDayMetrics>> = {
  speed: speedSignal(limits.speedMs),
  errors: errorSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  payments: {
    name: 'Payments that go wrong',
    short: 'Wrong',
    on: 'worker',
    value: (m) => m.wrongPayments,
    text: (m) => `${Math.round(m.wrongPayments)} per minute`,
    limit: () => 1,
  },
};

const mainDatabase = database({
  summary: 'Holds accounts, subscriptions and orders.',
  chooserTitle: 'Choose a database for accounts and orders',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
  spot: { x: 620, y: 140 },
  sends: true,
});

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'The people watching. The videos themselves come from the CDN, which has a good day today.', '200,000 at once'),
    app: serverGroup(SERVERS, {
      describe: ({ count, zones }) => `${count} in ${zones === 1 ? '1 zone' : `${zones} zones`}`,
      defaults: { zones: 1, check: 'on', orders: 'after' },
      fields: [
        {
          type: 'select',
          key: 'zones',
          label: 'Divide them over',
          changing: 'Moving servers',
          seconds: 25,
          choices: () => [1, 2, 3].map((value) => ({ value, name: value === 1 ? '1 zone' : `${value} zones` })),
        },
        choice('check', 'Send requests to a server if', { on: 'It is switched on', answers: 'It answers within a second' }),
        choice('orders', 'When somebody subscribes', {
          after: 'Save the order, then send the message',
          together: 'Save both together, and send the message from there',
        }),
      ],
    }),
    cache: cache({ summary: 'Remembers recent answers on several machines, in every zone.', price: () => 2.8, priceNote: '$2.80' }),
    database: {
      ...mainDatabase,
      defaults: { ...mainDatabase.defaults, copy: 'none', failover: 'person' },
      price: (settings) =>
        mainDatabase.price(settings) * (settings.copy === 'none' ? 1 : 2) + (settings.copy !== 'none' && settings.failover === 'majority' ? WITNESS_PRICE : 0),
      describe: (settings, design, id) =>
        `${mainDatabase.describe(settings, design, id)}${settings.type && settings.copy !== 'none' ? ' + a copy' : ''}`,
      fields: [
        ...mainDatabase.fields.filter((field) => field.key !== 'space'),
        choice('copy', 'Keep a second database', { none: 'No', same: 'Yes, in the same zone', other: 'Yes, in another zone' }, 20),
        {
          ...choice('failover', 'If the first one stops', {
            person: 'A person switches to the second',
            auto: 'The second takes over when it hears nothing',
            majority: `It takes over if a third machine agrees, $${WITNESS_PRICE.toFixed(2)} more per hour`,
          }),
          shown: (settings) => settings.copy !== 'none',
        },
      ],
    },
    queue: queue({
      turns: '',
      summary: 'Holds payment messages until a worker is free, so nobody has to wait for the bank.',
      describe: () => 'Payments that wait',
      defaults: { remove: 'taken' },
      fields: queue({ turns: '' }).fields.slice(0, 1),
      spot: { x: 620, y: 300 },
    }),
    worker: workers({
      name: 'Payment workers',
      summary: 'Ask the payment company to charge a customer.',
      counts: [2, 4],
      defaults: { count: 2, repeats: 'charge' },
      fields: [
        ...workers({ counts: [2, 4] }).fields,
        choice('repeats', 'When a message comes twice', { charge: 'Charge again', skip: 'Notice its order number, and skip it' }),
      ],
      spot: { x: 830, y: 330 },
    }),
    backups: backups(),
    releases: releasePipeline(),
    monitoring: monitoring(['speed', 'errors', 'payments'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('viewers', 'app', 'all requests'),
    way('app', 'cache', 'recent answers', 'optional'),
    way('app', 'database', 'accounts and orders'),
    way('app', 'queue', 'a payment for each order'),
    way('queue', 'worker', 'the next payment'),
    way('database', 'backups', 'a copy of all data', 'taken'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check: (design) =>
    checkWiring(kit, design, [
      { link: ['viewers', 'app'], text: 'Viewers cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for accounts and orders' },
    ]),
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const queuesPayments = (design: Design) => connected(design, 'app', 'queue') && connected(design, 'queue', 'worker');
export const hasBackups = (design: Design) => connected(design, 'database', 'backups');
export const canGoBack = (design: Design) => hasBackups(design) && get(design, 'backups', 'keep') === 'month';
export const releases = <T>(design: Design, key: string) => (has(design, 'releases') ? get<T>(design, 'releases', key) : undefined);
/** How many servers are left when a zone fails. */
export const serversLeft = (design: Design) => {
  const zones = get<number>(design, 'app', 'zones');
  return (get<number>(design, 'app', 'count') * (zones - 1)) / zones;
};
