import type { ComponentType } from '../engine/component';

export const fileStorage = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'File storage',
  summary: 'Holds large files and sends them straight to users.',
  icon: 'storage',
  rank: 40,
  spot: { x: 440, y: 40 },
  startSeconds: 5,
  price: () => 0.5,
  priceNote: '$0.50',
  describe: () => 'Files',
  defaults: {},
  fields: [],
  ...extra,
});
