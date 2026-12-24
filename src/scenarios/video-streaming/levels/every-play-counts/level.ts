import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { build, speedTarget } from '../../site';
import { nextHint } from './hints';
import { countsIn, get, kit, lateness, limits, readers, type CountingMetrics } from './kit';
import { mainLesson } from './lessons';
import { CountingRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const target = countsIn(design);
  if (has(design, 'stream') && target === undefined && !connected(design, 'stream', 'storage')) wrong.push('Event stream: nobody uses its events');
  if (has(design, 'processor') && target === undefined) wrong.push('Stream processor: does nothing');
  if (has(design, 'counts') && target !== 'counts') wrong.push('Counts database: gets no counts');
  if (has(design, 'storage') && !connected(design, 'stream', 'storage')) wrong.push('File storage: not used');
  if (target && get<number>(design, 'processor', 'count') > get<number>(design, 'stream', 'partitions')) wrong.push('Stream processor: more machines than partitions');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 5 }, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['viewers', 'app'], ['app', 'database']],
  ),
  budget: 36,
  problems: {
    slowCode: 'Careless release that slows down the counting',
    hotVideo: 'One video with a third of all events',
    late: 'Events that arrive hours late',
    restart: 'Machine that counts a minute twice',
    stopped: 'Event that stops the processor',
    perViewer: 'Separate series for every viewer',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'slowCode', at: 40 },
        { kind: 'hotVideo', at: 105 },
        { kind: 'late', at: 165 },
      ],
      ['restart', 'stopped', 'perViewer'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new CountingRun(design, plan),
  wrongParts,

  mission: 'Count every play, live, from 50,000 events per second.',
  request:
    'Creators want to see their plays live! 1.5 million people watch at the same time, and their phones send us 50,000 events every second. A play should be in the count within 10 seconds, and the numbers may be off by 1% at most. The page with the chart has to open within half a second.',
  questionLimit: 3,
  questions: [
    {
      id: 'again',
      text: 'What if you find a mistake in last week’s counts?',
      answer: 'Then we have to count last week again. Creators will ask how we got to our numbers!',
      reveals: 'recount',
    },
    { id: 'offline', text: 'Can people watch without a connection?', answer: 'Yes, they can download videos. Their phones tell us about it when they are online again, sometimes hours later.' },
    { id: 'chart', text: 'What do creators look at?', answer: 'A line with plays per minute, for one video. They keep that page open all day.' },
    { id: 'same', text: 'Are the plays spread over many videos?', answer: 'We have millions of videos. But when one is popular, it can be a third of everything.' },
    { id: 'single', text: 'Do you need to see each viewer’s plays?', answer: 'Not here. Creators see totals only.' },
  ],
  estimate: {
    question: 'How many partitions does your stream need?',
    intro: 'A stream is divided into *partitions*, and each partition is read by one machine. So the number of partitions decides how many machines can work at the same time.',
    given: [
      { value: '50,000', name: 'events per second' },
      { lead: 'and one machine can handle', value: '5,000', name: 'events per second' },
    ],
    result: { lead: 'so you need at least', name: 'partitions' },
    example: 'A smaller example: 60 customers an hour and 20 for each till means 3 tills with 3 queues.',
    answer: 10,
    options: [
      { value: 1, feedback: 'Then only one machine could read, and it can handle a tenth of the events.' },
      { value: 5, feedback: 'Five machines handle 25,000 events per second. You get twice as many.' },
      { value: 10, feedback: 'Right. 50,000 ÷ 5,000 = 10 partitions, and 10 machines to read them.' },
      { value: 100, feedback: 'One zero too many. It would work, but you pay for each partition.' },
    ],
    unit: 'partitions',
    summary: '50,000 events per second ÷ 5,000 per machine = 10 partitions.',
    target: 'Partitions and machines',
  },
  riskLimit: 3,
  risks: [
    { id: 'slow', text: 'The counting code becomes slow', problem: 'slowCode' },
    { id: 'hot', text: 'One partition gets most of the events', problem: 'hotVideo' },
    { id: 'late', text: 'Events arrive long after they happened', problem: 'late' },
    { id: 'twice', text: 'A machine restarts and counts something again', problem: 'restart' },
    { id: 'poison', text: 'One strange event stops everything', problem: 'stopped' },
    { id: 'series', text: 'The counts are split into far too many lines', problem: 'perViewer' },
    { id: 'zone', text: 'Viewers live far away from your servers' },
  ],
  targets: [
    {
      id: 'delay',
      name: 'Fresh',
      value: 'Counted within 10 seconds',
      requirement: 'Plays counted within 10 seconds',
      known: true,
      watch: {
        signal: 'delay',
        title: 'The counts are behind',
        detail: ({ delay }: CountingMetrics) => `The newest count is ${lateness(delay)} old. The target is 10 seconds.`,
        causes: ['processorLoad', 'countsLoad', 'databaseLoad'],
        question: (design) =>
          countsIn(design) === undefined
            ? { text: '50,000 events a second. How many writes can your database do?', on: 'database' }
            : readers(design) < 10
              ? { text: 'How many machines can read at the same time?', on: 'stream' }
              : undefined,
      },
    },
    {
      id: 'correct',
      name: 'Correct',
      value: 'Off by 1% at most',
      requirement: 'Counts off by 1% at most',
      known: true,
      watch: {
        signal: 'off',
        title: 'The counts are wrong',
        detail: ({ off }: CountingMetrics) => `They differ by ${(off * 100).toFixed(1)}% from a sample that was counted by hand. The target is 1%.`,
        causes: ['countsLoad', 'databaseLoad'],
      },
    },
    { ...speedTarget(limits.speedMs, ['countsLoad', 'databaseLoad']), name: 'Chart speed' },
    { id: 'recount', name: 'Last week', value: 'Can be counted again', requirement: 'Last week can be counted again', known: false },
  ],
  users: { one: 'creator', many: 'creators' },
  guide: [],
  toDo: [
    { text: 'Decide what takes in 50,000 events per second', done: (design) => connected(design, 'app', 'stream') },
    { text: 'Decide who turns events into counts', done: (design) => connected(design, 'stream', 'processor') },
    { text: 'Decide where the counts go', done: (design) => countsIn(design) !== undefined },
    { text: 'Open the settings of the stream and the processor', done: (_, opened) => opened.has('stream') && opened.has('processor') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: (kind) =>
    kind === 'counts'
      ? [
          { name: 'Writes', text: 'About 2,000 new counts per second, each for one video and one minute' },
          { name: 'Reads', text: 'All minutes of one video, in order of time' },
          { name: 'Searches', text: 'None' },
        ]
      : [
          { name: 'Writes', text: 'New accounts and orders, and the counts if they have no other place' },
          { name: 'Reads', text: 'One account at a time' },
          { name: 'Searches', text: 'Support looks up accounts by email or plan' },
        ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { delay, off, processorLoad, speedMs } = metrics as CountingMetrics;
    return `Counts were ${lateness(delay)} behind and ${(off * 100).toFixed(1)}% off. The busiest machine was at ${percent(processorLoad)} load, and the chart took ${Math.round(speedMs)} ms.`;
  },
} satisfies Level;
