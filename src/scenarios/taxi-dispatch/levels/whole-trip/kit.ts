import { choice } from '../../../../components/choice';
import { coordinator } from '../../../../components/coordinator';
import { database } from '../../../../components/database';
import { partnerConnector } from '../../../../components/delivery';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, reader, withoutSpace } from '../../city';

export interface TripMetrics extends Metrics {
  /** Payments each minute that are lost, or made twice. */
  wrongPayments: number;
  serverLoad: number;
  databaseLoad: number;
}

export const TRIPS = 100;
export const STEPS = 8;
export const SERVERS = [2, 3, 4, 6, 8];
export const limits = { speedMs: 1000, errorRate: 0.01 };
const answerIn = (ms: number) => (ms >= 3000 ? 'over 3 s' : `${(ms / 1000).toFixed(1)} s`);

const signals: Record<string, Signal<TripMetrics>> = {
  speed: { name: 'Time to answer a tap', short: 'Answers in', on: 'riders', value: (m) => m.speedMs, text: (m) => answerIn(m.speedMs), limit: () => limits.speedMs },
  stuck: { name: 'Trips that are stuck', short: 'Stuck', on: 'riders', value: (m) => m.errorRate, text: (m) => `${(m.errorRate * 100).toFixed(1)}%`, limit: () => limits.errorRate },
  payments: {
    name: 'Payments that go wrong',
    short: 'Wrong',
    on: 'bank',
    value: (m) => m.wrongPayments,
    text: (m) => `${Math.round(m.wrongPayments)} per minute`,
    limit: () => 1,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

const onePaymentQueue = queue({ turns: '' });

export const kit: Kit = {
  components: {
    riders: users('Riders', 'They tap a button, and expect the rest to happen by itself.', '100 new trips per second', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'They accept a trip, pick somebody up, and say when it is over.', 'Accept or refuse', { icon: 'vehicles', spot: { x: 0, y: 220 } }),
    bank: {
      ...users('Payment company', 'Takes the money from the rider’s card. Now and then, a call to it gets no answer.', 'Charges the cards', { spot: { x: 840, y: 360 }, rank: 60, sends: false }),
      icon: 'partner',
    },
    app: dispatchServers(SERVERS, {
      summary: 'Large servers that talk to riders and drivers, and lead each trip from the request to the payment.',
      spot: { x: 210, y: 130 },
      defaults: { trip: 'memory', offer: 'wait', taps: 'each' },
      fields: [
        choice('trip', 'Remember how far a trip is', { memory: 'In the memory of the server', database: 'In the database, after each step' }, 5),
        choice('offer', 'A driver gets a trip offered, and has', { wait: 'As long as they want', limit: '15 seconds, then the next driver is asked' }),
        choice('taps', 'When a rider taps twice', { each: 'Each tap is a new trip', once: 'The phone sends one trip number, so it stays one trip' }),
      ],
    }),
    coordinator: coordinator({
      name: 'Trip coordinator',
      summary: 'Leads each trip from its first step to its last. It writes down every step, so it can go on after a crash.',
      spot: { x: 420, y: 20 },
    }),
    database: withoutSpace(
      database({
        summary: 'Holds riders, trips and what they cost.',
        chooserTitle: 'Choose a database for trips and their steps',
        types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
        spot: { x: 630, y: 130 },
      }),
    ),
    queue: {
      ...onePaymentQueue,
      summary: 'Holds payments until they can be made, so no trip has to wait for another company.',
      describe: () => 'Payments that wait',
      defaults: { remove: 'taken' },
      fields: onePaymentQueue.fields.filter((field) => field.key === 'remove'),
      spot: { x: 420, y: 260 },
    },
    partner: partnerConnector({
      summary: 'Calls the payment company, one payment at a time, and remembers how far it got.',
      describe: ({ id }) => (id === 'order' ? 'With a payment number' : 'Amount and card only'),
      defaults: { id: 'none', retry: 'again' },
      fields: [
        choice('id', 'Send along with each call', { none: 'Only the amount and the card', order: 'A payment number, the same one if you try again' }),
        choice('retry', 'When a call fails', { again: 'Try again at once', wait: 'Wait longer after each try' }),
      ],
      spot: { x: 630, y: 360 },
    }),
    monitoring: monitoring(['speed', 'stuck', 'payments'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('riders', 'app', 'the taps of the riders'),
    way('drivers', 'app', 'the answers of the drivers'),
    way('app', 'coordinator', 'each new trip'),
    way('app', 'database', 'riders and trips'),
    way('coordinator', 'database', 'each step of a trip', 'needed'),
    way('app', 'queue', 'a payment for each trip'),
    way('app', 'bank', 'the payments'),
    way('queue', 'partner', 'the next payment'),
    way('partner', 'bank', 'the payments, one call at a time'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['riders', 'app'], text: 'Riders cannot reach your servers yet' },
      { link: ['drivers', 'app'], text: 'Drivers cannot answer an offer' },
      { link: ['app', 'database'], text: 'Your servers need a database for trips' },
    ]);
    if (check.blocking) return check;
    const pays = paysBy(design);
    if (!pays) return { blocking: false, text: 'For now, nobody pays for a trip' };
    if (pays === 'queue' && connected(design, 'app', 'bank')) return { blocking: false, text: 'Some payments go around your queue' };
    return check;
  },
};

export const get = reader(kit);
export const coordinates = (design: Design) => connected(design, 'app', 'coordinator') && connected(design, 'coordinator', 'database');
/** What still knows a trip after a server has restarted. */
export const remembers = (design: Design) => coordinates(design) || get(design, 'app', 'trip') === 'database';
export const paysBy = (design: Design): 'queue' | 'servers' | undefined => {
  if (connected(design, 'app', 'queue') && connected(design, 'queue', 'partner') && connected(design, 'partner', 'bank')) return 'queue';
  return connected(design, 'app', 'bank') ? 'servers' : undefined;
};
export const undoes = (design: Design) => coordinates(design) && has(design, 'coordinator') && get(design, 'coordinator', 'stuck') === 'undo';
