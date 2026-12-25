import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent, TIMEOUT_MS } from '../../../../engine/signal';
import { dispatch, kit, seconds, type TaxiMetrics } from '../../kit';
import { DRIVERS, TaxiRun, UPDATE_SECONDS } from '../../simulation';
import { nextHint } from './hints';
import { mainLesson } from './lessons';

function wrongParts(design: Design): string[] {
  const { positions } = dispatch(design);
  const wrong: string[] = [];
  if (has(design, 'index') && positions !== 'index') wrong.push('Location index: not used');
  if (positions === 'database') wrong.push('Database: used for live positions');
  return wrong;
}

export default {
  kit,
  budget: 4.5,
  problems: { concert: 'Concert ends', tunnel: 'Drivers in a tunnel', rain: 'Sudden rain' },
  plan: (code) =>
    planRun(code, [
      { kind: 'concert', at: 35 },
      { kind: 'tunnel', at: 90 },
      { kind: 'rain', at: 170 },
    ]),
  trial: {
    code: 'JUDGE',
    duration: 120,
    events: [
      { kind: 'tunnel', at: 10 },
      { kind: 'concert', at: 95 },
    ],
  },
  createRun: (design, plan) => new TaxiRun(design, plan),
  wrongParts,

  mission: 'Give every rider a driver nearby, and keep the service running for four minutes.',
  request:
    'We start on Monday with 2,000 drivers in one city. Each phone sends its position every 4 seconds. When someone asks for a taxi, find a driver nearby within 2 seconds. It should almost never fail!',
  questionLimit: 3,
  questions: [
    {
      id: 'same',
      text: 'What if two riders want the same driver?',
      answer: 'One gets the driver, and the other gets the next one. Two strangers at one taxi door would be a disaster.',
      reveals: 'once',
    },
    {
      id: 'silent',
      text: 'Do phones ever lose their connection?',
      answer: 'In the river tunnel, for about a minute. Never send a rider to a position older than 30 seconds.',
      reveals: 'fresh',
    },
    { id: 'history', text: 'Do you keep old positions?', answer: 'No, only where drivers are now. We do keep every ride, because we have to pay for it.' },
    { id: 'busy', text: 'When is it busiest?', answer: 'When it rains. Six times as many people want a taxi, all at once.' },
    { id: 'colour', text: 'Which colour are the taxis?', answer: 'Yellow, of course!' },
  ],
  estimate: {
    question: 'How many positions arrive?',
    intro:
      'About 5 people ask for a taxi each second. That is not much. But every driver’s phone sends *position updates* all day, and your server has to handle those too.',
    given: [
      { value: DRIVERS.toLocaleString('en'), name: 'drivers on the road' },
      { lead: 'each sends its position every', value: String(UPDATE_SECONDS), name: 'seconds' },
    ],
    result: { lead: 'so the server gets', name: 'position updates per second' },
    example: 'A smaller example: 40 drivers, each sending a position every 4 seconds, make 10 updates per second.',
    answer: 500,
    options: [
      { value: 5, feedback: 'That is how many riders ask for a taxi each second. Drivers send far more.' },
      { value: 500, feedback: 'Right. 2,000 drivers ÷ 4 seconds = 500 updates every second, or 100 for each ride.' },
      { value: 2000, feedback: 'That would be true if every phone sent its position each second. They send it every 4 seconds.' },
      { value: 8000, feedback: 'You multiplied. The updates are spread out, so divide the drivers by the 4 seconds.' },
    ],
    unit: 'per second',
    summary: '2,000 drivers ÷ 4 seconds = 500 position updates per second.',
    target: 'Positions that arrive',
  },
  riskLimit: 3,
  risks: [
    { id: 'theft', text: 'Someone steals payment details' },
    { id: 'same', text: 'Two riders get the same driver', problem: 'concert' },
    { id: 'old', text: 'A position is out of date', problem: 'tunnel' },
    { id: 'price', text: 'The price of a ride is wrong' },
    { id: 'rush', text: 'Everyone wants a taxi at once', problem: 'rain' },
    { id: 'border', text: 'A driver leaves the city' },
  ],
  targets: [
    {
      id: 'errors',
      name: 'Failed rides',
      value: 'Under 1%',
      requirement: 'Failed rides under 1%',
      known: true,
      watch: {
        signal: 'errors',
        title: 'Riders are not getting a taxi',
        detail: ({ errorRate }) => `${percent(errorRate)} of ride requests fail. The target is under 1%.`,
        causes: ['serverLoad', 'positionAge', 'ridersPerDriver', 'databaseLoad'],
        question: (design) =>
          dispatch(design).positions === 'database'
            ? { text: 'Every position goes to the database, 500 times a second. Is that the right place?', on: 'app' }
            : undefined,
      },
    },
    {
      id: 'speed',
      name: 'Finding a driver',
      value: 'Within 2 seconds',
      requirement: 'A driver within 2 seconds',
      known: true,
      watch: {
        signal: 'speed',
        title: 'Riders wait too long for a driver',
        detail: ({ speedMs }) => `${speedMs >= TIMEOUT_MS ? 'The search gives up' : `Finding one takes ${seconds(speedMs)}`}. The target is 2 seconds.`,
        causes: ['serverLoad', 'databaseLoad'],
      },
    },
    { id: 'once', name: 'If two want the same driver', value: 'Only one gets them', requirement: 'One rider for each driver', known: false },
    {
      id: 'fresh',
      name: 'Driver positions',
      value: 'Never older than 30 seconds',
      requirement: 'Positions under 30 seconds old',
      known: false,
      watch: {
        signal: 'positionAge',
        title: 'Riders are sent to old positions',
        detail: ({ positionAge }: TaxiMetrics) => `The oldest position is from ${Math.round(positionAge)} seconds ago. The target is 30 seconds.`,
        causes: ['positionAge'],
        question: () => ({ text: 'How long does your server believe a phone that has gone silent?', on: 'app' }),
      },
    },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Connect riders and drivers to a dispatch server', on: 'app', done: (design) => ['riders', 'drivers'].every((from) => connected(design, from, 'app')) },
    { text: 'Give the server a place for rides, and one for positions', done: (design) => !kit.check(design).blocking },
    { text: 'Open the server and decide how it books a driver', on: 'app', done: (_, opened) => opened.has('app') },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: (_, asked) => [
    { name: 'Writes', text: 'Save each ride and its payment, a few times a second' },
    { name: 'Reads', text: 'Load a rider or a ride by its number' },
    { name: 'Must be kept', text: asked.includes('history') ? 'Every ride. Old positions are not needed' : 'Every ride. You did not ask about positions' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, errorRate, serverLoad, positionAge }: TaxiMetrics) =>
    `Finding a driver took ${seconds(speedMs)}, and ${percent(errorRate)} of ride requests failed. The server’s load was ${percent(serverLoad)}, and the oldest position was ${Math.round(positionAge)} seconds old.`,
} satisfies Level;
