import { apiGateway } from '../../../../components/api-gateway';
import { choice } from '../../../../components/choice';
import { database } from '../../../../components/database';
import { monitoring } from '../../../../components/monitoring';
import { backups } from '../../../../components/safety';
import { accessLog, firewall, secretVault, signInService } from '../../../../components/security';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, failedSignal, reader, withoutSpace } from '../../city';

export interface GuestMetrics extends Metrics {
  /** Accounts each minute that somebody else gets into. */
  stolen: number;
  /** Trips and positions each minute that somebody sees who should not. */
  leaked: number;
  /** The share of positions that cannot be true. */
  fake: number;
  serverLoad: number;
  databaseLoad: number;
}

export const limits = { errorRate: 0.01 };
export const SERVERS = [3, 4, 6, 8];
const amount = (value: number) => `${Math.round(value).toLocaleString('en')} per minute`;

const signals: Record<string, Signal<GuestMetrics>> = {
  errors: failedSignal(limits.errorRate),
  stolen: { name: 'Accounts used by somebody else', short: 'Stolen', on: 'drivers', value: (m) => m.stolen, text: (m) => amount(m.stolen), limit: () => 1 },
  leaked: { name: 'Private data that strangers open', short: 'Strangers saw', on: 'database', value: (m) => m.leaked, text: (m) => amount(m.leaked), limit: () => 1 },
  fake: { name: 'Positions that cannot be true', short: 'False', on: 'app', value: (m) => m.fake, text: (m) => `${(m.fake * 100).toFixed(1)}%`, limit: () => 0.01 },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

const trips = withoutSpace(
  database({
    summary: 'Holds riders, drivers and every trip: who went where, and when.',
    chooserTitle: 'Choose a database for accounts and trips',
    types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
    sends: true,
    spot: { x: 640, y: 180 },
  }),
);

export const kit: Kit = {
  components: {
    riders: users('Riders', 'They trust you with their home address, and with where they were last night.', '4 million accounts', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'Their account decides which bank account their pay goes to.', '200,000 accounts', { icon: 'vehicles', spot: { x: 0, y: 200 } }),
    firewall: firewall({ spot: { x: 200, y: 0 } }),
    gateway: apiGateway({ limitName: '60 questions a minute', spot: { x: 200, y: 280 } }),
    app: dispatchServers(SERVERS, {
      spot: { x: 420, y: 120 },
      defaults: { count: 4, seen: 'exact', trust: 'believe' },
      fields: [
        choice('seen', 'Before a ride, the map shows other taxis', { exact: 'At their exact place, with their number', rough: 'Roughly where they are, without a number' }),
        choice('trust', 'When a phone sends a position', { believe: 'Believe it', check: 'Check if a car could have got there' }),
      ],
    }),
    signIn: signInService(),
    database: {
      ...trips,
      defaults: { ...trips.defaults, staff: 'all' },
      fields: [...trips.fields, choice('staff', 'Staff can open', { all: 'Every trip of everybody', own: 'Only the trip that a rider asks them about' })],
    },
    backups: backups({ spot: { x: 840, y: 180 } }),
    vault: secretVault(),
    accessLog: accessLog(),
    monitoring: monitoring(['errors', 'stolen', 'leaked'], { spot: { x: 0, y: 400 } }),
  },
  signals,
  ways: [
    ...['riders', 'drivers'].flatMap((from) => [
      way(from, 'firewall', 'all requests'),
      way(from, 'gateway', 'all requests'),
      way(from, 'app', 'all requests'),
    ]),
    way('firewall', 'gateway', 'the requests it lets through'),
    way('firewall', 'app', 'the requests it lets through'),
    way('gateway', 'app', 'the requests it lets through'),
    way('app', 'signIn', 'the question who somebody is', 'taken'),
    way('app', 'database', 'accounts and trips'),
    way('database', 'backups', 'a copy of all data', 'taken'),
  ],
  connected(design, { from, to }) {
    // A guard takes over whatever its users reached before, or requests could simply go around it.
    if (to === 'firewall') return putInFront(design, from, 'firewall');
    if (to === 'gateway') return putInFront(design, from, 'gateway', ['firewall']);
    return design;
  },
  holdsData: (design, id) => id === 'database' && connected(design, 'app', 'database'),
  check(design) {
    if (!has(design, 'app')) return { blocking: true, text: 'Riders and drivers need servers' };
    if (!reaches(design, 'riders')) return { blocking: true, text: 'Riders cannot reach your servers yet' };
    if (!reaches(design, 'drivers')) return { blocking: true, text: 'Drivers cannot reach your servers yet' };
    const check = checkWiring(kit, design, [{ link: ['app', 'database'], text: 'Your servers need a database for accounts and trips' }]);
    if (check.blocking) return check;
    if (has(design, 'firewall') && !guardedBy(design, 'firewall')) return { blocking: false, text: 'Some requests go around your firewall' };
    if (has(design, 'gateway') && !guardedBy(design, 'gateway')) return { blocking: false, text: 'Some requests go around your API gateway' };
    return check;
  },
};

export const get = reader(kit);
/** Whether requests can get from a group of users to the servers, if one part were not there. */
export function reaches(design: Design, from: string, without?: string): boolean {
  const seen = new Set([from]);
  for (const id of seen) for (const link of design.connections) if (link.from === id && link.to !== without) seen.add(link.to);
  return seen.has('app');
}
/** Every request has to pass this part. */
export const guardedBy = (design: Design, guard: string) =>
  has(design, guard) && ['riders', 'drivers'].every((from) => reaches(design, from) && !reaches(design, from, guard));
export const blocks = (design: Design) => guardedBy(design, 'firewall') && get(design, 'firewall', 'mode') === 'block';
export const absorbs = (design: Design) => guardedBy(design, 'firewall') && get(design, 'firewall', 'flood') === 'absorb';
export const limitsUsers = (design: Design) => guardedBy(design, 'gateway') && get(design, 'gateway', 'perUser') === 'limited';
export const usesSignIn = (design: Design) => connected(design, 'app', 'signIn');
export const asksTwice = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'proof') === 'second';
export const limitsTries = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'tries') === 'five';
/** Nobody sees more than they need: neither strangers on the map, nor staff. */
export const keepsPrivate = (design: Design) => get(design, 'app', 'seen') === 'rough' && get(design, 'database', 'staff') === 'own';
export const canProve = (design: Design) => has(design, 'accessLog') && get(design, 'accessLog', 'keep') === 'year';
export const hasBackups = (design: Design) => connected(design, 'database', 'backups');
