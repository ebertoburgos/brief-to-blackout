import { connected, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, HOLDS, payTarget, payTime, waiting } from '../../company';
import { nextHint } from './hints';
import { finishes, get, JOBS, kit, later, limits, PAYMENTS, PER_WORKER, queues, type SaleMetrics } from './kit';
import { mainLesson } from './lessons';
import { SaleRun } from './simulation';

const CAUSES = ['openLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (design.parts.database?.settings.type === 'keyValue') wrong.push('Key-value database: used for searches');
  if (finishes(design) && !later(design)) wrong.push('Queue: gets nothing to do');
  return wrong;
}

export default {
  kit,
  budget: 27,
  problems: {
    slowCards: 'Card company that needs 8 seconds',
    release: 'Careless release that makes shoppers wait',
    poison: 'Payment that stops every worker',
    serverDown: 'Server that fails',
    workerStops: 'Worker that stops during a job',
    offers: 'Offers in front of the receipts',
    expiring: 'Approvals that are about to expire',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'slowCards', at: 35 },
        { kind: 'release', at: 95 },
        { kind: 'poison', at: 155 },
      ],
      ['serverDown', 'workerStops', 'offers', 'expiring'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new SaleRun(design, plan),
  wrongParts,

  mission: 'Take 100 payments per second, and let nobody wait for work that can be done later.',
  request:
    'The sneaker shop is here! On Saturday they sell a new shoe, with 100 payments per second. Last time, our page hung for everybody. Shoppers wait 3 seconds at most, and under 1% may fail. And whatever the card company approves, we have to collect, or the shop ships shoes for nothing!',
  questionLimit: 3,
  questions: [
    {
      id: 'receipt',
      text: 'When does a shopper need the receipt?',
      answer: 'Not on the page. But after a minute without an email, they think that it went wrong, and buy the shoes again.',
      reveals: 'receipt',
    },
    { id: 'collect', text: 'Do you need the money at once?', answer: 'No, a yes from the card company holds it for a few days. If we collect too late, it is gone, though!' },
    { id: 'slow', text: 'How fast is the card company?', answer: 'About 2 seconds. On Black Friday it was 8, and we were down with them.' },
    { id: 'length', text: 'How long does the sale last?', answer: 'Until the shoes are gone. Last time, that was six minutes.' },
    { id: 'pair', text: 'Can you keep a pair for me?', answer: 'I tried. They told me to queue like everybody else.' },
  ],
  estimate: {
    question: 'How many servers do you need, just to hold the payments that are open?',
    intro: 'A payment stays *open* while it waits for the card company. Each second, 100 payments arrive, and each one stays for 2 seconds. A large server can hold 50 of them.',
    given: [
      { value: '100 × 2', name: 'payments that are open at the same time' },
      { lead: 'divided by', value: '50', name: 'open payments per server' },
    ],
    result: { lead: 'which makes', name: 'servers' },
    example: 'A smaller example: 10 guests an hour who each stay 3 hours are 30 guests at the same time. With 6 at a table, that is 5 tables.',
    answer: 4,
    options: [
      { value: 2, feedback: 'That is enough if a payment took one second. It takes two.' },
      { value: 4, feedback: 'Right. 200 open payments ÷ 50 = 4 servers, and then they are full. Leave room for one that fails.' },
      { value: 50, feedback: 'You divided 100 by 2. Each payment stays for 2 seconds, so there are more of them open, not fewer.' },
      { value: 200, feedback: 'That is how many payments are open. One server holds 50 of them.' },
    ],
    unit: 'servers',
    summary: '100 payments × 2 seconds = 200 open payments. ÷ 50 per server = 4 servers, without any room.',
    target: 'Servers, just to wait',
  },
  riskLimit: 3,
  risks: [
    { id: 'slow', text: 'The card company becomes slow', problem: 'slowCards' },
    { id: 'longer', text: 'New code makes each payment take longer', problem: 'release' },
    { id: 'broken', text: 'One job crashes every worker that takes it', problem: 'poison' },
    { id: 'server', text: 'A server fails', problem: 'serverDown' },
    { id: 'forgotten', text: 'A worker stops, and its job is forgotten', problem: 'workerStops' },
    { id: 'behind', text: 'Important jobs wait behind unimportant ones', problem: 'offers' },
    { id: 'late', text: 'Money is collected too late', problem: 'expiring' },
    { id: 'region', text: 'A continent loses its connection' },
  ],
  targets: [
    payTarget(limits.speedMs, CAUSES, (design) =>
      later(design) ? { text: 'What do your servers do while the card company is slow?', on: 'app' } : { text: 'Does a shopper have to wait for the receipt?', on: 'app' },
    ),
    failedTarget(CAUSES),
    {
      id: 'collected',
      name: 'Approved payments',
      value: 'All are collected',
      requirement: 'All approved payments are collected',
      known: true,
      watch: {
        signal: 'lost',
        title: 'Shops ship, and get no money',
        detail: (metrics) => `About ${Math.round((metrics as SaleMetrics).lost).toLocaleString('en')} approved payments a minute are never collected.`,
        causes: [],
        question: (design) =>
          queues(design) ? { text: 'What becomes of a job whose worker stops?', on: 'queue' } : { text: 'Who collects the money after the yes?', on: 'app' },
      },
    },
    {
      id: 'receipt',
      name: 'Receipts',
      value: 'Within a minute',
      requirement: 'Receipts within a minute',
      known: false,
      watch: {
        signal: 'delay',
        title: 'Receipts are late',
        detail: (metrics) => `A receipt takes ${waiting((metrics as SaleMetrics).delay)}. The target is a minute.`,
        causes: ['workerLoad'],
      },
    },
  ],
  users: { one: 'shopper', many: 'shoppers' },
  guide: [],
  toDo: [
    { text: 'Compare your servers with the estimate', on: 'app', done: (design) => get<number>(design, 'app', 'count') * HOLDS > PAYMENTS * 2 },
    { text: 'Decide what a shopper really has to wait for', done: later },
    { text: 'Give everything else a place to wait, and somebody to do it', done: finishes },
    { text: `Have enough workers for ${PAYMENTS * JOBS} jobs per second`, done: (design) => finishes(design) && get<number>(design, 'workers', 'count') * PER_WORKER > PAYMENTS * JOBS },
    { text: 'Decide where a job goes that never works', done: (design) => connected(design, 'queue', 'failed') },
    { text: 'Open the settings of the servers and the queue, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 100 new payments a second. An order and its payment belong together' },
    { name: 'Reads', text: 'One order or one shop at a time, 250 a second' },
    { name: 'Searches', text: 'Support looks for payments by email or name, about 10 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, lost, delay, openLoad } = metrics as SaleMetrics;
    const gone = lost > 0 ? ` About ${Math.round(lost).toLocaleString('en')} approved payments a minute were never collected.` : '';
    return `Paying took ${payTime(speedMs)}, and ${(errorRate * 100).toFixed(1)}% of the payments failed.${gone} A receipt took ${waiting(delay)}, and the servers were ${percent(openLoad)} full with waiting.`;
  },
} satisfies Level;
