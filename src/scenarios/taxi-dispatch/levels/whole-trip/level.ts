import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { nextHint } from './hints';
import { coordinates, kit, paysBy, remembers, STEPS, TRIPS, type TripMetrics } from './kit';
import { mainLesson } from './lessons';
import { TripRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (!paysBy(design)) wrong.push('Payments: nobody makes them');
  if (has(design, 'coordinator') && !coordinates(design)) wrong.push('Trip coordinator: leads no trips');
  if ((has(design, 'queue') || has(design, 'partner')) && paysBy(design) !== 'queue') wrong.push('Queue and partner connector: no payment goes through them');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single steps of a trip');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 3 }, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'database']],
  ),
  budget: 17,
  problems: {
    bankDown: 'Payment company that does not answer',
    silentDriver: 'Drivers who do not answer',
    release: 'Careless release that charges again',
    doubleTap: 'Riders who tap twice',
    restart: 'Server that forgets its trips',
    halfway: 'Trips that are cancelled after the payment',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'silentDriver', at: 35 },
        { kind: 'bankDown', at: 90 },
        { kind: 'release', at: 160 },
      ],
      ['doubleTap', 'restart', 'halfway'],
    ),
  trial: { code: 'JUDGE', duration: 70, events: [] },
  createRun: (design, plan) => new TripRun(design, plan),
  wrongParts,

  mission: 'Lead every trip from the first tap to the payment, whatever stops on the way.',
  request:
    'A trip is more than finding a driver! Somebody asks, a driver accepts, drives there, picks up, drives, arrives, and then we charge the card. We have 100 new trips every second. A tap must be answered within a second, no trip may get stuck, and everybody pays exactly once.',
  questionLimit: 3,
  questions: [
    {
      id: 'restart',
      text: 'What if a server restarts during a trip?',
      answer: 'Then nobody must notice. A trip takes twenty minutes, and we restart servers for every update.',
      reveals: 'alive',
    },
    { id: 'refuse', text: 'Do drivers accept every trip?', answer: 'Most of them. But some never answer at all, because the phone is in the car and they are having coffee.' },
    { id: 'tap', text: 'Do riders tap only once?', answer: 'Ha! If nothing happens within two seconds, they tap five times. You would too, in the rain.' },
    { id: 'bank', text: 'Can we rely on the payment company?', answer: 'Mostly. A few times a month it does not answer, and sometimes it answers so late that we do not know what happened.' },
    { id: 'stars', text: 'Do riders give the driver stars?', answer: 'Yes, one to five. Nobody has ever got a two, by the way.' },
  ],
  estimate: {
    question: 'How many steps have to be remembered each second?',
    intro: 'One trip has *eight steps*: ask, offer, accept, on the way, picked up, arrived, charged, done. Each one has to be remembered, or it is lost when something stops.',
    given: [
      { value: String(TRIPS), name: 'new trips per second' },
      { lead: 'each with', value: String(STEPS), name: 'steps' },
    ],
    result: { lead: 'so you have to remember', name: 'steps per second' },
    example: 'A smaller example: 5 letters a day, each with 3 stamps, need 15 stamps a day.',
    answer: 800,
    options: [
      { value: 100, feedback: 'That is only the number of new trips. Each one has eight steps.' },
      { value: 800, feedback: 'Right. 100 × 8 = 800 steps per second. A medium database does 600 operations.' },
      { value: 6000, feedback: 'That is the number of new trips in a minute.' },
      { value: 48_000, feedback: 'That is per minute. 100 × 8 = 800 in one second.' },
    ],
    unit: 'per second',
    summary: '100 trips × 8 steps = 800 steps to remember per second.',
    target: 'Steps to remember',
  },
  riskLimit: 3,
  risks: [
    { id: 'partner', text: 'Another company does not answer', problem: 'bankDown' },
    { id: 'person', text: 'A person does not answer', problem: 'silentDriver' },
    { id: 'code', text: 'New code charges people again', problem: 'release' },
    { id: 'twice', text: 'The same request arrives twice', problem: 'doubleTap' },
    { id: 'memory', text: 'A server forgets what it was doing', problem: 'restart' },
    { id: 'half', text: 'Something stops halfway, and is never undone', problem: 'halfway' },
    { id: 'crowd', text: 'A stadium empties' },
  ],
  targets: [
    {
      id: 'speed',
      name: 'Answer to a tap',
      value: 'Within 1 second',
      requirement: 'A tap answered within 1 second',
      known: true,
      watch: {
        signal: 'speed',
        title: 'The app answers slowly',
        detail: ({ speedMs }) => `${speedMs >= 3000 ? 'Taps get no answer' : `An answer takes ${(speedMs / 1000).toFixed(1)} seconds`}. The target is 1 second.`,
        causes: CAUSES,
        question: (design) => (paysBy(design) === 'servers' ? { text: 'What do your servers do while they wait for the payment company?', on: 'app' } : undefined),
      },
    },
    {
      id: 'stuck',
      name: 'Trips that are stuck',
      value: 'Under 1%',
      requirement: 'Under 1% of trips get stuck',
      known: true,
      watch: {
        signal: 'stuck',
        title: 'Trips do not go on',
        detail: ({ errorRate }) => `${percent(errorRate)} of trips are stuck between two steps. The target is under 1%.`,
        causes: CAUSES,
        question: () => ({ text: 'A trip waits for somebody. For how long, and what happens then?', on: 'app' }),
      },
    },
    {
      id: 'paid',
      name: 'Payments',
      value: 'Every trip paid exactly once',
      requirement: 'Every trip paid exactly once',
      known: true,
      watch: {
        signal: 'payments',
        title: 'Riders are charged wrongly',
        detail: (metrics) => `About ${Math.round((metrics as TripMetrics).wrongPayments)} payments a minute are lost or made twice.`,
        causes: [],
        question: (design) =>
          paysBy(design) ? { text: 'A call gets no answer, so it is made again. How does the payment company know?', on: 'bank' } : { text: 'Who tells the payment company that a trip is over?', on: 'bank' },
      },
    },
    { id: 'alive', name: 'If a server restarts', value: 'Every trip goes on', requirement: 'Trips go on when a server restarts', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide what remembers the steps of a trip', done: remembers },
    { text: 'Decide how a payment reaches the payment company', done: (design) => paysBy(design) !== undefined },
    { text: 'Decide how long a trip waits for a driver', on: 'app', done: (_, opened) => opened.has('app') },
    { text: 'Decide what happens when a payment is tried again', done: (design, opened) => paysBy(design) === 'servers' || opened.has('partner') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Change one trip at a time, up to 800 times a second. Several servers must agree about each step' },
    { name: 'Reads', text: 'Load a trip by its number, 100 a second' },
    { name: 'Searches', text: 'Support looks up trips by rider or street, 3 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, wrongPayments, databaseLoad } = metrics as TripMetrics;
    return `A tap was answered in ${(speedMs / 1000).toFixed(1)} seconds, and ${(errorRate * 100).toFixed(1)}% of trips were stuck. ${wrongPayments > 0 ? `${Math.round(wrongPayments).toLocaleString('en')} payments a minute went wrong` : 'All payments were right'}, and the database was at ${percent(databaseLoad)} load.`;
  },
} satisfies Level;
