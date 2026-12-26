import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { get, kit, lateness, makesLists, PER_MACHINE, readers, WORDS, type TrendMetrics } from './kit';
import { mainLesson } from './lessons';
import { TrendRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'processor') && !makesLists(design)) wrong.push('Stream processor: its lists reach nobody');
  if (makesLists(design) && get<number>(design, 'processor', 'count') > get<number>(design, 'stream', 'partitions'))
    wrong.push('Stream processor: more machines than partitions');
  if (design.parts.lists?.settings.type === 'columnar') wrong.push('Column-storage database: used to fetch single lists');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for accounts');
  return wrong;
}

export default {
  kit,
  start: build(kit, { app: { count: 4 }, database: { type: 'relational', size: 'M' }, monitoring: {} }, [['people', 'app'], ['app', 'database']]),
  budget: 28,
  pass: 0.65,
  problems: {
    robots: 'Place on the list that somebody bought',
    hotSubject: 'Wedding that everybody writes about',
    quake: 'Earthquake',
    hungryCode: 'Careless release that never forgets',
    goodMorning: '“Good morning” at the top, every day',
    rumour: 'False alarm at the top of the list',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'robots', at: 30 },
        { kind: 'hotSubject', at: 80 },
        { kind: 'quake', at: 125 },
        { kind: 'hungryCode', at: 180 },
      ],
      ['goodMorning', 'rumour'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [{ kind: 'robots', at: 30 }] },
  createRun: (design, plan) => new TrendRun(design, plan),
  wrongParts,

  mission: 'Show what people are talking about right now, and let nobody buy a place on the list.',
  request:
    'When something happens, people write about it here first! I want a list of what is trending, never older than one minute. But I do not want to see “good morning” on it every day. And at our competitor, companies simply buy a place with robots. Not here!',
  questionLimit: 3,
  questions: [
    {
      id: 'place',
      text: 'Does everybody see the same list?',
      answer: 'Oh no! Somebody in Chile wants to know what happens in Chile. Large countries would push everybody else off the list.',
      reveals: 'place',
    },
    { id: 'exact', text: 'Must the numbers be exact?', answer: 'Who cares whether it is 48,000 or 50,000? But the order at the top should be right.' },
    { id: 'many', text: 'How many different subjects are there?', answer: 'About 50 million a day! Most of them are used by three people.' },
    { id: 'long', text: 'How long should the list be?', answer: 'Ten subjects. Nobody reads the eleventh.' },
    { id: 'sell', text: 'Would you sell a place on the list?', answer: 'Yes, as an advertisement that says so. Not secretly.' },
  ],
  estimate: {
    question: 'How much memory does it take to count every subject exactly?',
    intro: 'To count exactly, a machine keeps *one counter for each subject*, also for those that three people use. All of that has to fit in memory.',
    given: [
      { value: '50,000,000', name: 'subjects a day' },
      { lead: 'times', value: '100 bytes', name: 'for each counter' },
    ],
    result: { lead: 'which makes', name: 'gigabytes' },
    example: 'A smaller example: 2,000 pages of 500 bytes each are 1,000,000 bytes, or 1 megabyte.',
    answer: 5,
    options: [
      { value: 0.5, feedback: 'One zero too few. 50,000,000 × 100 = 5,000,000,000 bytes, and that is 5 GB.' },
      { value: 5, feedback: 'Right. 5 GB is ten machines filled to the top, only for counters. Nearly all of them are for subjects that never get on the list.' },
      { value: 50, feedback: 'One zero too many. A gigabyte is 1,000,000,000 bytes.' },
      { value: 500, feedback: 'Two zeros too many. A gigabyte is 1,000,000,000 bytes.' },
    ],
    unit: 'GB',
    summary: '50,000,000 subjects × 100 bytes = 5 GB of counters, and one machine has 0.5 GB for them.',
    target: 'Memory for exact counts',
  },
  riskLimit: 3,
  risks: [
    { id: 'buy', text: 'Somebody wants to be on the list, whatever it costs', problem: 'robots' },
    { id: 'one', text: 'Everybody writes about the same subject', problem: 'hotSubject' },
    { id: 'news', text: 'Suddenly, there is far more to count', problem: 'quake' },
    { id: 'memory', text: 'Counters fill up the memory', problem: 'hungryCode' },
    { id: 'same', text: 'The list is the same every day', problem: 'goodMorning' },
    { id: 'false', text: 'What is on the list is not true', problem: 'rumour' },
    { id: 'cable', text: 'A cable to a stadium breaks' },
  ],
  targets: [
    {
      id: 'age',
      name: 'The list',
      value: 'Never older than a minute',
      requirement: 'The list is never older than a minute',
      known: true,
      watch: {
        signal: 'listAge',
        title: 'The list is old news',
        detail: (metrics) => `It knows nothing of the last ${lateness((metrics as TrendMetrics).listAge)}. The target is one minute.`,
        causes: ['processorLoad', 'memory', 'listsLoad'],
        question: (design) =>
          makesLists(design) ? { text: 'Is one machine full, or are all of them?', on: 'processor' } : { text: 'Who counts what people write, and where does the list go?', on: 'app' },
      },
    },
    {
      id: 'new',
      name: 'What is on it',
      value: 'Is new, not there every day',
      requirement: 'The list shows what is new',
      known: true,
      watch: {
        signal: 'everyday',
        title: 'The list is the same as yesterday',
        detail: (metrics) => `${percent((metrics as TrendMetrics).everyday)} of it is there every day. At most 20% are allowed.`,
        causes: [],
        question: () => ({ text: 'Is something interesting because it is large, or because it grows?', on: 'processor' }),
      },
    },
    {
      id: 'honest',
      name: 'A place on it',
      value: 'Cannot be bought',
      requirement: 'Nobody can buy a place on the list',
      known: true,
      watch: {
        signal: 'pushed',
        title: 'Some of it is not real',
        detail: (metrics) => `${percent((metrics as TrendMetrics).pushed)} of the list was pushed there. At most 5% are allowed.`,
        causes: [],
        question: (design) => (makesLists(design) && get(design, 'processor', 'counted') === 'posts' ? { text: 'How many times can one account write the same word?', on: 'processor' } : undefined),
      },
    },
    { id: 'place', name: 'Each country', value: 'Has its own list', requirement: 'Each country has its own list', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide where the words go first', done: (design) => connected(design, 'app', 'stream') },
    { text: 'Decide who counts them, and where the list is kept', done: makesLists },
    { text: 'Make room for 40,000 words per second', done: (design) => makesLists(design) && readers(design) * PER_MACHINE >= WORDS },
    { text: 'Open the processor, and decide what “trending” means', on: 'processor', done: (_, opened) => opened.has('processor') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: (kind) =>
    kind === 'lists'
      ? [
          { name: 'Writes', text: 'A new list for each country, all the time' },
          { name: 'Reads', text: 'One list, by the name of the country, 700 times a second' },
          { name: 'Searches', text: 'None' },
        ]
      : [
          { name: 'Writes', text: 'New posts and accounts' },
          { name: 'Reads', text: 'One post or one account at a time' },
          { name: 'Searches', text: 'A few each second' },
        ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { listAge, everyday, pushed, processorLoad, memory } = metrics as TrendMetrics;
    return `The list was ${lateness(listAge)} old. ${percent(everyday)} of it is there every day, and ${percent(pushed)} was put there by robots or rumours. The busiest machine was at ${percent(processorLoad)} load, with ${percent(memory)} of its memory in use.`;
  },
} satisfies Level;
