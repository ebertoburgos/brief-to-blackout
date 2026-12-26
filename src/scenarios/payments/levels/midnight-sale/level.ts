import { SERVER_REQUESTS } from '../../../../components/server-group';
import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { EXACT, failedTarget, payTarget, payTime } from '../../company';
import { nextHint } from './hints';
import { canWait, get, isFrozen, kit, limits, readyFor, RUSH, sheds, shedsExtras, usesFirst, usesSecond, type SaleMetrics } from './kit';
import { mainLesson } from './lessons';
import { MidnightRun } from './simulation';

const CAUSES = ['serverLoad', 'cardLoad', 'ledgerLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'shedder') && !sheds(design)) wrong.push('Load shedder: requests go around it');
  if (has(design, 'link2') && !usesSecond(design)) wrong.push('Second card company link: gets no payments');
  if (has(design, 'queue') && !canWait(design)) wrong.push('Queue: nothing waits in it');
  if (has(design, 'ledger') && !EXACT.includes(get(design, 'ledger', 'type'))) wrong.push('Ledger: a type that cannot write several lines as one step');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: {}, ledger: { type: 'relational', size: 'M' }, link: {}, monitoring: {} },
    [['shoppers', 'app'], ['app', 'ledger'], ['app', 'link'], ['link', 'cards']],
  ),
  budget: 40,
  pass: 0.85,
  problems: {
    midnight: 'Everybody who pays at midnight',
    companyDown: 'Card company that stops answering',
    hotShop: 'Shop that makes half of all sales',
    robots: 'Robots that hide in the crowd',
    release: 'Release ten minutes before midnight',
    asking: 'Shops that ask every second',
    retries: 'Refused shoppers who try again at once',
    queueStops: 'Payments that get lost while they wait',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'midnight', at: 25 },
        { kind: 'companyDown', at: 75 },
        { kind: 'hotShop', at: 115 },
        { kind: 'robots', at: 155 },
        { kind: 'release', at: 195 },
      ],
      ['asking', 'retries', 'queueStops'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 105,
    events: [
      { kind: 'midnight', at: 20 },
      { kind: 'companyDown', at: 60 },
    ],
  },
  createRun: (design, plan) => new MidnightRun(design, plan),
  wrongParts,

  mission: 'At midnight, 4,000 people a second want to pay. Take every payment, and take it once.',
  request:
    'All of our shops start their sale at midnight. All of them! 4,000 payments a second, twenty times as many as now, and the budget is... the budget. 99 of 100 shoppers have to get through, within 3 seconds, and nobody may pay twice. I have told the newspapers that we have never been down. That is true until midnight.',
  questionLimit: 3,
  questions: [
    {
      id: 'shops',
      text: 'What do the shops need during the sale?',
      answer: 'They make mistakes in the hurry, so they have to give money back, and they want to see their balance. If that stops, they call me. On my private number!',
      reveals: 'refunds',
    },
    { id: 'company', text: 'Can the card company take all of this?', answer: 'They accept 2,500 a second from us. There is a second one, which takes 2,000. I never understood why we would need two.' },
    { id: 'largest', text: 'Is one shop larger than the rest?', answer: 'The sneaker shop from last year. They say that half of all sales will be theirs. They always say that.' },
    { id: 'release', text: 'Will anybody change something tonight?', answer: 'One of our developers has a little surprise for the shoppers. It is ready at ten to twelve!' },
    { id: 'sleep', text: 'Will you be awake at midnight?', answer: 'I will be shopping.' },
  ],
  estimate: {
    question: 'How many payments wait if the first card company is gone for 10 minutes?',
    intro: 'At midnight, 4,000 payments arrive every second. Without the first company, only the second one is left, and it accepts 2,000 a second. *The rest has to wait somewhere.*',
    given: [
      { value: '4,000 − 2,000', name: 'payments a second without a place' },
      { lead: 'times', value: '600', name: 'seconds in 10 minutes' },
    ],
    result: { lead: 'which makes', name: 'payments that wait' },
    example: 'A smaller example: 30 people arrive each minute, and 20 can go in. After 5 minutes, (30 − 20) × 5 = 50 people are waiting.',
    answer: 1_200_000,
    options: [
      { value: 20_000, feedback: 'That is after 10 seconds. Ten minutes have 600 seconds.' },
      { value: 120_000, feedback: 'That is after one minute.' },
      { value: 1_200_000, feedback: 'Right. 2,000 × 600 = 1.2 million payments. You can refuse them, or you can take the orders, and collect the money when there is room.' },
      { value: 2_400_000, feedback: 'That is all payments of these 10 minutes. The second company takes half of them.' },
    ],
    unit: 'payments',
    summary: '(4,000 − 2,000) × 600 seconds = 1.2 million payments that have to wait.',
    target: 'Waiting after 10 minutes',
  },
  riskLimit: 3,
  risks: [
    { id: 'crowd', text: 'Everybody comes in the same second', problem: 'midnight' },
    { id: 'partner', text: 'A company that you depend on is gone', problem: 'companyDown' },
    { id: 'account', text: 'One account changes all the time', problem: 'hotShop' },
    { id: 'hidden', text: 'An attack that looks like the crowd', problem: 'robots' },
    { id: 'surprise', text: 'New code at the worst moment', problem: 'release' },
    { id: 'questions', text: 'Shops ask more than shoppers pay', problem: 'asking' },
    { id: 'again', text: 'Everybody who was refused comes back at once', problem: 'retries' },
    { id: 'waiting', text: 'Payments that wait get lost', problem: 'queueStops' },
  ],
  targets: [
    { ...failedTarget(CAUSES, (design) => (usesFirst(design) && usesSecond(design) ? { text: 'What becomes of a payment for which there is no room?', on: 'app' } : { text: 'How many payments a second can one card company take?', on: 'link' })), name: 'Payments', value: '99% are accepted', requirement: '99% of the payments accepted' },
    payTarget(limits.speedMs, CAUSES, () => ({ text: 'How many servers are ready at the stroke of midnight?', on: 'app' })),
    {
      id: 'once',
      name: 'Each order',
      value: 'Is paid once',
      requirement: 'Each order is paid once',
      known: true,
      watch: {
        signal: 'wrong',
        title: 'Shoppers pay twice, or not at all',
        detail: (metrics) => `About ${Math.round((metrics as SaleMetrics).wrong).toLocaleString('en')} payments a minute happen twice, or get lost.`,
        causes: [],
        question: () => ({ text: 'What do you do with payments that nobody has answered yet?', on: 'app' }),
      },
    },
    { id: 'refunds', name: 'Shops', value: 'Can refund, and see their money', requirement: 'Refunds and balances keep working', known: false },
  ],
  users: { one: 'shopper', many: 'shoppers' },
  guide: [],
  toDo: [
    { text: 'Compare your servers with 32,000 requests per second', on: 'app', done: (design) => readyFor(design) * SERVER_REQUESTS >= RUSH || (shedsExtras(design) && readyFor(design) >= 12) },
    { text: 'Find room for 4,000 payments per second', done: (design) => usesFirst(design) && usesSecond(design) },
    { text: 'Give payments a place to wait', done: canWait },
    { text: 'Decide what happens to open payments when a company is gone', done: (design) => connected(design, 'app', 'ledger') && get(design, 'app', 'switch') === 'ask' },
    { text: 'Decide what your colleagues may change tonight', done: isFrozen },
    { text: 'Open the settings of the ledger and the queue, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Three lines for each payment, on eight databases. They belong together' },
    { name: 'Reads', text: 'Balances of shops, one at a time' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { requests, speedMs, errorRate, wrong, serverLoad, shopsWork } = metrics as SaleMetrics;
    return `${Math.round(requests).toLocaleString('en')} requests per second arrived. Paying took ${payTime(speedMs)}, ${(errorRate * 100).toFixed(1)}% of the payments failed, and ${Math.round(wrong).toLocaleString('en')} a minute went wrong. The servers were at ${percent(serverLoad)} load, and refunds ${shopsWork ? 'worked' : 'did not work'}.`;
  },
} satisfies Level;
