import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { nextHint } from './hints';
import { calculates, checked, EXACT, finishText, get, kit, pays, timeOfNight, type PayMetrics } from './kit';
import { mainLesson } from './lessons';
import { PayRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'job') && !calculates(design)) wrong.push('Batch job: has nothing to read, no start, or nowhere to write');
  if (has(design, 'partner') && !pays(design)) wrong.push('Partner connector: has no payments to make');
  if (has(design, 'ledger') && !EXACT.includes(get(design, 'ledger', 'type'))) wrong.push('Ledger: a type that is not made for exact transactions');
  return wrong;
}

export default {
  kit,
  start: build(kit, { ledger: { type: 'relational', size: 'M' }, monitoring: {} }, []),
  budget: 11.5,
  pass: 0.55,
  problems: {
    winter: 'Night with an hour that happens twice',
    release: 'Careless release that loses cents',
    refund: 'Money back for rides that are already in the book',
    noAnswer: 'Payments without an answer',
    rerun: 'Job that has to run again',
    largeCompany: 'One company with a third of all rides',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'winter', at: 30 },
        { kind: 'release', at: 80 },
        { kind: 'refund', at: 130 },
        { kind: 'noAnswer', at: 180 },
      ],
      ['rerun', 'largeCompany'],
    ),
  trial: { code: 'JUDGE', duration: 240, events: [] },
  createRun: (design, plan) => new PayRun(design, plan),
  wrongParts,

  mission: 'Pay 100,000 drivers tonight, on time and right to the cent.',
  request:
    'Every night, we pay our 100,000 drivers for the 1.5 million rides of the day. The money has to be on its way by 05:30. It must be right to the cent, because a driver counts every ride! And before anything leaves, I want to be sure that we do not pay out more than riders paid us.',
  questionLimit: 3,
  questions: [
    {
      id: 'why',
      text: 'What if a driver asks how an amount was made?',
      answer: 'We must be able to show it, line by line, also for last year. The tax office asks the same question, and they are less friendly.',
      reveals: 'proof',
    },
    { id: 'day', text: 'When does a day end?', answer: 'At midnight, of course! Well, in each city. In São Paulo, that is a few hours after Madrid. The last city is done at 01:15 our time.' },
    { id: 'fleet', text: 'Does every driver work alone?', answer: 'No, many work for a company. The largest one owns 3 in 10 of our taxis.' },
    { id: 'limit', text: 'Does the payment company have rules?', answer: 'Yes. They accept a certain number of calls per second, and refuse the rest. And now and then, they simply do not answer.' },
    { id: 'coins', text: 'Can drivers be paid in coins?', answer: 'One of them asked for that. We said no.' },
  ],
  estimate: {
    question: 'What does half a cent cost?',
    intro: 'The share of a driver is rarely a whole number of cents. Somebody suggests *rounding after each ride*. Work out what that can cost before you say yes.',
    given: [
      { value: '1,500,000', name: 'rides a day' },
      { lead: 'each up to', value: '0.5', name: 'cents too high or too low' },
    ],
    result: { lead: 'so in one day, up to', name: 'dollars go missing' },
    example: 'A smaller example: 1,000 rides that are each half a cent off make 500 cents, which is $5.',
    answer: 7500,
    options: [
      { value: 75, feedback: 'Two zeros are missing. 1,500,000 × 0.5 cents = 750,000 cents.' },
      { value: 7500, feedback: 'Right. 1,500,000 × 0.5 = 750,000 cents, or $7,500, every day. Round once for each driver, and it is hardly anything.' },
      { value: 750_000, feedback: 'That is in cents. Divide by 100 to get dollars.' },
      { value: 3_000_000, feedback: 'You divided by 0.5. Each ride costs half a cent, so multiply.' },
    ],
    unit: 'dollars',
    summary: '1,500,000 rides × 0.5 cents = 750,000 cents = $7,500 a day.',
    target: 'Cost of rounding each ride',
  },
  riskLimit: 3,
  risks: [
    { id: 'clock', text: 'An hour happens twice', problem: 'winter' },
    { id: 'cents', text: 'New code is a few cents off', problem: 'release' },
    { id: 'after', text: 'Something changes after it was paid', problem: 'refund' },
    { id: 'silence', text: 'Nobody knows if a payment arrived', problem: 'noAnswer' },
    { id: 'again', text: 'A job runs twice', problem: 'rerun' },
    { id: 'large', text: 'One company has far more rides than the others', problem: 'largeCompany' },
    { id: 'map', text: 'The map shows the wrong street' },
  ],
  targets: [
    {
      id: 'done',
      name: 'Payments',
      value: 'All sent by 05:30',
      requirement: 'All payments sent by 05:30',
      known: true,
      watch: {
        signal: 'finish',
        title: 'The money will be late',
        detail: (metrics) => `At this speed, the last driver is paid ${finishText((metrics as PayMetrics).finish) === 'never' ? 'never' : `at ${finishText((metrics as PayMetrics).finish)}`}. The target is 05:30.`,
        causes: ['progress', 'busiest', 'ledgerLoad'],
        question: (design) =>
          get(design, 'job', 'key') === 'company' && calculates(design)
            ? { text: 'One company has 3 in 10 of all rides. How many machines work on them?', on: 'job' }
            : { text: 'What takes longest: adding up, or paying?', on: 'partner' },
      },
    },
    {
      id: 'exact',
      name: 'Amounts',
      value: 'Right to the cent',
      requirement: 'Every amount right to the cent',
      known: true,
      watch: {
        signal: 'wrong',
        title: 'Drivers get a wrong amount',
        detail: (metrics) => `${((metrics as PayMetrics).wrong * 100).toFixed(1)}% of drivers get more or less than they earned.`,
        causes: [],
        question: () => ({ text: 'Were all rides there when the job started? And what happens to half a cent?', on: 'job' }),
      },
    },
    { id: 'match', name: 'A total that is wrong', value: 'Is noticed before it is paid', requirement: 'A wrong total is noticed before it is paid', known: true },
    { id: 'proof', name: 'Each amount', value: 'Can be explained, line by line', requirement: 'Each amount can be explained', known: false },
  ],
  users: { one: 'driver', many: 'drivers' },
  guide: [],
  toDo: [
    { text: 'Decide what adds up the rides, and what starts it', done: calculates },
    { text: 'Decide who looks at the amounts before they are paid', done: checked },
    { text: 'Decide how the money leaves', done: pays },
    { text: 'Open the ledger, and decide how it changes', on: 'ledger', done: (_, opened) => opened.has('ledger') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'What a driver earned and what was paid belong together: both are saved, or neither, 300 times a second' },
    { name: 'Reads', text: 'All lines of one driver, for any day' },
    { name: 'Must be kept', text: 'Every line, for ten years' },
  ],
  hint: nextHint,
  clock: timeOfNight,
  lesson: mainLesson,
  describe: (metrics) => {
    const { progress, paid, wrong, finish } = metrics as PayMetrics;
    const calculation = progress >= 1 ? 'All rides were added up' : `${Math.round(progress * 100)}% of the rides were added up`;
    return `${calculation}, and ${Math.round(paid * 100)}% of the drivers were paid. ${paid >= 1 ? '' : `The last one would get the money ${finishText(finish) === 'never' ? 'never' : `at ${finishText(finish)}`}. `}${(wrong * 100).toFixed(1)}% of the amounts were wrong.`;
  },
} satisfies Level;
