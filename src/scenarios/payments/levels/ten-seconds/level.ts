import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { dollars } from '../../company';
import { nextHint } from './hints';
import { get, homeOf, isExact, kit, limits, REGIONS, REQUESTS, screens, usesRouter, type TransferMetrics } from './kit';
import { mainLesson } from './lessons';
import { TransferRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'router') && !usesRouter(design)) wrong.push('Global router: requests go around it');
  if (has(design, 'ledger') && !isExact(design)) wrong.push('Ledger: a type that cannot change two balances as one step');
  if (!screens(design)) wrong.push('Customer screening: missing, and the law asks for it');
  return wrong;
}

export default {
  kit,
  budget: 33,
  pass: 0.6,
  problems: {
    twoPlaces: 'The same money in two regions',
    tableChange: 'Change that locks the ledger',
    regionCut: 'Region that is cut off',
    noAnswer: 'Bank that does not answer in time',
    newList: 'New list of forbidden names',
    wrongName: 'Thief with a good story',
    oldRate: 'Exchange rate from an hour ago',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'twoPlaces', at: 25 },
        { kind: 'tableChange', at: 75 },
        { kind: 'regionCut', at: 125 },
        { kind: 'noAnswer', at: 175 },
      ],
      ['newList', 'wrongName', 'oldRate'],
    ),
  trial: {
    code: 'JUDGE',
    duration: 90,
    events: [
      { kind: 'twoPlaces', at: 20 },
      { kind: 'noAnswer', at: 40 },
    ],
  },
  createRun: (design, plan) => new TransferRun(design, plan),
  wrongParts,

  mission: 'Move money between three continents in ten seconds, at any hour of any day.',
  request:
    'People can send each other money now! In seconds, at any hour, in Europe, Asia and South America! After ten seconds at most, it is done, or we say no. Nobody may spend the same money twice, not even with two phones. And before they press “send”, they should see whose account it is. My uncle sent his rent to a stranger.',
  questionLimit: 3,
  questions: [
    {
      id: 'night',
      text: 'When can you do maintenance?',
      answer: 'At night! Oh. It is always day somewhere, is it not? The contract says 99.95% of the time. That is all the maintenance we get.',
      reveals: 'up',
    },
    { id: 'phones', text: 'Can one person use two phones?', answer: 'Of course. A man in Lisbon and his daughter in São Paulo share an account. They never talk to each other about it.' },
    { id: 'names', text: 'Who may not receive money?', answer: 'There are lists of people that nobody may pay. A new list can arrive on any day. We have to check all of our customers against it.' },
    { id: 'unknown', text: 'What if the other bank does not answer?', answer: 'Then we tell the person... hm. What do we tell the person?' },
    { id: 'uncle', text: 'Did your uncle get his rent back?', answer: 'The stranger was very nice about it. They have dinner on Sundays now.' },
  ],
  estimate: {
    question: 'For how many minutes a month may the service be down?',
    intro: 'The contract says that it works *99.95% of the time*. So 0.05% is left, for every failure and all maintenance together. A month of 30 days has 43,200 minutes.',
    given: [
      { value: '43,200', name: 'minutes in a month' },
      { lead: 'of which', value: '0.05%', name: 'may be lost' },
    ],
    result: { lead: 'so you have', name: 'minutes a month' },
    example: 'A smaller example: 1% of 200 pages is 200 ÷ 100 = 2 pages.',
    answer: 22,
    options: [
      { value: 2, feedback: 'That would be 99.995%. One more nine is ten times as hard.' },
      { value: 22, feedback: 'Right. 43,200 × 0.0005 = 21.6 minutes. A change that locks the ledger for five minutes each week uses all of it.' },
      { value: 216, feedback: 'One zero too many. 1% of 43,200 is 432, and 0.05% is 20 times less than that.' },
      { value: 2_160, feedback: 'That is 5%, or a day and a half. People would keep their money somewhere else.' },
    ],
    unit: 'minutes',
    summary: '43,200 minutes × 0.05% = about 22 minutes a month, for failures and maintenance together.',
    target: 'Time that you may be down',
  },
  riskLimit: 3,
  risks: [
    { id: 'both', text: 'Two regions spend the same money', problem: 'twoPlaces' },
    { id: 'maintenance', text: 'A change to the database stops everything', problem: 'tableChange' },
    { id: 'cable', text: 'A region cannot reach the others', problem: 'regionCut' },
    { id: 'silence', text: 'Nobody knows if the other bank has the money', problem: 'noAnswer' },
    { id: 'list', text: 'All customers have to be checked again, today', problem: 'newList' },
    { id: 'story', text: 'Somebody is talked into sending money', problem: 'wrongName' },
    { id: 'rate', text: 'A price is no longer true', problem: 'oldRate' },
    { id: 'thumbnail', text: 'Small pictures are missing' },
  ],
  targets: [
    {
      id: 'ten',
      name: 'A transfer',
      value: 'Done or refused in 10 s',
      requirement: 'Transfers done or refused within 10 seconds',
      known: true,
      watch: {
        signal: 'seconds',
        title: 'Transfers take too long',
        detail: (metrics) => `A transfer takes ${(metrics as TransferMetrics).seconds >= 60 ? 'over a minute' : `${(metrics as TransferMetrics).seconds.toFixed(1)} seconds`}. The law gives you 10.`,
        causes: ['ledgerLoad', 'serverLoad'],
        question: (design) =>
          screens(design) && get(design, 'screening', 'when') === 'each' ? { text: 'Does everybody have to be checked during the transfer?', on: 'screening' } : { text: 'What does a transfer wait for?', on: 'app' },
      },
    },
    {
      id: 'once',
      name: 'The same money',
      value: 'Is never spent twice',
      requirement: 'No money is spent twice',
      known: true,
      watch: {
        signal: 'twice',
        title: 'Money is spent twice',
        detail: (metrics) => `${dollars((metrics as TransferMetrics).twice)} a minute exists in two places, or in none.`,
        causes: [],
        question: () => ({ text: 'Who decides if there is enough money, when two regions are asked?', on: 'ledger' }),
      },
    },
    {
      id: 'name',
      name: 'Before sending',
      value: 'They see whose account it is',
      requirement: 'Senders see whose account it is',
      known: true,
    },
    {
      id: 'up',
      name: 'Out of service',
      value: 'At most 22 minutes a month',
      requirement: 'At most 22 minutes a month out of service',
      known: false,
      watch: {
        signal: 'errors',
        title: 'People cannot send money',
        detail: ({ errorRate }) => `${percent(errorRate)} of the transfers are not possible. You have 22 minutes a month for this.`,
        causes: ['serverLoad', 'ledgerLoad'],
      },
    },
  ],
  users: { one: 'person', many: 'people' },
  guide: [],
  toDo: [
    { text: 'Get people to a region that is close, and that works', done: usesRouter },
    { text: 'Decide which region may change a balance', on: 'ledger', done: (design) => connected(design, 'app', 'ledger') && isExact(design) && ['home', 'majority'].includes(homeOf(design)) },
    { text: 'Decide when names are compared with the lists', done: (design) => screens(design) && get(design, 'screening', 'when') === 'daily' },
    { text: 'Decide what you say when the other bank says nothing', done: (design) => connected(design, 'app', 'bankLink') && get(design, 'bankLink', 'unknown') === 'hold' },
    { text: 'Have enough servers for two regions to do the work of three', done: (design) => has(design, 'app') && (get<number>(design, 'app', 'count') * SERVER_REQUESTS * (REGIONS - 1)) / REGIONS > REQUESTS },
    { text: 'Open the settings of the servers, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Two balances for each transfer, 500 times a second. Both change, or neither does' },
    { name: 'Reads', text: 'One balance at a time, 300 a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { seconds, errorRate, twice } = metrics as TransferMetrics;
    return `A transfer took ${seconds >= 60 ? 'over a minute' : `${seconds.toFixed(1)} seconds`}, and the target is ${limits.seconds}. ${(errorRate * 100).toFixed(1)}% of the transfers were not possible, and ${dollars(twice)} a minute was spent twice or got lost.`;
  },
} satisfies Level;
