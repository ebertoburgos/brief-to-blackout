import { apiGateway } from '../../../../components/api-gateway';
import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { cardVault } from '../../../../components/payments';
import { releasePipeline } from '../../../../components/safety';
import { firewall } from '../../../../components/security';
import { serverGroup } from '../../../../components/server-group';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { cardCompany, failedSignal, HOLDS, paySignal, plainLink, reader, records, shoppers } from '../../company';

export interface SecretMetrics extends Metrics {
  /** Places in your system where a thief could find card numbers. */
  places: number;
  openLoad: number;
  vaultLoad: number;
  databaseLoad: number;
}

export const PAYMENTS = 100;
export const limits = { speedMs: 3000, errorRate: 0.01, places: 1 };
export const SERVERS = [3, 4, 5, 6, 8];

const signals: Record<string, Signal<SecretMetrics>> = {
  speed: paySignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  places: {
    name: 'Places with card numbers',
    short: 'Places',
    on: 'database',
    value: (m) => m.places,
    text: (m) => `${m.places}`,
    limit: () => limits.places,
  },
  openLoad: load('Servers that wait for an answer', 'Waiting', 'app', (m) => m.openLoad),
  vaultLoad: load('Load of the card vault', 'Load', 'cardVault', (m) => m.vaultLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    shoppers: shoppers('100 payments per second', { spot: { x: 0, y: 130 } }),
    firewall: firewall({
      price: () => 1,
      describe: ({ mode }) => (mode === 'block' ? 'Blocks attacks' : 'Only watches'),
      defaults: { mode: 'watch' },
      fields: [choice('mode', 'When a visitor behaves like a robot', { watch: 'Write it down, and let them pay', block: 'Give them a puzzle first' })],
      spot: { x: 200, y: 0 },
    }),
    gateway: apiGateway({
      limitName: '60 payments a minute',
      summary: 'Stands in front of your servers, checks the key of each shop, and can limit how much each shop sends. It runs on several machines itself.',
      spot: { x: 200, y: 270 },
    }),
    app: serverGroup(SERVERS, {
      defaults: { price: 'page' },
      fields: [choice('price', 'Take the amount from', { page: 'The page of the shopper', order: 'The order that the shop has signed' })],
      facts: ({ count }) => [
        { name: 'One server', value: `Holds ${HOLDS} open payments` },
        { name: 'Together', value: `${(count as number) * HOLDS} open payments` },
      ],
      spot: { x: 430, y: 200 },
    }),
    cardVault: cardVault({ spot: { x: 430, y: 0 } }),
    link: plainLink({ spot: { x: 650, y: 60 } }),
    cards: cardCompany({ spot: { x: 860, y: 60 } }),
    database: records({
      summary: 'Holds shops, orders and payments. For now, it also holds the cards that shoppers want to use again.',
      chooserTitle: 'Choose a database for orders and payments',
      spot: { x: 650, y: 270 },
    }),
    releases: releasePipeline({ spot: { x: 430, y: 390 } }),
    monitoring: monitoring(['speed', 'errors'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('shoppers', 'firewall', 'all requests'),
    way('shoppers', 'gateway', 'all requests'),
    way('shoppers', 'app', 'all requests'),
    way('shoppers', 'cardVault', 'the card number, and nothing else'),
    way('firewall', 'gateway', 'the requests it lets through'),
    way('firewall', 'app', 'the requests it lets through'),
    way('gateway', 'app', 'the requests it lets through'),
    way('gateway', 'cardVault', 'card numbers, before your servers see them'),
    way('app', 'cardVault', 'card numbers to swap for a token'),
    way('app', 'link', 'the payments to make', 'needed'),
    way('app', 'database', 'orders and payments', 'needed'),
    way('cardVault', 'link', 'the real number, for the payment only'),
    way('link', 'cards', 'one call for each payment'),
  ],
  connected(design, { from, to }) {
    if (from === 'shoppers' && to === 'firewall') return putInFront(design, 'shoppers', 'firewall', ['cardVault']);
    if (from === 'shoppers' && to === 'gateway') return putInFront(design, 'shoppers', 'gateway', ['firewall', 'cardVault']);
    if (from === 'firewall' && to === 'gateway') return putInFront(design, 'firewall', 'gateway');
    return design;
  },
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    if (!has(design, 'app') || !entrances(design).length) return { blocking: true, text: 'Shoppers cannot reach your servers yet' };
    const check = checkWiring(kit, design, [
      { link: ['app', 'database'], text: 'Your servers need a database to save payments' },
      { link: ['app', 'link'], text: 'Your servers cannot ask for any money yet' },
      { link: ['link', 'cards'], text: 'Nobody calls the card company yet' },
    ]);
    if (check.blocking) return check;
    if (has(design, 'cardVault') && !connected(design, 'cardVault', 'link')) return { blocking: false, text: 'The card company needs the real number, and your vault does not send it' };
    if (hasVault(design) && !numbersStayOut(design)) return { blocking: false, text: 'Card numbers still pass your servers on their way to the vault' };
    if (connected(design, 'shoppers', 'firewall') && !passes(design, 'firewall')) return { blocking: false, text: 'Some requests go around your web firewall' };
    if (connected(design, 'gateway', 'app') && !passes(design, 'gateway')) return { blocking: false, text: 'Some requests go around your API gateway' };
    return check;
  },
};

export const get = reader(kit);

const FRONT = ['firewall', 'gateway'];
/** Every way from the shoppers to the servers, each as the list of parts in between. */
function entrances(design: Design, from = 'shoppers', passed: string[] = []): string[][] {
  return design.connections
    .filter((link) => link.from === from)
    .flatMap(({ to }) => (to === 'app' ? [passed] : FRONT.includes(to) && !passed.includes(to) ? entrances(design, to, [...passed, to]) : []));
}
export const passes = (design: Design, id: string) => {
  const ways = entrances(design);
  return ways.length > 0 && ways.every((passed) => passed.includes(id));
};
export const blocksRobots = (design: Design) => passes(design, 'firewall') && get(design, 'firewall', 'mode') === 'block';
export const limitsShops = (design: Design) => passes(design, 'gateway') && get(design, 'gateway', 'perUser') === 'limited';

const swapsEarly = (design: Design) => connected(design, 'shoppers', 'cardVault') || (passes(design, 'gateway') && connected(design, 'gateway', 'cardVault'));
/** Whether numbers can get into the vault, and from there to the card company. */
export const hasVault = (design: Design) => (swapsEarly(design) || connected(design, 'app', 'cardVault')) && connected(design, 'cardVault', 'link');
/** Whether your own servers never see a card number. */
export const numbersStayOut = (design: Design) => hasVault(design) && swapsEarly(design) && !connected(design, 'app', 'cardVault');
export const hasPipeline = (design: Design) => has(design, 'releases');
/** New code is tried by a few shops, or read by somebody else first. */
export const releasesSafely = (design: Design) => hasPipeline(design) && (get(design, 'releases', 'rollout') === 'few' || get(design, 'releases', 'checks') !== 'none');
