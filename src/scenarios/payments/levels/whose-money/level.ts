import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { dollars, waiting } from '../../company';
import { nextHint } from './hints';
import { canCombine, get, kit, limits, onlyAdds, usesCache, usesReplica, writesTogether, type BalanceMetrics } from './kit';
import { mainLesson } from './lessons';
import { BalanceRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'ledger') && !canCombine(design)) wrong.push('Ledger: a type that cannot write several lines as one step');
  if (has(design, 'replica') && !usesReplica(design)) wrong.push('Read replica: nobody uses it');
  if (usesCache(design) && usesReplica(design)) wrong.push('Read replica: the cache answers its questions already');
  return wrong;
}

export default {
  kit,
  budget: 19,
  pass: 0.55,
  problems: {
    halfWritten: 'Payments that are only half in the book',
    script: 'Careless script that rewrites old lines',
    doubleOut: 'Shop that takes out the same money twice',
    repeat: 'Payments that are booked twice',
    rounding: 'Fees that do not add up',
    monthEnd: 'First day of the month',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'halfWritten', at: 35 },
        { kind: 'script', at: 95 },
        { kind: 'doubleOut', at: 155 },
      ],
      ['repeat', 'rounding', 'monthEnd'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 90,
    events: [
      { kind: 'halfWritten', at: 25 },
      { kind: 'doubleOut', at: 45 },
    ],
  },
  createRun: (design, plan) => new BalanceRun(design, plan),
  wrongParts,

  mission: 'Keep the money of 5,000 shops, and know at any moment whose it is, to the cent.',
  request:
    'Big news: we keep the money for the shops now, until they want it! So each shop has a balance. That is one number per shop, right? They want to see a new payment in it within 5 seconds. Every cent must be explained, or we lose our licence. And of course nobody can take out more than they have!',
  questionLimit: 3,
  questions: [
    {
      id: 'past',
      text: 'Does anybody ask about last month?',
      answer: 'All the time! “What was my balance on 31 March?” The tax office wants to know, and we have to have an answer for any day.',
      reveals: 'past',
    },
    { id: 'fee', text: 'How do we earn money?', answer: 'We keep 3% of each payment. So $100 comes in, $97 belongs to the shop, and $3 is ours!' },
    { id: 'look', text: 'How often do shops look at their balance?', answer: 'Far too often. Some have it open all day, next to the till.' },
    { id: 'wrong', text: 'What if a line in the book is wrong?', answer: 'Then we fix it, I suppose. Our accountant says “never with an eraser”, whatever that means.' },
    { id: 'spend', text: 'May we use the money of the shops?', answer: 'No! It is theirs. We only hold it. My cousin asked the same thing.' },
  ],
  estimate: {
    question: 'How many lines does the ledger get each second?',
    intro: 'In a ledger, money never appears or disappears. It *moves*, so each payment writes several lines: $100 came in, $97 belongs to the shop, and $3 is your fee.',
    given: [
      { value: '200', name: 'payments per second' },
      { lead: 'times', value: '3', name: 'lines for each payment' },
    ],
    result: { lead: 'which makes', name: 'lines per second' },
    example: 'A smaller example: 10 parcels an hour with 2 labels each need 20 labels an hour.',
    answer: 600,
    options: [
      { value: 67, feedback: 'You divided. Each payment writes three lines, so there are more lines than payments.' },
      { value: 200, feedback: 'That is one line per payment. Where does it say what is yours, and what belongs to the shop?' },
      { value: 600, feedback: 'Right. 200 × 3 = 600 lines per second. And one of the three always goes to the same account: yours.' },
      { value: 6000, feedback: 'One zero too many. 200 × 3 = 600.' },
    ],
    unit: 'lines per second',
    summary: '200 payments × 3 lines = 600 lines per second. 200 of them change your fee account.',
    target: 'New lines in the ledger',
  },
  riskLimit: 3,
  risks: [
    { id: 'half', text: 'Something stops between two lines', problem: 'halfWritten' },
    { id: 'eraser', text: 'Somebody changes the past', problem: 'script' },
    { id: 'race', text: 'Two requests spend the same money', problem: 'doubleOut' },
    { id: 'again', text: 'The same payment arrives again', problem: 'repeat' },
    { id: 'cents', text: 'Many small roundings become a large difference', problem: 'rounding' },
    { id: 'all', text: 'Every shop wants its numbers on the same day', problem: 'monthEnd' },
    { id: 'phone', text: 'A phone has no connection for an hour' },
  ],
  targets: [
    {
      id: 'balance',
      name: 'New payments',
      value: 'In the balance within 5 seconds',
      requirement: 'Balances right within 5 seconds',
      known: true,
      watch: {
        signal: 'delay',
        title: 'Balances are old',
        detail: (metrics) => `A new payment is in the balance after ${waiting((metrics as BalanceMetrics).delay)}. The target is 5 seconds.`,
        causes: ['hotLoad', 'ledgerLoad', 'serverLoad'],
        question: (design) =>
          usesCache(design) && get(design, 'cache', 'fresh') === 'minute'
            ? { text: 'How long does the cache believe an old balance?', on: 'cache' }
            : { text: 'Which account does every single payment change?', on: 'ledger' },
      },
    },
    {
      id: 'explained',
      name: 'Every cent',
      value: 'Is explained',
      requirement: 'Every cent is explained',
      known: true,
      watch: {
        signal: 'unexplained',
        title: 'Money appears or disappears in your books',
        detail: (metrics) => `Every minute, nobody can explain another ${dollars((metrics as BalanceMetrics).unexplained)}.`,
        causes: [],
        question: () => ({ text: 'Can a payment be in the book in part?', on: 'ledger' }),
      },
    },
    {
      id: 'enough',
      name: 'Money out',
      value: 'Never more than is there',
      requirement: 'Nobody takes out more than they have',
      known: true,
      watch: {
        signal: 'overdrawn',
        title: 'Shops take out money that they do not have',
        detail: (metrics) => `${dollars((metrics as BalanceMetrics).overdrawn)} a minute goes to shops that did not have it.`,
        causes: [],
        question: () => ({ text: 'How old is the balance that you look at before you pay?', on: 'app' }),
      },
    },
    { id: 'past', name: 'Any past day', value: 'Its balance can be shown', requirement: 'The balance of any past day', known: false },
  ],
  users: { one: 'shop', many: 'shops' },
  guide: [],
  toDo: [
    { text: 'Choose a ledger that can hold several lines together', on: 'ledger', done: (design) => connected(design, 'app', 'ledger') && has(design, 'ledger') && design.parts.ledger.settings.type !== null && canCombine(design) },
    { text: 'Decide what the ledger does with the three lines of a payment', done: writesTogether },
    { text: 'Decide what happens to old lines', done: onlyAdds },
    { text: 'Find a place for the account that every payment changes', done: (design) => get(design, 'ledger', 'busy') !== 'one' },
    { text: 'Decide who answers all the questions about balances', done: (design) => usesCache(design) || usesReplica(design) },
    { text: 'Open the settings of the servers, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 600 lines a second. The three lines of a payment belong together' },
    { name: 'Reads', text: 'Balances, about 900 times a second' },
    { name: 'Searches', text: 'Lines of one shop between two dates, 10 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { delay, unexplained, overdrawn, ledgerLoad } = metrics as BalanceMetrics;
    return `A new payment was in the balance after ${waiting(delay)}. Every minute, ${dollars(unexplained)} could not be explained, and ${dollars(overdrawn)} went to shops that did not have it. The ledger was at ${percent(ledgerLoad)} load. The target for a balance is ${limits.delay} seconds.`;
  },
} satisfies Level;
