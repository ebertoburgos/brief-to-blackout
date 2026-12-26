import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { waiting } from '../../company';
import { nextHint } from './hints';
import { get, keepsMessages, kit, leavesNothingOut, limits, MESSAGES, ownLines, PER_SENDER, routes, usesFeed, usesQueue, type MessageMetrics } from './kit';
import { mainLesson } from './lessons';
import { MessageRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'feed') && !usesFeed(design)) wrong.push('Change feed: its messages go nowhere');
  if (has(design, 'queue') && !usesQueue(design)) wrong.push('Queue: its messages go nowhere');
  return wrong;
}

export default {
  kit,
  budget: 5,
  pass: 0.75,
  problems: {
    shopDown: 'Shop that does not answer',
    release: 'Careless release that makes each message huge',
    falsePaid: 'False messages that look like yours',
    refundFirst: 'Messages in the wrong order',
    comeBack: 'Shop that comes back after a night',
    neverLeft: 'Messages that never left',
    senderStops: 'Sender that stops',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'shopDown', at: 35 },
        { kind: 'release', at: 85 },
        { kind: 'falsePaid', at: 135 },
        { kind: 'refundFirst', at: 185 },
      ],
      ['comeBack', 'neverLeft', 'senderStops'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 100,
    events: [
      { kind: 'neverLeft', at: 15 },
      { kind: 'shopDown', at: 30 },
      { kind: 'falsePaid', at: 45 },
      { kind: 'refundFirst', at: 60 },
      { kind: 'senderStops', at: 70 },
    ],
  },
  createRun: (design, plan) => new MessageRun(design, plan),
  wrongParts,

  mission: 'Tell 5,000 shops about every payment, although you cannot trust their systems to answer.',
  request:
    'Shops wait for us! When a payment is done, their system wants to know, and then they pack the box. So we just call them, what could go wrong? 95 of 100 messages should be there within 30 seconds, and none may get lost. And a shop must never send goods because of a wrong message. One of them sent out nine lawnmowers.',
  questionLimit: 3,
  questions: [
    {
      id: 'night',
      text: 'How long can a shop be out of reach?',
      answer: 'Some switch their computer off at night. One had a flood! They still expect every message when they are back, even after three days.',
      reveals: 'days',
    },
    { id: 'big', text: 'Is one shop much larger than the others?', answer: 'The largest gets one message in ten. So 80 every second.' },
    { id: 'who', text: 'How does a shop know that a message is from us?', answer: 'Well, it says so in the message?' },
    { id: 'what', text: 'What do you tell them?', answer: 'Paid, refunded, refused. Sometimes all three about the same order, in one afternoon.' },
    { id: 'mail', text: 'Could we not send a letter?', answer: 'We tried email. It went into the same folder as the lottery.' },
  ],
  estimate: {
    question: 'How many messages wait if your largest shop is down for an hour?',
    intro: 'When a shop does not answer, its messages have to *wait somewhere*. You need to know how many that can be, and all of them want to go out when it is back.',
    given: [
      { value: '80', name: 'messages per second for the largest shop' },
      { lead: 'times', value: '3,600', name: 'seconds in an hour' },
    ],
    result: { lead: 'which makes', name: 'messages that wait' },
    example: 'A smaller example: 5 letters a day, during a holiday of 14 days, make 5 × 14 = 70 letters on the mat.',
    answer: 288_000,
    options: [
      { value: 4_800, feedback: 'That is after a minute. An hour has 3,600 seconds.' },
      { value: 28_800, feedback: 'One zero too few. 80 × 3,600 = 288,000.' },
      { value: 288_000, feedback: 'Right. 80 × 3,600 = 288,000. In one line with everybody else, they would be in front of 5,000 other shops.' },
      { value: 2_880_000, feedback: 'That is for all shops together. The largest one gets one in ten.' },
    ],
    unit: 'messages',
    summary: '80 messages × 3,600 seconds = 288,000 messages that wait after an hour.',
    target: 'Waiting after an hour',
  },
  riskLimit: 3,
  risks: [
    { id: 'silent', text: 'One shop does not answer', problem: 'shopDown' },
    { id: 'heavy', text: 'New code makes the messages much larger', problem: 'release' },
    { id: 'forged', text: 'Somebody else sends messages in your name', problem: 'falsePaid' },
    { id: 'order', text: 'Messages overtake each other', problem: 'refundFirst' },
    { id: 'back', text: 'A shop gets a whole night at once', problem: 'comeBack' },
    { id: 'between', text: 'Something stops between a payment and its message', problem: 'neverLeft' },
    { id: 'taken', text: 'A sender stops, with messages in its hands', problem: 'senderStops' },
    { id: 'model', text: 'A new model is worse than the old one' },
  ],
  targets: [
    {
      id: 'soon',
      name: 'Messages',
      value: '95% within 30 seconds',
      requirement: 'Messages within 30 seconds',
      known: true,
      watch: {
        signal: 'delay',
        title: 'Shops hear about payments too late',
        detail: (metrics) => `A message takes ${waiting((metrics as MessageMetrics).delay)}. The target is 30 seconds.`,
        causes: ['senderLoad'],
        question: (design) => (ownLines(design) ? { text: 'Can your sender keep up with 800 messages per second?', on: 'webhook' } : { text: 'Who stands in line behind a shop that does not answer?', on: 'webhook' }),
      },
    },
    {
      id: 'none',
      name: 'Lost messages',
      value: 'None',
      requirement: 'No message is lost',
      known: true,
      watch: {
        signal: 'lost',
        title: 'Some shops never hear about a payment',
        detail: (metrics) => `About ${Math.round((metrics as MessageMetrics).lost)} messages a minute never arrive.`,
        causes: [],
        question: (design) =>
          leavesNothingOut(design) ? { text: 'Who still knows a message when the sender stops?', on: 'webhook' } : { text: 'What happens if a server stops between the payment and the message?', on: 'payments' },
      },
    },
    {
      id: 'true',
      name: 'Shops act on',
      value: 'What really happened',
      requirement: 'No shop acts on a wrong message',
      known: true,
      watch: {
        signal: 'mistakes',
        title: 'Shops send goods that nobody paid for',
        detail: (metrics) => `About ${Math.round((metrics as MessageMetrics).mistakes)} orders a minute go wrong, because a message was wrong.`,
        causes: [],
        question: () => ({ text: 'How can a shop check a message before it believes it?', on: 'webhook' }),
      },
    },
    { id: 'days', name: 'Shops that are away', value: 'Get everything for 3 days', requirement: 'Messages wait 3 days for a shop', known: false },
  ],
  users: { one: 'shop', many: 'shops' },
  guide: [],
  toDo: [
    { text: 'Give each payment a way to the shops', done: (design) => connected(design, 'webhook', 'shops') && routes(design).length > 0 },
    { text: 'Make sure that no payment is saved without its message', done: leavesNothingOut },
    { text: 'Decide where a message is while nobody has answered', done: keepsMessages },
    { text: 'Decide what one slow shop means for all others', done: ownLines },
    { text: `Have enough machines for ${MESSAGES} messages per second`, done: (design) => has(design, 'webhook') && get<number>(design, 'webhook', 'count') * PER_SENDER > MESSAGES },
    { text: 'Decide how a shop knows that a message is yours, then press Run', done: () => false },
  ],
  needs: () => [],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { delay, lost, mistakes, senderLoad } = metrics as MessageMetrics;
    return `95 of 100 messages arrived within ${waiting(delay)}, and the target is ${limits.delay} seconds. About ${Math.round(lost)} a minute got lost, and ${Math.round(mistakes)} orders a minute went wrong. The sender was at ${percent(senderLoad)} load.`;
  },
} satisfies Level;
