import { apiGateway } from '../../../../components/api-gateway';
import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { backups } from '../../../../components/safety';
import { accessLog, firewall, secretVault, signInService } from '../../../../components/security';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { errorSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { MANY, reader, records } from '../../network';

export interface BreakInMetrics extends Metrics {
  /** The share of sign-ins with a wrong password. */
  wrongPasswords: number;
  /** Personal records that reach a stranger each second. */
  stolen: number;
  serverLoad: number;
  databaseLoad: number;
}

export const REQUESTS = 9000;
export const limits = { errorRate: 0.01, stolen: 1, wrongPasswords: 0.2 };
export const SERVERS = [4, 6, 8, 10];

const signals: Record<string, Signal<BreakInMetrics>> = {
  errors: errorSignal(MANY, limits.errorRate),
  wrongPasswords: {
    name: 'Sign-ins with a wrong password',
    short: 'Wrong',
    on: 'app',
    value: (m) => m.wrongPasswords,
    text: (m) => `${Math.round(m.wrongPasswords * 100)}%`,
    limit: () => limits.wrongPasswords,
  },
  stolen: {
    name: 'Personal records read in a strange way',
    short: 'Strange',
    on: 'database',
    value: (m) => m.stolen,
    text: (m) => `${Math.round(m.stolen).toLocaleString('en')}/s`,
    limit: () => limits.stolen,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'Millions of honest people, and among them a few who are here for your data.', '9,000 requests per second'),
    firewall: firewall({ spot: { x: 200, y: 0 } }),
    gateway: apiGateway({ limitName: '100 pages a minute', spot: { x: 200, y: 260 } }),
    app: serverGroup(SERVERS, {
      defaults: { count: 6, rights: 'all' },
      fields: [choice('rights', 'In the database, your servers may read', { all: 'Every table', own: 'Only what the page they are making needs' })],
      spot: { x: 420, y: 120 },
    }),
    signIn: signInService({ spot: { x: 640, y: 0 } }),
    database: records({
      summary: 'Holds accounts, names, messages and home towns of millions of people.',
      chooserTitle: 'Choose a database for accounts and posts',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      sends: true,
      spot: { x: 640, y: 130 },
    }),
    backups: backups({ spot: { x: 860, y: 130 } }),
    vault: secretVault({ spot: { x: 640, y: 380 } }),
    log: accessLog({ spot: { x: 420, y: 380 } }),
    monitoring: monitoring(['errors', 'serverLoad'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('people', 'firewall', 'all requests'),
    way('people', 'gateway', 'all requests'),
    way('people', 'app', 'all requests'),
    way('firewall', 'gateway', 'the requests it lets through'),
    way('firewall', 'app', 'the requests it lets through'),
    way('gateway', 'app', 'the requests it lets through'),
    way('app', 'signIn', 'the question who somebody is'),
    way('app', 'database', 'accounts and posts'),
    way('database', 'backups', 'a copy of everything', 'taken'),
  ],
  // Whatever is placed in front takes over the lines, so nothing goes around it.
  connected(design, { from, to }) {
    if (from === 'people' && to === 'firewall') return putInFront(design, 'people', 'firewall');
    if (from === 'people' && to === 'gateway') return putInFront(design, 'people', 'gateway', ['firewall']);
    if (from === 'firewall' && to === 'gateway') return putInFront(design, 'firewall', 'gateway');
    return design;
  },
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    if (!has(design, 'app') || !entrances(design).length) return { blocking: true, text: 'People cannot reach your servers yet' };
    const check = checkWiring(kit, design, [{ link: ['app', 'database'], text: 'Your servers need a database for accounts and posts' }]);
    if (check.blocking) return check;
    if (has(design, 'firewall') && connected(design, 'firewall', 'app') && !guards(design)) return { blocking: false, text: 'Some requests go around your web firewall' };
    if (has(design, 'gateway') && connected(design, 'gateway', 'app') && !passesGateway(design)) return { blocking: false, text: 'Some requests go around your API gateway' };
    return check;
  },
};

export const get = reader(kit);

const FRONT = ['firewall', 'gateway'];
/** Every way from the people to the servers, each as the list of parts in between. */
export function entrances(design: Design, from = 'people', passed: string[] = []): string[][] {
  return design.connections
    .filter((link) => link.from === from)
    .flatMap(({ to }) => (to === 'app' ? [passed] : FRONT.includes(to) && !passed.includes(to) ? entrances(design, to, [...passed, to]) : []));
}
const allPass = (design: Design, id: string) => {
  const ways = entrances(design);
  return ways.length > 0 && ways.every((passed) => passed.includes(id));
};
export const guards = (design: Design) => allPass(design, 'firewall');
export const passesGateway = (design: Design) => allPass(design, 'gateway');
export const blocks = (design: Design) => guards(design) && get(design, 'firewall', 'mode') === 'block';
export const absorbs = (design: Design) => guards(design) && get(design, 'firewall', 'flood') === 'absorb';
export const limitsEach = (design: Design) => passesGateway(design) && get(design, 'gateway', 'perUser') === 'limited';
export const usesSignIn = (design: Design) => connected(design, 'app', 'signIn');
export const secondProof = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'proof') === 'second';
/** A ticket that was stolen stops working soon. */
export const shortTickets = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'ticket') === 'hour';
export const hasVault = (design: Design) => has(design, 'vault');
export const keepsLog = (design: Design) => has(design, 'log') && get(design, 'log', 'keep') === 'year';
export const hasBackups = (design: Design) => connected(design, 'database', 'backups');
