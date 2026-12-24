import type { ComponentType } from '../engine/component';

/** Where requests come from. It is on the canvas from the start. */
export const users = (name: string, summary: string, amount: string, extra: Partial<ComponentType> = {}): ComponentType => ({
  name,
  summary,
  icon: 'viewers',
  rank: 0,
  sends: true,
  fixed: true,
  spot: { x: 0, y: 120 },
  startSeconds: 0,
  price: () => 0,
  priceNote: '',
  describe: () => amount,
  defaults: {},
  fields: [],
  ...extra,
});
