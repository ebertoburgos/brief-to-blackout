import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { build } from '../../site';
import { nextHint } from './hints';
import { dayAndHour, get, kit, limits, PAID_PER_DAY, usesChecks, type TruthMetrics } from './kit';
import { mainLesson } from './lessons';
import { TruthRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'quality') && !usesChecks(design)) wrong.push('Data quality checks: results can go around them');
  if (has(design, 'scheduler') && !connected(design, 'scheduler', 'job')) wrong.push('Scheduler: starts nothing');
  if (design.parts.warehouse && design.parts.warehouse.settings.type !== 'columnar') wrong.push('Report database: a type that is not made for adding up');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { lake: {}, scheduler: {}, job: { count: 10 }, warehouse: { type: 'columnar', size: 'M' }, monitoring: {} },
    [['stream', 'lake'], ['lake', 'job'], ['scheduler', 'job'], ['job', 'warehouse']],
  ),
  budget: 15,
  pass: 0.8,
  problems: {
    repeats: 'Phones that send events twice',
    renamed: 'Careless app update that renames a field',
    missing: 'Report without one country',
    sixMonths: 'Six months to calculate again',
    twoDays: 'Two clocks for one day',
    robots: 'Plays by robots',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'repeats', at: 35 },
        { kind: 'twoDays', at: 80 },
        { kind: 'renamed', at: 125 },
        { kind: 'missing', at: 170 },
      ],
      ['sixMonths', 'robots'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new TruthRun(design, plan),
  clock: dayAndHour,
  wrongParts,

  mission: 'Make the live counts and the payouts tell the same, correct story.',
  request:
    'Creators are angry! Their live counter says one thing, and their payout says another. I do not even know which one is right. Please make sure that the payouts are right to 0.1%, that both numbers agree within 1%, and that the report is still ready every morning.',
  questionLimit: 3,
  questions: [
    {
      id: 'proof',
      text: 'What if a creator does not believe you?',
      answer: 'Then we have to prove it. For each payout, I want to be able to show the plays behind it.',
      reveals: 'trace',
    },
    { id: 'number', text: 'Can you tell two events apart?', answer: 'Yes! The app gives every event its own number when somebody presses play. Nobody uses it yet.' },
    { id: 'teams', text: 'Who makes the app that sends the events?', answer: 'Another team. They release every week, and their AI assistant likes to tidy things up. They do not know who uses the events.' },
    { id: 'look', text: 'Does somebody look at the report first?', answer: 'No. If the job says that it worked, we pay. That is about 4 million dollars a day.' },
    { id: 'design', text: 'Should the live page look different?', answer: 'No, the page is fine. Only the numbers are wrong.' },
  ],
  estimate: {
    question: 'How many plays are paid twice each day?',
    intro: 'If a phone gets no answer, it sends the event again. Those are *repeats*, and today you count every one.',
    given: [
      { value: '2 billion', name: 'events per day' },
      { lead: 'of which', value: '0.5%', name: 'come twice' },
    ],
    result: { lead: 'so each day you pay for', name: 'plays too many' },
    example: 'A smaller example: 0.5% of 2,000 letters is 10 letters.',
    answer: 10_000_000,
    options: [
      { value: 1_000_000, feedback: 'One zero too few. 1% of 2 billion is 20 million, and half of that is 10 million.' },
      { value: 10_000_000, feedback: 'Right. At 2 dollars for each 1,000 plays, that is 20,000 dollars a day.' },
      { value: 100_000_000, feedback: 'One zero too many. That would be 5%.' },
      { value: 1_000_000_000, feedback: 'That is half of all events. 0.5% is half of one percent.' },
    ],
    unit: 'plays',
    summary: '0.5% of 2 billion = 10 million repeats a day. At $2 for 1,000 plays, that is $20,000.',
    target: 'Repeated plays',
  },
  riskLimit: 3,
  risks: [
    { id: 'twice', text: 'The same event is counted twice', problem: 'repeats' },
    { id: 'field', text: 'Another team changes the events', problem: 'renamed' },
    { id: 'silent', text: 'A job works, but its result is wrong', problem: 'missing' },
    { id: 'again', text: 'Old results have to be calculated again', problem: 'sixMonths' },
    { id: 'clock', text: 'A day does not end at the same time everywhere', problem: 'twoDays' },
    { id: 'robots', text: 'Somebody makes up plays to earn money', problem: 'robots' },
    { id: 'zone', text: 'A server room loses its power' },
  ],
  targets: [
    {
      id: 'correct',
      name: 'Payouts',
      value: 'Off by 0.1% at most',
      requirement: 'Payouts off by 0.1% at most',
      known: true,
      watch: {
        signal: 'off',
        title: 'The payouts are wrong',
        detail: (metrics) => `They are ${((metrics as TruthMetrics).off * 100).toFixed(1)}% off. That is about $${Math.round((metrics as TruthMetrics).off * PAID_PER_DAY).toLocaleString('en')} each day.`,
        causes: [],
        question: (design) =>
          get(design, 'job', 'repeats') === 'number' ? { text: 'Is everything there that should be?', on: 'job' } : { text: 'Which events does the job count twice?', on: 'job' },
      },
    },
    {
      id: 'agree',
      name: 'Agreement',
      value: 'Live and report within 1%',
      requirement: 'Live counts and report within 1%',
      known: true,
      watch: {
        signal: 'gap',
        title: 'Two numbers for the same thing',
        detail: (metrics) => `The live counts and the report differ by ${((metrics as TruthMetrics).gap * 100).toFixed(1)}%. The target is 1%.`,
        causes: ['off'],
        question: () => ({ text: 'Do the live counts follow the same rules as the job?', on: 'live' }),
      },
    },
    {
      id: 'ready',
      name: 'Ready',
      value: 'Every day at 06:00',
      requirement: 'Report ready at 06:00',
      known: true,
      watch: {
        signal: 'hours',
        title: 'The report is late',
        detail: (metrics) => {
          const { held, hours } = metrics as TruthMetrics;
          return held ? 'Your checks hold it back until somebody has looked.' : hours > 90 ? 'Nobody starts the job.' : `The job takes ${hours.toFixed(1)} hours, and it has ${limits.hours}.`;
        },
        causes: [],
        question: () => ({ text: 'What does the job have to do now, and with how many machines?', on: 'job' }),
      },
    },
    { id: 'trace', name: 'Proof', value: 'Each payout can be traced to its plays', requirement: 'Each payout can be traced to its plays', known: false },
  ],
  users: { one: 'creator', many: 'creators' },
  guide: [],
  toDo: [
    { text: 'Decide what happens to events that come twice', done: (design) => get(design, 'job', 'repeats') !== 'count' },
    { text: 'Open the settings of the live counts', done: (_, opened) => opened.has('live') },
    { text: 'Decide who looks at results before they are paid', done: (design) => has(design, 'quality') },
    { text: 'Decide how you hear about changes to the app', done: (design) => has(design, 'registry') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'One large delivery each night' },
    { name: 'Reads', text: 'Add up two or three columns over millions of rows' },
    { name: 'Searches', text: 'By day, country and creator' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { off, gap, hours, held } = metrics as TruthMetrics;
    return `Payouts were ${(off * 100).toFixed(2)}% off, and the live counts differed from the report by ${(gap * 100).toFixed(1)}%. ${held ? 'Your checks were holding the report back.' : hours > 90 ? 'Nobody started the job.' : `The job took ${hours.toFixed(1)} hours.`}`;
  },
} satisfies Level;
