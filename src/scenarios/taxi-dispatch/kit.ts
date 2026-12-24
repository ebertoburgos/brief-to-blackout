import { database, type DatabaseSettings } from '../../components/database';
import { locationIndex } from '../../components/location-index';
import { monitoring } from '../../components/monitoring';
import { server, type Size } from '../../components/server';
import { users } from '../../components/users';
import type { Check, Choice, Kit, Settings } from '../../engine/component';
import { configure, connected, has, isComplete, settingsOf, type Design } from '../../engine/design';
import { load, percent, type Metrics, type Signal } from '../../engine/signal';
import { way } from '../../engine/wiring';

export interface DispatchSettings extends Settings {
  size: Size;
  /** Where the positions of drivers are kept. */
  positions: 'nowhere' | 'index' | 'database';
  /** How a driver is given to a rider. */
  booking: 'check' | 'lock';
  /** Seconds after which a silent driver is forgotten. 0 means never. */
  forgetAfter: 0 | 10 | 30;
}

export interface TaxiMetrics extends Metrics {
  rides: number;
  serverLoad: number;
  databaseLoad: number;
  /** Seconds since the driver who has been silent the longest was heard. */
  positionAge: number;
  ridersPerDriver: number;
}

export const limits = { speedMs: 2000, errorRate: 0.01, positionAge: 30 };

export const seconds = (ms: number) => (ms >= 3000 ? 'over 3 s' : `${(ms / 1000).toFixed(1)} s`);

const signals: Record<string, Signal<TaxiMetrics>> = {
  speed: { name: 'Time to find a driver', short: 'Match in', on: 'riders', value: (m) => m.speedMs, text: (m) => seconds(m.speedMs), limit: () => limits.speedMs },
  errors: { name: 'Failed rides', short: 'Failed', on: 'riders', value: (m) => m.errorRate, text: (m) => percent(m.errorRate), limit: () => limits.errorRate },
  rides: { name: 'Ride requests', short: 'Rides', on: 'riders', value: (m) => m.rides, text: (m) => `${Math.round(m.rides)}/s` },
  positionAge: {
    name: 'Oldest position',
    short: 'Oldest',
    on: 'drivers',
    value: (m) => m.positionAge,
    text: (m) => `${Math.round(m.positionAge)} s`,
    limit: () => limits.positionAge,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  ridersPerDriver: {
    name: 'Riders per driver',
    short: 'Riders',
    on: 'app',
    value: (m) => m.ridersPerDriver,
    text: (m) => `up to ${m.ridersPerDriver}`,
    limit: () => 1.5,
  },
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

const stores: Record<string, string> = { index: 'In the location index', database: 'In the database' };

export const kit: Kit = {
  components: {
    riders: users('Riders', 'The people who ask for a taxi.', '5 requests per second', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'Each driver’s phone sends its position every 4 seconds.', '2,000 on the road', { icon: 'vehicles', spot: { x: 0, y: 200 } }),
    app: server({
      name: 'Dispatch server',
      summary: 'Receives positions, finds a driver for each rider, and books the ride.',
      defaults: { positions: 'nowhere', booking: 'check', forgetAfter: 0 },
      fields: [
        {
          type: 'select',
          key: 'positions',
          label: 'Keep driver positions',
          changing: 'Moving positions',
          seconds: 5,
          movesData: true,
          ready: (live, store) => store === 'nowhere' || connected(live, 'app', String(store)),
          choices: (_, design, id): Choice[] => [
            { value: 'nowhere', name: 'Nowhere yet' },
            ...Object.entries(stores)
              .filter(([store]) => connected(design, id, store))
              .map(([value, name]) => ({ value, name })),
          ],
        },
        {
          type: 'select',
          key: 'booking',
          label: 'Give a driver to a rider',
          changing: 'Changing bookings',
          seconds: 2,
          choices: () => [
            { value: 'check', name: 'If free: book, then save' },
            { value: 'lock', name: 'Check and book at once' },
          ],
        },
        {
          type: 'select',
          key: 'forgetAfter',
          label: 'Forget a silent driver',
          changing: 'Changing positions',
          seconds: 2,
          choices: () => [
            { value: 0, name: 'Never' },
            { value: 30, name: 'After 30 seconds' },
            { value: 10, name: 'After 10 seconds' },
          ],
        },
      ],
      locked: { name: '1 server', note: 'Several servers come in a later level' },
    }),
    index: locationIndex(),
    database: database({
      summary: 'Holds records, such as rides, riders and payments.',
      chooserTitle: 'Choose a database for rides and payments',
    }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('riders', 'app', 'the requests for a taxi'),
    way('drivers', 'app', 'the positions of the taxis'),
    way('app', 'index', 'the positions of the taxis', 'optional'),
    way('app', 'database', 'rides and payments'),
  ],
  // Connecting a store starts using it. Rides always go to the database, so only an index changes where positions are.
  connected(design, { from, to }) {
    if (from !== 'app' || to !== 'index') return design;
    return configure(design, 'app', { positions: 'index' });
  },
  disconnected(design, { from, to }) {
    if (from !== 'app' || dispatch(design).positions !== to) return design;
    return configure(design, 'app', { positions: 'nowhere' });
  },
  holdsData: (design, id) => connected(design, 'app', id) && (id === 'database' || dispatch(design).positions === id),
  check,
};

export const dispatch = (design: Design) => settingsOf<DispatchSettings>(kit, design, 'app');
export const rides = (design: Design) => settingsOf<DatabaseSettings>(kit, design, 'database');

function check(design: Design): Check {
  if (!has(design, 'app')) return { blocking: true, text: 'Riders and drivers need a server that brings them together' };
  if (!connected(design, 'riders', 'app')) return { blocking: true, text: 'Riders cannot reach your server' };
  if (!connected(design, 'drivers', 'app')) return { blocking: true, text: 'Drivers cannot send their position' };
  if (!connected(design, 'app', 'database')) return { blocking: true, text: 'Your server needs a database to save rides' };
  if (!isComplete(kit, design, 'database')) return { blocking: true, text: 'Choose a type for your database' };
  if (dispatch(design).positions === 'nowhere') return { blocking: true, text: 'Decide where your server keeps driver positions' };
  if (has(design, 'index') && !connected(design, 'app', 'index')) return { blocking: false, text: 'Your location index is not connected' };
  return { blocking: false, text: 'Everything is connected' };
}
