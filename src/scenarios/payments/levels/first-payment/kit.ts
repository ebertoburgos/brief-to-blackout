import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { server } from '../../../../components/server';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { cardCompany, cardLink, failedSignal, paySignal, reader, records, shoppers } from '../../company';

export interface PaymentMetrics extends Metrics {
  /** Payments each minute that are made twice, or have a wrong amount. */
  wrong: number;
  serverLoad: number;
  databaseLoad: number;
}

/** Each payment opens a page, checks a price and saves a result, so it is many requests. */
export const REQUESTS = 100;
export const limits = { speedMs: 3000, errorRate: 0.01 };

const signals: Record<string, Signal<PaymentMetrics>> = {
  speed: paySignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  wrong: {
    name: 'Payments that do not match an order',
    short: 'Wrong',
    on: 'link',
    value: (m) => m.wrong,
    text: (m) => `${Math.round(m.wrong)} per minute`,
    limit: () => 0.9,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    shoppers: shoppers('5 payments per second'),
    app: server({
      summary: 'Runs your code: it shows the payment page, and answers when somebody presses Pay.',
      defaults: { press: 'each', order: 'charge' },
      fields: [
        choice('press', 'When somebody presses Pay again', { each: 'Start another payment', once: 'Show the payment that is under way for this order' }),
        choice('order', 'For each payment', { charge: 'Ask the card company, then save the answer', save: 'Save the payment, ask the card company, then save the answer' }),
      ],
      staysClosed: true,
      spot: { x: 220, y: 120 },
      locked: { name: '1 server', note: 'Several servers come in level 2' },
    }),
    link: cardLink({
      spot: { x: 460, y: 20 },
      defaults: { id: 'none', retry: 'again' },
      fields: [
        choice('id', 'Send along with each call', { none: 'Only the card and the amount', order: 'A payment number, the same one if you try again' }),
        choice('retry', 'When a call gets no answer', { again: 'Send the payment again', ask: 'Ask what became of it, before anything else' }),
      ],
    }),
    cards: cardCompany({ spot: { x: 700, y: 20 } }),
    database: records({
      summary: 'Holds shops, orders and payments.',
      chooserTitle: 'Choose a database for orders and payments',
      spot: { x: 460, y: 200 },
    }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('shoppers', 'app', 'orders and payments'),
    way('app', 'link', 'the payments to make', 'needed'),
    way('app', 'database', 'orders and payments', 'needed'),
    way('link', 'cards', 'one call for each payment'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check: (design) =>
    checkWiring(kit, design, [
      { link: ['shoppers', 'app'], text: 'Shoppers cannot reach a server yet' },
      { link: ['app', 'database'], text: 'Your server needs a database to save payments' },
      { link: ['app', 'link'], text: 'Your server cannot ask for any money yet' },
      { link: ['link', 'cards'], text: 'Nobody calls the card company yet' },
    ]),
};

export const get = reader(kit);
