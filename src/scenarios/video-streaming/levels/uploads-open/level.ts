import type { QueueSettings } from '../../../../components/queue';
import { configure, connected, has, partsOf, place, settingsOf, startDesign, connect, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent, TIMEOUT_MS } from '../../../../engine/signal';
import { nextHint } from './hints';
import { encodesOn, kit, limits, limitsCreators, PEAK_REQUESTS, reachable, seconds, workersWork, type UploadMetrics } from './kit';
import { mainLesson } from './lessons';
import { PEAK_ENCODES, UploadRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const servers = reachable(design);
  const unused = partsOf(design, 'app').length - servers.length;
  if (unused > 0) wrong.push(`${unused === 1 ? 'One server' : `${unused} servers`}: viewers cannot reach it`);
  if (has(design, 'balancer') && partsOf(design, 'app').length < 2) wrong.push('Load balancer: nothing to share');
  if (has(design, 'cache') && !servers.some((id) => connected(design, id, 'cache'))) wrong.push('Cache: not used');
  const { type } = design.parts.database?.settings ?? {};
  if (type === 'keyValue') wrong.push('Key-value database: used for searches');
  if (type === 'columnar') wrong.push('Column-storage database: used for accounts');
  if (has(design, 'gateway') && !limitsCreators(design)) wrong.push('API gateway: limits nobody');
  if (has(design, 'queue') && encodesOn(design) !== 'queue') wrong.push('Queue: not used');
  if (has(design, 'worker') && !workersWork(design)) wrong.push('Encoding workers: get no work, or cannot save it');
  if (has(design, 'failedJobs')) {
    const { tries, remove } = settingsOf<QueueSettings>(kit, design, 'queue');
    if (!connected(design, 'queue', 'failedJobs') || tries === 'forever' || remove === 'taken') wrong.push('Failed-job queue: never gets a job');
  }
  return wrong;
}

/** A sound answer to level 2, for players who skipped it. Like their own design, it is not ready for this level. */
function levelTwo(): Design {
  const spots = { balancer: [200, 120], app: [410, 60], 'app-2': [410, 180], cache: [620, 0], database: [620, 110], storage: [620, 220], monitoring: [200, 260] };
  let design = Object.entries(spots).reduce((next, [id, [x, y]]) => place(kit, next, id === 'app-2' ? 'app' : id, { x, y }), startDesign(kit));
  design = configure(design, 'app', { size: 'L' });
  design = configure(design, 'app-2', { size: 'L' });
  design = configure(design, 'database', { type: 'relational', size: 'M' });
  const links = [['viewers', 'balancer'], ['app', 'cache'], ['app', 'database'], ['app', 'storage'], ['balancer', 'app'], ['balancer', 'app-2']];
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}

export default {
  kit,
  start: levelTwo(),
  budget: 20.5,
  problems: {
    crash: 'Workers stopped by a careless release',
    corrupt: 'Damaged video file',
    bulk: 'Hundreds of uploads from one creator',
    longFilms: 'Films that take too long',
    twice: 'Uploads sent twice',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'crash', at: 45 },
        { kind: 'corrupt', at: 105 },
        { kind: 'bulk', at: 165 },
      ],
      ['longFilms', 'twice'],
    ),
  trial: { code: 'JUDGE', duration: 240, events: [{ kind: 'bulk', at: 60 }] },
  createRun: (design, plan) => new UploadRun(design, plan),
  wrongParts,

  mission: 'Let creators upload videos, without slowing down the people who watch.',
  request:
    'Creators can upload their own videos from today! Each one has to be converted for phones, laptops and televisions, and must be ready within a minute. We have 50,000 people on the site now, and pages must stay as fast as they are.',
  questionLimit: 3,
  questions: [
    {
      id: 'busy',
      text: 'Do all creators upload about the same amount?',
      answer: 'Oh no. Most upload one video, but a film school wants to send us its whole archive. That must not hold up everyone else!',
      reveals: 'fair',
    },
    {
      id: 'lost',
      text: 'What if a video cannot be converted?',
      answer: 'It happens with damaged files. Keep it somewhere, so that support can tell the creator. A video must never just disappear.',
    },
    { id: 'wait', text: 'Must the creator wait until the video is converted?', answer: 'No, they can close the page. A message that we have received it is enough.' },
    { id: 'reports', text: 'Do you want reports about the uploads?', answer: 'Later, yes. We will want to pay creators for their views one day. Not now.' },
    { id: 'live', text: 'Do you want live video as well?', answer: 'Everyone asks for that. Let us get uploads right first.' },
  ],
  estimate: {
    question: 'How many videos are converted at the same moment?',
    intro:
      'Converting a video for every screen is called *encoding*, and it keeps a machine busy for a while. New videos arrive before the earlier ones are done, so many are in progress at once.',
    given: [
      { value: '5', name: 'uploads per second' },
      { lead: 'each takes', value: '20', name: 'seconds to encode' },
    ],
    result: { lead: 'so at any moment there are', name: 'videos in progress' },
    example: 'A smaller example: a baker puts in 2 loaves every minute, and each bakes for 30 minutes. There are always 60 loaves in the oven.',
    answer: PEAK_ENCODES,
    options: [
      { value: 4, feedback: 'That is 20 ÷ 5. Think of the oven: every second 5 go in, and each stays for 20 seconds.' },
      { value: 25, feedback: 'You added them. In 20 seconds, 5 new videos arrive every second, and none of them is done yet.' },
      { value: 100, feedback: 'Right. 5 per second × 20 seconds = 100 at once. One worker handles 10 at once.' },
      { value: 300, feedback: 'That is how many arrive in a minute. After 20 seconds, the first ones are already done.' },
    ],
    unit: 'at once',
    summary: '5 uploads per second × 20 seconds = 100 videos being encoded at the same moment.',
    target: 'Encoding at the peak',
  },
  riskLimit: 3,
  risks: [
    { id: 'crash', text: 'A worker stops in the middle of a job', problem: 'crash' },
    { id: 'corrupt', text: 'A file can never be converted', problem: 'corrupt' },
    { id: 'bulk', text: 'One creator uploads far more than the others', problem: 'bulk' },
    { id: 'long', text: 'A job takes much longer than expected', problem: 'longFilms' },
    { id: 'twice', text: 'The same upload arrives twice', problem: 'twice' },
    { id: 'zone', text: 'A whole data centre goes dark' },
    { id: 'storage', text: 'File storage runs out of space' },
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
        causes: ['serverLoad', 'databaseLoad'],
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
          encodesOn(design) === 'servers' ? { text: 'Your servers answer viewers and encode videos. Do both have to happen there?', on: reachable(design)[0] } : undefined,
      },
    },
    {
      id: 'ready',
      name: 'New videos',
      value: 'Ready within 1 minute',
      requirement: 'New videos ready within 1 minute',
      known: true,
      watch: {
        signal: 'ready',
        title: 'Creators wait too long for their videos',
        detail: ({ readySeconds }: UploadMetrics) => `A new video is ready in ${seconds(readySeconds)}. The target is 1 minute.`,
        causes: ['waiting', 'workers', 'serverLoad'],
        question: (design) =>
          encodesOn(design) === 'queue' ? { text: 'Do jobs arrive faster than they are finished, or is something in the way?', on: 'queue' } : undefined,
      },
    },
    { id: 'fair', name: 'One very busy creator', value: 'Does not hold up the others', requirement: 'A busy creator does not hold up others', known: false },
  ],
  users: { one: 'user', many: 'users' },
  guide: [],
  toDo: [
    { text: `Make room for ${PEAK_REQUESTS.toLocaleString('en')} requests per second`, done: (design) => partsOf(design, 'app').length > 2 },
    { text: 'Decide where videos are encoded', done: workersWork },
    { text: 'Open the settings of what you added', done: (_, opened) => opened.has('worker') || opened.has('queue') || opened.has('gateway') },
    { text: 'Choose what to watch, so you see uploads piling up', on: 'monitoring', done: (_, opened) => opened.has('monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Save where viewers stopped, and each new video, about 500 times a second' },
    { name: 'Reads', text: 'One account or one video page at a time, up to 3,500 a second' },
    { name: 'Searches', text: 'Support looks up accounts by email or plan, about 20 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, readySeconds, waitingJobs, workers, workersDown, serverLoad }: UploadMetrics) =>
    `Pages took ${Math.round(speedMs)} ms, and a new video was ready in ${seconds(readySeconds)}. ${
      workers === 0 ? `No worker was encoding, and the servers were at ${percent(serverLoad)} load.` : `${workers - workersDown} of ${workers} workers were running, and ${Math.round(waitingJobs)} jobs were waiting.`
    }`,
} satisfies Level;
