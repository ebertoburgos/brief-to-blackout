import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { databaseTypes, database, type DatabaseType } from '../../../../components/database';
import { loadShedder } from '../../../../components/load-shedder';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { releasePipeline } from '../../../../components/safety';
import { serverSizes, type Size } from '../../../../components/server';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { ComponentType, Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, failedSignal, matchSignal, reader, withoutSpace } from '../../city';

export interface NightMetrics extends Metrics {
  /** The highest price in any area, compared to normal. */
  highest: number;
  servers: number;
  serverLoad: number;
  databaseLoad: number;
}

export const MIDNIGHT = 40_000;
export const limits = { speedMs: 2000, errorRate: 0.01, highest: 3 };
export const SERVERS = [4, 6, 8, 10];
export const PEAKS = [12, 16, 20, 24, 28];
/** Servers that only run tonight cost less, because you pay for them by the minute. */
const EXTRA_PRICE = { none: 0, auto: 0.8, ahead: 1.2 };
type Scale = keyof typeof EXTRA_PRICE;
const SECOND_CENTRE = 3;

const signals: Record<string, Signal<NightMetrics>> = {
  speed: matchSignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  highest: { name: 'Highest price, compared to normal', short: 'Up to', on: 'prices', value: (m) => m.highest, text: (m) => `${m.highest.toFixed(1)}×`, limit: () => limits.highest },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  traffic: { name: 'Requests per second', short: 'Requests', on: 'riders', value: (m) => m.requests, text: (m) => Math.round(m.requests).toLocaleString('en') },
};

const app: ComponentType = dispatchServers(SERVERS, { spot: { x: 420, y: 140 } });
const trips = withoutSpace(
  database({
    summary: 'Holds riders, drivers, and every ride that is under way.',
    chooserTitle: 'Choose a database for rides',
    types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
    spot: { x: 640, y: 240 },
  }),
);
const copyPrice = (settings: { [key: string]: unknown }) => databaseTypes[(settings.type ?? 'relational') as DatabaseType].price[settings.size as Size];

export const kit: Kit = {
  components: {
    riders: users('Riders', 'Two million people who want to go home. Nearly all of them ask at midnight.', '2 million tonight', { spot: { x: 0, y: 60 } }),
    drivers: users('Drivers', 'They work on the best night of the year, and the busiest.', '100,000 on the road', { icon: 'vehicles', spot: { x: 0, y: 220 } }),
    bank: { ...users('Payment company', 'Takes the money from the riders. It has many other customers tonight.', 'Another company', { rank: 60, spot: { x: 840, y: 140 } }), sends: false, icon: 'partner' },
    shedder: loadShedder({ first: 'rides', extras: 'Maps before a ride, old receipts and ratings, and never a ride' }),
    app: {
      ...app,
      startSeconds: 20,
      price: (settings) =>
        app.price(settings) +
        Math.max(0, (settings.peak as number) - (settings.count as number)) * EXTRA_PRICE[settings.scale as Scale] +
        (settings.centres === 'two' ? SECOND_CENTRE : 0),
      describe: ({ count, peak, scale }) => (scale === 'none' ? `${count} servers` : `${count} to ${peak} servers`),
      defaults: { count: 6, scale: 'none', peak: PEAKS[0], centres: 'one' },
      fields: [
        { ...app.fields[0], seconds: 45 } as (typeof app.fields)[number],
        choice('scale', 'When it gets busy', { none: 'Nothing changes', auto: 'Add servers when the load is above 70%', ahead: 'Add servers an hour before midnight' }, 10),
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
        choice('centres', 'They stand in', { one: 'One data centre', two: `Two data centres, in different cities, $${SECOND_CENTRE.toFixed(2)} more per hour` }, 20),
      ],
      facts: () => [
        { name: 'One server', value: `${serverSizes.requestsPerSecond.L.toLocaleString('en')} requests per second` },
        { name: 'A new server', value: 'Needs about 45 seconds to start' },
      ],
    },
    database: {
      ...trips,
      price: (settings) => trips.price(settings) + (settings.copy === 'other' ? copyPrice(settings) : 0),
      defaults: { ...trips.defaults, copy: 'none' },
      fields: [
        ...trips.fields,
        { ...choice('copy', 'A second copy', { none: 'None', other: 'In another data centre, at the same price again' }, 20), shown: ({ type }) => type !== null },
      ],
    },
    prices: cache({
      name: 'Price store',
      summary: 'Keeps the price of each area. The fewer taxis are free, the higher the price.',
      icon: 'price',
      rank: 50,
      price: () => 1,
      priceNote: '$1.00',
      describe: ({ limit }) => (limit === 'cap' ? 'At most 3× the normal price' : 'No highest price'),
      defaults: { limit: 'free' },
      fields: [choice('limit', 'The highest price', { free: 'Whatever the formula says', cap: '3 times the normal price' })],
      spot: { x: 640, y: 20 },
    }),
    payments: queue({
      turns: 'One payment per rider in turn',
      summary: 'Holds payments until the payment company takes them, so nobody has to wait for it.',
      describe: ({ tries }) => (tries === 'forever' ? 'Payments that can wait' : 'Payments, 3 tries each'),
      defaults: { tries: 'three' },
      fields: [choice('tries', 'When a payment fails', { three: 'Give up after 3 tries', forever: 'Keep it, and try again later' })],
      spot: { x: 640, y: 380 },
    }),
    releases: releasePipeline({
      summary: 'Brings new code to your servers, and keeps the version before it. It can also refuse to do so for a night.',
      price: () => 1,
      priceNote: '$1.00',
      describe: ({ tonight }) => (tonight === 'closed' ? 'Closed tonight' : 'Open tonight'),
      defaults: { tonight: 'open' },
      fields: [choice('tonight', 'On New Year’s Eve', { open: 'Developers can release', closed: 'Nobody can release anything' })],
      spot: { x: 200, y: 400 },
    }),
    monitoring: monitoring(['speed', 'errors', 'highest'], { spot: { x: 0, y: 400 } }),
  },
  signals,
  ways: [
    way('riders', 'shedder', 'all requests'),
    way('drivers', 'shedder', 'all requests'),
    way('riders', 'app', 'all requests'),
    way('drivers', 'app', 'all requests'),
    way('shedder', 'app', 'the requests it lets through'),
    way('app', 'database', 'the rides'),
    way('app', 'prices', 'the price of an area', 'taken'),
    way('app', 'payments', 'payments that can wait'),
    way('app', 'bank', 'payments'),
    way('payments', 'bank', 'the next payment'),
  ],
  connected(design, { from, to }) {
    if (to === 'shedder') return putInFront(design, from, 'shedder');
    if (from === 'app' && to === 'payments') {
      // The queue takes over what the servers sent to the payment company themselves.
      const direct = connected(design, 'app', 'bank');
      const rest = design.connections.filter((link) => !(link.from === 'app' && link.to === 'bank'));
      return { ...design, connections: direct && !connected(design, 'payments', 'bank') ? [...rest, { from: 'payments', to: 'bank' }] : rest };
    }
    return design;
  },
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check(design) {
    const front = (from: string) => (connected(design, from, 'app') ? from : 'shedder');
    const check = checkWiring(kit, design, [
      { link: ['app'], text: 'Riders and drivers need servers' },
      ...(['riders', 'drivers'] as const).flatMap((from): { link: [string, string]; text: string }[] => {
        const text = `${from === 'riders' ? 'Riders' : 'Drivers'} cannot reach your servers yet`;
        return front(from) === from ? [] : [{ link: [from, 'shedder'], text }, { link: ['shedder', 'app'], text }];
      }),
      { link: ['app', 'database'], text: 'Your servers need a database for rides' },
      { link: ['app', 'prices'], text: 'Your servers do not know any prices' },
    ]);
    if (check.blocking) return check;
    if (!connected(design, 'app', 'bank') && !paysLater(design)) return { blocking: true, text: 'No payment reaches the payment company' };
    if (connected(design, 'app', 'bank') && has(design, 'payments')) return { blocking: false, text: 'Your servers still wait for the payment company themselves' };
    if (has(design, 'shedder') && !sheds(design)) return { blocking: false, text: 'Some requests go around your load shedder' };
    return check;
  },
};

export const get = reader(kit);
/** Rides do not wait for a payment. */
export const paysLater = (design: Design) => connected(design, 'app', 'payments') && connected(design, 'payments', 'bank') && !connected(design, 'app', 'bank');
/** The bank may be away for hours, and no payment is lost. */
export const keepsPayments = (design: Design) => paysLater(design) && get(design, 'payments', 'tries') === 'forever';
export const sheds = (design: Design) =>
  connected(design, 'shedder', 'app') && ['riders', 'drivers'].every((from) => connected(design, from, 'shedder') && !connected(design, from, 'app'));
export const shedsExtras = (design: Design) => sheds(design) && get(design, 'shedder', 'order') === 'rides';
export const isFrozen = (design: Design) => has(design, 'releases') && get(design, 'releases', 'tonight') === 'closed';
export const hasLimit = (design: Design) => get(design, 'prices', 'limit') === 'cap';
/** Servers alone are not enough: the rides that are under way have to be in the other city as well. */
export const survives = (design: Design) => get(design, 'app', 'centres') === 'two' && get(design, 'database', 'copy') === 'other';
export const nightServers = (design: Design) => {
  const count = get<number>(design, 'app', 'count');
  return get(design, 'app', 'scale') === 'ahead' ? Math.max(count, get<number>(design, 'app', 'peak')) : count;
};
