import { settingsOf, connected, has, partsOf, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent, TIMEOUT_MS } from '../../../../engine/signal';
import { nextHint } from './hints';
import { kit, limits, reachable, type CrowdMetrics } from './kit';
import { mainLesson } from './lessons';
import { CrowdRun, PEAK_REQUESTS } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const servers = reachable(design);
  const unused = partsOf(design, 'app').length - servers.length;
  if (unused > 0) wrong.push(`${unused === 1 ? 'One server' : `${unused} servers`}: viewers cannot reach it`);
  if (has(design, 'balancer') && partsOf(design, 'app').length < 2) wrong.push('Load balancer: nothing to share');
  if (has(design, 'cache') && !servers.some((id) => connected(design, id, 'cache'))) wrong.push('Cache: not used');
  if (settingsOf(kit, design, 'database').type === 'keyValue') wrong.push('Key-value database: used for searches');
  return wrong;
}

/** Every server that viewers reach has both stores behind it. */
const storesConnected = (design: Design) => {
  const servers = reachable(design);
  return servers.length > 0 && servers.every((id) => connected(design, id, 'database') && connected(design, id, 'storage'));
};

export default {
  kit,
  budget: 11.5,
  problems: { crash: 'Server crash', premiere: 'Film premiere', cacheRestart: 'Cache restart' },
  plan: (code) =>
    planRun(code, [
      { kind: 'crash', at: 50 },
      { kind: 'premiere', at: 105 },
      { kind: 'cacheRestart', at: 180 },
    ]),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'crash', at: 55 }] },
  createRun: (design, plan) => new CrowdRun(design, plan),
  wrongParts,

  mission: 'Keep the site up for 20,000 viewers, even when a server crashes.',
  request:
    'We were in the news, and 20,000 people are watching now! Pages must still load within 300 ms and almost never fail. Support still searches accounts by email or plan. Please don’t let us go down.',
  questionLimit: 3,
  questions: [
    {
      id: 'crash',
      text: 'May the site stop when a server crashes?',
      answer: 'No! Last week we were down for an hour, and it was in the papers. Nobody should notice a crash.',
      reveals: 'alive',
    },
    {
      id: 'same',
      text: 'Do viewers open the same pages?',
      answer: 'Mostly. Nearly everyone starts on the home page and looks at the same ten films.',
    },
    { id: 'fresh', text: 'How quickly must a new film show up?', answer: 'A minute late is fine. We add a few films a day.' },
    { id: 'events', text: 'Will it get busier than this?', answer: 'There is a premiere tonight. We expect half as many viewers again.' },
    { id: 'app', text: 'Do you still not want a phone app?', answer: 'Not this year. Please keep the website running first.' },
  ],
  estimate: {
    question: 'How many requests arrive now?',
    intro:
      'More viewers send more *requests*. The next number decides how many servers you need, and whether one database can keep up.',
    given: [
      { value: '20,000', name: 'people watching' },
      { lead: 'each sends one request every', value: '10', name: 'seconds' },
    ],
    result: { lead: 'so your servers get', name: 'requests per second' },
    example: 'A smaller example: 100 people, each sending one request every 10 seconds, make 10 requests per second.',
    answer: PEAK_REQUESTS,
    options: [
      { value: 200, feedback: 'That is 20,000 ÷ 100. Each person sends one request every 10 seconds, not every 100.' },
      { value: 2000, feedback: 'Right. 20,000 people ÷ 10 seconds = 2,000 requests every second. One medium server handles 1,000.' },
      { value: 20000, feedback: 'That would be true if everyone sent a request every second. They send one every 10 seconds.' },
      { value: 200000, feedback: 'You multiplied. People spread their requests out, so divide the people by the 10 seconds.' },
    ],
    unit: 'per second',
    summary: '20,000 people ÷ 10 seconds = 2,000 requests per second at the peak.',
    target: 'Traffic at the peak',
  },
  riskLimit: 3,
  risks: [
    { id: 'crash', text: 'A server crashes', problem: 'crash' },
    { id: 'disk', text: 'A server’s disk fills up' },
    { id: 'premiere', text: 'Many people open the same page', problem: 'premiere' },
    { id: 'password', text: 'Someone guesses a password' },
    { id: 'empty', text: 'The cache is suddenly empty', problem: 'cacheRestart' },
    { id: 'zone', text: 'A whole data centre goes dark' },
  ],
  targets: [
    {
      id: 'errors',
      name: 'Errors',
      value: 'Under 1%',
      requirement: 'Errors under 1%',
      known: true,
      watch: {
        signal: 'errors',
        title: 'Viewers are getting errors',
        detail: ({ errorRate }) => `${percent(errorRate)} of requests fail. The target is under 1%.`,
        causes: ['servers', 'serverLoad', 'databaseLoad'],
        question: (design) =>
          reachable(design).length === 1 ? { text: 'All requests go to one server. What if it is too busy, or stops?', on: reachable(design)[0] } : undefined,
      },
    },
    {
      id: 'speed',
      name: 'Page speed',
      value: '95% within 300 ms',
      requirement: 'Pages within 300 ms',
      known: true,
      watch: {
        signal: 'speed',
        title: 'Pages are slow for viewers',
        detail: ({ speedMs }) =>
          `${speedMs >= TIMEOUT_MS ? 'Pages time out' : `Pages take ${milliseconds(speedMs)}`}. The target is ${limits.speedMs} ms.`,
        causes: ['serverLoad', 'databaseLoad'],
        question: (design) =>
          has(design, 'cache') || !has(design, 'database')
            ? undefined
            : { text: 'The database works out every page again. Is there a way to remember answers?', on: 'database' },
      },
    },
    {
      id: 'alive',
      name: 'If a server crashes',
      value: 'Nobody notices',
      requirement: 'Nobody notices a server crash',
      known: false,
    },
    {
      id: 'search',
      name: 'Support searches',
      value: 'Within 1 second',
      requirement: 'Support searches within 1 second',
      known: true,
      watch: {
        signal: 'search',
        title: 'Support searches are slow',
        detail: ({ searchMs }: CrowdMetrics) =>
          `${searchMs >= TIMEOUT_MS ? 'Searches time out' : `A search takes ${milliseconds(searchMs)}`}. The target is 1 second.`,
        causes: ['databaseLoad', 'serverLoad'],
      },
    },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Give viewers a path to a server', done: (design) => reachable(design).length > 0 },
    { text: 'Connect the servers to a database and to file storage', done: storesConnected },
    { text: 'Make sure that one crash does not stop the site', done: (design) => reachable(design).length > 1 },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: (_, asked) => [
    { name: 'Writes', text: 'Save where viewers stopped, about 200 times a second' },
    { name: 'Reads', text: asked.includes('same') ? 'Film pages and accounts. Nearly everyone opens the same ten films' : 'Film pages and accounts, up to 1,400 a second' },
    { name: 'Searches', text: 'Support looks up accounts by email or plan, about 20 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, errorRate, servers, serversDown, serverLoad, databaseLoad }: CrowdMetrics) =>
    `Pages took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. ${servers - serversDown} of ${servers} servers were running at ${percent(serverLoad)} load, and the database had ${percent(databaseLoad)}.`,
} satisfies Level;
