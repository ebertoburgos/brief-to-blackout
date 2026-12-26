import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { dollars, failedTarget } from '../../company';
import { nextHint } from './hints';
import { canRestore, cannotBeFooled, guards, hasVault, keepsLog, kit, limitsRefunds, smallRights, usesSignIn, type BreakInMetrics } from './kit';
import { mainLesson } from './lessons';
import { BreakInRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'signIn') && !usesSignIn(design)) wrong.push('Sign-in service: nobody asks it');
  if (has(design, 'firewall') && !guards(design)) wrong.push('Web firewall: requests go around it');
  if (design.parts.database?.settings.type === 'keyValue') wrong.push('Key-value database: used for searches');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: { count: 4 }, link: {}, database: { type: 'relational', size: 'M' }, monitoring: {} },
    [['shoppers', 'app'], ['staff', 'app'], ['app', 'link'], ['link', 'cards'], ['app', 'database']],
  ),
  budget: 20,
  pass: 0.6,
  problems: {
    refunds: 'Refunds that nobody asked for',
    key: 'Key of the card company in the wrong hands',
    copying: 'Somebody who copies your customers',
    traces: 'Records of the attack that disappear',
    library: 'Hostile code in a small library',
    passwords: 'Stolen passwords that work here too',
    locked: 'Data that a stranger locked',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'refunds', at: 25 },
        { kind: 'key', at: 75 },
        { kind: 'copying', at: 125 },
        { kind: 'traces', at: 175 },
      ],
      ['library', 'passwords', 'locked'],
    ),
  trial: { code: 'JUDGE', duration: 50, events: [{ kind: 'refunds', at: 25 }] },
  createRun: (design, plan) => new BreakInRun(design, plan),
  wrongParts,

  mission: 'Somebody is inside. Find out what they are doing, stop them, and keep the shops open.',
  request:
    'It is probably nothing. But since last night, some refunds look odd, and the shops do not know about them. The system is healthy, all lights are green! Could you have a look? Honest shops must be able to go on, with under 1% of failed payments. No money may go to a thief, and nobody may walk away with our customers. And please, do not tell my mother.',
  questionLimit: 3,
  questions: [
    {
      id: 'after',
      text: 'Who has to know, when it is over?',
      answer: 'The police, the authorities, and every customer who was touched. We have three days to tell them exactly what somebody saw. Do we even know that?',
      reveals: 'show',
    },
    { id: 'rights', text: 'What can one of your staff do?', answer: 'Everything! We trust each other. It is a very nice team.' },
    { id: 'email', text: 'Has anything unusual happened?', answer: 'Somebody clicked on an email yesterday, and signed in on a page that looked like ours. They even typed the code from their phone.' },
    { id: 'key', text: 'Where is the key for the card company?', answer: 'In the code, at the top. With a comment that says “secret”.' },
    { id: 'lights', text: 'Which lights are green?', answer: 'Speed, errors, load. Everything that we watch!' },
  ],
  estimate: {
    question: 'How much is gone if nobody notices the false refunds for 10 minutes?',
    intro: 'Somebody sends refunds of $90 to cards of their own, *two in every second*. Nothing breaks, so nothing turns red.',
    given: [
      { value: '2 × $90', name: 'every second' },
      { lead: 'times', value: '600', name: 'seconds in 10 minutes' },
    ],
    result: { lead: 'which makes', name: 'dollars' },
    example: 'A smaller example: a tap that loses 3 litres a minute loses 3 × 60 = 180 litres in an hour.',
    answer: 108_000,
    options: [
      { value: 1_800, feedback: 'That is after 10 seconds. Ten minutes have 600 seconds.' },
      { value: 10_800, feedback: 'That is after one minute. It goes on for ten.' },
      { value: 108_000, feedback: 'Right. 2 × $90 × 600 = $108,000. And all of your lights stay green, because sending money back works perfectly.' },
      { value: 1_080_000, feedback: 'One zero too many. $180 a second, for 600 seconds, is $108,000.' },
    ],
    unit: 'dollars',
    summary: '2 refunds × $90 × 600 seconds = $108,000 in 10 minutes, without a single error.',
    target: 'Lost in 10 minutes',
  },
  riskLimit: 3,
  risks: [
    { id: 'account', text: 'A thief uses the account of somebody you trust', problem: 'refunds' },
    { id: 'secret', text: 'A secret key is where many people can read it', problem: 'key' },
    { id: 'list', text: 'One person can read all customers', problem: 'copying' },
    { id: 'eraser', text: 'An attacker removes the traces', problem: 'traces' },
    { id: 'package', text: 'Code from somebody else does more than it says', problem: 'library' },
    { id: 'reuse', text: 'People use the same password twice', problem: 'passwords' },
    { id: 'ransom', text: 'Your data is still there, and you cannot open it', problem: 'locked' },
    { id: 'christmas', text: 'It is Christmas, and everybody shops' },
  ],
  targets: [
    {
      id: 'money',
      name: 'Money',
      value: 'None goes to a thief',
      requirement: 'No money goes to a thief',
      known: true,
      watch: {
        signal: 'toThief',
        title: 'Money is leaving, and nobody bought anything',
        detail: (metrics) => `${dollars((metrics as BreakInMetrics).toThief)} a minute goes to cards that never paid.`,
        causes: [],
        question: () => ({ text: 'Who sends these refunds, and how did they get in?', on: 'staff' }),
      },
    },
    failedTarget(['serverLoad', 'databaseLoad']),
    {
      id: 'private',
      name: 'Customers',
      value: 'Nobody copies them',
      requirement: 'Nobody copies customer data',
      known: true,
      watch: {
        signal: 'copied',
        title: 'Somebody reads your customers, one after the other',
        detail: (metrics) => `${Math.round((metrics as BreakInMetrics).copied).toLocaleString('en')} records a second are read, and nobody needs them for work.`,
        causes: [],
        question: () => ({ text: 'How many customers does one person have to see in a day?', on: 'signIn' }),
      },
    },
    { id: 'show', name: 'Afterwards', value: 'You can show what was touched', requirement: 'You can show what was touched', known: false },
  ],
  users: { one: 'shop', many: 'shops' },
  guide: [],
  toDo: [
    { text: 'Watch what a thief would do, and not only what breaks', on: 'monitoring', done: (design) => ['toThief', 'copied'].every((signal) => (design.parts.monitoring?.settings.signals as string[] | undefined)?.includes(signal)) },
    { text: 'Decide how your staff prove who they are', done: cannotBeFooled },
    { text: 'Decide what one person can see, and send back', done: (design) => smallRights(design) && limitsRefunds(design) },
    { text: 'Find a better place for your keys than the code', done: hasVault },
    { text: 'Write down who did what, where nobody can erase it', done: keepsLog },
    { text: 'Make sure that your data can come back, then press Run', done: canRestore },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 100 new payments a second. An order and its payment belong together' },
    { name: 'Reads', text: 'One customer or one order at a time, 250 a second' },
    { name: 'Searches', text: 'Your staff look for payments by email or name, about 10 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { toThief, copied, errorRate, serverLoad } = metrics as BreakInMetrics;
    return `${dollars(toThief)} a minute went to a thief, and ${Math.round(copied).toLocaleString('en')} customer records a second were read without a reason. ${(errorRate * 100).toFixed(1)}% of the payments failed, and the servers were at ${percent(serverLoad)} load.`;
  },
} satisfies Level;
