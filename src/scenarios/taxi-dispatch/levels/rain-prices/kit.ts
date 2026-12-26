import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { database } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { eventStream, streamProcessor } from '../../../../components/stream';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, type Design } from '../../../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, reader, withoutSpace } from '../../city';

export interface PriceMetrics extends Metrics {
  /** Seconds from a change in the street to a new price. */
  delay: number;
  /** The highest price in any area, compared to normal. */
  highest: number;
  /** The largest change of a price within a minute. */
  jump: number;
  serverLoad: number;
  processorLoad: number;
  databaseLoad: number;
}

export const EVENTS = 40_000;
/** Phones and servers send events in groups of five. */
export const REQUESTS = EVENTS / 5;
export const PRICES = 2000;
export const PER_MACHINE = 5000;
export const MACHINES = [2, 5, 10, 15, 20];
export const limits = { speedMs: 500, delay: 120, highest: 3, jump: 0.3 };
const late = (seconds: number) => (seconds >= 1200 ? 'over 20 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);
export const lateness = late;
export const times = (value: number) => `${value.toFixed(1)}×`;

const signals: Record<string, Signal<PriceMetrics>> = {
  delay: { name: 'Delay of the prices', short: 'Behind', on: 'processor', value: (m) => Math.min(m.delay, 3 * limits.delay), text: (m) => late(m.delay), limit: () => limits.delay },
  highest: { name: 'Highest price, compared to normal', short: 'Up to', on: 'riders', value: (m) => m.highest, text: (m) => times(m.highest), limit: () => limits.highest },
  jump: { name: 'Largest change within a minute', short: 'Jumps', on: 'drivers', value: (m) => m.jump, text: (m) => times(m.jump), limit: () => limits.jump },
  speed: { name: 'Time to show a price', short: 'Price in', on: 'riders', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  processorLoad: load('Busiest machine of the processor', 'Busiest', 'processor', (m) => m.processorLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
};

export const kit: Kit = {
  components: {
    riders: users('Riders', 'They open the app, see a price, and decide if they take the taxi.', '600 look at a price per second', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'Their phones send where they are, and if they are free.', '160,000 on the road', { icon: 'vehicles', spot: { x: 0, y: 220 } }),
    app: dispatchServers([4, 5, 6, 8], {
      summary: 'Large servers that receive everything from phones, and show each rider a price.',
      spot: { x: 210, y: 130 },
      defaults: { count: 5, quote: 'end' },
      fields: [choice('quote', 'A rider pays the price', { end: 'At the moment when the ride ends', seen: 'That they saw when they said yes' })],
    }),
    database: withoutSpace(
      database({
        summary: 'Holds riders, rides and payments.',
        chooserTitle: 'Choose a database for rides and payments',
        types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
        spot: { x: 430, y: 380 },
      }),
    ),
    stream: eventStream({
      keys: { city: 'The same city', area: 'The same small area' },
      summary: 'Keeps a long list of every request and every position, in order. Many readers can follow it, each at its own speed.',
      spot: { x: 430, y: 220 },
    }),
    processor: streamProcessor({
      counts: MACHINES,
      name: 'Price calculator',
      summary: 'A stream processor. For each area it counts riders and free drivers, and works out a price every 10 seconds. Each partition is read by one machine.',
      defaults: { window: 'ten', change: 'jump' },
      facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} events per second with ease` }],
      fields: [
        choice('window', 'Count riders and drivers of', { ten: 'The last 10 seconds', two: 'The last 2 minutes', quarter: 'The last 15 minutes' }),
        choice('change', 'When the number changes, the price', { jump: 'Follows at once', step: 'Moves in small steps' }),
      ],
      spot: { x: 640, y: 220 },
    }),
    prices: cache({
      name: 'Price store',
      summary: 'Keeps the newest price of each area in memory, where your servers find it at once.',
      icon: 'price',
      describe: ({ old }) => (old === 'normal' ? 'Forgets old prices' : 'Keeps the last price'),
      defaults: { old: 'keep' },
      fields: [choice('old', 'When a price gets no update', { keep: 'Keep the last one', normal: 'Go back to the normal price after a minute' })],
      rank: 50,
      spot: { x: 640, y: 40 },
    }),
    monitoring: monitoring(['delay', 'highest', 'speed'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('riders', 'app', 'the requests for a price'),
    way('drivers', 'app', 'the positions of the taxis'),
    way('app', 'database', 'rides and payments'),
    way('app', 'stream', 'every request and every position'),
    way('stream', 'processor', 'every request and every position'),
    way('processor', 'prices', 'the new prices'),
    way('processor', 'database', 'the new prices', 'optional'),
    way('app', 'prices', 'the price of an area', 'taken'),
  ],
  connected: (design, { from, to }) =>
    from === 'processor' && to === 'prices' && !connected(design, 'app', 'prices') ? { ...design, connections: [...design.connections, { from: 'app', to: 'prices' }] } : design,
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['riders', 'app'], text: 'Riders cannot reach your servers yet' },
      { link: ['drivers', 'app'], text: 'Drivers cannot send their position' },
      { link: ['app', 'database'], text: 'Your servers need a database for rides' },
    ]);
    if (check.blocking) return check;
    if (!pricesIn(design)) return { blocking: false, text: 'For now, every ride has the normal price' };
    if (pricesIn(design) === 'prices' && connected(design, 'processor', 'database')) return { blocking: false, text: 'Your price calculator writes every price twice' };
    return check;
  },
};

export const get = reader(kit);
/** Where servers find the newest prices, or undefined if nobody works them out. */
export const pricesIn = (design: Design): 'prices' | 'database' | undefined => {
  if (!connected(design, 'app', 'stream') || !connected(design, 'stream', 'processor')) return undefined;
  if (connected(design, 'processor', 'prices') && connected(design, 'app', 'prices')) return 'prices';
  return connected(design, 'processor', 'database') ? 'database' : undefined;
};
/** The machines that have something to do. */
export const readers = (design: Design) => Math.min(get<number>(design, 'processor', 'count'), get<number>(design, 'stream', 'partitions'));
