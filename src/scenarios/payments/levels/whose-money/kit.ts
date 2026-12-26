import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { readReplica } from '../../../../components/regions';
import { SERVER_REQUESTS, serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { addLinks, checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dollars, EXACT, ledgerBook, reader, shoppers, waiting } from '../../company';

export interface BalanceMetrics extends Metrics {
  /** Seconds until a shop sees a new payment in its balance. */
  delay: number;
  /** Dollars per minute that nobody can explain. */
  unexplained: number;
  /** Dollars per minute that shops take out, and did not have. */
  overdrawn: number;
  /** How busy the account is that every payment changes. */
  hotLoad: number;
  serverLoad: number;
  ledgerLoad: number;
}

export const PAYMENTS = 200;
/** The money that came in, the part of the shop, and the fee. */
export const LINES = 3;
export const REQUESTS = 5000;
export const limits = { delay: 5 };
export const SERVERS = [2, 3, 4, 6];

const signals: Record<string, Signal<BalanceMetrics>> = {
  delay: {
    name: 'Time until a balance is right',
    short: 'Balance',
    on: 'shops',
    value: (m) => Math.min(m.delay, 4 * limits.delay),
    text: (m) => waiting(m.delay),
    limit: () => limits.delay,
  },
  unexplained: {
    name: 'Money that nobody can explain',
    short: 'Unexplained',
    on: 'ledger',
    value: (m) => m.unexplained,
    text: (m) => `${dollars(m.unexplained)} per minute`,
    limit: () => 0.9,
  },
  overdrawn: {
    name: 'Money taken out that was not there',
    short: 'Overdrawn',
    on: 'app',
    value: (m) => m.overdrawn,
    text: (m) => `${dollars(m.overdrawn)} per minute`,
    limit: () => 0.9,
  },
  hotLoad: load('Load of the busiest account', 'Busiest', 'ledger', (m) => m.hotLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  ledgerLoad: load('Load of the ledger', 'Load', 'ledger', (m) => m.ledgerLoad),
};

export const kit: Kit = {
  components: {
    shoppers: shoppers('200 payments per second', { spot: { x: 0, y: 30 } }),
    shops: users('Shops', 'Look at their balance all day, and take money out when they need it.', '5,000 shops', { spot: { x: 0, y: 220 } }),
    app: serverGroup(SERVERS, {
      defaults: { balance: 'page' },
      fields: [choice('balance', 'Before a shop takes money out, compare with', { page: 'The balance on its page', ledger: 'The ledger itself, and lock that account for a moment' })],
      facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * SERVER_REQUESTS).toLocaleString('en')} requests per second` }, { name: 'You expect', value: `${REQUESTS.toLocaleString('en')} per second` }],
      spot: { x: 220, y: 120 },
    }),
    cache: cache({
      describe: ({ fresh }) => (fresh === 'change' ? 'Until something changes' : 'For a minute'),
      defaults: { fresh: 'minute' },
      fields: [choice('fresh', 'Keep each balance', { minute: 'For a minute', change: 'Until a new line changes it' })],
      spot: { x: 440, y: 310 },
    }),
    ledger: ledgerBook({
      summary: 'The book of all money. Each payment adds three lines: what came in, what belongs to the shop, and your fee.',
      types: ['relational', 'document', 'keyValue', 'wideColumn', 'columnar'],
      defaults: { entries: 'change', together: 'apart', busy: 'one', id: 'none' },
      fields: [
        choice('entries', 'When money moves', { change: 'Change the balance of the account', append: 'Add lines, and never change an old one' }),
        choice('together', 'The three lines of a payment', { apart: 'Are written one after the other', once: 'Are written together, or not at all' }),
        choice('busy', 'Your fee account, which every payment changes', { one: 'Is one account', split: 'Is split into 10 parts, and added up when you look', groups: 'Gets one line for each second, with all fees in it' }, 5),
        choice('id', 'Each payment carries', { none: 'No number', payment: 'A number, and the ledger refuses the same one twice' }),
      ],
      spot: { x: 660, y: 30 },
    }),
    replica: readReplica({
      summary: 'A copy of the ledger that only answers questions. New lines arrive about a second later.',
      describe: () => 'Copy of the ledger',
      defaults: {},
      fields: [],
      spot: { x: 660, y: 220 },
    }),
    monitoring: monitoring(['delay', 'unexplained'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('shoppers', 'app', 'the payments'),
    way('shops', 'app', 'questions about their balance, and requests for money'),
    way('app', 'ledger', 'the lines of each payment', 'needed'),
    way('app', 'cache', 'balances that were asked for lately'),
    way('app', 'replica', 'questions about balances'),
    way('ledger', 'replica', 'a copy of each new line', 'taken'),
  ],
  connected: (design, { from, to }) => (from === 'app' && to === 'replica' && has(design, 'ledger') ? addLinks(design, [['ledger', 'replica']]) : design),
  holdsData: (design, id) => id === 'ledger' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['shoppers', 'app'], text: 'Shoppers cannot reach your servers yet' },
      { link: ['shops', 'app'], text: 'Shops cannot ask for their balance yet' },
      { link: ['app', 'ledger'], text: 'Your servers need a ledger, so you know whose money it is' },
    ]);
    if (check.blocking) return check;
    if (has(design, 'replica') && !usesReplica(design))
      return { blocking: false, text: connected(design, 'app', 'replica') ? 'Your read replica gets no new lines from the ledger' : 'Nobody asks your read replica' };
    return check;
  },
};

export const get = reader(kit);
/** Some databases cannot change several records as one step, whatever you ask of them. */
export const canCombine = (design: Design) => EXACT.includes(get(design, 'ledger', 'type'));
export const writesTogether = (design: Design) => canCombine(design) && get(design, 'ledger', 'together') === 'once';
export const usesReplica = (design: Design) => connected(design, 'app', 'replica') && connected(design, 'ledger', 'replica');
export const usesCache = (design: Design) => connected(design, 'app', 'cache');
export const onlyAdds = (design: Design) => get(design, 'ledger', 'entries') === 'append';
