import type { LevelInfo, Scenario } from '../format';

const levels: LevelInfo[] = [
  {
    id: 'first-posts',
    number: 1,
    name: 'First posts',
    chapter: 'Share with friends',
    difficulty: 1,
    situation: '2,000 people in one town, 100 feeds per second',
    teaches: 'Small pages, photos in the right place, and likes that count once',
    unlocks: ['App server', 'File storage', 'Database', 'Monitoring'],
    load: () => import('./levels/first-posts/level'),
  },
];

export default {
  id: 'social-media',
  order: 5,
  icon: 'social',
  name: 'Social media',
  need: 'Give everybody a feed of what their friends do, from one small town to the whole world.',
  challenge: 'One post for millions of feeds, private things that must stay private, and people who do not play fair',
  levels,
} satisfies Scenario;
