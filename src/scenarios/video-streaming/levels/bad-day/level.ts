import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { build, errorTarget, speedTarget } from '../../site';
import { nextHint } from './hints';
import { get, hasBackups, kit, limits, queuesPayments, serversLeft, usesCache, type BadDayMetrics } from './kit';
import { mainLesson } from './lessons';
import { BadDayRun } from './simulation';

const CAUSES = ['serverLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cache') && !usesCache(design)) wrong.push('Cache: not used');
  if ((has(design, 'queue') || has(design, 'worker')) && !queuesPayments(design)) wrong.push('Queue and payment workers: only work together');
  if (has(design, 'backups') && !hasBackups(design)) wrong.push('Backups: of nothing');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for orders');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 10 }, cache: {}, database: { type: 'relational', size: 'L' }, monitoring: {} },
    [['viewers', 'app'], ['app', 'cache'], ['app', 'database']],
  ),
  budget: 67,
  pass: 0.55,
  problems: {
    zone: 'Zone without power',
    twice: 'Payment message that comes twice',
    flood: 'Careless release that floods the database',
    lostMessage: 'Payment message that is never sent',
    slowServer: 'Slow server that looks fine',
    twoLeaders: 'Two databases in charge',
    deleted: 'Careless release that deletes accounts',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'zone', at: 35 },
        { kind: 'twice', at: 85 },
        { kind: 'lostMessage', at: 130 },
        { kind: 'flood', at: 175 },
      ],
      ['slowServer', 'twoLeaders', 'deleted'],
    ),
  trial: { code: 'JUDGE', duration: 80, events: [{ kind: 'zone', at: 40 }] },
  createRun: (design, plan) => new BadDayRun(design, plan),
  wrongParts,

  mission: 'Prepare for a bad day: machines, messages and people will all let you down.',
  request:
    'We now sell subscriptions, 600 a minute! Last week a competitor was offline for a day because one building lost its power. Please make sure that cannot happen to us. Pages must stay within 300 ms and errors under 1%, whatever breaks. And every customer must be charged exactly once.',
  questionLimit: 3,
  questions: [
    {
      id: 'yesterday',
      text: 'What if somebody deletes the wrong data?',
      answer: 'That happened to me at my last company. We must be able to go back to yesterday’s data, or even last week’s.',
      reveals: 'restore',
    },
    { id: 'zones', text: 'Where do the machines stand?', answer: 'Our provider has three zones here. Each is a separate building with its own power. One can fail, but never two at once, they say.' },
    { id: 'release', text: 'Who releases new code?', answer: 'All twelve developers, several times a day. Some let an AI assistant write it. They say it saves so much time that they hardly have to look at it.' },
    { id: 'bank', text: 'Do viewers have to wait for the payment?', answer: 'No. They can start watching right away. We charge them within a few minutes.' },
    { id: 'traffic', text: 'Will there be more viewers?', answer: 'Not now. The peak stays at 20,000 requests per second.' },
  ],
  estimate: {
    question: 'How many servers do you need, if one of three zones can fail?',
    intro: 'If a zone fails, the servers in the others have to do *all* the work. So plan from what is left, and not from what you have.',
    given: [
      { value: '10', name: 'servers can handle the peak' },
      { lead: 'spread over', value: '3', name: 'zones, and one of them can fail' },
    ],
    result: { lead: 'so you need', name: 'servers in total' },
    example: 'A smaller example: two bridges must carry 100 cars even if one is closed. So each has to carry 100, which is 200 in total.',
    answer: 15,
    options: [
      { value: 10, feedback: 'That is enough on a good day. If a zone fails, only about 7 are left.' },
      { value: 13, feedback: 'You added a third. But when a third of 13 is lost, fewer than 9 are left.' },
      { value: 15, feedback: 'Right. Two zones are left, and they need 10 together. So 5 in each zone, 15 in total.' },
      { value: 30, feedback: 'That is 10 in each zone. It would survive two failures, but it costs twice as much as you need.' },
    ],
    unit: 'servers',
    summary: '10 servers in 2 zones = 5 per zone. 5 × 3 zones = 15 servers.',
    target: 'Servers over three zones',
  },
  riskLimit: 3,
  risks: [
    { id: 'zone', text: 'A whole building loses its power', problem: 'zone' },
    { id: 'twice', text: 'A message is handled twice', problem: 'twice' },
    { id: 'code', text: 'New code asks the database far too much', problem: 'flood' },
    { id: 'between', text: 'A server stops between two steps', problem: 'lostMessage' },
    { id: 'slow', text: 'A server is slow, but not dead', problem: 'slowServer' },
    { id: 'charge', text: 'Two machines both think they are in charge', problem: 'twoLeaders' },
    { id: 'delete', text: 'New code deletes data', problem: 'deleted' },
    { id: 'crowd', text: 'Ten times as many viewers' },
  ],
  targets: [
    speedTarget(limits.speedMs, CAUSES),
    errorTarget(CAUSES, (design) =>
      serversLeft(design) < 10 ? { text: 'If one zone fails, how many servers are left?', on: 'app' } : { text: 'If its zone fails, what happens to the database?', on: 'database' },
    ),
    {
      id: 'payments',
      name: 'Payments',
      value: 'Every order charged exactly once',
      requirement: 'Every order charged exactly once',
      known: true,
      watch: {
        signal: 'payments',
        title: 'Customers are charged wrongly',
        detail: ({ wrongPayments }: BadDayMetrics) => `About ${Math.round(wrongPayments)} payments a minute are lost or made twice.`,
        causes: [],
        question: () => ({ text: 'If a step stops halfway and is done again, what happens?', on: 'worker' }),
      },
    },
    { id: 'restore', name: 'Old data', value: 'Yesterday’s can be restored', requirement: 'Yesterday’s data can be restored', known: false },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Decide how many servers stand in how many zones', done: (design) => get<number>(design, 'app', 'zones') > 1 },
    { text: 'Decide what happens when the database stops', done: (design) => get(design, 'database', 'copy') !== 'none' },
    { text: 'Decide how payments reach the bank', done: (design) => connected(design, 'app', 'queue') },
    { text: 'Decide how new code is released', done: (design) => has(design, 'releases') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New accounts and orders. An order and its payment belong together' },
    { name: 'Reads', text: 'One account or one video page at a time, whatever the cache does not have' },
    { name: 'Searches', text: 'Support looks up accounts by email or plan, about 20 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, errorRate, serverLoad, databaseLoad, wrongPayments }: BadDayMetrics) =>
    `Pages took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. The servers were at ${percent(Math.min(serverLoad, 9.99))} load and the database at ${percent(databaseLoad)}. ${wrongPayments > 0 ? `${Math.round(wrongPayments)} payments a minute went wrong.` : 'All payments were right.'}`,
} satisfies Level;
