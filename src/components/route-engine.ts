import type { ComponentType } from '../engine/component';
import { choice } from './choice';

export const ROUTE_PRICE = 1;
/** Machines that know every street. `counts` are the group sizes the player can choose. */
export const routeEngine = (extra: Partial<ComponentType> & { counts: number[] }): ComponentType => {
  const { counts, ...rest } = extra;
  return {
    name: 'Route engine',
    summary: 'Keeps a map of all streets in memory, and finds the quickest way between two places.',
    icon: 'route',
    rank: 45,
    spot: { x: 640, y: 40 },
    startSeconds: 8,
    price: ({ count }) => (count as number) * ROUTE_PRICE,
    priceNote: `$${ROUTE_PRICE.toFixed(2)} each`,
    describe: ({ count, traffic }) => `${count} machines, ${traffic === 'live' ? 'live traffic' : 'empty streets'}`,
    defaults: { count: counts[0], traffic: 'limits' },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * ROUTE_PRICE).toFixed(2)} per hour` })),
      },
      choice('traffic', 'How fast is each street', { limits: 'The speed limit on its sign', live: 'How fast cars drive there right now' }),
    ],
    ...rest,
  };
};
