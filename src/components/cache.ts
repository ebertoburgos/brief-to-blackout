import type { ComponentType } from '../engine/component';

export const cache = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Cache',
  summary: 'Remembers recent answers in memory, so the database does not work them out again. It is empty after a restart.',
  icon: 'cache',
  rank: 30,
  spot: { x: 620, y: 40 },
  startSeconds: 5,
  price: () => 0.7,
  priceNote: '$0.70',
  describe: () => 'Recent answers',
  defaults: {},
  fields: [],
  ...extra,
});
