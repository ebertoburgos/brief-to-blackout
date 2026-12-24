import type { ComponentType, Settings } from '../engine/component';

export interface WorkerSettings extends Settings {
  count: number;
}
export const WORKER_PRICE = 0.3;

/** A group of machines that do slow work. `counts` are the group sizes the player can choose. */
export const workers = (extra: Partial<ComponentType> & { counts: number[] }): ComponentType => {
  const { counts, ...rest } = extra;
  return {
    name: 'Workers',
    summary: 'Machines that do slow work in the background.',
    icon: 'workers',
    rank: 35,
    sends: true,
    spot: { x: 830, y: 380 },
    startSeconds: 5,
    price: ({ count }) => (count as number) * WORKER_PRICE,
    priceNote: `$${WORKER_PRICE.toFixed(2)} each`,
    describe: ({ count }) => `${count} machines`,
    defaults: { count: counts[0] },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * WORKER_PRICE).toFixed(2)} per hour` })),
      },
    ],
    ...rest,
  };
};
