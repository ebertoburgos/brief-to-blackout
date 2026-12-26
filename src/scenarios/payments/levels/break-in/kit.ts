import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { backups } from '../../../../components/safety';
import { accessLog, firewall, secretVault, signInService } from '../../../../components/security';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { allPass, checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { cardCompany, dollars, failedSignal, plainLink, reader, records, shoppers } from '../../company';

export interface BreakInMetrics extends Metrics {
  /** Dollars per minute that go to a thief. */
  toThief: number;
  /** Customer records per second that somebody reads without a reason. */
  copied: number;
  serverLoad: number;
  databaseLoad: number;
}

export const REQUESTS = 8000;
export const limits = { errorRate: 0.01 };
export const SERVERS = [3, 4, 6, 8];

const signals: Record<string, Signal<BreakInMetrics>> = {
  errors: failedSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  toThief: {
    name: 'Refunds without a purchase',
    short: 'Odd refunds',
    on: 'link',
    value: (m) => m.toThief,
    text: (m) => `${dollars(m.toThief)} per minute`,
    limit: () => 0.9,
  },
  copied: {
    name: 'Customer records read in a strange way',
    short: 'Strange',
    on: 'database',
    value: (m) => m.copied,
    text: (m) => `${Math.round(m.copied).toLocaleString('en')} per second`,
    limit: () => 0.9,
  },
};

const signIn = signInService({ spot: { x: 430, y: 270 } });

export const kit: Kit = {
  components: {
    shoppers: shoppers('8,000 per second', { spot: { x: 0, y: 60 } }),
    staff: users('Your staff', 'They help shops, and send money back when something went wrong. One of them got an email last night.', '60 people', { spot: { x: 0, y: 240 } }),
    firewall: firewall({
      price: () => 1,
      describe: ({ mode }) => (mode === 'block' ? 'Blocks attacks' : 'Only watches'),
      defaults: { mode: 'watch' },
      fields: [choice('mode', 'When a request looks like an attack', { watch: 'Write it down, and let it in', block: 'Refuse it' })],
      spot: { x: 200, y: 0 },
    }),
    app: serverGroup(SERVERS, {
      defaults: { count: 4, refunds: 'any' },
      fields: [choice('refunds', 'One person can send back', { any: 'Any amount', limit: '$500 a day. For more, a second person has to agree' })],
      spot: { x: 220, y: 130 },
    }),
    signIn: {
      ...signIn,
      summary: 'Checks who one of your staff is, and what they may do. It can also end everything that somebody has open.',
      price: ({ proof }) => (proof === 'password' ? 0.8 : 1.2),
      describe: ({ proof, rights }) => `${proof === 'key' ? 'Key' : proof === 'code' ? 'Code' : 'Password'}, ${rights === 'own' ? 'small rights' : 'all rights'}`,
      defaults: { proof: 'password', rights: 'all' },
      fields: [
        choice('proof', 'To sign in, your staff need', {
          password: 'A password',
          code: 'A password, and a code from their phone, $0.40 more per hour',
          key: 'A key inside their own computer, which works on your real page only, $0.40 more per hour',
        }),
        choice('rights', 'Once they are in, they can', { all: 'See and do everything', own: 'See and do what their work needs' }),
      ],
    },
    link: plainLink({ summary: 'Asks the card company to take money, and to send it back. It needs a secret key for that.', spot: { x: 430, y: 0 } }),
    cards: cardCompany({ summary: 'Believes everybody who has your key.', spot: { x: 660, y: 0 } }),
    database: records({
      summary: 'Holds two million customers, with their names, addresses and purchases.',
      chooserTitle: 'Choose a database for customers and payments',
      sends: true,
      spot: { x: 430, y: 130 },
    }),
    backups: backups({ spot: { x: 660, y: 130 } }),
    vault: secretVault({ spot: { x: 660, y: 390 } }),
    log: accessLog({ spot: { x: 430, y: 390 } }),
    monitoring: monitoring(['errors', 'serverLoad'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('shoppers', 'firewall', 'all requests'),
    way('shoppers', 'app', 'all requests'),
    way('firewall', 'app', 'the requests it lets through'),
    way('staff', 'app', 'refunds and questions about customers'),
    way('app', 'signIn', 'the question who somebody is'),
    way('app', 'link', 'payments and refunds', 'needed'),
    way('app', 'database', 'customers and payments', 'needed'),
    way('link', 'cards', 'one call for each payment or refund'),
    way('database', 'backups', 'a copy of everything', 'taken'),
  ],
  connected: (design, { from, to }) => (from === 'shoppers' && to === 'firewall' ? putInFront(design, 'shoppers', 'firewall') : design),
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: connected(design, 'firewall', 'app') ? ['shoppers', 'firewall'] : ['shoppers', 'app'], text: 'Shoppers cannot reach your servers yet' },
      { link: ['staff', 'app'], text: 'Your staff cannot help anybody any more' },
      { link: ['app', 'database'], text: 'Your servers need a database for customers and payments' },
      { link: ['app', 'link'], text: 'Your servers cannot ask for any money yet' },
      { link: ['link', 'cards'], text: 'Nobody calls the card company yet' },
    ]);
    if (check.blocking) return check;
    if (connected(design, 'shoppers', 'firewall') && !allPass(design, 'shoppers', 'firewall', 'app')) return { blocking: false, text: 'Some requests go around your web firewall' };
    if (!usesSignIn(design)) return { blocking: false, text: 'For now, a password opens every door to your staff' };
    return check;
  },
};

export const get = reader(kit);
export const guards = (design: Design) => allPass(design, 'shoppers', 'firewall', 'app');
export const blocks = (design: Design) => guards(design) && get(design, 'firewall', 'mode') === 'block';
export const usesSignIn = (design: Design) => connected(design, 'app', 'signIn');
/** A code can be typed into a false page. A key in the computer does not work there. */
export const cannotBeFooled = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'proof') === 'key';
export const smallRights = (design: Design) => usesSignIn(design) && get(design, 'signIn', 'rights') === 'own';
export const limitsRefunds = (design: Design) => get(design, 'app', 'refunds') === 'limit';
export const hasVault = (design: Design) => has(design, 'vault');
export const hasLog = (design: Design) => has(design, 'log');
export const keepsLog = (design: Design) => hasLog(design) && get(design, 'log', 'keep') === 'year';
/** Attackers wait before they strike, so the newest copy may be locked as well. */
export const canRestore = (design: Design) => connected(design, 'database', 'backups') && get(design, 'backups', 'keep') === 'month';
/** A key that is replaced every day is of little use to somebody who found an old one. */
export const changesKeys = (design: Design) => hasVault(design) && get(design, 'vault', 'change') === 'day';
