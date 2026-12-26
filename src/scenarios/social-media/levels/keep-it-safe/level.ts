import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { asksPeople, DOUBTFUL, filters, get, hasDesk, kit, limits, limitsEach, minutes, PER_PERSON, type SafetyMetrics } from './kit';
import { mainLesson } from './lessons';
import { SafetyRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'filter') && !filters(design)) wrong.push('Content filter: sees no posts');
  if (has(design, 'review') && !hasDesk(design)) wrong.push('Review desk: gets nothing to look at');
  if (has(design, 'gateway') && !limitsEach(design)) wrong.push('API gateway: limits nobody');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single posts');
  return wrong;
}

export default {
  kit,
  start: build(kit, { app: { count: 4 }, database: { type: 'relational', size: 'M' }, monitoring: {} }, [['people', 'app'], ['app', 'database']]),
  budget: 40,
  pass: 0.65,
  problems: {
    spam: '50,000 accounts that post tricks',
    newTrick: 'Harmful picture that the filter does not know',
    filterStops: 'Filter that does not answer',
    massReport: 'Thousands who report one person',
    carelessRule: 'Careless rule that removes good posts',
    otherLanguage: 'Threats in a language that nobody reads',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'spam', at: 30 },
        { kind: 'newTrick', at: 80 },
        { kind: 'filterStops', at: 130 },
        { kind: 'massReport', at: 180 },
      ],
      ['carelessRule', 'otherLanguage'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new SafetyRun(design, plan),
  wrongParts,

  mission: 'Remove what is harmful within 10 minutes, and leave everything else alone.',
  request:
    'Two million posts a day, and a few of them are awful. Tricks to get money, threats, pictures that nobody should see. They must be gone within 10 minutes! But last week we removed a photo of a statue, and the museum was furious. So no more than 1 in 200 good posts may disappear by mistake. And posting has to feel quick, within half a second.',
  questionLimit: 3,
  questions: [
    {
      id: 'appeal',
      text: 'What if we remove something that was fine?',
      answer: 'Then they must be able to say so, and a person has to look at it. A person, not the same machine again!',
      reveals: 'appeal',
    },
    { id: 'machine', text: 'Can a machine decide everything?', answer: 'It is right very often. But it does not understand jokes, and in one post out of a hundred it is not sure.' },
    { id: 'worse', text: 'Are all bad posts equally bad?', answer: 'No! A threat is much worse than somebody who sells fake shoes. Even if the shoes were there first.' },
    { id: 'people', text: 'How do the people at the desk feel?', answer: 'They see terrible things all day. They take breaks, and nobody does it for more than a few hours.' },
    { id: 'joke', text: 'May people make fun of you?', answer: 'Of course. Some of it is really good.' },
  ],
  estimate: {
    question: 'How many people do you need to look at every doubtful post?',
    intro: 'Your filter is *not sure* about 1 post in 100. That is 20,000 of 2,000,000 posts a day. Somebody has to look at each of them.',
    given: [
      { value: '20,000', name: 'doubtful posts a day' },
      { lead: 'and one person looks at', value: '500', name: 'a day, with care' },
    ],
    result: { lead: 'so you need', name: 'people' },
    example: 'A smaller example: 90 exams, at 15 for each teacher, take 6 teachers.',
    answer: 40,
    options: [
      { value: 4, feedback: 'One zero too few. 20,000 ÷ 500 = 40.' },
      { value: 40, feedback: 'Right. 20,000 ÷ 500 = 40, and then nobody has a minute to spare. People who object also need an answer.' },
      { value: 400, feedback: 'One zero too many. 20,000 ÷ 500 = 40.' },
      { value: 4_000, feedback: 'That is how many it would take to look at all 2,000,000 posts.' },
    ],
    unit: 'people',
    summary: '20,000 doubtful posts ÷ 500 for each person = 40 people, without any spare time.',
    target: 'People at the desk',
  },
  riskLimit: 3,
  risks: [
    { id: 'accounts', text: 'Somebody makes thousands of accounts', problem: 'spam' },
    { id: 'unknown', text: 'The filter meets something it has never seen', problem: 'newTrick' },
    { id: 'down', text: 'The filter itself fails', problem: 'filterStops' },
    { id: 'group', text: 'A group uses your rules against one person', problem: 'massReport' },
    { id: 'rule', text: 'A new rule removes far too much', problem: 'carelessRule' },
    { id: 'language', text: 'Nobody understands what is written', problem: 'otherLanguage' },
    { id: 'partition', text: 'One partition of a stream gets everything' },
  ],
  targets: [
    {
      id: 'harm',
      name: 'Harmful posts',
      value: 'Gone within 10 minutes',
      requirement: 'Harmful posts gone within 10 minutes',
      known: true,
      watch: {
        signal: 'harm',
        title: 'Harmful posts stay too long',
        detail: (metrics) => `A harmful post is there for ${minutes((metrics as SafetyMetrics).harmMinutes)}. The target is 10 minutes.`,
        causes: ['reviewLoad'],
        question: (design) =>
          !filters(design)
            ? { text: 'Who looks at two million posts a day?', on: 'app' }
            : hasDesk(design)
              ? { text: 'What do the people at your desk look at first?', on: 'review' }
              : { text: 'Who decides when the filter is not sure?', on: 'filter' },
      },
    },
    {
      id: 'wrong',
      name: 'Good posts',
      value: 'At most 1 in 200 removed',
      requirement: 'At most 1 in 200 good posts removed',
      known: true,
      watch: {
        signal: 'wrong',
        title: 'Good posts disappear',
        detail: (metrics) => `${((metrics as SafetyMetrics).wrong * 100).toFixed(1)}% of the good posts are removed. At most 0.5% are allowed.`,
        causes: ['reviewLoad'],
        question: () => ({ text: 'What does the filter do when it is not sure?', on: 'filter' }),
      },
    },
    speedTarget(MANY, limits.speedMs, ['serverLoad']),
    { id: 'appeal', name: 'After a mistake', value: 'A person looks again', requirement: 'A person looks again after a mistake', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide who looks at two million posts a day', done: filters },
    { text: 'Decide who decides when a machine is not sure', done: asksPeople },
    { text: 'Compare your review desk with the estimate', done: (design) => hasDesk(design) && get<number>(design, 'review', 'count') * PER_PERSON >= DOUBTFUL },
    { text: 'Decide how much one account can post', done: (design) => connected(design, 'people', 'gateway') },
    { text: 'Open the settings of the filter and the desk, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 25 new posts a second, and what was decided about them' },
    { name: 'Reads', text: 'One post or one account at a time' },
    { name: 'Searches', text: 'A few each second, such as all posts of one account' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, harmMinutes, wrong, reviewLoad } = metrics as SafetyMetrics;
    return `A harmful post was there for ${minutes(harmMinutes)}, and ${(wrong * 100).toFixed(1)}% of good posts were removed by mistake. The review desk had ${percent(reviewLoad)} of the work it can do, and posting took ${Math.round(speedMs)} ms.`;
  },
} satisfies Level;
