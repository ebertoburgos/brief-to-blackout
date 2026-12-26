import type { LevelInfo, Scenario } from '../format';

const levels: LevelInfo[] = [
  {
    id: 'first-rides',
    number: 1,
    name: 'First rides',
    chapter: 'Find a driver',
    difficulty: 1,
    situation: '2,000 drivers, 500 position updates per second',
    teaches: 'Data that changes all the time, positions that get old, and two people who want the same thing',
    unlocks: ['Dispatch server', 'Location index', 'Database', 'Monitoring'],
    load: () => import('./levels/first-rides/level'),
  },
  {
    id: 'live-map',
    number: 2,
    name: 'Where is my taxi?',
    chapter: 'Find a driver',
    difficulty: 2,
    situation: '30,000 riders look at a map with 6,000 moving taxis',
    teaches: 'Sending news instead of being asked, open connections, and what happens when they all break at once',
    unlocks: ['Connection servers', 'Publish-subscribe topic'],
    load: () => import('./levels/live-map/level'),
  },
];

export default {
  id: 'taxi-dispatch',
  order: 2,
  icon: 'taxi',
  name: 'Taxi dispatch',
  need: 'Match each rider with a driver nearby, while both keep moving.',
  challenge: 'Live locations, and two riders who want the same car',
  levels,
} satisfies Scenario;
