import { choice } from '../../../../components/choice';
import { database } from '../../../../components/database';
import { locationIndex } from '../../../../components/location-index';
import { monitoring } from '../../../../components/monitoring';
import { globalRouter } from '../../../../components/regions';
import { releasePipeline } from '../../../../components/safety';
import { countField } from '../../../../components/server-group';
import { serverSizes } from '../../../../components/server';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, failedSignal, matchSignal, reader, withoutSpace } from '../../city';

export interface CitiesMetrics extends Metrics {
  serverLoad: number;
  /** The busiest machine of the location index. */
  indexLoad: number;
  databaseLoad: number;
}

export const POSITIONS = 50_000;
export const SERVERS = [4, 6, 8, 10, 12, 14];
export const INDEX_MACHINES = [2, 4, 6, 8, 10];
export const INDEX_PRICE = 0.9;
/** Work that one machine of the index does each second: one new position is 1. */
export const PER_INDEX = 15_000;
export const limits = { speedMs: 1500, errorRate: 0.01 };
const PLACES_PRICE = 3;

const signals: Record<string, Signal<CitiesMetrics>> = {
  speed: matchSignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  indexLoad: load('Busiest machine of the location index', 'Busiest', 'index', (m) => m.indexLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

const divided = { driver: 'By driver, evenly', city: 'By city', area: 'By small area, a few streets each' };
const DIVIDED = { driver: 'by driver', city: 'by city', area: 'by area' };

export const kit: Kit = {
  components: {
    riders: users('Riders', 'People in 50 cities on three continents.', '200 requests per second', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'Each driver’s phone sends its position every 4 seconds.', '200,000 on the road', { icon: 'vehicles', spot: { x: 0, y: 220 } }),
    router: globalRouter({ summary: 'Sends each phone to the nearest data centre that has your servers. It runs all over the world itself.', spot: { x: 210, y: 20 } }),
    app: dispatchServers(SERVERS, {
      spot: { x: 420, y: 130 },
      price: ({ count, places }) => (count as number) * serverSizes.price.L + (places === 'three' ? PLACES_PRICE : 0),
      describe: ({ count, places }) => `${count} in ${places === 'three' ? '3 data centres' : '1 data centre'}`,
      defaults: { places: 'one' },
      fields: [
        choice(
          'places',
          'They stand in',
          { one: 'One data centre in Europe', three: `Three, in Europe, Asia and South America, $${PLACES_PRICE.toFixed(2)} more per hour` },
          15,
        ),
      ],
    }),
    index: locationIndex({
      summary: 'Keeps positions in memory, sorted by place. You decide how they are divided over several machines.',
      price: ({ count, copy }) => (count as number) * INDEX_PRICE * (copy === 'second' ? 2 : 1),
      priceNote: `$${INDEX_PRICE.toFixed(2)} each`,
      describe: ({ count, split, copy }) => `${count}, ${DIVIDED[split as keyof typeof DIVIDED]}${copy === 'second' ? ', copied' : ''}`,
      defaults: { count: INDEX_MACHINES[0], split: 'driver', edges: 'own', copy: 'none' },
      facts: () => [
        { name: 'One machine', value: `${PER_INDEX.toLocaleString('en')} positions per second` },
        { name: 'You expect', value: `${POSITIONS.toLocaleString('en')} per second` },
      ],
      fields: [
        countField(INDEX_MACHINES, 'Machines', INDEX_PRICE),
        choice('split', 'Divide the taxis', divided, 5),
        { ...choice('edges', 'Look for a driver', { own: 'In the rider’s own part', near: 'Also in the parts next to it' }), shown: ({ split }) => split !== 'driver' },
        choice('copy', 'Keep a copy of each machine', { none: 'No', second: 'Yes, on a second machine, for twice the price' }, 8),
      ],
      spot: { x: 640, y: 40 },
    }),
    database: withoutSpace(
      database({
        summary: 'Holds riders, rides and payments of all cities.',
        chooserTitle: 'Choose a database for rides and payments',
        types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
        spot: { x: 640, y: 220 },
      }),
    ),
    releases: releasePipeline({
      price: () => 1,
      priceNote: '$1.00',
      describe: ({ rollout }) => (rollout === 'few' ? 'One city first' : 'All cities at once'),
      defaults: { rollout: 'all' },
      fields: [choice('rollout', 'New code goes to', { all: 'All 50 cities at once', few: 'One small city first, then the rest' })],
      spot: { x: 210, y: 380 },
    }),
    monitoring: monitoring(['speed', 'errors', 'serverLoad'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('riders', 'router', 'the requests for a taxi'),
    way('drivers', 'router', 'the positions of the taxis'),
    way('riders', 'app', 'the requests for a taxi'),
    way('drivers', 'app', 'the positions of the taxis'),
    way('router', 'app', 'all requests and positions'),
    way('app', 'index', 'the positions of the taxis'),
    way('app', 'database', 'rides and payments'),
  ],
  connected(design, { from, to }) {
    if (to !== 'router') return design;
    // Phones ask the router first from now on, so it takes over the line to the servers.
    return putInFront(design, from, 'router');
  },
  holdsData: (design, id) => ['index', 'database'].includes(id) && connected(design, 'app', id),
  check(design) {
    const routed = connected(design, 'router', 'app');
    const reaches = (from: string) => connected(design, from, 'app') || (routed && connected(design, from, 'router'));
    if (!has(design, 'app')) return { blocking: true, text: 'Riders and drivers need servers that bring them together' };
    if (!reaches('riders')) return { blocking: true, text: 'Riders cannot reach your servers yet' };
    if (!reaches('drivers')) return { blocking: true, text: 'Drivers cannot send their position' };
    const check = checkWiring(kit, design, [
      { link: ['app', 'index'], text: 'Your servers have no place for positions' },
      { link: ['app', 'database'], text: 'Your servers need a database to save rides' },
    ]);
    if (check.blocking) return check;
    if (has(design, 'router') && ['riders', 'drivers'].some((from) => connected(design, from, 'app')))
      return { blocking: false, text: 'Some phones go around your global router' };
    if (get(design, 'app', 'places') === 'three' && !isNear(design)) return { blocking: false, text: 'Phones do not know which data centre is nearest' };
    return check;
  },
};

export const get = reader(kit);
/** Every phone talks to a data centre on its own continent. */
export const isNear = (design: Design) =>
  get(design, 'app', 'places') === 'three' && connected(design, 'router', 'app') && ['riders', 'drivers'].every((from) => connected(design, from, 'router') && !connected(design, from, 'app'));
/** Trouble in one city stays there. */
export const standsApart = (design: Design) => isNear(design) && get(design, 'index', 'split') !== 'driver';
export const cityFirst = (design: Design) => has(design, 'releases') && get(design, 'releases', 'rollout') === 'few';
