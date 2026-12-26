import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { nextHint } from './hints';
import { corrects, get, kit, limits, NEARBY, PER_ROADS, REQUESTS, routes, usesRegistry, usesRoads, type ArrivalMetrics } from './kit';
import { mainLesson } from './lessons';
import { ArrivalRun } from './simulation';

const CAUSES = ['roadsLoad', 'modelLoad', 'serverLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'roads') && !usesRoads(design)) wrong.push('Route engine: nobody asks it');
  if ((has(design, 'model') || has(design, 'training')) && !corrects(design)) wrong.push('Training and model servers: their model is not used');
  if (has(design, 'models') && !usesRegistry(design)) wrong.push('Model registry: models go around it');
  return wrong;
}

export default {
  kit,
  start: build(kit, { app: {}, monitoring: {} }, [['riders', 'app']]),
  budget: 24,
  pass: 0.55,
  problems: {
    bridge: 'Bridge that is closed',
    newModel: 'Model that learned from a holiday',
    snow: 'First snow in ten years',
    release: 'Careless release that swaps north and east',
    slowModel: 'Model that has become slow',
    towers: 'Positions that jump between tall buildings',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'bridge', at: 30 },
        { kind: 'newModel', at: 80 },
        { kind: 'snow', at: 130 },
        { kind: 'release', at: 180 },
      ],
      ['slowModel', 'towers'],
    ),
  trial: { code: 'JUDGE', duration: 70, events: [] },
  createRun: (design, plan) => new ArrivalRun(design, plan),
  wrongParts,

  mission: 'Promise every rider a time, and keep the promise.',
  request:
    'Riders do not mind waiting 8 minutes, if we said 8 minutes. So the app now answers the question “How long?”. The answer must come within 300 ms, and be right within 2 minutes on average. Today we measure in a straight line, and that promises a taxi through the river. We have two years of trips. Can we learn from them?',
  questionLimit: 3,
  questions: [
    {
      id: 'fair',
      text: 'Does every rider have to get the nearest taxi?',
      answer: 'No, that is only what it does today. I want all riders together to wait less: 6 minutes on average at most. Sometimes that means giving somebody the second nearest.',
      reveals: 'wait',
    },
    { id: 'traffic', text: 'Do we know how fast the streets are?', answer: 'Our 200,000 taxis drive on them all day, and tell us where they are every 4 seconds. Can you do something with that?' },
    { id: 'wrong', text: 'What is worse: too early, or too late?', answer: 'Too late! If the taxi comes a little earlier, people are happy. If it comes later, they call us.' },
    { id: 'change', text: 'How often do the streets change?', answer: 'Every day. A bridge closes, a market opens, and then there is the marathon.' },
    { id: 'music', text: 'May riders choose the music?', answer: 'Drivers voted on that. The answer was very clear.' },
  ],
  estimate: {
    question: 'How many routes do you have to work out each second?',
    intro: 'To find the best taxi, you need the time for *several taxis*, and not only for one. Every one of them is a route through the city.',
    given: [
      { value: String(REQUESTS), name: 'riders ask per second' },
      { lead: 'and for each one, you look at', value: String(NEARBY.few), name: 'taxis' },
    ],
    result: { lead: 'so you work out', name: 'routes per second' },
    example: 'A smaller example: 4 people who each compare 3 hotels read 12 descriptions.',
    answer: 5000,
    options: [
      { value: 50, feedback: 'You divided. Each rider needs a route for every taxi you look at, so multiply.' },
      { value: 500, feedback: 'That is one taxi for each rider. Which one would that be?' },
      { value: 5000, feedback: 'Right. 500 × 10 = 5,000. With all 200 taxis in the district it would be 100,000, and one machine does 1,000.' },
      { value: 100_000, feedback: 'That is for all 200 taxis in the district. Most of them are obviously too far away.' },
    ],
    unit: 'per second',
    summary: '500 riders × 10 taxis = 5,000 routes per second.',
    target: 'Routes to work out',
  },
  riskLimit: 3,
  risks: [
    { id: 'closed', text: 'A street is not what the map says', problem: 'bridge' },
    { id: 'learned', text: 'A model learned from an unusual day', problem: 'newModel' },
    { id: 'never', text: 'Something happens that was never in the data', problem: 'snow' },
    { id: 'code', text: 'New code gives numbers that only look right', problem: 'release' },
    { id: 'heavy', text: 'A better model needs more time', problem: 'slowModel' },
    { id: 'signal', text: 'Positions are not exact', problem: 'towers' },
    { id: 'pay', text: 'A driver is paid twice' },
  ],
  targets: [
    {
      id: 'speed',
      name: 'Answer to “How long?”',
      value: `Within ${limits.speedMs} ms`,
      requirement: `“How long?” answered within ${limits.speedMs} ms`,
      known: true,
      watch: {
        signal: 'speed',
        title: 'Riders wait for an answer',
        detail: ({ speedMs }) => `${speedMs >= 3000 ? 'No answer comes at all' : `It takes ${Math.round(speedMs)} ms`}. The target is ${limits.speedMs} ms.`,
        causes: CAUSES,
        question: (design) => (get(design, 'app', 'nearby') === 'all' ? { text: 'For how many taxis do you ask the way, and how many of them could really be the best?', on: 'app' } : undefined),
      },
    },
    {
      id: 'errors',
      name: 'Without an answer',
      value: 'Under 1%',
      requirement: 'Under 1% without an answer',
      known: true,
      watch: {
        signal: 'errors',
        title: 'Riders get no answer',
        detail: ({ errorRate }) => `${Math.round(errorRate * 100)}% of the questions get none. The target is under 1%.`,
        causes: CAUSES,
        question: (design) => (usesRoads(design) ? { text: 'Compare your estimate with what the route engine can do.', on: 'roads' } : undefined),
      },
    },
    {
      id: 'right',
      name: 'The promise',
      value: 'Off by 2 minutes at most, on average',
      requirement: 'Promises off by 2 minutes at most',
      known: true,
      watch: {
        signal: 'off',
        title: 'Taxis do not come when you said',
        detail: (metrics) => `On average, your promise is ${(metrics as ArrivalMetrics).off.toFixed(1)} minutes off. The target is 2.`,
        causes: [],
        question: (design) =>
          !usesRoads(design)
            ? { text: 'Can a taxi drive in a straight line?', on: 'app' }
            : corrects(design)
              ? { text: 'Does your model know the same facts now as when it learned?', on: 'model' }
              : { text: 'What do two years of trips know that a map does not?', on: 'trips' },
      },
    },
    { id: 'wait', name: 'All riders together', value: 'Wait 6 minutes at most, on average', requirement: 'Riders wait 6 minutes at most', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide what knows the way through the streets', done: usesRoads },
    { text: 'Make sure that it can work out all the routes you ask for', done: (design) => usesRoads(design) && get<number>(design, 'roads', 'count') * PER_ROADS > routes(design) },
    { text: 'Decide how you learn from two years of trips', done: corrects },
    { text: 'Decide what happens with a new model', done: usesRegistry },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, off, wait, roadsLoad } = metrics as ArrivalMetrics;
    return `An answer took ${Math.round(speedMs)} ms, and was ${off.toFixed(1)} minutes off on average. Riders waited ${wait.toFixed(1)} minutes for a taxi.${roadsLoad > 0 ? ` The route engine was at ${Math.round(roadsLoad * 100)}% load.` : ''}`;
  },
} satisfies Level;
