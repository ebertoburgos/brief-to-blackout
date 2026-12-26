import type { Scenario } from '../format';

export default {
  id: 'trading-exchange',
  order: 5,
  icon: 'trading',
  name: 'Trading exchange',
  need: 'Match buyers with sellers in the right order, and never lose an order.',
  challenge: 'Strict ordering, tiny delays, and proof of every trade',
  levels: [],
} satisfies Scenario;
