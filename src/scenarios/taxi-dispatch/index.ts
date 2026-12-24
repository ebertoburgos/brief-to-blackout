import type { Scenario } from '../format';

export default {
  id: 'taxi-dispatch',
  order: 2,
  icon: 'taxi',
  name: 'Taxi dispatch',
  need: 'Match each rider with a driver nearby, while both keep moving.',
  challenge: 'Live locations, and two riders who want the same car',
  levels: [],
} satisfies Scenario;
