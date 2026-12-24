import type { ComponentType } from '../engine/component';

export const locationIndex = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Location index',
  summary: 'Keeps positions in memory, sorted by place, so it finds what is nearby without looking at everything.',
  icon: 'locations',
  rank: 40,
  spot: { x: 440, y: 40 },
  startSeconds: 5,
  price: () => 0.9,
  priceNote: '$0.90',
  describe: () => 'Positions',
  defaults: {},
  fields: [],
  ...extra,
});
