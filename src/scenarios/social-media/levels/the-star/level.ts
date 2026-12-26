import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget, speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { isFair, kit, limits, pulls, starSeconds, usesCache, usesCdn, waiting, type StarMetrics } from './kit';
import { mainLesson } from './lessons';
import { StarRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cdn') && !usesCdn(design)) wrong.push('CDN: not used');
  if (has(design, 'cache') && !usesCache(design)) wrong.push('Cache: not used');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single posts');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    {
      app: { count: 8 },
      database: { type: 'relational', size: 'M' },
      storage: {},
      feeds: {},
      queue: { remove: 'finished' },
      builders: { count: 8 },
      monitoring: {},
    },
    [['people', 'app'], ['app', 'database'], ['app', 'storage'], ['app', 'feeds'], ['app', 'queue'], ['queue', 'builders'], ['builders', 'feeds']],
  ),
  budget: 37,
  problems: {
    starPost: 'One post for ten million people',
    comments: 'Post with 400,000 comments',
    concert: 'Concert that everybody talks about',
    newName: 'New name in millions of feeds',
    repeatedJobs: 'Careless release that repeats every job',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'starPost', at: 30 },
        { kind: 'comments', at: 95 },
        { kind: 'concert', at: 160 },
      ],
      ['newName', 'repeatedJobs'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new StarRun(design, plan),
  wrongParts,

  mission: 'Welcome a star with ten million followers, without making everybody else wait.',
  request:
    'You will not believe who just signed up! The singer, yes, that one. She has ten million followers, and she posts all the time. Her fans must see each post within a minute. Feeds still open within 300 ms, and there may be no errors. My phone will not stop ringing!',
  questionLimit: 3,
  questions: [
    {
      id: 'others',
      text: 'What about everybody who is not a star?',
      answer: 'They were here first! If I tell my friends where we meet, they must know within 10 seconds, even if she has just posted.',
      reveals: 'friends',
    },
    { id: 'more', text: 'How many people have that many followers?', answer: 'About a hundred have more than 100,000. All the others have a few hundred.' },
    { id: 'open', text: 'Do all ten million open the app at once?', answer: 'No, over the whole evening. But we never know who comes next.' },
    { id: 'photos', text: 'Does she post photos?', answer: 'Nothing but photos! Everybody all over the country loads the same ones.' },
    { id: 'sing', text: 'Will she sing for us?', answer: 'She may do a live concert from her kitchen. I will not sleep until then.' },
  ],
  estimate: {
    question: 'How long do ten feed builders need for one post of the star?',
    intro: 'Your feed builders write each new post into the feed of *every follower*. That was fine for 200 followers. Now work it out for ten million.',
    given: [
      { value: '10,000,000', name: 'followers' },
      { lead: 'and the builders write into', value: '100,000', name: 'feeds per second' },
    ],
    result: { lead: 'so it takes', name: 'seconds' },
    example: 'A smaller example: 600 envelopes, at 20 per minute, take 30 minutes.',
    answer: 100,
    options: [
      { value: 10, feedback: 'One zero too few. 10,000,000 ÷ 100,000 = 100.' },
      { value: 100, feedback: 'Right. That is longer than the minute she has, and meanwhile no other post gets through.' },
      { value: 1_000, feedback: 'One zero too many. 10,000,000 ÷ 100,000 = 100.' },
      { value: 100_000, feedback: 'That is how many feeds they write in one second.' },
    ],
    unit: 'seconds',
    summary: '10,000,000 followers ÷ 100,000 feeds per second = 100 seconds for one post.',
    target: 'One post, with ten builders',
  },
  riskLimit: 3,
  risks: [
    { id: 'fans', text: 'One post means millions of writes', problem: 'starPost' },
    { id: 'comments', text: 'One post has far too much under it', problem: 'comments' },
    { id: 'crowd', text: 'Everybody comes at the same moment', problem: 'concert' },
    { id: 'copies', text: 'Something changes that you copied a million times', problem: 'newName' },
    { id: 'again', text: 'A release adds the same work again and again', problem: 'repeatedJobs' },
    { id: 'report', text: 'A report is ready too late' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, CAUSES, (design) =>
      pulls(design) && !usesCache(design) ? { text: 'Every feed now asks for the newest posts of the star. Who answers that?', on: 'database' } : undefined,
    ),
    errorTarget(MANY, CAUSES, (design) => (usesCdn(design) ? undefined : { text: 'Everybody loads the same photos from your own servers. Is anybody closer?', on: 'app' })),
    {
      id: 'star',
      name: 'Posts of the star',
      value: 'With all fans within a minute',
      requirement: 'All fans see her post within a minute',
      known: true,
      watch: {
        signal: 'starDelay',
        title: 'Fans hear about it too late',
        detail: (metrics) => `The last fan sees her post after ${waiting((metrics as StarMetrics).starDelay)}. The target is one minute.`,
        causes: ['friendDelay'],
        question: () => ({ text: 'Must her post be written ten million times?', on: 'builders' }),
      },
    },
    {
      id: 'friends',
      name: 'Posts of friends',
      value: 'Within 10 seconds, always',
      requirement: 'Posts of friends within 10 seconds, always',
      known: false,
      watch: {
        signal: 'friendDelay',
        title: 'Friends wait behind the star',
        detail: (metrics) => `A post to 200 friends takes ${waiting((metrics as StarMetrics).friendDelay)}. The target is 10 seconds.`,
        causes: ['starDelay'],
        question: (design) => (isFair(design) || pulls(design) ? undefined : { text: 'Which post does a builder take first?', on: 'queue' }),
      },
    },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide how a post of the star gets into ten million feeds', done: (design) => pulls(design) || starSeconds(design) <= limits.starDelay },
    { text: 'Make sure that nobody else waits behind her', done: (design) => pulls(design) || isFair(design) },
    { text: 'Decide who sends out the photos', done: usesCdn },
    { text: 'Open the settings of your feed builders', on: 'builders', done: (_, opened) => opened.has('builders') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: '200 new posts every second' },
    { name: 'Reads', text: 'Single posts and accounts, whatever the cache does not have' },
    { name: 'Searches', text: 'A few each second, for feeds that are not ready' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, starDelay, friendDelay, serverLoad, databaseLoad } = metrics as StarMetrics;
    return `Feeds took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. A post of the star needed ${waiting(starDelay)}, and one of a friend ${waiting(friendDelay)}. The servers were at ${percent(serverLoad)} load and the database at ${percent(databaseLoad)}.`;
  },
} satisfies Level;
