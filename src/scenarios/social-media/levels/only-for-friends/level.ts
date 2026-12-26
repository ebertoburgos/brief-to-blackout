import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { checksEachTime, follows, goneFrom, isSigned, kit, lasting, limits, usesCache, usesSearch, type PrivateMetrics } from './kit';
import { mainLesson } from './lessons';
import { PrivateRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cache') && (!usesCache(design) || !checksEachTime(design))) wrong.push('Cache: nobody asks who knows whom');
  if (has(design, 'search') && !usesSearch(design)) wrong.push('Search index: not used');
  if (has(design, 'changes') && !follows(design, 'feeds') && !follows(design, 'search')) wrong.push('Change feed: nobody listens to it');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single posts');
  return wrong;
}
const slowest = (design: Design) => Object.entries(goneFrom(design)).sort(([, a], [, b]) => b - a)[0][0];

export default {
  kit,
  start: build(
    kit,
    { cdn: {}, app: { count: 8 }, database: { type: 'relational', size: 'L' }, storage: {}, feeds: {}, monitoring: {} },
    [['people', 'app'], ['app', 'database'], ['app', 'storage'], ['app', 'feeds'], ['people', 'cdn'], ['cdn', 'storage']],
  ),
  budget: 39,
  pass: 0.55,
  problems: {
    sharedAddress: 'Private photos on a public page',
    feedStops: 'Deleted posts that come back',
    wrongAudience: 'Careless release that shows private posts',
    bigCleanUp: 'Two million posts deleted at once',
    scraper: 'Somebody who copies all profiles',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'sharedAddress', at: 35 },
        { kind: 'feedStops', at: 90 },
        { kind: 'wrongAudience', at: 155 },
      ],
      ['bigCleanUp', 'scraper'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [{ kind: 'sharedAddress', at: 40 }] },
  createRun: (design, plan) => new PrivateRun(design, plan),
  wrongParts,

  mission: 'Let people decide who sees what, and make sure that what they delete is really gone.',
  request:
    'People want to share things only with friends. And when they delete something, they want it gone: everywhere, within a minute. A newspaper found deleted photos in our search last week, and I had to explain it on television. Oh, and searching for posts is terribly slow. Feeds must still open within 300 ms.',
  questionLimit: 3,
  questions: [
    {
      id: 'block',
      text: 'What if somebody blocks another person?',
      answer: 'Then that person must not see anything anymore, within 10 seconds. Also not the posts they already have in their feed. This is about people who are afraid of somebody.',
      reveals: 'block',
    },
    { id: 'where', text: 'Where do we have copies of a post?', answer: 'You tell me! In the database, in the feeds, in the search, and the photos are on the CDN. I think that is all.' },
    { id: 'address', text: 'Who can open the address of a photo?', answer: 'Everybody who has it, I think. But the address is very long. Nobody can guess it.' },
    { id: 'undo', text: 'Do people want to undo a deletion?', answer: 'Some do. But if I have to choose, gone is gone.' },
    { id: 'change', text: 'How often do people change their friends?', answer: 'Rarely. A few times a month.' },
  ],
  estimate: {
    question: 'How often does your system check who may see a post, if it checks for each feed?',
    intro: 'If you check *each time somebody reads*, every rule counts at once. It also means a lot of checks. This is how many.',
    given: [
      { value: '12,000', name: 'feeds per second' },
      { lead: 'times', value: '20', name: 'posts in each feed' },
    ],
    result: { lead: 'so you check', name: 'posts per second' },
    example: 'A smaller example: 30 guests with 2 tickets each are 60 tickets to check.',
    answer: 240_000,
    options: [
      { value: 600, feedback: 'You divided. Every feed has 20 posts to check, so multiply.' },
      { value: 24_000, feedback: 'One zero too few. 12,000 × 20 = 240,000.' },
      { value: 240_000, feedback: 'Right. The 20 checks of one feed fit into one question, so that is 12,000 questions per second. No database here can do that alone.' },
      { value: 2_400_000, feedback: 'One zero too many. 12,000 × 20 = 240,000.' },
    ],
    unit: 'per second',
    summary: '12,000 feeds × 20 posts = 240,000 checks per second, or one question for each feed.',
    target: 'Checks, if done for each feed',
  },
  riskLimit: 3,
  risks: [
    { id: 'address', text: 'Somebody passes on the address of a private photo', problem: 'sharedAddress' },
    { id: 'copies', text: 'A copy does not hear about changes', problem: 'feedStops' },
    { id: 'check', text: 'A release removes an important check', problem: 'wrongAudience' },
    { id: 'delete', text: 'Somebody deletes a great deal at once', problem: 'bigCleanUp' },
    { id: 'copying', text: 'Somebody collects everything that is public', problem: 'scraper' },
    { id: 'encode', text: 'A video cannot be converted' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, ['databaseLoad', 'serverLoad'], (design) =>
      usesSearch(design) ? undefined : { text: 'People search for words in posts. Which component is made for that?', on: 'database' },
    ),
    {
      id: 'private',
      name: 'Private things',
      value: 'Only for friends',
      requirement: 'Only friends see private things',
      known: true,
      watch: {
        signal: 'leaks',
        title: 'Strangers see private things',
        detail: (metrics) => `${percent((metrics as PrivateMetrics).leaks)} of what is private was opened by somebody who may not see it.`,
        causes: [],
        question: (design) => (isSigned(design) ? undefined : { text: 'Is a long address the same as a lock?', on: 'cdn' }),
      },
    },
    {
      id: 'gone',
      name: 'Deleted things',
      value: 'Gone everywhere within a minute',
      requirement: 'Deleted things gone within a minute',
      known: true,
      watch: {
        signal: 'gone',
        title: 'Deleted things can still be found',
        detail: (metrics) => `The last copy is gone after ${lasting((metrics as PrivateMetrics).goneSeconds)}. The target is one minute.`,
        causes: [],
        question: (design) => {
          const place = slowest(design);
          return place === 'photos'
            ? { text: 'Copies of the photo are all over the world. Who tells them?', on: 'cdn' }
            : place === 'search'
              ? { text: 'How does the search hear about a deletion?', on: 'search' }
              : { text: 'The post is gone from the database. Is it gone from the feeds?', on: 'feeds' };
        },
      },
    },
    { id: 'block', name: 'A blocked person', value: 'Sees nothing after 10 seconds', requirement: 'A blocked person sees nothing after 10 seconds', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide how people search for posts', done: usesSearch },
    { text: 'Decide how each copy hears about a deletion', done: (design) => connected(design, 'database', 'changes') && goneFrom(design).search <= limits.goneSeconds },
    { text: 'Decide when to check who may see a post', done: (design) => goneFrom(design).feeds <= limits.blockSeconds },
    { text: 'Open the settings of your CDN', on: 'cdn', done: (_, opened) => opened.has('cdn') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New posts, new friends and blocked people, about 100 a second' },
    { name: 'Reads', text: 'Who may see what, whatever the cache does not have' },
    { name: 'Searches', text: 'Words in posts, 300 times a second, if there is no search index' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, goneSeconds, leaks, serverLoad, databaseLoad } = metrics as PrivateMetrics;
    return `Feeds took ${Math.round(speedMs)} ms. Deleted things were gone after ${lasting(goneSeconds)}, and strangers opened ${percent(leaks)} of what was private. The servers were at ${percent(serverLoad)} load and the database at ${percent(databaseLoad)}.`;
  },
} satisfies Level;
