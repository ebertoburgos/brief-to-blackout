import { serverSizes } from '../../../../components/server';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { build, errorTarget, speedTarget } from '../../site';
import { nextHint } from './hints';
import { get, kit, limits, minutes, notifiedBy, spreadsPopular, usesCache, usesCdn, usesHistory, type ViralMetrics } from './kit';
import { mainLesson } from './lessons';
import { ViralRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cdn') && !usesCdn(design)) wrong.push('CDN: not used');
  if (has(design, 'cache') && !usesCache(design)) wrong.push('Cache: not used');
  if (has(design, 'history') && !usesHistory(design)) wrong.push('Watch-history database: not used');
  if (has(design, 'topic') && !connected(design, 'topic', 'notifier')) wrong.push('Topic: nobody receives its messages');
  if (has(design, 'notifier') && notifiedBy(design) === 'servers') wrong.push('Notification workers: get no messages');
  for (const id of ['database', 'history'])
    if (design.parts[id]?.settings.type === 'columnar') wrong.push(`Column-storage database: used for ${id === 'history' ? 'watch history' : 'accounts'}`);
  return wrong;
}

const CAUSES = ['serverLoad', 'cacheLoad', 'databaseLoad', 'historyLoad'];

export default {
  kit,
  start: build(
    kit,
    { cdn: {}, app: { count: 6 }, cache: {}, database: { type: 'relational', size: 'L' }, storage: {}, monitoring: {} },
    [['viewers', 'app'], ['app', 'cache'], ['app', 'database'], ['app', 'storage'], ['viewers', 'cdn']],
  ),
  budget: 46,
  problems: {
    hotKey: 'One popular video on one machine',
    stampede: 'Rush on the database',
    evenBigger: 'Video on the evening news',
    counter: 'View count that everybody changes',
    slowReceiver: 'Slow notification service',
    carelessRetry: 'Careless release that repeats every failure',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'hotKey', at: 40 },
        { kind: 'stampede', at: 100 },
        { kind: 'evenBigger', at: 160 },
      ],
      ['counter', 'slowReceiver', 'carelessRetry'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [{ kind: 'hotKey', at: 50 }] },
  createRun: (design, plan) => new ViralRun(design, plan),
  wrongParts,

  mission: 'Keep the site up while everyone watches one video, and tell 2 million followers about it.',
  request:
    'One of our creators is about to publish the video of the year! She has 2 million followers, and all of them must get a message within 2 minutes. We expect 200,000 people at once, nearly all on that one page. It must load within 300 ms, without errors. We also save where everybody stopped watching.',
  questionLimit: 3,
  questions: [
    {
      id: 'once',
      text: 'What if a follower gets a message twice?',
      answer: 'Please not! Last time some people got it three times, and thousands switched off our notifications.',
      reveals: 'once',
    },
    { id: 'same', text: 'How uneven is the traffic?', answer: 'Extremely. Nine out of ten visitors will want that one video.' },
    { id: 'history', text: 'How often do you save where people stopped?', answer: 'All the time. About 2,000 times a second at the peak. We only ever read it for one viewer at a time.' },
    { id: 'exact', text: 'Must the view count be exact at once?', answer: 'No. Creators love to see it move, but a few seconds late is fine.' },
    { id: 'more', text: 'Will other creators do this as well?', answer: 'I hope so! But one at a time, please.' },
  ],
  estimate: {
    question: 'How many followers must hear about it each second?',
    intro: 'One new video becomes a message for every follower. That is called *fan-out*. How fast it has to go decides how many workers you need.',
    given: [
      { value: '2,000,000', name: 'followers' },
      { lead: 'who must all know within', value: '120', name: 'seconds' },
    ],
    result: { lead: 'so you need', name: 'messages per second' },
    example: 'A smaller example: 600 letters in 10 minutes is 60 letters per minute.',
    answer: 16700,
    options: [
      { value: 1670, feedback: 'You lost a zero. 2,000,000 ÷ 100 would already be 20,000.' },
      { value: 16700, feedback: 'Right. 2,000,000 ÷ 120 is about 16,700 every second. One worker manages 1,500.' },
      { value: 167000, feedback: 'One zero too many. At that speed, everyone would know within 12 seconds.' },
      { value: 1000000, feedback: 'You divided by 2 minutes, which gives messages per minute. Use 120 seconds.' },
    ],
    unit: 'per second',
    summary: '2,000,000 followers ÷ 120 seconds = about 16,700 messages per second.',
    target: 'Notifications',
  },
  riskLimit: 3,
  risks: [
    { id: 'one', text: 'One machine gets nearly all the requests', problem: 'hotKey' },
    { id: 'expire', text: 'A popular answer expires, and everyone asks again', problem: 'stampede' },
    { id: 'more', text: 'The crowd suddenly becomes much larger', problem: 'evenBigger' },
    { id: 'row', text: 'Everybody changes the same number', problem: 'counter' },
    { id: 'partner', text: 'Another company’s service is slow', problem: 'slowReceiver' },
    { id: 'release', text: 'A careless release makes failures worse', problem: 'carelessRetry' },
    { id: 'disk', text: 'A server’s disk fills up' },
  ],
  targets: [
    speedTarget(limits.speedMs, CAUSES, (design) =>
      usesCache(design) && !spreadsPopular(design) ? { text: 'Nine out of ten want the same video. How many cache machines have it?', on: 'cache' } : undefined,
    ),
    errorTarget(CAUSES),
    {
      id: 'notify',
      name: 'Followers',
      value: 'All notified within 2 minutes',
      requirement: 'All followers notified within 2 minutes',
      known: true,
      watch: {
        signal: 'notify',
        title: 'Followers hear about the video too late',
        detail: ({ notifySeconds }: ViralMetrics) => `At this speed, the last follower knows after ${minutes(notifySeconds)}. The target is 2 minutes.`,
        causes: ['serverLoad'],
        question: (design) => (has(design, 'notifier') ? { text: 'How many messages does one worker send each second?', on: 'notifier' } : undefined),
      },
    },
    { id: 'once', name: 'Each follower', value: 'Gets the message only once', requirement: 'Each follower gets the message only once', known: false },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Make room for 16,000 requests per second on your servers', done: (design) => get<number>(design, 'app', 'count') * serverSizes.requestsPerSecond.L > 16000 },
    { text: 'Decide who tells the followers', done: (design) => notifiedBy(design) !== 'servers' },
    { text: 'Decide where the watch history goes', done: usesHistory },
    { text: 'Open the settings of your cache', on: 'cache', done: (_, opened) => opened.has('cache') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: (kind) =>
    kind === 'history'
      ? [
          { name: 'Writes', text: 'Save where a viewer stopped, 2,000 times a second' },
          { name: 'Reads', text: 'Everything one viewer watched, newest first' },
          { name: 'Searches', text: 'None' },
        ]
      : [
          { name: 'Writes', text: 'New videos and accounts, and watch history if it has no database of its own' },
          { name: 'Reads', text: 'One account or one video page at a time, whatever the cache does not have' },
          { name: 'Searches', text: 'Support looks up accounts by email or plan, about 20 times a second' },
        ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, errorRate, serverLoad, cacheLoad, databaseLoad }: ViralMetrics) =>
    `Pages took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. The servers were at ${percent(serverLoad)} load, the busiest cache machine at ${percent(cacheLoad)} and the database at ${percent(databaseLoad)}.`,
} satisfies Level;
