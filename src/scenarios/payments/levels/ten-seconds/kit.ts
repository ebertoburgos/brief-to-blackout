import { choice } from '../../../../components/choice';
import { partnerConnector } from '../../../../components/delivery';
import { monitoring } from '../../../../components/monitoring';
import { customerScreening } from '../../../../components/payments';
import { globalRouter } from '../../../../components/regions';
import { SERVER_REQUESTS, serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { ComponentType, Kit } from '../../../../engine/component';
import { connected, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dollars, EXACT, ledgerBook, reader } from '../../company';

export interface TransferMetrics extends Metrics {
  /** Seconds until a transfer is done or refused. */
  seconds: number;
  /** Dollars per minute that are spent twice, or lost on the way. */
  twice: number;
  serverLoad: number;
  ledgerLoad: number;
}

export type Home = 'one' | 'any' | 'home' | 'majority';
export const TRANSFERS = 500;
export const REQUESTS = 8000;
export const REGIONS = 3;
export const limits = { seconds: 10, errorRate: 0.01 };
export const SERVERS = [3, 6, 9, 12];
/** What it costs to keep the ledger in more than one region. */
const HOME_PRICE: Record<Home, number> = { one: 0, any: 5, home: 5, majority: 7.5 };

const signals: Record<string, Signal<TransferMetrics>> = {
  seconds: {
    name: 'Time for a transfer',
    short: 'Transfer',
    on: 'people',
    value: (m) => Math.min(m.seconds, 3 * limits.seconds),
    text: (m) => (m.seconds >= 60 ? 'over a minute' : `${m.seconds.toFixed(1)} s`),
    limit: () => limits.seconds,
  },
  errors: {
    name: 'Transfers that are not possible',
    short: 'Down',
    on: 'people',
    value: (m) => m.errorRate,
    text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
    limit: () => limits.errorRate,
  },
  twice: {
    name: 'Money that was spent twice, or got lost',
    short: 'Wrong',
    on: 'ledger',
    value: (m) => m.twice,
    text: (m) => `${dollars(m.twice)} per minute`,
    limit: () => 0.9,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  ledgerLoad: load('Load of the ledger', 'Load', 'ledger', (m) => m.ledgerLoad),
};

const book = ledgerBook({
  summary: 'Knows how much money each person has. It has to be right in all three regions at the same moment.',
  types: ['relational', 'document', 'keyValue', 'wideColumn'],
  defaults: { home: 'any' },
  fields: [
    choice('home', 'The balance of one person can be changed in', {
      one: 'One region, for the whole world',
      any: 'Any region. They tell each other afterwards, $5.00 more per hour',
      home: 'The home region of that person, with a copy in another, $5.00 more per hour',
      majority: 'Any region, once two of the three agree, $7.50 more per hour',
    }, 10),
  ],
  spot: { x: 650, y: 20 },
});
const ledger: ComponentType = {
  ...book,
  price: (settings) => book.price(settings) + HOME_PRICE[settings.home as Home],
  describe: (settings) => (settings.type ? { one: 'In one region', any: 'Changes anywhere', home: 'Home regions', majority: 'Two must agree' }[settings.home as Home] : 'Choose a type'),
};

export const kit: Kit = {
  components: {
    people: users('People', 'They send money to each other in Europe, Asia and South America. Somebody is always awake.', '500 transfers per second', { spot: { x: 0, y: 130 } }),
    router: globalRouter({ summary: 'Sends each person to the nearest region, and to another one if that region does not answer.', spot: { x: 200, y: 0 } }),
    app: serverGroup(SERVERS, {
      summary: 'Large servers, shared out over three regions.',
      describe: ({ count }) => `${(count as number) / REGIONS} in each region`,
      facts: ({ count }) => [
        { name: 'All three regions', value: `${((count as number) * SERVER_REQUESTS).toLocaleString('en')} requests per second` },
        { name: 'You expect', value: `${REQUESTS.toLocaleString('en')} per second` },
      ],
      defaults: { name: 'none' },
      fields: [choice('name', 'Before somebody sends money', { none: 'Trust the account number', check: 'Ask the other bank for the name, and show it' })],
      spot: { x: 400, y: 130 },
    }),
    ledger,
    screening: customerScreening({ spot: { x: 650, y: 330 } }),
    bankLink: partnerConnector({
      name: 'Bank link',
      summary: 'Gives a transfer to the other bank, and waits for its yes. It needs about 3 seconds.',
      icon: 'partner',
      rank: 50,
      describe: ({ unknown }) => (unknown === 'hold' ? 'Holds what is unclear' : 'Assumes a no'),
      defaults: { unknown: 'assume' },
      fields: [choice('unknown', 'If there is no answer after 10 seconds', { assume: 'Take it as a no, and give the money back', hold: 'Say “not yet”, hold the money, and ask what became of it' })],
      spot: { x: 650, y: 180 },
    }),
    banks: {
      ...users('Other banks', 'Thousands of banks. Each one says yes or no, and nearly always in time.', 'Other companies', { spot: { x: 870, y: 180 }, rank: 60 }),
      sends: false,
      icon: 'partner',
    },
    monitoring: monitoring(['seconds', 'errors'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('people', 'router', 'all requests'),
    way('people', 'app', 'all requests, to one region'),
    way('router', 'app', 'each request, to the nearest region'),
    way('app', 'ledger', 'balances and transfers', 'needed'),
    way('app', 'screening', 'names to compare with the lists', 'taken'),
    way('app', 'bankLink', 'transfers to other banks', 'needed'),
    way('bankLink', 'banks', 'one call for each transfer'),
  ],
  connected: (design, { from, to }) => (from === 'people' && to === 'router' ? putInFront(design, 'people', 'router') : design),
  holdsData: (design, id) => id === 'ledger' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: connected(design, 'router', 'app') ? ['people', 'router'] : ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'ledger'], text: 'Your servers need a ledger, to know who has how much' },
      { link: ['app', 'bankLink'], text: 'Money cannot leave for another bank yet' },
      { link: ['bankLink', 'banks'], text: 'Nobody calls the other banks yet' },
    ]);
    if (check.blocking) return check;
    if (connected(design, 'people', 'router') && connected(design, 'people', 'app')) return { blocking: false, text: 'Some requests go around your global router' };
    if (!connected(design, 'app', 'screening')) return { blocking: false, text: 'Nobody checks if a person may receive money at all' };
    return check;
  },
};

export const get = reader(kit);
/** Whether every person reaches a region that works. */
export const usesRouter = (design: Design) => connected(design, 'people', 'router') && connected(design, 'router', 'app') && !connected(design, 'people', 'app');
export const homeOf = (design: Design) => get<Home>(design, 'ledger', 'home');
export const isExact = (design: Design) => EXACT.includes(get(design, 'ledger', 'type'));
export const screens = (design: Design) => connected(design, 'app', 'screening');
