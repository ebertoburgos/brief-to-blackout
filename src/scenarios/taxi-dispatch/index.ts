import type { Scenario } from '../format';

export default {
  id: 'taxi-dispatch',
  order: 2,
  icon: 'taxi',
  name: 'Taxi dispatch',
  need: 'Match each rider with a driver nearby, while both keep moving.',
  challenge: 'Live locations, and two riders who want the same car',
  levels: [
    {
      id: 'first-rides',
      number: 1,
      name: 'First rides',
      chapter: 'Find a driver',
      difficulty: 2,
      situation: '2,000 drivers, 500 position updates per second',
      teaches: 'Data that changes all the time, positions that get old, and two people who want the same thing',
      unlocks: ['Dispatch server', 'Location index', 'Database', 'Monitoring'],
      load: () => import('./levels/first-rides/level'),
    },
  ],
} satisfies Scenario;
