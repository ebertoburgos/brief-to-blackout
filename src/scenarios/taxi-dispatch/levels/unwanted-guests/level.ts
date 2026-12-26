import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget } from '../../city';
import { nextHint } from './hints';
import { guardedBy, hasBackups, keepsPrivate, kit, usesSignIn, type GuestMetrics } from './kit';
import { mainLesson } from './lessons';
import { GuestRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'firewall') && !guardedBy(design, 'firewall')) wrong.push('Web firewall: requests go around it');
  if (has(design, 'gateway') && !guardedBy(design, 'gateway')) wrong.push('API gateway: requests go around it');
  if (has(design, 'signIn') && !usesSignIn(design)) wrong.push('Sign-in service: nobody asks it');
  if (has(design, 'backups') && !hasBackups(design)) wrong.push('Backups: of nothing');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for accounts');
  return wrong;
}

const amount = (value: number) => Math.round(value).toLocaleString('en');

export default {
  kit,
  start: build(
    kit,
    { app: { count: 4 }, database: { type: 'relational', size: 'L' }, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'database']],
  ),
  budget: 23,
  pass: 0.55,
  problems: {
    passwords: 'Strangers who sign in as drivers',
    leakedKey: 'Key of the database on the internet',
    fakeTaxis: 'Taxis that do not exist',
    insider: 'Staff account that looks up people',
    copycat: 'Competitor who copies the map',
    injected: 'Search field that runs commands',
    flood: 'Flood of requests from robots',
    ransom: 'Data locked by a stranger',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'passwords', at: 35 },
        { kind: 'leakedKey', at: 85 },
        { kind: 'fakeTaxis', at: 135 },
        { kind: 'insider', at: 180 },
      ],
      ['copycat', 'injected', 'flood', 'ransom'],
    ),
  trial: { code: 'JUDGE', duration: 60, events: [] },
  createRun: (design, plan) => new GuestRun(design, plan),
  wrongParts,

  mission: 'Keep strangers out of accounts, trips and positions, while taxis keep driving.',
  request:
    'A competitor was hacked last week. All of their riders’ trips are on the internet now: who went where, and at what time of night. Please, not us! Nobody may get into somebody else’s account, and nobody may see where a person went. And while you lock the doors, people still need taxis.',
  questionLimit: 3,
  questions: [
    {
      id: 'who',
      text: 'What if a rider asks who has seen their trips?',
      answer: 'Then we have to answer, by law, also for things that happened months ago. At the moment, we have no idea.',
      reveals: 'prove',
    },
    { id: 'staff', text: 'Who in the company can open a trip?', answer: 'Everybody in support, about 400 people. It is so practical! Some of them left last year, now that you ask.' },
    { id: 'map', text: 'What do people see before they order?', answer: 'All taxis around them, each at its exact place, with its number. You do not even have to sign in for that.' },
    { id: 'pay', text: 'What can a driver change in the app?', answer: 'Name, photo, and the bank account that we pay to. It only takes a password.' },
    { id: 'hacker', text: 'Do you know what a hacker looks like?', answer: 'In films, they wear a hood. Ours probably wears a shirt, and works from nine to five.' },
  ],
  estimate: {
    question: 'How long does a code of 4 digits hold?',
    intro: 'Drivers want to sign in with a short code instead of a password. Without a *limit on tries*, a robot can simply try them all.',
    given: [
      { value: '10,000', name: 'possible codes, from 0000 to 9999' },
      { lead: 'and a robot that tries', value: '50', name: 'codes per second' },
    ],
    result: { lead: 'so all of them have been tried after', name: 'seconds' },
    example: 'A smaller example: a bicycle lock with 100 combinations, at 2 tries per second, is open after 50 seconds.',
    answer: 200,
    options: [
      { value: 20, feedback: 'One zero too few. 10,000 ÷ 50 is 200.' },
      { value: 200, feedback: 'Right. 10,000 ÷ 50 = 200 seconds, a little over 3 minutes. With 5 tries an hour, it would take 83 days.' },
      { value: 10_000, feedback: 'That would be one try per second. The robot does 50.' },
      { value: 500_000, feedback: 'You multiplied. More tries per second means that it takes less time, so divide.' },
    ],
    unit: 'seconds',
    summary: '10,000 codes ÷ 50 tries per second = 200 seconds, if nobody limits the tries.',
    target: 'A 4-digit code holds',
  },
  riskLimit: 3,
  risks: [
    { id: 'reuse', text: 'People use one password everywhere', problem: 'passwords' },
    { id: 'key', text: 'A key ends up in public', problem: 'leakedKey' },
    { id: 'false', text: 'Phones do not tell the truth', problem: 'fakeTaxis' },
    { id: 'inside', text: 'The stranger is already inside', problem: 'insider' },
    { id: 'copy', text: 'Somebody copies all your data, page by page', problem: 'copycat' },
    { id: 'form', text: 'A form does more than it should', problem: 'injected' },
    { id: 'robots', text: 'Robots keep everybody else out', problem: 'flood' },
    { id: 'locked', text: 'Your data is held for money', problem: 'ransom' },
    { id: 'rain', text: 'It rains all week' },
  ],
  targets: [
    failedTarget(['serverLoad', 'databaseLoad', 'fake']),
    {
      id: 'accounts',
      name: 'Accounts',
      value: 'Only their owner gets in',
      requirement: 'Only the owner gets into an account',
      known: true,
      watch: {
        signal: 'stolen',
        title: 'Strangers are in the accounts of drivers',
        detail: (metrics) => `${amount((metrics as GuestMetrics).stolen)} accounts a minute are used by somebody else.`,
        causes: [],
        question: (design) =>
          usesSignIn(design) ? { text: 'Somebody knows the password. What else could you ask for?', on: 'signIn' } : { text: 'Who checks a password, and how often may somebody try?', on: 'app' },
      },
    },
    {
      id: 'private',
      name: 'Trips and positions',
      value: 'No stranger sees them',
      requirement: 'No stranger sees trips or positions',
      known: true,
      watch: {
        signal: 'leaked',
        title: 'Strangers see where people went',
        detail: (metrics) => `${amount((metrics as GuestMetrics).leaked)} trips or positions a minute are opened by somebody who should not see them.`,
        causes: ['databaseLoad', 'serverLoad'],
        question: (design) => (keepsPrivate(design) ? undefined : { text: 'Who can see more than they need, on the map and in support?', on: 'database' }),
      },
    },
    { id: 'prove', name: 'If somebody asks', value: 'You can say who opened their data', requirement: 'You can say who opened which data', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide who checks that somebody is who they say', done: usesSignIn },
    { text: 'Decide what strangers and staff can see', on: 'database', done: (_, opened) => opened.has('app') && opened.has('database') },
    { text: 'Decide where the keys of your own parts are kept', done: (design) => has(design, 'vault') },
    { text: 'Decide what you can still find out afterwards', done: (design) => has(design, 'accessLog') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New trips, and changes to an account, 200 a second' },
    { name: 'Reads', text: 'One account or one trip at a time, 400 a second' },
    { name: 'Searches', text: 'Support looks for a trip by street or name, 8 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { errorRate, stolen, leaked, serverLoad } = metrics as GuestMetrics;
    return `${percent(errorRate)} of ride requests failed. Strangers used ${amount(stolen)} accounts a minute, and saw ${amount(leaked)} trips or positions a minute. The servers were at ${percent(Math.min(9.99, serverLoad))} load.`;
  },
} satisfies Level;
