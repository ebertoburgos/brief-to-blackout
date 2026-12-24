import type { ComponentType } from '../engine/component';

export const searchIndex = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Search index',
  summary: 'Finds texts by their words, even misspelled ones. It holds a copy, so something has to keep it up to date.',
  icon: 'search',
  rank: 45,
  spot: { x: 830, y: 280 },
  startSeconds: 10,
  price: () => 1.2,
  priceNote: '$1.20',
  describe: (_, design, id) => (design.connections.some((link) => link.to === id && link.from === 'changeFeed') ? 'Updated all the time' : 'Updated every night'),
  defaults: {},
  fields: [],
  ...extra,
});

export const changeFeed = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Change feed',
  summary: 'Reads every change from the database and passes it on, so copies elsewhere stay up to date.',
  icon: 'feed',
  rank: 42,
  sends: true,
  spot: { x: 830, y: 160 },
  startSeconds: 8,
  price: () => 0.4,
  priceNote: '$0.40',
  describe: () => 'Every change',
  defaults: {},
  fields: [],
  ...extra,
});
