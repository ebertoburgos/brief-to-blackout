import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, payTarget, payTime } from '../../company';
import { nextHint } from './hints';
import { kit, limits, type PaymentMetrics } from './kit';
import { mainLesson } from './lessons';
import { PaymentRun } from './simulation';

const CAUSES = ['databaseLoad', 'serverLoad'];

function wrongParts(design: Design): string[] {
  return design.parts.database?.settings.type === 'keyValue' ? ['Key-value database: used for searches'] : [];
}

export default {
  kit,
  budget: 5,
  pass: 0.7,
  problems: {
    pressTwice: 'Shoppers who press Pay twice',
    release: 'Careless release that never stops trying',
    noAnswer: 'Calls that get no answer',
    support: 'Support that searches all day',
    restart: 'Server that restarts during a payment',
    lostCent: 'Amounts that lose a cent',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'pressTwice', at: 35 },
        { kind: 'release', at: 95 },
        { kind: 'noAnswer', at: 155 },
      ],
      ['support', 'restart', 'lostCent'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 100,
    events: [
      { kind: 'pressTwice', at: 25 },
      { kind: 'noAnswer', at: 50 },
    ],
  },
  createRun: (design, plan) => new PaymentRun(design, plan),
  wrongParts,

  mission: 'Take the first payments for twelve online shops, and take each of them once.',
  request:
    'Twelve shops want to use us from Monday! It is simple, really: a shopper presses Pay, we ask the card company, done. Paying should take 3 seconds at most, and hardly ever fail. And please, nobody may pay twice. One angry shopper on the internet, and we have eleven shops.',
  questionLimit: 3,
  questions: [
    {
      id: 'support',
      text: 'What happens when a shopper calls?',
      answer: 'Then our support looks for the payment. All they have is an email address or a name, and they need it while the shopper is on the phone!',
      reveals: 'find',
    },
    { id: 'answer', text: 'Does the card company always answer?', answer: 'Nearly always. Sometimes the line drops. Then we do not know if they took the money, I suppose?' },
    { id: 'amount', text: 'How much are the payments?', answer: 'About $40 each. Our largest shop sells garden gnomes. You would be surprised.' },
    { id: 'more', text: 'Will there be more shops?', answer: 'I hope so! A sneaker shop called. But first, these twelve.' },
    { id: 'cash', text: 'Can people pay with cash?', answer: 'On the internet? How would that work?' },
  ],
  estimate: {
    question: 'How many payments arrive each second?',
    intro: 'Together, the shops know how many payments they have in their *busiest hour*. You need to know how many that is in a second.',
    given: [
      { value: '18,000', name: 'payments in the busiest hour' },
      { lead: 'divided by', value: '3,600', name: 'seconds in an hour' },
    ],
    result: { lead: 'which makes', name: 'payments per second' },
    example: 'A smaller example: 120 letters in a minute are 120 ÷ 60 = 2 letters per second.',
    answer: 5,
    options: [
      { value: 0.2, feedback: 'You divided the seconds by the payments. Turn it around.' },
      { value: 5, feedback: 'Right. 18,000 ÷ 3,600 = 5 payments per second. Each one opens pages and saves results, so your server gets about 100 requests per second.' },
      { value: 50, feedback: 'One zero too many. 3,600 × 50 would be 180,000.' },
      { value: 300, feedback: 'That is per minute. You divided by 60 instead of 3,600.' },
    ],
    unit: 'per second',
    summary: '18,000 payments ÷ 3,600 seconds = 5 payments per second, or about 100 requests.',
    target: 'Payments at the busiest hour',
  },
  riskLimit: 3,
  risks: [
    { id: 'twice', text: 'A shopper presses the button again', problem: 'pressTwice' },
    { id: 'loop', text: 'New code keeps trying without a pause', problem: 'release' },
    { id: 'silence', text: 'Nobody knows if the money was taken', problem: 'noAnswer' },
    { id: 'search', text: 'Searches slow down payments', problem: 'support' },
    { id: 'half', text: 'A server stops between two steps', problem: 'restart' },
    { id: 'cent', text: 'Amounts are off by a cent', problem: 'lostCent' },
    { id: 'video', text: 'Large files fill the disk' },
  ],
  targets: [
    payTarget(limits.speedMs, CAUSES, () => ({ text: 'The card company needs about a second. What do you add to that?', on: 'database' })),
    failedTarget(CAUSES),
    {
      id: 'once',
      name: 'Each order',
      value: 'Is paid once',
      requirement: 'Each order is paid once',
      known: true,
      watch: {
        signal: 'wrong',
        title: 'Shoppers pay twice',
        detail: (metrics) => `About ${Math.round((metrics as PaymentMetrics).wrong)} payments a minute do not match an order.`,
        causes: [],
        question: () => ({ text: 'The same payment is asked for a second time. Who could notice that?', on: 'app' }),
      },
    },
    { id: 'find', name: 'Support', value: 'Finds any payment by email', requirement: 'Support finds a payment by email', known: false },
  ],
  users: { one: 'shopper', many: 'shoppers' },
  guide: [
    { text: 'Drag the app server next to the shoppers', touch: 'Tap the app server below to add it', on: 'app', done: (design) => has(design, 'app') },
    { text: 'Pull a line from the shoppers to the server', touch: 'Tap the shoppers, then Connect, then the server', on: 'shoppers', done: (design) => connected(design, 'shoppers', 'app') },
    { text: 'Click the app server to see its settings', touch: 'Tap the app server to see its settings', on: 'app', done: (_, opened) => opened.has('app') },
  ],
  toDo: [
    { text: 'Connect the shoppers to an app server', on: 'app', done: (design) => connected(design, 'shoppers', 'app') },
    { text: 'Give payments a way to the card company', on: 'link', done: (design) => connected(design, 'app', 'link') && connected(design, 'link', 'cards') },
    { text: 'Decide where payments are saved', done: (design) => connected(design, 'app', 'database') && design.parts.database.settings.type !== null },
    { text: 'Open the server and the link, and decide what happens the second time', done: (_, opened) => opened.has('app') && opened.has('link') },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New orders and payments, about 20 a second. An order and its payment belong together' },
    { name: 'Reads', text: 'One order or one shop at a time, 60 a second' },
    { name: 'Searches', text: 'Support looks for payments by email or name, about 8 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, wrong, serverLoad, databaseLoad } = metrics as PaymentMetrics;
    const twice = wrong > 0 ? ` About ${Math.round(wrong)} a minute did not match an order.` : '';
    return `Paying took ${payTime(speedMs)}, and ${(errorRate * 100).toFixed(1)}% of the payments failed.${twice} The server was at ${percent(serverLoad)} load and the database at ${percent(databaseLoad)}.`;
  },
} satisfies Level;

