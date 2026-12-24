import { connected, has, type Design } from '../../../../engine/design';
import type { Level, Target } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { build } from '../../site';
import { nextHint } from './hints';
import { DEADLINE, finishText, gigabytes, isScheduled, kit, limits, reportIn, timeOfNight, type ReportMetrics } from './kit';
import { mainLesson } from './lessons';
import { ReportRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const place = reportIn(design);
  if (has(design, 'job') && place === undefined) wrong.push('Batch job: has nothing to read, or nowhere to write');
  if (has(design, 'warehouse') && place !== 'warehouse') wrong.push('Report database: gets no report');
  if (has(design, 'scheduler') && !isScheduled(design)) wrong.push('Scheduler: starts nothing');
  if (design.parts.warehouse && place === 'warehouse' && design.parts.warehouse.settings.type !== 'columnar') wrong.push('Report database: a type that is not made for adding up');
  return wrong;
}

const speed: Target = {
  id: 'speed',
  name: 'Opening the report',
  value: 'Within 2 seconds',
  requirement: 'Report opens within 2 seconds',
  known: true,
  watch: {
    signal: 'speed',
    title: 'The report opens slowly',
    detail: ({ speedMs }) => `${speedMs >= 3000 ? 'It does not open at all' : `It takes ${(speedMs / 1000).toFixed(1)} seconds`}. The target is ${limits.speedMs / 1000} seconds.`,
    causes: ['warehouseLoad', 'databaseLoad'],
    question: (design) => {
      const place = reportIn(design);
      return place ? { text: 'The report adds up a few columns of many rows. Is this type made for that?', on: place } : { text: 'Where does finance find the report?', on: 'viewers' };
    },
  },
};

export default {
  kit,
  start: build(kit, { database: { type: 'relational', size: 'M' }, monitoring: {} }, []),
  budget: 15,
  problems: {
    lateInput: 'Events that arrive after the job starts',
    largeCreator: 'One creator with a third of the work',
    again: 'Job that has to run a second time',
    oneByOne: 'Careless release that writes rows one at a time',
    everything: 'Dashboard that asks for everything',
    memory: 'Machines without enough memory',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'lateInput', at: 20 },
        { kind: 'largeCreator', at: 90 },
        { kind: 'again', at: 130 },
      ],
      ['oneByOne', 'everything', 'memory'],
    ),
  trial: { code: 'JUDGE', duration: 240, events: [] },
  createRun: (design, plan) => new ReportRun(design, plan),
  clock: timeOfNight,
  wrongParts,

  mission: 'Work out what every creator earned yesterday, before 06:00.',
  request:
    'We pay our creators every morning! For that, finance needs a report with what each video earned yesterday, made from all 2 billion events. It must be ready at 06:00, it must be right to a tenth of a percent, and it should open within 2 seconds. The live counts are not good enough for money.',
  questionLimit: 3,
  questions: [
    {
      id: 'twice',
      text: 'What if the job runs twice?',
      answer: 'Then nobody may be paid twice! We did that once. Asking 40,000 people for their money back was no fun.',
      reveals: 'twice',
    },
    { id: 'columns', text: 'What do you need from each event?', answer: 'Only the video and how long somebody watched. The events have 20 fields, but we use 2.' },
    { id: 'days', text: 'Which days does the report need?', answer: 'Only yesterday, for the payment. But we keep all events of the last 30 days.' },
    { id: 'large', text: 'Are the creators about equally large?', answer: 'Not at all. Our largest one sometimes has a third of all plays.' },
    { id: 'faster', text: 'Would a report every hour help?', answer: 'No, once a day is fine. We only pay in the morning.' },
  ],
  estimate: {
    question: 'How much of yesterday’s data does the job really have to read?',
    intro: 'Files can be stored row by row, or *column by column*. With columns, a job reads only the fields that it uses.',
    given: [
      { value: '2 billion', name: 'events' },
      { lead: 'of', value: '100 bytes', name: 'each, which is 200 GB' },
      { lead: 'and the report uses', value: '2 of 20', name: 'columns' },
    ],
    result: { lead: 'so the job reads', name: 'GB' },
    example: 'A smaller example: you need the prices from a list with 10 columns. That is a tenth of the list.',
    answer: 20,
    options: [
      { value: 2, feedback: 'One zero too few. 2 of 20 columns is a tenth, and a tenth of 200 is 20.' },
      { value: 20, feedback: 'Right. A tenth of 200 GB is 20 GB. One machine gets through 1 GB per hour, so 10 machines need 2 hours.' },
      { value: 100, feedback: 'That is half of it. 2 of 20 columns is only a tenth.' },
      { value: 200, feedback: 'That is everything. You would read 18 columns that nobody asked for.' },
    ],
    unit: 'GB',
    summary: '2 billion events × 100 bytes = 200 GB, and 2 of 20 columns = 20 GB.',
    target: 'Data to read',
  },
  riskLimit: 3,
  risks: [
    { id: 'late', text: 'The job starts before all events are in', problem: 'lateInput' },
    { id: 'skew', text: 'One machine gets most of the work', problem: 'largeCreator' },
    { id: 'again', text: 'The job stops halfway and has to run again', problem: 'again' },
    { id: 'small', text: 'Results are written one at a time', problem: 'oneByOne' },
    { id: 'all', text: 'Somebody asks the report for far too much', problem: 'everything' },
    { id: 'memory', text: 'Machines run out of memory', problem: 'memory' },
    { id: 'crowd', text: 'Too many viewers at once' },
  ],
  targets: [
    {
      id: 'ready',
      name: 'Ready',
      value: 'Every day at 06:00',
      requirement: 'Report ready at 06:00',
      known: true,
      watch: {
        signal: 'finish',
        title: 'The report will be late',
        detail: (metrics) => {
          const { finish } = metrics as ReportMetrics;
          return `At this speed it is ready ${finish > DEADLINE * 3 ? 'far too late, or never' : `at ${finishText(finish)}`}. The target is 06:00.`;
        },
        causes: ['busiest', 'warehouseLoad', 'databaseLoad'],
        question: (design) =>
          !isScheduled(design)
            ? { text: 'Who starts the job at night?', on: 'job' }
            : has(design, 'lake') && gigabytes(design) > 20
              ? { text: 'How many gigabytes does the job read, and how many does it need?', on: 'lake' }
              : { text: 'How many gigabytes does each machine have to do?', on: 'job' },
      },
    },
    {
      id: 'correct',
      name: 'Correct',
      value: 'Off by 0.1% at most',
      requirement: 'Payouts off by 0.1% at most',
      known: true,
      watch: {
        signal: 'off',
        title: 'The payouts are wrong',
        detail: (metrics) => `They differ by ${((metrics as ReportMetrics).off * 100).toFixed(1)}% from the events. The target is 0.1%.`,
        causes: [],
        question: () => ({ text: 'Were all events there when the job started?', on: 'job' }),
      },
    },
    speed,
    { id: 'twice', name: 'Second run', value: 'Pays nobody twice', requirement: 'A second run pays nobody twice', known: false },
  ],
  users: { one: 'creator', many: 'creators' },
  guide: [],
  toDo: [
    { text: 'Decide where a whole day of events is kept', done: (design) => connected(design, 'stream', 'lake') },
    { text: 'Decide who adds them up, and how many machines that takes', done: (design) => connected(design, 'lake', 'job') },
    { text: 'Decide where finance opens the report', done: (design) => reportIn(design) !== undefined },
    { text: 'Decide what starts the job', done: isScheduled },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: (kind) =>
    kind === 'warehouse'
      ? [
          { name: 'Writes', text: 'One large delivery each night' },
          { name: 'Reads', text: 'Add up two or three columns over millions of rows' },
          { name: 'Searches', text: 'By day, country and creator' },
        ]
      : [
          { name: 'Writes', text: 'New accounts and orders' },
          { name: 'Reads', text: 'One account at a time, all night long' },
          { name: 'Searches', text: 'Support looks up accounts by email or plan' },
        ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { progress, finish, off, speedMs } = metrics as ReportMetrics;
    const report = progress >= 1 ? 'The report was ready' : `The job was ${Math.round(progress * 100)}% done, and expected to be ready ${finish > DEADLINE * 3 ? 'far too late' : `at ${finishText(finish)}`}`;
    return `${report}. Payouts were ${(off * 100).toFixed(1)}% off, and the report took ${(speedMs / 1000).toFixed(1)} seconds to open.`;
  },
} satisfies Level;
