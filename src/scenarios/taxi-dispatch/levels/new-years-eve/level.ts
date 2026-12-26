import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, matchTarget } from '../../city';
import { nextHint } from './hints';
import { get, hasLimit, kit, limits, nightServers, paysLater, sheds, shedsExtras, survives, type NightMetrics } from './kit';
import { mainLesson } from './lessons';
import { NightRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'shedder') && !sheds(design)) wrong.push('Load shedder: requests go around it');
  if (has(design, 'payments') && !paysLater(design)) wrong.push('Queue: your servers wait for each payment anyway');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single rides');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: {}, database: { type: 'relational', size: 'M' }, prices: {}, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'database'], ['app', 'prices'], ['app', 'bank']],
  ),
  budget: 48,
  pass: 0.8,
  problems: {
    midnight: 'Two million people at midnight',
    ghosts: 'Taxis ordered by riders who do not exist',
    fireworks: 'Careless release that fills the memory',
    centre: 'Data centre on fire',
    bankDown: 'Payment company that does not answer',
    network: 'Phones that all come back at once',
    robots: 'Flood of requests from robots',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'midnight', at: 20 },
        { kind: 'ghosts', at: 92 },
        { kind: 'fireworks', at: 124 },
        { kind: 'centre', at: 154 },
        { kind: 'bankDown', at: 184 },
      ],
      ['network', 'robots'],
    ),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'midnight', at: 20 }] },
  createRun: (design, plan) => new NightRun(design, plan),
  wrongParts,

  mission: 'It is New Year’s Eve. Bring two million people home, at a fair price.',
  request:
    'Tonight is our night! At midnight, two million people want a taxi at the same moment. Everybody needs a driver within 3 seconds, and failed rides must stay under 1%. Last year, one ride cost nine times the normal price, and we were on the news for a week. So never more than 3 times!',
  questionLimit: 3,
  questions: [
    {
      id: 'worst',
      text: 'What would be the worst thing that could happen?',
      answer: 'That we lose a data centre while people sit in taxis. The rides must go on, whatever burns. At ten o’clock, I will switch one off to see if you listened.',
      reveals: 'rides',
    },
    { id: 'extras', text: 'Can the app do without something at midnight?', answer: 'The map before a ride, old receipts and ratings. They are about 40% of all requests. But never a ride!' },
    { id: 'when', text: 'Do you know when people will come?', answer: 'Do I know when midnight is? Yes. It is the same time every year.' },
    { id: 'money', text: 'Do rides have to be paid at once?', answer: 'No. We know everybody’s card. If the money comes tomorrow, I will not even notice.' },
    { id: 'code', text: 'Will anybody change the app tonight?', answer: 'One of the developers said something about a surprise. I love surprises!' },
    { id: 'champagne', text: 'Where will you be at midnight?', answer: 'At a party, on the other side of the city. So I will need a taxi.' },
  ],
  estimate: {
    question: 'How many people get home in the first hour?',
    intro: 'More servers do not make more taxis. Before you promise anything, work out *what your drivers can do*.',
    given: [
      { value: '100,000', name: 'drivers on the road' },
      { lead: 'who each manage', value: '3', name: 'rides an hour, one person each' },
    ],
    result: { lead: 'so in the first hour, you bring home', name: 'people' },
    example: 'A smaller example: 20 drivers with 2 rides an hour each bring 40 people home.',
    answer: 300_000,
    options: [
      { value: 33_000, feedback: 'You divided. Each driver takes 3 people, so there are more people than drivers.' },
      { value: 300_000, feedback: 'Right. 100,000 × 3 = 300,000. Two million are asking, so most will wait, whatever you build. Be honest with them, and keep the price fair.' },
      { value: 2_000_000, feedback: 'That is how many want to go home. How many can your drivers take?' },
      { value: 3_000_000, feedback: 'One zero too many. 100,000 × 3 is 300,000.' },
    ],
    unit: 'people',
    summary: '100,000 drivers × 3 rides an hour = 300,000 people, of 2 million who ask.',
    target: 'Home in the first hour',
  },
  riskLimit: 3,
  risks: [
    { id: 'clock', text: 'Everybody asks at the same moment', problem: 'midnight' },
    { id: 'nobody', text: 'Somebody orders taxis for fun, or for money', problem: 'ghosts' },
    { id: 'surprise', text: 'Somebody releases code tonight', problem: 'fireworks' },
    { id: 'fire', text: 'A whole data centre is gone', problem: 'centre' },
    { id: 'card', text: 'Another company cannot keep up', problem: 'bankDown' },
    { id: 'signal', text: 'Phones lose their network, and all come back', problem: 'network' },
    { id: 'letter', text: 'Robots keep everybody else out', problem: 'robots' },
    { id: 'summer', text: 'The clocks change to summer time' },
  ],
  targets: [
    matchTarget(limits.speedMs, CAUSES, (design) =>
      get(design, 'app', 'scale') === 'auto' ? { text: 'How long does a new server take, and how long does midnight?', on: 'app' } : undefined,
    ),
    failedTarget(CAUSES, (design) => (nightServers(design) < 20 && !shedsExtras(design) ? { text: 'How many requests come at midnight, and how many can one server answer?', on: 'app' } : undefined)),
    {
      id: 'price',
      name: 'Price of a ride',
      value: 'At most 3× normal',
      requirement: 'Never more than 3 times the price',
      known: true,
      watch: {
        signal: 'highest',
        title: 'Rides are too expensive',
        detail: (metrics) => `The highest price is ${(metrics as NightMetrics).highest.toFixed(1)} times the normal one. You promised at most 3.`,
        causes: [],
        question: (design) => (hasLimit(design) ? undefined : { text: 'Who tells the formula when to stop?', on: 'prices' }),
      },
    },
    { id: 'rides', name: 'If a data centre is gone', value: 'Rides go on', requirement: 'Rides go on without a data centre', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide how you get enough servers in time', done: (design) => get(design, 'app', 'scale') !== 'none' || nightServers(design) >= 10 },
    { text: 'Decide how high a price can go', on: 'prices', done: (_, opened) => opened.has('prices') },
    { text: 'Decide what happens to rides if the payment company is down', done: paysLater },
    { text: 'Look for what exists only once', on: 'database', done: (design, opened) => survives(design) || (opened.has('app') && opened.has('database')) },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Each ride is changed 3 times, up to 650 changes a second' },
    { name: 'Reads', text: 'One ride at a time, up to 650 a second' },
    { name: 'Searches', text: 'Support looks for a ride 4 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { requests, speedMs, errorRate, highest, servers, serverLoad } = metrics as NightMetrics;
    return `${Math.round(requests).toLocaleString('en')} requests per second reached ${Math.floor(servers)} servers, at ${percent(serverLoad)} load. Finding a driver took ${(speedMs / 1000).toFixed(1)} s, ${(errorRate * 100).toFixed(1)}% of ride requests failed, and the highest price was ${highest.toFixed(1)} times the normal one.`;
  },
} satisfies Level;
