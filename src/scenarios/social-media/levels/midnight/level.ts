import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget, speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { capacity, get, kit, limits, midnightServers, sheds, usesCdn, waiting, type MidnightMetrics } from './kit';
import { mainLesson } from './lessons';
import { MidnightRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cdn') && !usesCdn(design)) wrong.push('CDN: not used');
  if (has(design, 'shedder') && !sheds(design)) wrong.push('Load shedder: requests go around it');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for accounts');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { cdn: {}, app: {}, database: { type: 'relational', size: 'M' }, feeds: {}, queue: {}, builders: { count: 8 }, storage: {}, monitoring: {} },
    [
      ['people', 'app'],
      ['app', 'database'],
      ['app', 'storage'],
      ['app', 'feeds'],
      ['app', 'queue'],
      ['queue', 'builders'],
      ['builders', 'feeds'],
      ['people', 'cdn'],
    ],
  ),
  budget: 60,
  pass: 0.85,
  problems: {
    midnight: 'Five million people at midnight',
    wishes: 'More wishes than your builders can handle',
    wrongYear: 'Careless code that is a year behind',
    newFeature: 'Fireworks that somebody released',
    region: 'Region without power',
    nextZone: 'Midnight in the next country',
    robots: 'Flood of robots',
    builderStops: 'Wishes that get lost on the way',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'midnight', at: 20 },
        { kind: 'wishes', at: 90 },
        { kind: 'wrongYear', at: 130 },
        { kind: 'newFeature', at: 160 },
        { kind: 'region', at: 190 },
      ],
      ['nextZone', 'robots', 'builderStops'],
    ),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'midnight', at: 20 }] },
  createRun: (design, plan) => new MidnightRun(design, plan),
  wrongParts,

  mission: 'It is New Year’s Eve. Let five million people wish each other a happy new year at the same moment.',
  request:
    'This is our biggest night! At midnight, everybody opens the app and sends a wish to all their friends. Pages must open within half a second, errors must stay under 1%, and a wish must arrive within a minute. Who wants to read it tomorrow? I will be at a party, so please do not call me.',
  questionLimit: 3,
  questions: [
    {
      id: 'place',
      text: 'Where do our servers run?',
      answer: 'In one place, next to a power station. Very practical! But if anything happens there, the network must go on. My mother is on it.',
      reveals: 'region',
    },
    { id: 'extras', text: 'Can the app do without something at midnight?', answer: 'Suggestions, counters and profiles, if we must. They are about 40% of all requests. But never the feed or the wishes.' },
    { id: 'when', text: 'Does everybody celebrate at the same time?', answer: 'In our largest country, yes. The next country follows an hour later.' },
    { id: 'code', text: 'Will anybody change the app tonight?', answer: 'I hope not. Although somebody did mention fireworks.' },
    { id: 'last', text: 'What went wrong last year?', answer: 'There were six servers, and two million people. We do not talk about last year.' },
    { id: 'music', text: 'Will there be music?', answer: 'At my party, yes. In the app, no.' },
  ],
  estimate: {
    question: 'How many requests arrive every second after midnight?',
    intro: 'Everybody comes for the same moment, but not all of them in the same second. What counts is *how many requests they send in total*, and *how much time they share*.',
    given: [
      { value: '5,000,000', name: 'people' },
      { lead: 'who each send', value: '3', name: 'requests' },
      { lead: 'spread over', value: '300', name: 'seconds' },
    ],
    result: { lead: 'so you get', name: 'requests per second' },
    example: 'A smaller example: 1,000 people who each send 6 requests within 60 seconds make 100 per second.',
    answer: 50_000,
    options: [
      { value: 5_000, feedback: 'One zero too few. That is less than what you have now.' },
      { value: 16_667, feedback: 'Each person sends three requests. 5,000,000 × 3 = 15,000,000 requests, in 300 seconds.' },
      { value: 50_000, feedback: 'Right. 15,000,000 ÷ 300 = 50,000. One server handles 2,500, so 20 servers would be completely full.' },
      { value: 15_000_000, feedback: 'That is all requests together. They are spread over 300 seconds.' },
    ],
    unit: 'per second',
    summary: '5,000,000 people × 3 requests ÷ 300 seconds = 50,000 requests per second.',
    target: 'Rush at midnight',
  },
  riskLimit: 3,
  risks: [
    { id: 'rush', text: 'People arrive faster than servers can start', problem: 'midnight' },
    { id: 'queue', text: 'There is more to write than your machines can write', problem: 'wishes' },
    { id: 'date', text: 'Code that works with dates has never seen this day', problem: 'wrongYear' },
    { id: 'release', text: 'Somebody releases something tonight', problem: 'newFeature' },
    { id: 'place', text: 'The place where everything runs goes dark', problem: 'region' },
    { id: 'zone', text: 'The system shrinks between two rushes', problem: 'nextZone' },
    { id: 'flood', text: 'Attackers choose the worst moment', problem: 'robots' },
    { id: 'lost', text: 'A machine stops in the middle of its work', problem: 'builderStops' },
    { id: 'search', text: 'Nobody finds old posts' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, CAUSES, (design) =>
      get(design, 'app', 'scale') === 'auto' ? { text: 'How long does a new server take, and how long does the rush?', on: 'app' } : undefined,
    ),
    errorTarget(MANY, CAUSES, (design) => (midnightServers(design) < 20 && !sheds(design) ? { text: 'How many servers does your estimate ask for?', on: 'app' } : undefined)),
    {
      id: 'wishes',
      name: 'Wishes',
      value: 'In all feeds within 1 minute',
      requirement: 'Wishes arrive within a minute',
      known: true,
      watch: {
        signal: 'wishDelay',
        title: 'Wishes do not arrive',
        detail: (metrics) => `It takes ${waiting((metrics as MidnightMetrics).wishDelay)} until friends see them. The target is one minute.`,
        causes: ['builderLoad'],
        question: (design) => (capacity(design) < 160_000 ? { text: 'How many feeds does one wish go into?', on: 'builders' } : { text: 'Follow one wish. Is it in the queue, or already in a feed?', on: 'queue' }),
      },
    },
    { id: 'region', name: 'If a region fails', value: 'The network goes on', requirement: 'The network goes on if a region fails', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide how you get enough servers in time', done: (design) => get(design, 'app', 'scale') !== 'none' },
    { text: 'Decide what goes first when it gets full', done: (design) => has(design, 'shedder') },
    { text: 'Decide who may change the app tonight', done: (design) => has(design, 'releases') },
    { text: 'Follow one wish, and look for the place where it could wait', done: (_, opened) => opened.has('queue') && opened.has('builders') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Each new wish once, 200 per second' },
    { name: 'Reads', text: 'One post or one account at a time, up to 1,000 per second' },
    { name: 'Searches', text: 'A few each second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { requests, speedMs, errorRate, wishDelay, servers, serverLoad } = metrics as MidnightMetrics;
    return `${Math.round(requests).toLocaleString('en')} requests per second reached ${Math.floor(servers)} servers, at ${percent(serverLoad)} load. Pages took ${Math.round(speedMs)} ms, ${(errorRate * 100).toFixed(1)}% of requests failed, and a wish needed ${waiting(wishDelay)} to arrive.`;
  },
} satisfies Level;
