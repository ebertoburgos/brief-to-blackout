import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { dollars } from '../../company';
import { nextHint } from './hints';
import { BANK_LIMIT, finishText, get, isWatched, kit, PER_MACHINE, timeOfDay, works, type PaydayMetrics } from './kit';
import { mainLesson } from './lessons';
import { PaydayRun } from './simulation';

function wrongParts(design: Design): string[] {
  return has(design, 'approval') && !isWatched(design) ? ['Payout approval: payouts go around it'] : [];
}

export default {
  kit,
  budget: 6,
  pass: 0.6,
  problems: {
    newAccount: 'Thief who changes a bank account',
    restart: 'Job that stops halfway',
    fees: 'Careless release that forgets the fees',
    returned: 'Payouts that come back',
    refunds: 'Shop that has to give back too much',
    closesEarly: 'Bank that closes early',
    desk: 'Too many payouts that look odd',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'newAccount', at: 25 },
        { kind: 'restart', at: 75 },
        { kind: 'fees', at: 120 },
        { kind: 'returned', at: 165 },
      ],
      ['refunds', 'closesEarly', 'desk'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 120,
    events: [
      { kind: 'newAccount', at: 10 },
      { kind: 'restart', at: 75 },
    ],
  },
  createRun: (design, plan) => new PaydayRun(design, plan),
  wrongParts,
  clock: timeOfDay,

  mission: 'Pay 50,000 shops before the bank closes at 16:00, each of them once.',
  request:
    'Payday! We pay all 50,000 shops, every day. Take the balance, send it, done! The bank closes at 16:00 sharp, so everything has to be out by then. Each shop gets the right amount, once. And if a payout looks odd, I want a person to see it first. Last month we sent $80,000 to somebody on a beach.',
  questionLimit: 3,
  questions: [
    {
      id: 'returns',
      text: 'What if a shopper sends the goods back later?',
      answer: 'Then we give them their money, and take it from the shop. Oh. If we have paid out everything, then there is nothing to take, is there?',
      reveals: 'covered',
    },
    { id: 'beach', text: 'How did the money get to the beach?', answer: 'Somebody had changed the account number of the shop, one day before. It all looked fine!' },
    { id: 'limit', text: 'How fast can the bank take payouts?', answer: '800 a minute. If we send more, it hangs up on us.' },
    { id: 'stop', text: 'Has the job ever stopped in the middle?', answer: 'Twice. The second time, somebody simply started it again. 9,000 shops were very happy that day.' },
    { id: 'me', text: 'When is your own payday?', answer: 'After everybody else’s. I check it more often than I should.' },
  ],
  estimate: {
    question: 'How much do you keep back for a shop that sells $100,000 a month?',
    intro: 'Shoppers send goods back days after they paid. On average, 2% of the money has to go back. If the shop already has all of it, *you pay for these refunds*.',
    given: [
      { value: '$100,000', name: 'in sales a month' },
      { lead: 'of which', value: '2%', name: 'goes back later' },
    ],
    result: { lead: 'so you keep', name: 'dollars' },
    example: 'A smaller example: 5% of $200 is 200 × 5 ÷ 100 = $10.',
    answer: 2000,
    options: [
      { value: 200, feedback: 'That is 0.2%. One percent of $100,000 is $1,000.' },
      { value: 2000, feedback: 'Right. 100,000 × 2 ÷ 100 = $2,000. For 50,000 shops, that adds up to a lot of money that you do not have to find yourself.' },
      { value: 20_000, feedback: 'That is 20%. The shop would need that money to buy new goods.' },
      { value: 98_000, feedback: 'That is what you can pay out. The question is what stays.' },
    ],
    unit: 'dollars',
    summary: '$100,000 × 2% = $2,000 that stays for refunds.',
    target: 'Kept back for refunds',
  },
  riskLimit: 3,
  risks: [
    { id: 'account', text: 'A bank account changes just before payday', problem: 'newAccount' },
    { id: 'halfway', text: 'The job stops, and nobody knows how far it got', problem: 'restart' },
    { id: 'amount', text: 'New code works out the wrong amount', problem: 'fees' },
    { id: 'closed', text: 'The bank sends money back', problem: 'returned' },
    { id: 'empty', text: 'A shop has been paid, and then owes you money', problem: 'refunds' },
    { id: 'early', text: 'There is less time than on other days', problem: 'closesEarly' },
    { id: 'pile', text: 'People have too much to look at', problem: 'desk' },
    { id: 'photo', text: 'A photo is too large' },
  ],
  targets: [
    {
      id: 'time',
      name: 'All payouts',
      value: 'Sent before 16:00',
      requirement: 'All payouts sent before 16:00',
      known: true,
      watch: {
        signal: 'finish',
        title: 'Shops will not get their money today',
        detail: (metrics) => {
          const { finish } = metrics as PaydayMetrics;
          return `At this speed, the last payout leaves ${finishText(finish) === 'never' ? 'never' : `at ${finishText(finish)}`}. The bank closes at 16:00.`;
        },
        causes: [],
        question: (design) =>
          isWatched(design) && get(design, 'approval', 'hold') === 'all'
            ? { text: 'How many payouts can a person look at in an hour?', on: 'approval' }
            : { text: 'How many payouts a minute does the bank get, and how many does it accept?', on: 'bankLink' },
      },
    },
    {
      id: 'amount',
      name: 'Each shop',
      value: 'Gets the right amount, once',
      requirement: 'Each shop gets the right amount, once',
      known: true,
      watch: {
        signal: 'wrong',
        title: 'Shops get the wrong amount',
        detail: (metrics) => `About ${Math.round((metrics as PaydayMetrics).wrong)} shops a minute get too much, too little, or everything twice.`,
        causes: ['progress'],
        question: () => ({ text: 'How does the bank know that it has seen a payout before?', on: 'bankLink' }),
      },
    },
    {
      id: 'seen',
      name: 'Odd payouts',
      value: 'A person sees them first',
      requirement: 'A person sees odd payouts first',
      known: true,
      watch: {
        signal: 'unseen',
        title: 'Odd payouts leave without a look',
        detail: (metrics) => `${dollars((metrics as PaydayMetrics).unseen)} a minute leaves for accounts that nobody has checked.`,
        causes: [],
        question: (design) => (isWatched(design) ? { text: 'What happens right after a shop changes its account?', on: 'approval' } : { text: 'Who sees a payout before it leaves?', on: 'payout' }),
      },
    },
    {
      id: 'covered',
      name: 'Refunds',
      value: 'Are covered after a payout',
      requirement: 'Refunds are covered after a payout',
      known: false,
      watch: {
        signal: 'uncovered',
        title: 'You pay for the refunds of others',
        detail: (metrics) => `Shoppers get back ${dollars((metrics as PaydayMetrics).uncovered)} a minute from shops that have nothing left.`,
        causes: [],
      },
    },
  ],
  users: { one: 'shop', many: 'shops' },
  guide: [],
  toDo: [
    { text: 'Get the payouts from the ledger to the bank', done: works },
    { text: 'Compare your machines with the time until 16:00', done: (design) => has(design, 'payout') && get<number>(design, 'payout', 'count') * PER_MACHINE >= 0.7 * BANK_LIMIT },
    { text: 'Decide which payouts a person has to see', done: isWatched },
    { text: 'Decide what happens if the job stops halfway', done: (design) => connected(design, 'bankLink', 'bank') && (get(design, 'bankLink', 'id') === 'order' || get(design, 'payout', 'again') === 'last') },
    { text: 'Open the settings of every part, then press Run', done: () => false },
  ],
  needs: () => [],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { finish, wrong, unseen, uncovered } = metrics as PaydayMetrics;
    const done = finishText(finish);
    return `The last payout left ${done === 'never' || done.startsWith('after') ? done : `at ${done}`}. About ${Math.round(wrong)} shops a minute got a wrong amount, ${dollars(unseen)} a minute left without a look, and ${dollars(uncovered)} a minute of refunds was not covered.`;
  },
} satisfies Level;
