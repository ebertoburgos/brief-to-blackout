import { build } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, matchTarget } from '../../city';
import { seconds } from '../../kit';
import { nextHint } from './hints';
import { get, isNear, kit, limits, PER_INDEX, POSITIONS, type CitiesMetrics } from './kit';
import { mainLesson } from './lessons';
import { CitiesRun } from './simulation';

const CAUSES = ['serverLoad', 'indexLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (design.parts.router && !isNear(design)) wrong.push('Global router: there is only one data centre to choose from');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for single rides');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 6 }, index: {}, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'index'], ['app', 'database']],
  ),
  budget: 47,
  problems: {
    airport: 'Airport that closes in a storm',
    indexStop: 'Machine that loses its positions',
    release: 'Careless release that mixes up miles and kilometres',
    border: 'Riders near a border',
    carnival: 'Carnival in three cities',
    centre: 'Data centre without power',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'airport', at: 35 },
        { kind: 'indexStop', at: 95 },
        { kind: 'release', at: 155 },
      ],
      ['border', 'carnival', 'centre'],
    ),
  trial: { code: 'JUDGE', duration: 70, events: [] },
  createRun: (design, plan) => new CitiesRun(design, plan),
  wrongParts,

  mission: 'Take the service from one city to fifty, on three continents.',
  request:
    'We are going to be big! 50 cities on three continents, with 200,000 drivers who send 50,000 positions per second. A rider in Osaka must find a driver as fast as one in Madrid: within 1.5 seconds. And please send the nearest taxi, even if it stands on the other side of some border.',
  questionLimit: 3,
  questions: [
    {
      id: 'apart',
      text: 'If something breaks in one city, may the others notice?',
      answer: 'No! A storm in Madrid is no reason to walk home in Osaka. Keep trouble where it is.',
      reveals: 'apart',
    },
    { id: 'size', text: 'Are the cities about the same size?', answer: 'Not at all. The largest one has 3 in 10 of all our drivers. The smallest has forty taxis.' },
    { id: 'cross', text: 'Do rides go from one city to another?', answer: 'Hardly ever. But inside a city, taxis cross rivers and districts all day.' },
    { id: 'release', text: 'Who changes the app?', answer: 'Thirty developers now. Many let an AI assistant write the code. A new version goes out every hour!' },
    { id: 'flag', text: 'Will each city get its own logo?', answer: 'I have fifty drafts here already. Do you want to see them?' },
  ],
  estimate: {
    question: 'How many taxis does a search have to look at?',
    intro: 'A rider only cares about taxis nearby. If the map is divided into *small areas*, a search can skip all the others.',
    given: [
      { value: '200,000', name: 'drivers' },
      { lead: 'spread over', value: '50', name: 'cities' },
      { lead: 'each divided into', value: '100', name: 'areas' },
    ],
    result: { lead: 'so one area has about', name: 'taxis' },
    example: 'A smaller example: 600 books in 3 rooms with 10 shelves each make 20 books per shelf.',
    answer: 40,
    options: [
      { value: 40, feedback: 'Right. 200,000 ÷ 50 ÷ 100 = 40. Looking at 40 taxis is a lot faster than looking at 200,000.' },
      { value: 400, feedback: 'One zero too many. 200,000 ÷ 50 = 4,000 taxis in a city, and 4,000 ÷ 100 = 40.' },
      { value: 2000, feedback: 'You divided by the areas, and forgot the 50 cities.' },
      { value: 4000, feedback: 'That is a whole city. Divide it by its 100 areas as well.' },
    ],
    unit: 'taxis',
    summary: '200,000 drivers ÷ 50 cities ÷ 100 areas = about 40 taxis in each area.',
    target: 'Taxis in one area',
  },
  riskLimit: 3,
  risks: [
    { id: 'one', text: 'Everybody goes to the same place', problem: 'airport' },
    { id: 'memory', text: 'A machine stops, and forgets what it knew', problem: 'indexStop' },
    { id: 'code', text: 'New code is wrong in every city at once', problem: 'release' },
    { id: 'edge', text: 'The nearest taxi is just across a border', problem: 'border' },
    { id: 'party', text: 'Several cities celebrate on the same day', problem: 'carnival' },
    { id: 'power', text: 'A whole data centre goes dark', problem: 'centre' },
    { id: 'disk', text: 'Old positions fill up the disk' },
  ],
  targets: [
    matchTarget(limits.speedMs, CAUSES, (design) =>
      isNear(design) ? undefined : { text: 'A message from Osaka to Europe and back takes a while. How many does one ride need?', on: 'app' },
    ),
    failedTarget(CAUSES, (design) =>
      get(design, 'index', 'split') === 'area' ? { text: 'Is one machine of your location index much busier than the others?', on: 'index' } : { text: 'How are the taxis divided over the machines of your index?', on: 'index' },
    ),
    { id: 'near', name: 'The nearest taxi', value: 'Also across a border', requirement: 'The nearest taxi, also across a border', known: true },
    { id: 'apart', name: 'If one city has trouble', value: 'The others go on', requirement: 'Trouble in one city stays there', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide how taxis are divided over the location index', on: 'index', done: (_, opened) => opened.has('index') },
    { text: 'Make room for 50,000 positions per second in it', done: (design) => get<number>(design, 'index', 'count') * PER_INDEX > POSITIONS },
    { text: 'Decide where your servers stand, and who sends phones there', done: isNear },
    { text: 'Decide how new code reaches 50 cities', done: (design) => 'releases' in design.parts },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Each ride changes about three times, 600 changes a second' },
    { name: 'Reads', text: 'Load a rider or a ride by its number, 200 a second' },
    { name: 'Searches', text: 'Support looks up rides by street or phone number, 5 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, serverLoad, indexLoad } = metrics as CitiesMetrics;
    return `Finding a driver took ${seconds(speedMs)}, and ${percent(errorRate)} of ride requests failed. The servers were at ${percent(serverLoad)} load, and the busiest machine of the location index at ${percent(indexLoad)}.`;
  },
} satisfies Level;
