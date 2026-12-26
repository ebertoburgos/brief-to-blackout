import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { webhookSender } from '../../../../components/payments';
import { queue } from '../../../../components/queue';
import { changeFeed } from '../../../../components/search-index';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { reader, waiting } from '../../company';

export interface MessageMetrics extends Metrics {
  /** Seconds until 95 of 100 messages have arrived. */
  delay: number;
  /** Messages per minute that no shop will ever get. */
  lost: number;
  /** Orders per minute that a shop sends, or keeps, because of a wrong message. */
  mistakes: number;
  senderLoad: number;
}

export const MESSAGES = 800;
export const PER_SENDER = 200;
export const limits = { delay: 30 };
export const SENDERS = [2, 4, 8, 12, 16];

const signals: Record<string, Signal<MessageMetrics>> = {
  delay: {
    name: 'Time until a shop knows',
    short: 'Arrives',
    on: 'shops',
    value: (m) => Math.min(m.delay, 4 * limits.delay),
    text: (m) => waiting(m.delay),
    limit: () => limits.delay,
  },
  lost: {
    name: 'Messages that got lost',
    short: 'Lost',
    on: 'payments',
    value: (m) => m.lost,
    text: (m) => `${Math.round(m.lost)} per minute`,
    limit: () => 0.9,
  },
  mistakes: {
    name: 'Orders that a shop gets wrong',
    short: 'Mistakes',
    on: 'shops',
    value: (m) => m.mistakes,
    text: (m) => `${Math.round(m.mistakes)} per minute`,
    limit: () => 0.9,
  },
  senderLoad: load('Load of the webhook sender', 'Load', 'webhook', (m) => m.senderLoad),
};

export const kit: Kit = {
  components: {
    payments: {
      ...users('Payments', 'All that you have built so far. It takes payments, and writes them into the ledger.', '800 changes per second', { spot: { x: 0, y: 120 } }),
      icon: 'payments',
    },
    shops: {
      ...users('Shop systems', 'Computers of 5,000 shops. Each one waits for your message before it sends the goods. You cannot repair them.', '5,000 systems', { spot: { x: 860, y: 120 }, rank: 60 }),
      sends: false,
      icon: 'partner',
    },
    feed: changeFeed({
      summary: 'Reads each new line in the ledger, in order, and passes it on. It remembers how far it got, so nothing is left out.',
      describe: () => 'Every new line',
      rank: 20,
      spot: { x: 220, y: 0 },
    }),
    queue: queue({
      summary: 'Holds messages until the sender is free, so a payment does not wait for a shop.',
      describe: ({ save }) => (save === 'together' ? 'Saved with the payment' : 'After the payment'),
      turns: '',
      defaults: { save: 'after', remove: 'taken' },
      fields: [
        choice('save', 'A message is written', { after: 'Right after the payment is saved', together: 'Together with the payment, or not at all' }),
        choice('remove', 'Remove a message', { taken: 'When the sender takes it', finished: 'When the shop has answered' }),
      ],
      spot: { x: 420, y: 230 },
    }),
    webhook: webhookSender({ counts: SENDERS, them: 'shop', spot: { x: 640, y: 120 }, facts: ({ count }) => [{ name: 'Together', value: `${((count as number) * PER_SENDER).toLocaleString('en')} messages per second` }] }),
    monitoring: monitoring(['delay', 'lost'], { spot: { x: 0, y: 340 } }),
  },
  signals,
  ways: [
    way('payments', 'feed', 'each new line in the ledger'),
    way('payments', 'queue', 'a message for each change'),
    way('payments', 'webhook', 'a message, while the shopper waits'),
    way('feed', 'queue', 'a message for each new line'),
    way('feed', 'webhook', 'a message for each new line'),
    way('queue', 'webhook', 'the messages, one at a time'),
    way('webhook', 'shops', 'the messages, over the internet'),
  ],
  check(design) {
    if (!connected(design, 'webhook', 'shops')) return { blocking: true, text: 'Nobody calls the shops yet' };
    const found = routes(design);
    if (found.length === 0) return { blocking: true, text: 'Your sender does not hear about payments yet' };
    const check = checkWiring(kit, design, []);
    if (check.blocking) return check;
    if (found.length > 1) return { blocking: false, text: 'Payments reach your sender in two ways, so shops hear everything twice' };
    if (['feed', 'queue'].some((id) => has(design, id) && !found[0].includes(id))) return { blocking: false, text: 'Some of your parts are not on the way to the shops' };
    return check;
  },
};

export const get = reader(kit);

/** Every way from a payment to the sender, each as the list of parts in between. */
export function routes(design: Design, from = 'payments', passed: string[] = []): string[][] {
  return design.connections
    .filter((link) => link.from === from)
    .flatMap(({ to }) => (to === 'webhook' ? [passed] : ['feed', 'queue'].includes(to) ? routes(design, to, [...passed, to]) : []));
}
const uses = (design: Design, id: string) => routes(design).some((passed) => passed.includes(id));
export const usesFeed = (design: Design) => uses(design, 'feed');
export const usesQueue = (design: Design) => uses(design, 'queue');
/** Whether a payment that is saved always leads to a message. */
export const leavesNothingOut = (design: Design) => usesFeed(design) || (usesQueue(design) && get(design, 'queue', 'save') === 'together');
/** Whether a message is still somewhere when a machine of the sender stops. */
export const keepsMessages = (design: Design) => (usesQueue(design) ? get(design, 'queue', 'remove') === 'finished' : usesFeed(design));
export const ownLines = (design: Design) => get(design, 'webhook', 'lines') === 'each';
