import type { ComponentType } from '../engine/component';

export const topic = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Publish-subscribe topic',
  summary: 'Passes on what happened. Every receiver gets its own copy of each message, and the sender does not wait for them.',
  icon: 'topic',
  rank: 26,
  sends: true,
  spot: { x: 620, y: 380 },
  startSeconds: 8,
  price: () => 0.5,
  priceNote: '$0.50',
  describe: () => 'New videos',
  defaults: {},
  fields: [],
  ...extra,
});
