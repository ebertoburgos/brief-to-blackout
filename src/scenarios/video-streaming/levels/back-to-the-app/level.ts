import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { build, speedTarget } from '../../site';
import { nextHint } from './hints';
import { kit, limits, pays, publishes, readsFrom, RESULTS, timeOfMorning, type DeliveryMetrics } from './kit';
import { mainLesson } from './lessons';
import { DeliveryRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const place = readsFrom(design);
  if (has(design, 'publisher') && !publishes(design)) wrong.push('Publishing job: copies nothing that a page reads');
  if (has(design, 'results') && place !== 'results') wrong.push('Results database: no page reads it');
  if (has(design, 'storage') && place !== 'files') wrong.push('File storage: no page reads it');
  if (has(design, 'cdn') && !(connected(design, 'viewers', 'cdn') && connected(design, 'cdn', 'storage'))) wrong.push('CDN: not used');
  if (has(design, 'partner') && !pays(design)) wrong.push('Partner connector: pays nobody');
  return wrong;
}

export default {
  kit,
  start: build(kit, { monitoring: {} }, [['viewers', 'warehouse']]),
  budget: 6.5,
  pass: 0.75,
  problems: {
    refused: 'Payment company that refuses your calls',
    noAnswer: 'Payments without an answer',
    nonsense: 'Careless change that makes results a hundred times too large',
    corrected: 'Results that are copied again in the busy hour',
    halfway: 'Copy that stops halfway',
    partnerDown: 'Payment company that is down',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'refused', at: 30 },
        { kind: 'noAnswer', at: 70 },
        { kind: 'partnerDown', at: 115 },
        { kind: 'nonsense', at: 165 },
      ],
      ['corrected', 'halfway'],
    ),
  trial: { code: 'JUDGE', duration: 240, events: [{ kind: 'noAnswer', at: 90 }] },
  createRun: (design, plan) => new DeliveryRun(design, plan),
  clock: timeOfMorning,
  wrongParts,

  mission: 'Bring this morning’s results to every creator page, and to the payment company.',
  request:
    'The report is perfect now, but nobody sees it! Creators should find today’s earnings on their page by 07:15, and the page must open within 200 ms. And the payment company needs to hear about all 2 million payments by 07:50, each of them exactly once.',
  questionLimit: 3,
  questions: [
    {
      id: 'mix',
      text: 'May a page show some results of yesterday?',
      answer: 'All of yesterday is fine for a while. But never a mix! Creators add it up, and then it does not match.',
      reveals: 'mix',
    },
    { id: 'limit', text: 'How does the payment company work?', answer: 'You call it once for each payment. It accepts 500 calls per second. If you send a payment number, it never pays the same number twice.' },
    { id: 'page', text: 'What does a creator page need?', answer: 'Only the results of that one creator. They are all worked out already.' },
    { id: 'when', text: 'When do creators look at their page?', answer: 'Right after they get up, so while you are still copying. About 600 pages every second.' },
    { id: 'history', text: 'Do pages need last year’s results?', answer: 'Not on this page. Just today’s.' },
  ],
  estimate: {
    question: 'How long does it take to send all payments?',
    intro: 'The payment company accepts a limited number of calls each second. That limit, and not your own machines, decides *how early you have to start*.',
    given: [
      { value: '2,000,000', name: 'payments' },
      { lead: 'and the payment company accepts', value: '500', name: 'calls per second' },
    ],
    result: { lead: 'so it takes about', name: 'minutes' },
    example: 'A smaller example: 1,200 calls at 10 per second take 120 seconds, which is 2 minutes.',
    answer: 67,
    options: [
      { value: 7, feedback: 'One zero too few. 2,000,000 ÷ 500 = 4,000 seconds, and that is 67 minutes.' },
      { value: 67, feedback: 'Right. 2,000,000 ÷ 500 = 4,000 seconds, or 67 minutes. From 06:00 that is just after 07:00.' },
      { value: 400, feedback: 'You divided by too little. 2,000,000 ÷ 500 = 4,000 seconds. Now divide by 60.' },
      { value: 4000, feedback: 'That is the number of seconds. Divide by 60 for minutes.' },
    ],
    unit: 'minutes',
    summary: '2,000,000 payments ÷ 500 per second = 4,000 seconds = 67 minutes.',
    target: 'Sending all payments',
  },
  riskLimit: 3,
  risks: [
    { id: 'limit', text: 'Another company refuses too many calls', problem: 'refused' },
    { id: 'silence', text: 'A call gets no answer, and you cannot tell if it worked', problem: 'noAnswer' },
    { id: 'wrong', text: 'The results are wrong, and everybody can see them', problem: 'nonsense' },
    { id: 'busy', text: 'Copying makes pages slow', problem: 'corrected' },
    { id: 'half', text: 'Copying stops in the middle', problem: 'halfway' },
    { id: 'down', text: 'Another company is down', problem: 'partnerDown' },
    { id: 'hot', text: 'One video gets all the plays' },
  ],
  targets: [
    speedTarget(limits.speedMs, ['resultsLoad', 'reportLoad'], (design) =>
      readsFrom(design) === 'warehouse' ? { text: 'A page needs one row. How does this database look for one row?', on: 'warehouse' } : undefined,
    ),
    {
      id: 'fresh',
      name: 'Results',
      value: 'Today’s, by 07:15',
      requirement: 'Today’s results on pages by 07:15',
      known: true,
      watch: {
        signal: 'published',
        title: 'Pages do not show today’s results',
        detail: (metrics) => `${Math.round((metrics as DeliveryMetrics).published * 100)}% of the new results are there, or they are not right.`,
        causes: ['resultsLoad'],
        question: (design) => (publishes(design) ? undefined : { text: 'How do results get to the place where pages look?', on: 'viewers' }),
      },
    },
    {
      id: 'paid',
      name: 'Payments',
      value: 'All by 07:50, each once',
      requirement: 'All payments by 07:50, each once',
      known: true,
      watch: {
        signal: 'paid',
        title: 'Payments are going wrong',
        detail: (metrics) => {
          const { paid, doubled } = metrics as DeliveryMetrics;
          return doubled > 0 ? `About ${Math.round(doubled * RESULTS).toLocaleString('en')} creators were paid twice.` : `${Math.round(paid * 100)}% of the payments have been made.`;
        },
        causes: [],
        question: (design) => (pays(design) ? { text: 'What does the payment company expect from you?', on: 'partner' } : { text: 'Who tells the payment company what to pay?', on: 'bank' }),
      },
    },
    { id: 'mix', name: 'Pages', value: 'Never mix two days', requirement: 'Pages never mix two days', known: false },
  ],
  users: { one: 'creator', many: 'creators' },
  guide: [],
  toDo: [
    { text: 'Decide where pages read the results', done: (design) => !['warehouse', undefined].includes(readsFrom(design)) },
    { text: 'Decide how the results get there', done: publishes },
    { text: 'Decide who calls the payment company', done: pays },
    { text: 'Open the settings of what you added', done: (_, opened) => opened.has('publisher') && opened.has('partner') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: '2 million results, once each morning' },
    { name: 'Reads', text: 'The results of one creator at a time, 600 times a second' },
    { name: 'Searches', text: 'None' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, published, paid, doubled } = metrics as DeliveryMetrics;
    return `Pages took ${Math.round(speedMs)} ms. ${Math.round(published * 100)}% of the results were on pages and ${Math.round(paid * 100)}% of the payments were made${doubled > 0 ? ', some of them twice' : ''}.`;
  },
} satisfies Level;
