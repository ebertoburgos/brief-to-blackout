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
  {
    id: 'home-feed',
    number: 2,
    name: 'Home feed',
    chapter: 'Share with friends',
    difficulty: 2,
    situation: '5,000 feeds per second, and 250 new posts',
    teaches: 'Doing the work when somebody posts instead of when somebody reads',
    unlocks: ['App servers', 'Feed store', 'Queue', 'Feed builders'],
    load: () => import('./levels/home-feed/level'),
  },
  {
    id: 'the-star',
    number: 3,
    name: 'The star',
    chapter: 'Share with friends',
    difficulty: 3,
    situation: 'One singer with 10 million followers, among people with 200',
    teaches: 'Treating a few very large accounts differently, and fair queues',
    unlocks: ['CDN', 'Cache'],
    load: () => import('./levels/the-star/level'),
  },
  {
    id: 'only-for-friends',
    number: 4,
    name: 'Only for friends',
    chapter: 'Trust and safety',
    difficulty: 3,
    situation: 'Private posts, blocked people, and copies in five places',
    teaches: 'Checking who may see what, and deleting something everywhere',
    unlocks: ['Search index', 'Change feed'],
    load: () => import('./levels/only-for-friends/level'),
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
