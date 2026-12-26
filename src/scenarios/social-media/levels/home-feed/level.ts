import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget, speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { builtBy, capacity, get, kit, limits, usesFeeds, waiting, type FeedMetrics } from './kit';
import { mainLesson } from './lessons';
import { FeedRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'feeds') && !usesFeeds(design)) wrong.push('Feed store: no server reads it');
  if (has(design, 'builders') && builtBy(design) === 'servers') wrong.push('Feed builders: no work reaches the feeds');
  if (has(design, 'queue') && builtBy(design) === 'servers') wrong.push('Queue: not used');
  const { type } = design.parts.database?.settings ?? {};
  if (type === 'columnar') wrong.push('Column-storage database: used for single posts');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 4 }, database: { type: 'relational', size: 'M' }, storage: {}, monitoring: {} },
    [['people', 'app'], ['app', 'database'], ['app', 'storage']],
  ),
  budget: 21,
  pass: 0.45,
  problems: {
    builderStops: 'Posts that get lost on the way',
    match: 'Everybody posts about the match',
    emptyStore: 'Feed store that starts empty',
    impatientApp: 'Careless app that never stops asking',
    twice: 'Posts that appear twice',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'builderStops', at: 35 },
        { kind: 'match', at: 90 },
        { kind: 'emptyStore', at: 160 },
      ],
      ['impatientApp', 'twice'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [{ kind: 'builderStops', at: 40 }] },
  createRun: (design, plan) => new FeedRun(design, plan),
  wrongParts,

  mission: 'Open 5,000 feeds every second, and show new posts within 10 seconds.',
  request:
    'Now the whole country wants to join! People open 5,000 feeds every second, and each time your database looks up everybody they follow. It is on its knees. A feed must open within 300 ms, without errors, and a new post must be in every follower’s feed within 10 seconds.',
  questionLimit: 3,
  questions: [
    {
      id: 'own',
      text: 'What do people do right after they post?',
      answer: 'They look at it, of course! If they do not see their own post at once, they think it is lost and post it again.',
      reveals: 'own',
    },
    { id: 'ratio', text: 'How many people read, and how many post?', answer: 'For every new post, twenty feeds are opened. Most people only read.' },
    { id: 'sleep', text: 'Do all accounts still come back?', answer: 'About half of them came this month. The others have not been here for ages.' },
    { id: 'order', text: 'In which order do posts appear?', answer: 'The newest first. Nothing clever, please.' },
    { id: 'long', text: 'How long may a post be?', answer: 'Long enough for a cake recipe. That was the first thing people asked for.' },
  ],
  estimate: {
    question: 'How many feeds change every second, if each post is added to all of them?',
    intro: 'You can put a feed together when somebody *reads* it, or add each post to all feeds when somebody *writes* it. The second way makes reading easy. This is how much there is to write.',
    given: [
      { value: '250', name: 'new posts per second' },
      { lead: 'times', value: '200', name: 'followers for each person' },
    ],
    result: { lead: 'so you write into', name: 'feeds per second' },
    example: 'A smaller example: 3 letters to 10 friends each are 30 envelopes.',
    answer: 50_000,
    options: [
      { value: 450, feedback: 'You added. Every post goes to 200 people, so multiply.' },
      { value: 5_000, feedback: 'One zero too few. 250 × 200 = 50,000. And 5,000 is how many feeds are opened.' },
      { value: 50_000, feedback: 'Right. 250 × 200 = 50,000. One feed builder writes 10,000 per second. If you only keep feeds of active people, it is half of that.' },
      { value: 500_000, feedback: 'One zero too many. 250 × 200 = 50,000.' },
    ],
    unit: 'per second',
    summary: '250 posts × 200 followers = 50,000 feeds to write into every second.',
    target: 'Feeds to write into',
  },
  riskLimit: 3,
  risks: [
    { id: 'lost', text: 'A machine stops in the middle of its work', problem: 'builderStops' },
    { id: 'many', text: 'Many more posts than usual', problem: 'match' },
    { id: 'memory', text: 'Something that lives in memory is gone after a restart', problem: 'emptyStore' },
    { id: 'phones', text: 'Phones ask far too often', problem: 'impatientApp' },
    { id: 'twice', text: 'The same work is done twice', problem: 'twice' },
    { id: 'model', text: 'A model learns the wrong thing' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, CAUSES, (design) =>
      usesFeeds(design) ? undefined : { text: 'The same feed is put together again each time. Who could do that once?', on: 'database' },
    ),
    errorTarget(MANY, CAUSES),
    {
      id: 'fresh',
      name: 'New posts',
      value: 'In every feed within 10 seconds',
      requirement: 'New posts in every feed within 10 seconds',
      known: true,
      watch: {
        signal: 'feedDelay',
        title: 'New posts reach feeds too late',
        detail: (metrics) => `A post is in the last feed after ${waiting((metrics as FeedMetrics).feedDelay)}. The target is 10 seconds.`,
        causes: ['serverLoad'],
        question: (design) =>
          builtBy(design) === 'servers'
            ? { text: 'Who writes 50,000 feeds a second, while people wait for an answer?', on: 'app' }
            : { text: 'How many feeds does one builder write each second?', on: 'builders' },
      },
    },
    { id: 'own', name: 'Your own post', value: 'You see it at once', requirement: 'People see their own post at once', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide when a feed is put together: before somebody opens it, or at that moment', done: usesFeeds },
    { text: 'Decide who adds new posts to the feeds', done: (design) => connected(design, 'app', 'queue') || connected(design, 'builders', 'feeds') },
    { text: 'Compare the work with your estimate', done: (design) => usesFeeds(design) && capacity(design) >= (get(design, 'feeds', 'keep') === 'all' ? 50_000 : 25_000) },
    { text: 'Open the settings of your queue', on: 'queue', done: (_, opened) => opened.has('queue') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: '250 new posts every second' },
    { name: 'Reads', text: 'One post or one account at a time' },
    { name: 'Searches', text: 'The newest posts of everybody you follow, for each feed that is not ready' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, feedDelay, serverLoad, databaseLoad } = metrics as FeedMetrics;
    return `Feeds took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. A new post was in all feeds after ${waiting(feedDelay)}. The servers were at ${percent(serverLoad)} load and the database at ${percent(databaseLoad)}.`;
  },
} satisfies Level;
