import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget, speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { get, kit, limits, usesStorage, type PostMetrics } from './kit';
import { mainLesson } from './lessons';
import { PostsRun } from './simulation';

const CAUSES = ['databaseLoad', 'serverLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'storage') && !usesStorage(design)) wrong.push('File storage: not used');
  if (!usesStorage(design)) wrong.push('Database: used for photos');
  if (design.parts.database?.settings.type === 'keyValue') wrong.push('Key-value database: used for searches');
  return wrong;
}

export default {
  kit,
  budget: 5.6,
  pass: 0.45,
  problems: {
    askEach: 'Careless release that asks for every author',
    doubleTap: 'Likes that arrive twice',
    festival: 'Photos of the town festival',
    popularPost: 'Lost dog that everybody shares',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'askEach', at: 35 },
        { kind: 'doubleTap', at: 95 },
        { kind: 'festival', at: 155 },
      ],
      ['popularPost'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [{ kind: 'doubleTap', at: 40 }] },
  createRun: (design, plan) => new PostsRun(design, plan),
  wrongParts,

  mission: 'Open a small social network for one town, and keep every feed quick and light.',
  request:
    'Our town needs a place of its own! People post photos, follow their friends, and like things. We expect 2,000 people online at once. A feed must open within half a second, almost never fail, and use at most 2 MB, because many of us pay for our data.',
  questionLimit: 3,
  questions: [
    {
      id: 'likes',
      text: 'What do people care about most in a post?',
      answer: 'The likes, of course! They have to be honest. One person, one like. The bakery and the butcher count them every evening.',
      reveals: 'once',
    },
    { id: 'old', text: 'How far back do people read?', answer: 'Hardly anybody looks at more than the first 20 posts. But the old ones must still be there.' },
    { id: 'who', text: 'Whose posts does somebody see?', answer: 'Those of the people they follow, newest first. So you look up who they follow, and then their posts.' },
    { id: 'other', text: 'Is this for other towns as well?', answer: 'Let us start with ours. If it works, everybody will want it!' },
    { id: 'colour', text: 'Which colour should the app have?', answer: 'Green, like our football team. My nephew is on it.' },
  ],
  estimate: {
    question: 'How much must a phone load for 20 photos, as they were taken?',
    intro: 'A phone takes photos that are much larger than its own screen. Before you send them to everybody, work out *how much data one feed uses*.',
    given: [
      { value: '20', name: 'photos in a feed' },
      { lead: 'times', value: '4 MB', name: 'for each photo' },
    ],
    result: { lead: 'which makes', name: 'megabytes' },
    example: 'A smaller example: 3 songs of 5 MB each are 15 MB.',
    answer: 80,
    options: [
      { value: 5, feedback: 'You divided. Every photo has to be loaded, so multiply 20 by 4.' },
      { value: 24, feedback: 'You added. Each of the 20 photos is 4 MB, so multiply.' },
      { value: 80, feedback: 'Right. 20 × 4 MB = 80 MB, and only 2 MB are allowed. So a photo in a feed can be 0.1 MB at most.' },
      { value: 800, feedback: 'One zero too many. 20 × 4 = 80.' },
    ],
    unit: 'MB',
    summary: '20 photos × 4 MB = 80 MB for one feed, and only 2 MB are allowed.',
    target: 'A feed with large photos',
  },
  riskLimit: 3,
  risks: [
    { id: 'each', text: 'One feed becomes many questions to the database', problem: 'askEach' },
    { id: 'again', text: 'A phone sends the same thing twice', problem: 'doubleTap' },
    { id: 'photos', text: 'Everybody posts photos at the same time', problem: 'festival' },
    { id: 'popular', text: 'One post is suddenly popular', problem: 'popularPost' },
    { id: 'region', text: 'A whole continent loses its connection' },
    { id: 'pay', text: 'A payment is made twice' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, CAUSES, (design) =>
      get(design, 'app', 'page') === 'all' ? { text: 'How many posts does somebody read before they stop? How many does your server look up?', on: 'app' } : undefined,
    ),
    errorTarget(MANY, CAUSES, (design) => (usesStorage(design) ? undefined : { text: 'Large photos sit between small records. Is that the right place?', on: 'database' })),
    {
      id: 'light',
      name: 'Data for one feed',
      value: 'At most 2 MB',
      requirement: 'A feed uses at most 2 MB',
      known: true,
      watch: {
        signal: 'feedMb',
        title: 'Feeds use too much data',
        detail: (metrics) => `One feed is ${(metrics as PostMetrics).feedMb.toFixed(0)} MB. The target is 2 MB.`,
        causes: [],
        question: () => ({ text: 'How many photos does a feed have, and how large must they be on a phone?', on: 'app' }),
      },
    },
    { id: 'once', name: 'Likes', value: 'Each person counts once', requirement: 'Each person’s like counts once', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [
    { text: 'Drag the app server next to the people', touch: 'Tap the app server below to add it', on: 'app', done: (design) => has(design, 'app') },
    { text: 'Pull a line from the people to the server', touch: 'Tap the people, then Connect, then the server', on: 'people', done: (design) => connected(design, 'people', 'app') },
    { text: 'Click the app server to see its settings', touch: 'Tap the app server to see its settings', on: 'app', done: (_, opened) => opened.has('app') },
  ],
  toDo: [
    { text: 'Connect the people to an app server', on: 'app', done: (design) => connected(design, 'people', 'app') },
    { text: 'Decide where posts and photos are kept', done: (design) => connected(design, 'app', 'database') && usesStorage(design) },
    { text: 'Open the server and decide what a feed has', on: 'app', done: (_, opened) => opened.has('app') },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New posts and likes, about 25 a second' },
    { name: 'Reads', text: 'One account when somebody opens the app' },
    { name: 'Searches', text: 'The newest posts of everybody you follow, 100 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, feedMb, serverLoad, databaseLoad } = metrics as PostMetrics;
    return `Feeds took ${Math.round(speedMs)} ms and ${feedMb.toFixed(0)} MB, and ${(errorRate * 100).toFixed(1)}% of requests failed. The server was at ${percent(serverLoad)} load and the database at ${percent(databaseLoad)}.`;
  },
} satisfies Level;
