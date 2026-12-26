import { choice } from '../../../../components/choice';
import { loadShedder } from '../../../../components/load-shedder';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { releaseGate } from '../../../../components/safety';
import { readyServers, scalingGroup } from '../../../../components/server-group';
import { allPass, checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { cardCompany, failedSignal, ledgerBook, paySignal, plainLink, reader, shoppers } from '../../company';

export interface SaleMetrics extends Metrics {
  /** Shoppers per minute who pay twice, or whose payment gets lost. */
  wrong: number;
  /** Whether shops can give money back, and see what they have. */
  shopsWork: boolean;
  /** Payments that the card companies get, compared with what they accept. */
  cardLoad: number;
  serverLoad: number;
  ledgerLoad: number;
}

/** Requests per second at midnight. Eight of them make one payment. */
export const RUSH = 32_000;
export const PER_PAYMENT = 8;
/** Payments per second that each company accepts from you. */
export const FIRST_LIMIT = 2500;
export const SECOND_LIMIT = 2000;
export const limits = { speedMs: 3000, errorRate: 0.01 };
export const SERVERS = [4, 6, 8, 10];
export const PEAKS = [12, 16, 20, 24];

const signals: Record<string, Signal<SaleMetrics>> = {
  speed: paySignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  wrong: {
    name: 'Payments that happen twice, or get lost',
    short: 'Wrong',
    on: 'link',
    value: (m) => m.wrong,
    text: (m) => `${Math.round(m.wrong).toLocaleString('en')} per minute`,
    limit: () => 0.9,
  },
  cardLoad: load('Load of the card companies', 'Cards', 'link', (m) => m.cardLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  ledgerLoad: load('Load of the ledger', 'Load', 'ledger', (m) => m.ledgerLoad),
  traffic: { name: 'Requests per second', short: 'Requests', on: 'shoppers', value: (m) => m.requests, text: (m) => Math.round(m.requests).toLocaleString('en') },
};

const second = { ...cardCompany(), name: 'Second card company', describe: () => `Accepts ${SECOND_LIMIT.toLocaleString('en')} per second` };

export const kit: Kit = {
  components: {
    shoppers: shoppers('5,000 requests per second', { summary: 'They have filled their baskets, and are waiting for the clock.' }),
    shedder: loadShedder({ first: 'extras', extras: 'Reports, receipts and statistics, and never payments or refunds', spot: { x: 190, y: 0 } }),
    app: scalingGroup(SERVERS, PEAKS, 'midnight', {
      defaults: { count: 6, switch: 'resend', full: 'refuse' },
      fields: [
        choice('switch', 'If one card company stops answering', { resend: 'Send its open payments to the other one', ask: 'Send new payments to the other one, and ask about the open ones' }),
        choice('full', 'If the card companies have no room', { refuse: 'Refuse the payment', later: 'Take the order, and let the payment wait in the queue' }),
      ],
      spot: { x: 220, y: 130 },
    }),
    ledger: ledgerBook({
      summary: 'The book of all money, on eight databases that share the work.',
      types: ['relational', 'document', 'keyValue', 'wideColumn'],
      defaults: { busy: 'one' },
      fields: [
        choice('busy', 'An account that changes all the time', { one: 'Is one account', split: 'Is split into 10 parts, and added up when you look', groups: 'Gets one line for each second, with everything in it' }, 5),
      ],
      spot: { x: 430, y: 390 },
    }),
    queue: queue({
      summary: 'Holds payments until a card company has room for them.',
      describe: () => 'Payments that wait',
      turns: '',
      defaults: { remove: 'taken' },
      fields: [choice('remove', 'Remove a payment', { taken: 'When it is sent to a card company', finished: 'When the card company has answered' })],
      spot: { x: 430, y: 260 },
    }),
    link: plainLink({ name: 'First card company link', spot: { x: 650, y: 60 } }),
    link2: plainLink({ name: 'Second card company link', summary: 'Calls another card company, which reaches the same cards.', spot: { x: 650, y: 260 } }),
    cards: cardCompany({ name: 'First card company', describe: () => `Accepts ${FIRST_LIMIT.toLocaleString('en')} per second`, spot: { x: 870, y: 60 } }),
    cards2: { ...second, spot: { x: 870, y: 260 } },
    releases: releaseGate('During the sale', { spot: { x: 220, y: 390 } }),
    monitoring: monitoring(['speed', 'errors'], { spot: { x: 0, y: 390 } }),
  },
  signals,
  ways: [
    way('shoppers', 'shedder', 'all requests'),
    way('shoppers', 'app', 'all requests'),
    way('shedder', 'app', 'the requests it lets through'),
    way('app', 'ledger', 'the lines of each payment', 'needed'),
    way('app', 'link', 'payments to approve'),
    way('app', 'link2', 'payments to approve'),
    way('app', 'queue', 'payments that have to wait'),
    way('queue', 'link', 'payments, as soon as there is room'),
    way('queue', 'link2', 'payments, as soon as there is room'),
    way('link', 'cards', 'one call for each payment'),
    way('link2', 'cards2', 'one call for each payment'),
  ],
  connected: (design, { from, to }) => (from === 'shoppers' && to === 'shedder' ? putInFront(design, 'shoppers', 'shedder') : design),
  holdsData: (design, id) => id === 'ledger' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: connected(design, 'shedder', 'app') ? ['shoppers', 'shedder'] : ['shoppers', 'app'], text: 'Shoppers cannot reach your servers yet' },
      { link: ['app', 'ledger'], text: 'Your servers need a ledger for the payments' },
    ]);
    if (check.blocking) return check;
    if (!usesFirst(design) && !usesSecond(design)) return { blocking: true, text: 'Your servers cannot reach any card company yet' };
    if (has(design, 'link') && !usesFirst(design)) return { blocking: false, text: 'No payment gets through your first card company link' };
    if (has(design, 'link2') && !usesSecond(design)) return { blocking: false, text: 'No payment gets through your second card company link' };
    if (connected(design, 'shoppers', 'shedder') && !sheds(design)) return { blocking: false, text: 'Some requests go around your load shedder' };
    if (get(design, 'app', 'full') === 'later' && !canWait(design)) return { blocking: false, text: 'Payments should wait, and there is no queue that leads to a card company' };
    if (has(design, 'queue') && !canWait(design)) return { blocking: false, text: 'Your queue is never used, because your servers refuse what they cannot send' };
    return check;
  },
};

export const get = reader(kit);
export const usesFirst = (design: Design) => connected(design, 'app', 'link') && connected(design, 'link', 'cards');
export const usesSecond = (design: Design) => connected(design, 'app', 'link2') && connected(design, 'link2', 'cards2');
export const sheds = (design: Design) => allPass(design, 'shoppers', 'shedder', 'app');
export const shedsExtras = (design: Design) => sheds(design) && get(design, 'shedder', 'order') === 'extras';
/** Whether payments without room at a card company have a place to wait. */
export const canWait = (design: Design) =>
  get(design, 'app', 'full') === 'later' &&
  connected(design, 'app', 'queue') &&
  ((usesFirst(design) && connected(design, 'queue', 'link')) || (usesSecond(design) && connected(design, 'queue', 'link2')));
export const isFrozen = (design: Design) => has(design, 'releases') && get(design, 'releases', 'tonight') === 'closed';
export const readyFor = (design: Design) => readyServers(settingsOf(kit, design, 'app'));
