import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { build, errorTarget, speedTarget } from '../../site';
import { nextHint } from './hints';
import { get, kit, limits, matchServers, sheds, standsApart, usesCache, type FinalMetrics } from './kit';
import { mainLesson } from './lessons';
import { FinalRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cache') && !usesCache(design)) wrong.push('Cache: not used');
  if (has(design, 'shedder') && !sheds(design)) wrong.push('Load shedder: requests go around it');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for accounts');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { encoder: {}, cdn: {}, app: {}, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['viewers', 'app'], ['app', 'database'], ['viewers', 'cdn'], ['stadium', 'encoder'], ['encoder', 'cdn']],
  ),
  budget: 52,
  pass: 0.88,
  problems: {
    crowd: 'Three million people in one minute',
    feed: 'Pictures from the stadium that stop',
    signIn: 'Accounts that do not answer',
    halfTime: 'Servers that leave at half-time',
    goal: 'A goal that everybody hears about at once',
    cdnRegion: 'CDN that fails in half of the country',
    newFeature: 'Careless release during the match',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'crowd', at: 20 },
        { kind: 'feed', at: 95 },
        { kind: 'newFeature', at: 125 },
        { kind: 'cdnRegion', at: 155 },
        { kind: 'signIn', at: 180 },
      ],
      ['halfTime', 'goal'],
    ),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'crowd', at: 20 }] },
  createRun: (design, plan) => new FinalRun(design, plan),
  wrongParts,

  mission: 'Three million people want to see the final. Let nothing stop the match.',
  request:
    'We got the rights to the final! It starts at 20:00, and three million people will open the app in the last minute before it. The match must never stop, pages must open within half a second, and errors must stay under 1%. Oh, and we spent nearly all our money on the rights.',
  questionLimit: 3,
  questions: [
    {
      id: 'first',
      text: 'What matters most, if something breaks?',
      answer: 'The match! If accounts or comments break, people who are watching must not even notice.',
      reveals: 'apart',
    },
    { id: 'extras', text: 'Can the app do without something tonight?', answer: 'Comments, previews and suggestions, if we must. They are about 40% of all requests. But never the match.' },
    { id: 'when', text: 'Do you know exactly when people will come?', answer: 'Yes, at 20:00. The minute before that will be madness. After that it gets calmer.' },
    { id: 'pictures', text: 'How do the pictures reach us?', answer: 'Over a cable from the stadium. The broadcaster says it is a very good cable.' },
    { id: 'code', text: 'Will anybody change the app tonight?', answer: 'I hope not! But last year, somebody had a brilliant idea at half-time, and an AI assistant that could build it in ten minutes.' },
    { id: 'later', text: 'Must people be able to watch it tomorrow?', answer: 'Tomorrow, everybody knows who won. Think about tonight.' },
  ],
  estimate: {
    question: 'How many people arrive every second, in the last minute?',
    intro: 'What counts is not how many people watch, but *how fast they arrive*. Everybody who opens the app sends a request to your servers.',
    given: [
      { value: '3,000,000', name: 'people' },
      { lead: 'who arrive within', value: '60', name: 'seconds' },
    ],
    result: { lead: 'so you get', name: 'requests per second' },
    example: 'A smaller example: 1,200 people through a gate in 60 seconds is 20 each second.',
    answer: 50_000,
    options: [
      { value: 5_000, feedback: 'One zero too few. That is what you have on a normal evening.' },
      { value: 50_000, feedback: 'Right. 3,000,000 ÷ 60 = 50,000. One server handles 2,500, so 20 servers would be completely full.' },
      { value: 180_000, feedback: 'You divided by too little. 3,000,000 ÷ 60 is 50,000.' },
      { value: 3_000_000, feedback: 'That would mean everybody in the same second.' },
    ],
    unit: 'per second',
    summary: '3,000,000 people ÷ 60 seconds = 50,000 requests per second.',
    target: 'Rush before the match',
  },
  riskLimit: 3,
  risks: [
    { id: 'fast', text: 'People arrive faster than servers can start', problem: 'crowd' },
    { id: 'cable', text: 'The pictures do not arrive', problem: 'feed' },
    { id: 'account', text: 'Nobody can sign in', problem: 'signIn' },
    { id: 'pause', text: 'The system shrinks during the break', problem: 'halfTime' },
    { id: 'alert', text: 'Your own message causes a rush', problem: 'goal' },
    { id: 'cdn', text: 'A CDN fails in part of the country', problem: 'cdnRegion' },
    { id: 'release', text: 'Somebody releases code during the match', problem: 'newFeature' },
    { id: 'disk', text: 'Uploaded videos fill up the storage' },
  ],
  targets: [
    {
      id: 'match',
      name: 'The match',
      value: 'Never stops',
      requirement: 'The match never stops',
      known: true,
      watch: {
        signal: 'playing',
        title: 'People cannot see the match',
        detail: (metrics) => `${percent(1 - (metrics as FinalMetrics).playing)} of the viewers have no picture.`,
        causes: ['serverLoad', 'databaseLoad'],
        question: (design) =>
          standsApart(design) ? { text: 'Follow the pictures from the stadium to the screen. Where do they stop?', on: 'encoder' } : { text: 'Why does the match need your servers at all?', on: 'app' },
      },
    },
    speedTarget(limits.speedMs, CAUSES, (design) =>
      get(design, 'app', 'scale') === 'auto' ? { text: 'How long does a new server take, and how long does the crowd?', on: 'app' } : undefined,
    ),
    errorTarget(CAUSES, (design) => (matchServers(design) < 20 && !sheds(design) ? { text: 'How many servers does your estimate ask for?', on: 'app' } : undefined)),
    { id: 'apart', name: 'If other parts fail', value: 'The match goes on', requirement: 'The match goes on if other parts fail', known: false },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Decide how you get enough servers in time', done: (design) => get(design, 'app', 'scale') !== 'none' },
    { text: 'Decide what goes first when it gets full', done: (design) => has(design, 'shedder') },
    { text: 'Decide who may change the app tonight', done: (design) => has(design, 'releases') },
    { text: 'Follow the pictures, and look for what exists only once', done: (_, opened) => opened.has('encoder') && opened.has('cdn') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'A few new accounts' },
    { name: 'Reads', text: 'One account at a time, whatever the cache does not have' },
    { name: 'Searches', text: 'None tonight' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { requests, speedMs, errorRate, playing, servers, serverLoad } = metrics as FinalMetrics;
    return `${Math.round(requests).toLocaleString('en')} requests per second reached ${Math.floor(servers)} servers, at ${percent(serverLoad)} load. Pages took ${Math.round(speedMs)} ms, ${(errorRate * 100).toFixed(1)}% of requests failed, and ${percent(playing)} of the viewers saw the match.`;
  },
} satisfies Level;
