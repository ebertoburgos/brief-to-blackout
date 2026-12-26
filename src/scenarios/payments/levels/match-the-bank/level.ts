import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { nextHint } from './hints';
import { checked, finishText, get, kit, timeOfDay, works, type MatchMetrics } from './kit';
import { mainLesson } from './lessons';
import { MatchRun } from './simulation';

const TOTALS = ['relational', 'columnar'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const type = design.parts.reports?.settings.type;
  if (type && !TOTALS.includes(type as string)) wrong.push('Report database: a type that cannot add up amounts');
  if (has(design, 'quality') && !checked(design)) wrong.push('Data quality checks: would not notice a wrong total');
  return wrong;
}

export default {
  kit,
  budget: 12,
  pass: 0.6,
  problems: {
    lateFile: 'File of the bank that comes late',
    hundred: 'Bank that changes a column',
    twice: 'File that arrives twice',
    dropped: 'Careless release that drops lines',
    largeShop: 'Shop that is larger than all others',
    corrected: 'Corrected file at the last moment',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'lateFile', at: 15 },
        { kind: 'hundred', at: 70 },
        { kind: 'twice', at: 115 },
        { kind: 'dropped', at: 160 },
      ],
      ['largeShop', 'corrected'],
    ),
  trial: { code: 'JUDGE', duration: 170, events: [{ kind: 'twice', at: 60 }] },
  createRun: (design, plan) => new MatchRun(design, plan),
  wrongParts,
  clock: timeOfDay,

  mission: 'Prove every morning that your books and the bank agree, and explain where they do not.',
  request:
    'Our books say one number, and the bank says another. Every morning, somebody compares them in a spreadsheet, and the spreadsheet has started to cry. The finance team needs a report at 09:00. At least 99.9% must match without a person looking at it, and for each difference that is left, I want to know the reason!',
  questionLimit: 3,
  questions: [
    {
      id: 'missing',
      text: 'What if the bank never got the money?',
      answer: 'Then it is in our books and not in the file. We found one of those by accident, after four months. Please look for those as well!',
      reveals: 'both',
    },
    { id: 'file', text: 'What does the bank send?', answer: 'One sum a day for each card company, with its costs already taken off. Not a line for each payment, that would be too easy.' },
    { id: 'late', text: 'When does the file arrive?', answer: 'Before 05:50. Nearly always.' },
    { id: 'midnight', text: 'What about payments just before midnight?', answer: 'The bank says that they belong to tomorrow. We say that they belong to today. We have agreed to disagree.' },
    { id: 'sheet', text: 'May I see the spreadsheet?', answer: 'It takes nine minutes to open. Bring a book.' },
  ],
  estimate: {
    question: 'How many people do you need for the payments that do not match?',
    intro: 'Even on a good day, a few payments find no partner. That is 0.05% of 8,000,000, which are 4,000 payments. Somebody has to *look at each of them*.',
    given: [
      { value: '4,000', name: 'payments without a partner' },
      { lead: 'and one person checks', value: '200', name: 'a day' },
    ],
    result: { lead: 'so you need', name: 'people' },
    example: 'A smaller example: 60 letters, at 12 for each person, take 60 ÷ 12 = 5 people.',
    answer: 20,
    options: [
      { value: 2, feedback: 'One zero too few. 200 × 2 would be 400.' },
      { value: 20, feedback: 'Right. 4,000 ÷ 200 = 20 people. If only 1% did not match, you would need 400.' },
      { value: 200, feedback: 'That is what one person can check in a day.' },
      { value: 4000, feedback: 'That is how many payments there are. One person checks 200 of them.' },
    ],
    unit: 'people',
    summary: '4,000 payments ÷ 200 for each person = 20 people. That is all of the finance team.',
    target: 'People who check',
  },
  riskLimit: 3,
  risks: [
    { id: 'wait', text: 'The job starts, and its data is not there yet', problem: 'lateFile' },
    { id: 'column', text: 'The other side changes its format', problem: 'hundred' },
    { id: 'double', text: 'The same data arrives a second time', problem: 'twice' },
    { id: 'silent', text: 'New code skips what it does not understand', problem: 'dropped' },
    { id: 'uneven', text: 'One machine gets most of the work', problem: 'largeShop' },
    { id: 'again', text: 'The data changes after you are done', problem: 'corrected' },
    { id: 'login', text: 'Somebody guesses passwords' },
  ],
  targets: [
    {
      id: 'ready',
      name: 'The report',
      value: 'Is ready at 09:00',
      requirement: 'The report is ready at 09:00',
      known: true,
      watch: {
        signal: 'finish',
        title: 'The report will be late',
        detail: (metrics) => {
          const { finish } = metrics as MatchMetrics;
          return `At this speed it is ready ${finishText(finish) === 'never' ? 'never' : `at ${finishText(finish)}`}. The finance team starts at 09:00.`;
        },
        causes: ['busiest'],
        question: (design) => (get(design, 'scheduler', 'start') === 'clock' ? { text: 'What if the file is not there when your job starts?', on: 'scheduler' } : { text: 'How long does your job need?', on: 'job' }),
      },
    },
    {
      id: 'match',
      name: 'Without a person',
      value: '99.9% match',
      requirement: '99.9% match without a person',
      known: true,
      watch: {
        signal: 'unmatched',
        title: 'Too many payments find no partner',
        detail: (metrics) => `A person has to look at ${((1 - (metrics as MatchMetrics).matched) * 100).toFixed(2)}% of the payments. The target is 0.1%.`,
        causes: [],
        question: (design) => (get(design, 'job', 'match') === 'single' ? { text: 'What does one line of the bank stand for?', on: 'job' } : { text: 'Where is the money of 23:59?', on: 'job' }),
      },
    },
    {
      id: 'reason',
      name: 'Each difference',
      value: 'Has a reason',
      requirement: 'Each difference has a reason',
      known: true,
      watch: {
        signal: 'open',
        title: 'Nobody can explain the differences',
        detail: (metrics) => `There are ${Math.round((metrics as MatchMetrics).open).toLocaleString('en')} differences, and nobody knows why.`,
        causes: [],
        question: () => ({ text: 'Which lines did your job read, and which did it leave out?', on: 'job' }),
      },
    },
    { id: 'both', name: 'Money that never came', value: 'Is found as well', requirement: 'Money that never came is found', known: false },
  ],
  users: { one: 'finance team', many: 'finance team' },
  guide: [],
  toDo: [
    { text: 'Give the file of the bank a place, and somebody to read it', done: (design) => connected(design, 'bank', 'storage') && connected(design, 'storage', 'job') },
    { text: 'Decide when the job starts', done: (design) => connected(design, 'scheduler', 'job') },
    { text: 'Get the result to the finance team', done: works },
    { text: 'Decide who looks at the result before that', done: (design) => connected(design, 'job', 'quality') && connected(design, 'quality', 'reports') },
    { text: 'Open the settings of the job and the storage, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'One result each morning, for 8 million payments' },
    { name: 'Totals', text: 'Sums for each shop, each day and each reason' },
    { name: 'Searches', text: 'All payments that did not match, and why' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { finish, matched, open } = metrics as MatchMetrics;
    const ready = finishText(finish);
    return `The report was ${ready === 'never' ? 'never ready' : `ready ${ready.startsWith('after') ? ready : `at ${ready}`}`}. A person had to look at ${((1 - matched) * 100).toFixed(2)}% of the payments, and ${Math.round(open).toLocaleString('en')} differences had no reason.`;
  },
} satisfies Level;
