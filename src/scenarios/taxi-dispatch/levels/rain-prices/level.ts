import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { nextHint } from './hints';
import { get, kit, lateness, limits, pricesIn, readers, times, type PriceMetrics } from './kit';
import { mainLesson } from './lessons';
import { PriceRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const place = pricesIn(design);
  if (!place) wrong.push('Prices: nobody works them out');
  if (has(design, 'stream') && !place) wrong.push('Event stream: its events do not become prices');
  if (has(design, 'prices') && place !== 'prices') wrong.push('Price store: not used');
  if (place === 'database') wrong.push('Database: used for prices that change every 10 seconds');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single rides');
  if (place && get<number>(design, 'processor', 'count') > readers(design)) wrong.push('Price calculator: more machines than partitions');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: {}, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'database']],
  ),
  budget: 28,
  pass: 0.55,
  problems: {
    burst: 'Rain that doubles the events',
    disaster: 'Fire at the station',
    stopped: 'Price calculator that stops',
    release: 'Careless release that loses the decimal point',
    swing: 'Drivers who race after prices',
    trick: 'Drivers who trick the formula',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'burst', at: 30 },
        { kind: 'disaster', at: 90 },
        { kind: 'stopped', at: 135 },
        { kind: 'release', at: 185 },
      ],
      ['swing', 'trick'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new PriceRun(design, plan),
  wrongParts,

  mission: 'Let the price follow the street, without making anybody angry.',
  request:
    'When it rains, everybody wants a taxi, and half of the drivers stay at home. If a ride costs a little more in those streets, drivers will come! So work out a price for each small area, all the time. It must follow the street within 2 minutes. But no wild jumps please, and never more than 3 times the normal price.',
  questionLimit: 3,
  questions: [
    {
      id: 'quote',
      text: 'What if the price changes during the ride?',
      answer: 'The rider said yes to a price. That is the price they pay, even if the whole city floods in the meantime.',
      reveals: 'seen',
    },
    { id: 'area', text: 'How large is an area?', answer: 'A few streets. There are 400 in each city, and 50 cities. It can rain in one, and be dry in the next.' },
    { id: 'uneven', text: 'Do all cities send as many events?', answer: 'No. The largest city sends 3 in 10 of all events. The small ones hardly send any.' },
    { id: 'person', text: 'Can a person change a price?', answer: 'They must be able to! Last year there was a flood, and a competitor asked for eight times the price. They are still sorry.' },
    { id: 'name', text: 'What will you call these prices?', answer: 'Marketing suggests “sunshine prices”. I am not convinced.' },
  ],
  estimate: {
    question: 'How many new prices do you have to store each second?',
    intro: 'Each area gets its own price, and a new one *every 10 seconds*. Work out how many that makes before you choose where to keep them.',
    given: [
      { value: '50', name: 'cities' },
      { lead: 'each with', value: '400', name: 'areas' },
      { lead: 'that get a new price every', value: '10', name: 'seconds' },
    ],
    result: { lead: 'so you store', name: 'prices per second' },
    example: 'A smaller example: 3 shops with 20 price tags each, all replaced every 10 minutes, make 6 tags a minute.',
    answer: 2000,
    options: [
      { value: 40, feedback: 'You left out the cities. 50 × 400 is 20,000 areas.' },
      { value: 2000, feedback: 'Right. 50 × 400 = 20,000 areas, and 20,000 ÷ 10 = 2,000. Nobody needs a price of a minute ago.' },
      { value: 20_000, feedback: 'That is the number of areas. They get a new price every 10 seconds, not every second.' },
      { value: 200_000, feedback: 'You multiplied by the 10 seconds. Divide by them instead.' },
    ],
    unit: 'per second',
    summary: '50 cities × 400 areas ÷ 10 seconds = 2,000 new prices per second.',
    target: 'New prices',
  },
  riskLimit: 3,
  risks: [
    { id: 'rain', text: 'Much more data arrives at the worst moment', problem: 'burst' },
    { id: 'news', text: 'High prices during a disaster', problem: 'disaster' },
    { id: 'stop', text: 'Prices stop changing, and nobody notices', problem: 'stopped' },
    { id: 'code', text: 'New code works out a wrong price', problem: 'release' },
    { id: 'race', text: 'Prices and drivers chase each other', problem: 'swing' },
    { id: 'cheat', text: 'People find out how to trick the formula', problem: 'trick' },
    { id: 'card', text: 'A credit card has expired' },
  ],
  targets: [
    {
      id: 'fresh',
      name: 'Prices',
      value: 'Follow the street within 2 minutes',
      requirement: 'Prices follow within 2 minutes',
      known: true,
      watch: {
        signal: 'delay',
        title: 'Prices belong to the weather of before',
        detail: (metrics) => `They are ${lateness((metrics as PriceMetrics).delay)} behind the street. The target is 2 minutes.`,
        causes: ['processorLoad', 'databaseLoad'],
        question: (design) =>
          get(design, 'stream', 'key') === 'city' && pricesIn(design)
            ? { text: 'All events of one city go to one machine. Are all cities the same size?', on: 'stream' }
            : { text: 'How many machines have something to do, and how far back do they look?', on: 'processor' },
      },
    },
    {
      id: 'calm',
      name: 'Changes',
      value: 'No jumps, and never above 3 times normal',
      requirement: 'No jumps, and never above 3 times normal',
      known: true,
      watch: {
        signal: 'highest',
        title: 'Prices are far too high',
        detail: (metrics) => `Somewhere, a ride costs ${times((metrics as PriceMetrics).highest)} the normal price. The most is 3 times.`,
        causes: ['jump'],
        question: () => ({ text: 'Who can stop a formula that is wrong?', on: 'processor' }),
      },
    },
    {
      id: 'speed',
      name: 'Showing a price',
      value: `Within ${limits.speedMs / 1000} seconds`,
      requirement: 'A price shown within 0.5 seconds',
      known: true,
      watch: {
        signal: 'speed',
        title: 'Riders wait for a price',
        detail: ({ speedMs }) => `${speedMs >= 3000 ? 'No price is shown at all' : `It takes ${Math.round(speedMs)} ms`}. The target is 500 ms.`,
        causes: ['serverLoad', 'databaseLoad'],
        question: (design) => (pricesIn(design) === 'database' ? { text: '2,000 prices a second replace the ones before. Does a database have to keep them?', on: 'database' } : undefined),
      },
    },
    { id: 'seen', name: 'At the end of a ride', value: 'Riders pay the price they saw', requirement: 'Riders pay the price they saw', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide how requests and positions reach a price calculator', done: (design) => pricesIn(design) !== undefined },
    { text: 'Give it enough machines for 40,000 events per second', done: (design) => pricesIn(design) !== undefined && readers(design) * 5000 >= 40_000 },
    { text: 'Decide how far back it looks, and how fast a price may move', done: (_, opened) => opened.has('processor') },
    { text: 'Decide which price a rider pays in the end', on: 'app', done: (_, opened) => opened.has('app') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Save rides and payments, 150 a second' },
    { name: 'Reads', text: 'Load a rider or a ride by its number' },
    { name: 'Searches', text: 'Support looks up rides, 3 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { delay, highest, jump, speedMs } = metrics as PriceMetrics;
    return `Prices were ${lateness(delay)} behind the street. The highest was ${times(highest)} the normal price, and prices moved by up to ${times(jump)} within a minute. A price was shown in ${Math.round(speedMs)} ms.`;
  },
} satisfies Level;
