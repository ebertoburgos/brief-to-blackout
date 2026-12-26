import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent, TIMEOUT_MS } from '../../../../engine/signal';
import { kit, limits, videoSettings, type VideoMetrics } from '../../kit';
import { VideoRun } from '../../simulation';
import { nextHint } from './hints';
import { mainLesson } from './lessons';

const questionDisk = (design: Design) =>
  videoSettings(design).app.accounts === 'disk'
    ? { text: 'Accounts and watch history sit on the server’s own small disk. Is that the right place?', on: 'app' }
    : undefined;

function wrongParts(design: Design): string[] {
  const { app, database } = videoSettings(design);
  const wrong: string[] = [];
  if (design.parts.storage && app.videos !== 'storage') wrong.push('File storage: not used');
  if (design.parts.database) {
    if (app.accounts !== 'database' && app.videos !== 'database') wrong.push('Database: not used');
    if (app.videos === 'database') wrong.push('Database: used for video files');
    else if (app.accounts === 'database' && database.type === 'keyValue') wrong.push('Key-value database: used for searches');
  }
  return wrong;
}

export default {
  kit,
  problems: { restart: 'Server restart', popularVideo: 'Very popular film', fullDatabase: 'Fast-growing watch history' },
  plan: (code) =>
    planRun(code, [
      { kind: 'restart', at: 40 },
      { kind: 'popularVideo', at: 95 },
      { kind: 'fullDatabase', at: 160 },
    ]),
  trial: { code: 'JUDGE', duration: 100, events: [{ kind: 'restart', at: 50 }] },
  createRun: (design, plan) => new VideoRun(design, plan),
  wrongParts,
  budget: 4,
  questionLimit: 3,
  riskLimit: 3,
  mission: 'Launch the video site for 100 viewers, and keep it alive for four minutes.',
  request:
    'We launch on Friday and expect about 100 people watching at once. Pages must load within 300 ms and almost never fail. Make it work!',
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
        causes: ['space', 'network', 'databaseLoad'],
        question: questionDisk,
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
        causes: ['network', 'serverLoad', 'databaseLoad'],
      },
    },
    {
      id: 'kept',
      name: 'If the server restarts',
      value: 'Nothing is lost',
      requirement: 'Nothing lost in a restart',
      known: false,
    },
    {
      id: 'search',
      name: 'Support searches',
      value: 'Within 1 second',
      requirement: 'Support searches within 1 second',
      known: false,
      watch: {
        signal: 'search',
        title: 'Support searches are slow',
        detail: ({ searchMs }: VideoMetrics) =>
          `${searchMs >= TIMEOUT_MS ? 'Searches time out' : `A search takes ${milliseconds(searchMs)}`}. The target is 1 second.`,
        causes: ['databaseLoad', 'network'],
        question: questionDisk,
      },
    },
  ],
  questions: [
    {
      id: 'restart',
      text: 'What if the server restarts?',
      answer: 'That happens. But we can never lose a video or an account.',
      reveals: 'kept',
    },
    { id: 'countries', text: 'Which countries are they in?', answer: 'Just one for now. We can talk about others later.' },
    {
      id: 'records',
      text: 'Who else uses the data?',
      answer: 'Our support team. They search accounts by email, plan or last payment, and need the result within a second.',
      reveals: 'search',
    },
    { id: 'phones', text: 'Will there be a phone app?', answer: 'Not this year. The website is enough.' },
    { id: 'colours', text: 'Is the design of the site ready?', answer: 'Yes, our designer finished it last week.' },
  ],
  estimate: {
    question: 'How busy will your server be?',
    intro:
      'Every time someone opens a page or the app saves where they stopped, your server gets a *request*. You need to know how many arrive each second, so you can pick components that are big enough.',
    given: [
      { value: '100', name: 'people watching' },
      { lead: 'each sends one request every', value: '5', name: 'seconds' },
    ],
    result: { lead: 'so the server gets', name: 'requests per second' },
    example: 'A smaller example: 10 people, each sending one request every 5 seconds, make 2 requests per second.',
    unit: 'per second',
    summary: '100 people ÷ 5 seconds = 20 requests per second at the peak.',
    target: 'Traffic at the peak',
    answer: 20,
    options: [
      { value: 5, feedback: 'That is how many seconds pass between one person’s requests, not how many requests arrive.' },
      { value: 20, feedback: 'Right. 100 people ÷ 5 seconds = 20 requests every second.' },
      { value: 100, feedback: 'That would be true if everyone sent a request every second. They send one every 5 seconds.' },
      { value: 500, feedback: 'You multiplied. People spread their requests out, so divide the people by the 5 seconds.' },
    ],
  },
  risks: [
    { id: 'zone', text: 'A whole data centre goes dark' },
    { id: 'restart', text: 'The server restarts', problem: 'restart' },
    { id: 'twice', text: 'The same message arrives twice' },
    { id: 'popular', text: 'One film gets very popular', problem: 'popularVideo' },
    { id: 'attack', text: 'Someone attacks the site' },
    { id: 'full', text: 'Storage fills up', problem: 'fullDatabase' },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [
    { text: 'Drag the app server next to your viewers', touch: 'Tap the app server below to add it', on: 'app', done: (design) => has(design, 'app') },
    { text: 'Pull a line from viewers to the server', touch: 'Tap the viewers, then Connect, then the server', on: 'viewers', done: (design) => connected(design, 'viewers', 'app') },
    { text: 'Click the app server to see its settings', touch: 'Tap the app server to see its settings', on: 'app', done: (_, opened) => opened.has('app') },
  ],
  toDo: [
    { text: 'Connect the viewers to an app server', on: 'app', done: (design) => connected(design, 'viewers', 'app') },
    { text: 'Open the server and decide where videos and accounts are kept', on: 'app', done: (design, opened) => opened.has('app') || connected(design, 'app', 'storage') || connected(design, 'app', 'database') },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: (_, asked) => [
    { name: 'Writes', text: 'Save where each viewer stopped, a few times a second' },
    { name: 'Reads', text: 'Load one account when someone opens a page' },
    {
      name: 'Searches',
      text: asked.includes('records') ? 'Support looks up accounts by email, plan or last payment' : 'You did not ask who else uses the data',
    },
    { name: 'Amount', text: 'About 4 GB today' },
  ],
  hint: (design, run) => nextHint(design, run as VideoRun | null),
  lesson: (run, firstDesign, score) => mainLesson(run, firstDesign, score),
  describe: ({ speedMs, errorRate, networkLoad, spaceUsedGb, spaceGb }: VideoMetrics) =>
    `Pages took ${Math.round(speedMs)} ms and ${(errorRate * 100).toFixed(1)}% of requests failed. The server’s network was ${percent(networkLoad)} full and storage was ${percent(spaceUsedGb / spaceGb)} full.`,
} satisfies Level;
