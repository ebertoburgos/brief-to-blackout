import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget, speedTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { capacity, get, kit, limits, readyFor, sheds, usesCdn, waiting, type EclipseMetrics } from './kit';
import { mainLesson } from './lessons';
import { EclipseRun } from './simulation';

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
    shadow: 'Five million people when it gets dark',
    photos: 'More posts than your builders can handle',
    wrongHour: 'Careless code that forgets time zones',
    newFeature: 'Moving shadow that somebody released',
    region: 'Region without power',
    nextCountry: 'Shadow over the next country',
    robots: 'Flood of robots',
    builderStops: 'Posts that get lost on the way',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'shadow', at: 20 },
        { kind: 'photos', at: 90 },
        { kind: 'wrongHour', at: 130 },
        { kind: 'newFeature', at: 160 },
        { kind: 'region', at: 190 },
      ],
      ['nextCountry', 'robots', 'builderStops'],
    ),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'shadow', at: 20 }] },
  createRun: (design, plan) => new EclipseRun(design, plan),
  wrongParts,

  mission: 'Today, the moon covers the sun. Let five million people share that moment, all in the same minute.',
  request:
    'This is our biggest day! At 12:31 it gets dark, and everybody posts a photo of it. Pages must open within half a second, errors must stay under 1%, and a post must be in all feeds within a minute. Who wants to see it tomorrow? I will be on a mountain without a phone, so please do not call me.',
  questionLimit: 3,
  questions: [
    {
      id: 'place',
      text: 'Where do our servers run?',
      answer: 'In one place, next to a power station. Very practical! But if anything happens there, the network must go on. My mother is on it.',
      reveals: 'region',
    },
    { id: 'extras', text: 'Can the app do without something when it gets dark?', answer: 'Suggestions, counters and profiles, if we must. They are about 40% of all requests. But never the feed or new posts.' },
    { id: 'when', text: 'Is it dark everywhere at the same time?', answer: 'In our largest country, yes. Then the shadow moves on to the next one.' },
    { id: 'code', text: 'Will anybody change the app today?', answer: 'I hope not. Although somebody did mention a little moon.' },
    { id: 'last', text: 'What went wrong last time?', answer: 'There were six servers, and two million people. We do not talk about last time.' },
    { id: 'clouds', text: 'What if it is cloudy?', answer: 'Then they post photos of clouds. They always do.' },
  ],
  estimate: {
    question: 'How many requests arrive every second when it is dark?',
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
    target: 'Rush when it gets dark',
  },
  riskLimit: 3,
  risks: [
    { id: 'rush', text: 'People arrive faster than servers can start', problem: 'shadow' },
    { id: 'queue', text: 'There is more to write than your machines can write', problem: 'photos' },
    { id: 'date', text: 'Not everybody lives in the same time zone', problem: 'wrongHour' },
    { id: 'release', text: 'Somebody releases something today', problem: 'newFeature' },
    { id: 'place', text: 'The place where everything runs goes dark', problem: 'region' },
    { id: 'zone', text: 'The system shrinks between two rushes', problem: 'nextCountry' },
    { id: 'flood', text: 'Attackers choose the worst moment', problem: 'robots' },
    { id: 'lost', text: 'A machine stops in the middle of its work', problem: 'builderStops' },
    { id: 'search', text: 'Nobody finds old posts' },
  ],
  targets: [
    speedTarget(MANY, limits.speedMs, CAUSES, (design) =>
      get(design, 'app', 'scale') === 'auto' ? { text: 'How long does a new server take, and how long does the rush?', on: 'app' } : undefined,
    ),
    errorTarget(MANY, CAUSES, (design) => (readyFor(design) < 20 && !sheds(design) ? { text: 'How many servers does your estimate ask for?', on: 'app' } : undefined)),
    {
      id: 'posts',
      name: 'New posts',
      value: 'In all feeds within 1 minute',
      requirement: 'Posts in all feeds within a minute',
      known: true,
      watch: {
        signal: 'postDelay',
        title: 'New posts do not arrive',
        detail: (metrics) => `It takes ${waiting((metrics as EclipseMetrics).postDelay)} until followers see them. The target is one minute.`,
        causes: ['builderLoad'],
        question: (design) => (capacity(design) < 160_000 ? { text: 'How many feeds does one post go into?', on: 'builders' } : { text: 'Follow one post. Is it in the queue, or already in a feed?', on: 'queue' }),
      },
    },
    { id: 'region', name: 'If a region fails', value: 'The network goes on', requirement: 'The network goes on if a region fails', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide how you get enough servers in time', done: (design) => get(design, 'app', 'scale') !== 'none' },
    { text: 'Decide what goes first when it gets full', done: (design) => has(design, 'shedder') },
    { text: 'Decide who may change the app today', done: (design) => has(design, 'releases') },
    { text: 'Follow one post, and look for the place where it could wait', done: (_, opened) => opened.has('queue') && opened.has('builders') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Each new post once, 200 per second' },
    { name: 'Reads', text: 'One post or one account at a time, up to 1,000 per second' },
    { name: 'Searches', text: 'A few each second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { requests, speedMs, errorRate, postDelay, servers, serverLoad } = metrics as EclipseMetrics;
    return `${Math.round(requests).toLocaleString('en')} requests per second reached ${Math.floor(servers)} servers, at ${percent(serverLoad)} load. Pages took ${Math.round(speedMs)} ms, ${(errorRate * 100).toFixed(1)}% of requests failed, and a post needed ${waiting(postDelay)} to arrive.`;
  },
} satisfies Level;
