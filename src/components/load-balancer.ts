import type { ComponentType } from '../engine/component';

export const loadBalancer = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Load balancer',
  summary: 'Shares requests between servers by their size, and skips a server that stops answering. It runs on several machines itself.',
  icon: 'balancer',
  rank: 10,
  sends: true,
  spot: { x: 200, y: 120 },
  startSeconds: 5,
  price: () => 0.5,
  priceNote: '$0.50',
  describe: (_, design, id) => {
    const servers = design.connections.filter((link) => link.from === id).length;
    return `${servers} ${servers === 1 ? 'server' : 'servers'}`;
  },
  defaults: {},
  fields: [],
  ...extra,
});
