import { build } from '../../../../engine/building';
import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, payTarget, payTime } from '../../company';
import { nextHint } from './hints';
import { hasVault, kit, limits, limitsShops, numbersStayOut, passes, type SecretMetrics } from './kit';
import { mainLesson } from './lessons';
import { SecretRun } from './simulation';

const CAUSES = ['openLoad', 'vaultLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'cardVault') && !hasVault(design)) wrong.push('Card vault: takes part in no payment');
  if (has(design, 'gateway') && !limitsShops(design) && !connected(design, 'gateway', 'cardVault')) wrong.push('API gateway: limits nobody');
  if (has(design, 'firewall') && !passes(design, 'firewall')) wrong.push('Web firewall: requests go around it');
  if (design.parts.database?.settings.type === 'keyValue') wrong.push('Key-value database: used for searches');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 5 }, link: {}, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['shoppers', 'app'], ['app', 'link'], ['link', 'cards'], ['app', 'database']],
  ),
  budget: 22,
  pass: 0.7,
  problems: {
    bots: 'Robots that test stolen cards',
    newForm: 'Careless release that reads card numbers',
    stolenKey: 'Stolen key of a shop',
    securityCode: 'Security codes that should not be there',
    vaultBusy: 'Vault that is too busy',
    price: 'Shopper who changes the price',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'bots', at: 30 },
        { kind: 'newForm', at: 90 },
        { kind: 'stolenKey', at: 150 },
      ],
      ['securityCode', 'vaultBusy', 'price'],
    ),
  trial: { code: 'JUDGE', duration: 80, events: [{ kind: 'bots', at: 30 }] },
  createRun: (design, plan) => new SecretRun(design, plan),
  wrongParts,

  mission: 'Remember the cards of two million shoppers, and make sure that nobody can steal them.',
  request:
    'Shoppers love it here, and they want to pay with one click! So we save their cards. In our database, I guess? Paying still takes 3 seconds at most, and under 1% may fail. Oh, and an auditor is coming. The auditor says that card numbers may be in one place only, and wants to visit every system that sees them.',
  questionLimit: 3,
  questions: [
    {
      id: 'chain',
      text: 'Where should a saved card work?',
      answer: 'Where they saved it. And one of our customers has nine shops, all the same chain. A card saved in one has to work in the other eight!',
      reveals: 'chain',
    },
    { id: 'visit', text: 'What will the auditor look at?', answer: 'Every server that a card number passes, even for a second. If it is written to a log, then the log as well.' },
    { id: 'code', text: 'Do you also keep the code on the back?', answer: 'I think so? It is in the form. The auditor went pale when I said that.' },
    { id: 'busy', text: 'Does one shop send much more than the others?', answer: 'The largest has 1,200 payments in its busiest hour. Anything far above that is not a shopper.' },
    { id: 'own', text: 'Is your own card in there?', answer: 'It is now. That is why I called you.' },
  ],
  estimate: {
    question: 'How many payments a minute does your largest shop make?',
    intro: 'You want a limit for each shop, so that robots cannot send thousands of payments through one of them. It must never stop real shoppers, so you need to know the *busiest minute of the largest shop*.',
    given: [
      { value: '1,200', name: 'payments in its busiest hour' },
      { lead: 'divided by', value: '60', name: 'minutes in an hour' },
    ],
    result: { lead: 'which makes', name: 'payments per minute' },
    example: 'A smaller example: a bakery that sells 180 rolls in an hour sells 180 ÷ 60 = 3 per minute.',
    answer: 20,
    options: [
      { value: 2, feedback: 'One zero too few. 60 × 2 would be 120 an hour.' },
      { value: 20, feedback: 'Right. 1,200 ÷ 60 = 20 a minute. A limit of 60 leaves three times as much room, and stops a robot that sends thousands.' },
      { value: 200, feedback: 'One zero too many. 60 × 200 would be 12,000 an hour.' },
      { value: 1200, feedback: 'That is for a whole hour. A limit has to act within a minute.' },
    ],
    unit: 'per minute',
    summary: '1,200 payments ÷ 60 minutes = 20 per minute. A limit of 60 leaves room for a good day.',
    target: 'Payments of the largest shop',
  },
  riskLimit: 3,
  risks: [
    { id: 'robots', text: 'Robots try thousands of cards in one shop', problem: 'bots' },
    { id: 'reads', text: 'New code sees more than it needs', problem: 'newForm' },
    { id: 'key', text: 'Somebody pretends to be one of your shops', problem: 'stolenKey' },
    { id: 'forbidden', text: 'You keep something that nobody may keep', problem: 'securityCode' },
    { id: 'full', text: 'Every payment waits for one safe place', problem: 'vaultBusy' },
    { id: 'browser', text: 'The page of a shopper tells a lie', problem: 'price' },
    { id: 'late', text: 'Events arrive hours late' },
  ],
  targets: [
    {
      id: 'places',
      name: 'Card numbers',
      value: 'In one place only',
      requirement: 'Card numbers in one place only',
      known: true,
      watch: {
        signal: 'places',
        title: 'Card numbers are in too many places',
        detail: (metrics) => `A thief could find card numbers in ${(metrics as SecretMetrics).places} places. The auditor allows one.`,
        causes: [],
        question: (design) =>
          !hasVault(design)
            ? { text: 'Does your database need the number itself, or only a way to use the card again?', on: 'database' }
            : { text: 'Which way does a card number take to the vault?', on: 'cardVault' },
      },
    },
    payTarget(limits.speedMs, CAUSES),
    failedTarget(CAUSES, () => ({ text: 'Who sends all these payments?', on: 'shoppers' })),
    { id: 'chain', name: 'Saved cards', value: 'Work in the whole chain', requirement: 'A saved card works in the whole chain', known: false },
  ],
  users: { one: 'shopper', many: 'shoppers' },
  guide: [],
  toDo: [
    { text: 'Find a place for card numbers that is not your database', done: hasVault },
    { text: 'Find a way there that does not lead past your servers', done: numbersStayOut },
    { text: 'Decide how many payments one shop can send', done: limitsShops },
    { text: 'Decide what happens to visitors who are robots', done: (design) => passes(design, 'firewall') },
    { text: 'Open the settings of the vault and the servers, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 100 new payments a second. An order and its payment belong together' },
    { name: 'Reads', text: 'One order or one shop at a time, 250 a second' },
    { name: 'Searches', text: 'Support looks for payments by email or name, about 10 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, places, openLoad } = metrics as SecretMetrics;
    return `Card numbers were in ${places} ${places === 1 ? 'place' : 'places'}. Paying took ${payTime(speedMs)}, ${(errorRate * 100).toFixed(1)}% of the payments failed, and the servers were ${percent(openLoad)} full with waiting.`;
  },
} satisfies Level;
