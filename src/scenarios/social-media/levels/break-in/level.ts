import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { errorTarget } from '../../../../engine/service';
import { percent } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { absorbs, blocks, get, guards, hasBackups, kit, limitsEach, passesGateway, usesSignIn, type BreakInMetrics } from './kit';
import { mainLesson } from './lessons';
import { BreakInRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'firewall') && !guards(design)) wrong.push('Web firewall: requests go around it');
  else if (has(design, 'firewall') && !blocks(design) && !absorbs(design)) wrong.push('Web firewall: only watches');
  if (has(design, 'gateway') && !passesGateway(design)) wrong.push('API gateway: requests go around it');
  else if (has(design, 'gateway') && !limitsEach(design)) wrong.push('API gateway: limits nobody');
  if (has(design, 'signIn') && !usesSignIn(design)) wrong.push('Sign-in service: not used');
  if (has(design, 'backups') && !hasBackups(design)) wrong.push('Backups: nothing to copy');
  if (design.parts.database?.settings.type === 'columnar') wrong.push('Column-storage database: used for accounts');
  return wrong;
}

export default {
  kit,
  start: build(kit, { app: { count: 6 }, database: { type: 'relational', size: 'L' }, monitoring: {} }, [['people', 'app'], ['app', 'database']]),
  budget: 28,
  pass: 0.65,
  problems: {
    passwords: 'Stolen passwords that work here too',
    search: 'Search field that runs commands',
    key: 'Key of the database on the internet',
    robots: 'Flood of robots',
    copies: 'Somebody who copies all profiles',
    oldAccount: 'Staff account that nobody closed',
    locked: 'Data that a stranger locked',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'passwords', at: 30 },
        { kind: 'search', at: 80 },
        { kind: 'key', at: 130 },
        { kind: 'robots', at: 180 },
      ],
      ['copies', 'oldAccount', 'locked'],
    ),
  trial: { code: 'JUDGE', duration: 60, events: [{ kind: 'passwords', at: 32 }] },
  createRun: (design, plan) => new BreakInRun(design, plan),
  wrongParts,

  mission: 'Somebody is trying to break in. Keep them out, and keep the network open for everybody else.',
  request:
    'A network like ours was in the news this morning. Two million names and messages, stolen! And the police called: somebody is selling a list of our people as well, but it may be a lie. I want no private data in the hands of strangers, and no more than 1% errors while you work on it. If something is taken, the law gives us 72 hours to say what it was, and I want to tell each person if they are affected.',
  questionLimit: 3,
  questions: [
    {
      id: 'out',
      text: 'What happens today if somebody loses their phone?',
      answer: 'They change their password. But the phone stays signed in for a month! Whoever has it must be out within an hour.',
      reveals: 'out',
    },
    { id: 'keys', text: 'Where is the password of the database?', answer: 'In the code, I think. The developers said that nobody ever looks there.' },
    { id: 'staff', text: 'Which of our people can see private data?', answer: 'Support, the developers, the interns... I should have a list somewhere. Some have left already.' },
    { id: 'tests', text: 'Does anybody review new code?', answer: 'Since we have the AI assistant, we release ten times a day! So, no.' },
    { id: 'pay', text: 'Would you pay an attacker to stop?', answer: 'Never. Or, well, how much is it?' },
  ],
  estimate: {
    question: 'How many accounts open with a list of 2,000,000 stolen passwords?',
    intro: 'Many people use *the same password* everywhere. So a list that was stolen from another company also opens some of your accounts. Suppose that it is only 5 in 1,000.',
    given: [
      { value: '2,000,000', name: 'names and passwords on the list' },
      { lead: 'of which this many work here:', value: '5', name: 'in 1,000' },
    ],
    result: { lead: 'which opens', name: 'accounts' },
    example: 'A smaller example: 2 in 100 of 500 keys open a door. That is 10 doors.',
    answer: 10_000,
    options: [
      { value: 400, feedback: 'You divided 2,000 by 5. Find out how many thousands there are, and multiply by 5.' },
      { value: 1_000, feedback: 'One zero too few. There are 2,000 thousands, with 5 in each.' },
      { value: 10_000, feedback: 'Right. 2,000 × 5 = 10,000 accounts, without breaking into anything. A second proof stops nearly all of it.' },
      { value: 100_000, feedback: 'One zero too many. That would be 5 in 100.' },
    ],
    unit: 'accounts',
    summary: '2,000,000 passwords × 5 in 1,000 = 10,000 accounts that open.',
    target: 'Accounts one stolen list opens',
  },
  riskLimit: 4,
  risks: [
    { id: 'reuse', text: 'People use the same password everywhere', problem: 'passwords' },
    { id: 'input', text: 'Text that somebody types becomes a command', problem: 'search' },
    { id: 'code', text: 'A key is in code that others can read', problem: 'key' },
    { id: 'many', text: 'Robots keep everybody else out', problem: 'robots' },
    { id: 'copy', text: 'Somebody collects everything, page by page', problem: 'copies' },
    { id: 'inside', text: 'Somebody inside sees more than they should', problem: 'oldAccount' },
    { id: 'lock', text: 'Somebody locks your data and wants money', problem: 'locked' },
    { id: 'fan', text: 'Too many followers for one person' },
  ],
  targets: [
    {
      id: 'private',
      name: 'Private data',
      value: 'None in the hands of strangers',
      requirement: 'No private data in the hands of strangers',
      known: true,
      watch: {
        signal: 'stolen',
        title: 'Private data is leaving',
        detail: (metrics) => `A stranger reads about ${Math.round((metrics as BreakInMetrics).stolen).toLocaleString('en')} personal records every second.`,
        causes: ['wrongPasswords', 'databaseLoad'],
        question: (design) => (get(design, 'app', 'rights') === 'all' ? { text: 'Must every server be able to read every table?', on: 'app' } : undefined),
      },
    },
    { ...errorTarget(MANY, ['serverLoad', 'databaseLoad']), id: 'up' },
    { id: 'tell', name: 'If something is taken', value: 'You know whose data it was', requirement: 'You know whose data was seen', known: true },
    { id: 'out', name: 'A stolen phone', value: 'Signed out within an hour', requirement: 'A stolen phone is signed out within an hour', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide who checks that people are who they say', done: usesSignIn },
    { text: 'Decide what stands between the internet and your servers', done: (design) => guards(design) || passesGateway(design) },
    { text: 'Decide where keys are kept', done: (design) => has(design, 'vault') },
    { text: 'Decide how you will know what was taken', done: (design) => has(design, 'log') },
    { text: 'Open the settings of each guard, and choose what to watch. Then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'New posts and accounts, about 150 a second' },
    { name: 'Reads', text: 'One account or one post at a time, 600 a second' },
    { name: 'Searches', text: 'Support looks for accounts by name or email, about 20 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { errorRate, stolen, wrongPasswords, serverLoad } = metrics as BreakInMetrics;
    return `Strangers read ${Math.round(stolen).toLocaleString('en')} personal records per second. ${percent(wrongPasswords)} of the sign-ins had a wrong password, ${(errorRate * 100).toFixed(1)}% of requests failed, and the servers were at ${percent(serverLoad)} load.`;
  },
} satisfies Level;
