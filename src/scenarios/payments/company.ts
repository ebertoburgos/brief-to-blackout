import { partnerConnector } from '../../components/delivery';
import { users } from '../../components/users';
import type { ComponentType } from '../../engine/component';
import type { Target } from '../../engine/level';
import { percent, type Metrics, type Signal } from '../../engine/signal';

export { databaseLoad, records } from '../../components/database';
export { reader } from '../../engine/building';

/** Shared by the levels of this scenario. */

/** After this long, a shopper closes the page. */
export const GIVE_UP_MS = 10_000;
export const payTime = (ms: number) => (ms >= GIVE_UP_MS ? 'over 10 s' : `${(ms / 1000).toFixed(1)} s`);

export const shoppers = (amount: string, extra: Partial<ComponentType> = {}) =>
  users('Shoppers', 'People who pay in the online shops of your customers.', amount, extra);

/** Another company, so it is always there and cannot be changed. */
export const cardCompany = (extra: Partial<ComponentType> = {}): ComponentType => ({
  ...users('Card company', 'Asks the bank of the shopper, and says yes or no. Now and then, a call to it gets no answer.', 'Another company', { spot: { x: 850, y: 40 }, rank: 60 }),
  sends: false,
  icon: 'card',
  ...extra,
});

export const cardLink = (extra: Partial<ComponentType> = {}): ComponentType =>
  partnerConnector({
    name: 'Card company link',
    summary: 'Calls the card company for each payment, and hears yes, no, or nothing.',
    describe: ({ id }) => (id === 'order' ? 'With payment numbers' : 'Without numbers'),
    spot: { x: 640, y: 40 },
    ...extra,
  });

export const paySignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Time to pay',
  short: 'Pay in',
  on: 'shoppers',
  value: (m) => m.speedMs,
  text: (m) => payTime(m.speedMs),
  limit: () => limit,
});
export const failedSignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Failed payments',
  short: 'Failed',
  on: 'shoppers',
  value: (m) => m.errorRate,
  text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
  limit: () => limit,
});

type Watch = NonNullable<Target['watch']>;
export const payTarget = (limit: number, causes: string[], question?: Watch['question']): Target => ({
  id: 'speed',
  name: 'Paying',
  value: `Within ${limit / 1000} seconds`,
  requirement: `Paying within ${limit / 1000} seconds`,
  known: true,
  watch: {
    signal: 'speed',
    title: 'Shoppers wait too long',
    detail: ({ speedMs }) => `${speedMs >= GIVE_UP_MS ? 'They give up after 10 seconds' : `A payment takes ${payTime(speedMs)}`}. The target is ${limit / 1000} seconds.`,
    causes,
    question,
  },
});
export const failedTarget = (causes: string[], question?: Watch['question']): Target => ({
  id: 'errors',
  name: 'Failed payments',
  value: 'Under 1%',
  requirement: 'Failed payments under 1%',
  known: true,
  watch: {
    signal: 'errors',
    title: 'Shoppers cannot pay',
    detail: ({ errorRate }) => `${percent(errorRate)} of the payments fail. The target is under 1%.`,
    causes,
    question,
  },
});
