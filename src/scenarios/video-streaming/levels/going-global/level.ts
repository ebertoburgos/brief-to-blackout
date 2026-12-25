import { configure, connect, connected, has, partsOf, place, startDesign, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent, TIMEOUT_MS } from '../../../../engine/signal';
import { reachable } from '../../site';
import { nextHint } from './hints';
import { age, indexIsFed, kit, limits, replicas, serverOf, startTime, usesCdn, usesIndex, usesRouter, type GlobalMetrics } from './kit';
import { mainLesson } from './lessons';
import { GlobalRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const servers = reachable(design);
  const unused = partsOf(design, 'app').length - servers.length;
  if (unused > 0) wrong.push(`${unused === 1 ? 'One server' : `${unused} servers`}: viewers cannot reach it`);
  if (has(design, 'balancer') && partsOf(design, 'app').length < 2) wrong.push('Load balancer: nothing to share');
  if (has(design, 'cache') && !servers.some((id) => connected(design, id, 'cache'))) wrong.push('Cache: not used');
  const { type } = design.parts.database?.settings ?? {};
  if (type === 'columnar') wrong.push('Column-storage database: used for accounts');
  if (has(design, 'cdn') && !usesCdn(design)) wrong.push('CDN: not used');
  if (has(design, 'router') && (!usesRouter(design) || new Set(servers.map((id) => serverOf(design, id).region)).size < 2))
    wrong.push('Global router: only one region to choose from');
  if (has(design, 'searchIndex') && !usesIndex(design)) wrong.push('Search index: not used');
  if (has(design, 'changeFeed') && !indexIsFed(design)) wrong.push('Change feed: leads nowhere');
  const places = servers.map((id) => serverOf(design, id).region);
  const idle = partsOf(design, 'replica').filter((id) => !replicas(design).includes(id) || !places.some((region) => region === design.parts[id].settings.region));
  if (idle.length > 0) wrong.push('Read replica: no server close to it reads from it');
  return wrong;
}

/** A sound site for viewers in Europe, for players who skipped the level before. */
function levelThree(): Design {
  const spots: Record<string, [number, number]> = {
    balancer: [200, 120],
    app: [410, 20],
    'app-2': [410, 120],
    'app-3': [410, 220],
    cache: [620, 0],
    database: [620, 110],
    storage: [620, 220],
    monitoring: [200, 260],
  };
  let design = Object.entries(spots).reduce((next, [id, [x, y]]) => place(kit, next, id.split('-')[0], { x, y }), startDesign(kit));
  for (const id of ['app', 'app-2', 'app-3']) design = configure(design, id, { size: 'L' });
  design = configure(design, 'database', { type: 'relational', size: 'L' });
  const links = [['viewers', 'balancer'], ['app', 'cache'], ['app', 'database'], ['app', 'storage'], ['balancer', 'app'], ['balancer', 'app-2'], ['balancer', 'app-3']];
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}

export default {
  kit,
  start: levelThree(),
  budget: 24.5,
  problems: {
    oldTitle: 'Creators see their old titles',
    removedFilm: 'Film that must disappear',
    staleSearch: 'Search without new films',
    carelessRelease: 'Careless release switches off the CDN',
    lostLink: 'Broken cable to Asia',
    licence: 'Films shown in the wrong country',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'oldTitle', at: 45 },
        { kind: 'removedFilm', at: 95 },
        { kind: 'staleSearch', at: 155 },
      ],
      ['carelessRelease', 'lostLink', 'licence'],
    ),
  trial: { code: 'JUDGE', duration: 110, events: [{ kind: 'oldTitle', at: 60 }] },
  createRun: (design, plan) => new GlobalRun(design, plan),
  wrongParts,

  mission: 'Make the site fast in Europe, Asia and South America, and let viewers search 100,000 films.',
  request:
    'We are live in Asia and South America! But people there say that every page takes ages and videos keep loading. Pages must load within 300 ms everywhere, and videos must start within 2 seconds. Oh, and everyone wants to search our 100,000 films by title. Uploads run fine on their own now, so leave those out.',
  questionLimit: 3,
  questions: [
    {
      id: 'own',
      text: 'How quickly must a change be visible?',
      answer: 'For viewers, a minute later is fine. But creators must see their own changes at once, or they save them five times.',
      reveals: 'own',
    },
    { id: 'search', text: 'How soon must a new film be found in the search?', answer: 'Within a minute. A creator’s first question is always “where is my film?”' },
    { id: 'removed', text: 'What if a film has to be taken down?', answer: 'Then it must be gone quickly, everywhere. Our lawyers are strict about that.' },
    { id: 'spread', text: 'Where do your viewers live?', answer: 'About a third each in Europe, Asia and South America.' },
    { id: 'languages', text: 'Will you translate the site?', answer: 'We already did. That is not your problem, luckily!' },
  ],
  estimate: {
    question: 'How long does a page from Asia spend travelling?',
    intro:
      'Before a page appears, the browser and the server talk back and forth. Each *round trip* is one message there and one back, and the distance sets how long it takes.',
    given: [
      { value: '3', name: 'round trips to open a page' },
      { lead: 'each between Asia and Europe takes', value: '150', name: 'milliseconds' },
    ],
    result: { lead: 'so the page spends', name: 'milliseconds travelling' },
    example: 'A smaller example: three phone calls that each take 2 minutes keep you busy for 6 minutes, however fast you think.',
    answer: 450,
    options: [
      { value: 50, feedback: 'You divided. The three trips happen one after the other, so their times add up.' },
      { value: 150, feedback: 'That is a single round trip. The browser needs three before it has the page.' },
      { value: 450, feedback: 'Right. 3 × 150 = 450 ms, which is over the 300 ms target before any server has done any work.' },
      { value: 900, feedback: 'A round trip already includes the way back, so there is no need to double it.' },
    ],
    unit: 'ms',
    summary: '3 round trips × 150 ms = 450 ms of travelling between Asia and Europe, before any work is done.',
    target: 'A page from Asia, now',
  },
  riskLimit: 3,
  risks: [
    { id: 'old', text: 'A copy of the data is behind', problem: 'oldTitle' },
    { id: 'removed', text: 'Something deleted is still shown somewhere', problem: 'removedFilm' },
    { id: 'search', text: 'The search index silently stops updating', problem: 'staleSearch' },
    { id: 'release', text: 'A release that nobody reviewed breaks something', problem: 'carelessRelease' },
    { id: 'cable', text: 'A connection between continents fails', problem: 'lostLink' },
    { id: 'country', text: 'Viewers see something that is not meant for their country', problem: 'licence' },
    { id: 'space', text: 'File storage runs out of space' },
  ],
  targets: [
    {
      id: 'speed',
      name: 'Page speed, everywhere',
      value: '95% within 300 ms',
      requirement: 'Pages within 300 ms on every continent',
      known: true,
      watch: {
        signal: 'speed',
        title: 'Pages are slow on at least one continent',
        detail: ({ speedMs }) =>
          `${speedMs >= TIMEOUT_MS ? 'Pages time out' : `Pages take ${milliseconds(speedMs)}`} there. The target is ${limits.speedMs} ms.`,
        causes: ['serverLoad', 'databaseLoad', 'cdnShare'],
        question: (design) =>
          reachable(design).every((id) => serverOf(design, id).region === 'europe')
            ? { text: 'Your servers are all in Europe. How far does a page from Asia travel?', on: reachable(design)[0] }
            : undefined,
      },
    },
    {
      id: 'start',
      name: 'Videos',
      value: 'Start within 2 seconds',
      requirement: 'Videos start within 2 seconds',
      known: true,
      watch: {
        signal: 'start',
        title: 'Videos take too long to start',
        detail: ({ startMs }: GlobalMetrics) => `Far from Europe, a video starts after ${startTime(startMs)}. The target is 2 seconds.`,
        causes: ['cdnShare'],
        question: (design) => (usesCdn(design) ? undefined : { text: 'Every video comes from Europe. Could it be closer to the viewer?', on: 'storage' }),
      },
    },
    {
      id: 'search',
      name: 'Search by title',
      value: 'Within 1 second, new films included',
      requirement: 'Searches within 1 second, new films included',
      known: true,
      watch: {
        signal: 'search',
        title: 'Searches are slow',
        detail: ({ searchMs }: GlobalMetrics) =>
          `${searchMs >= TIMEOUT_MS ? 'Searches time out' : `A search takes ${milliseconds(searchMs)}`}. The target is 1 second.`,
        causes: ['databaseLoad', 'indexAge'],
        question: (design) => (usesIndex(design) ? undefined : { text: 'The database reads every title for each search. Is that its job?', on: 'database' }),
      },
    },
    { id: 'own', name: 'Creators', value: 'See their own changes at once', requirement: 'Creators see their own changes at once', known: false },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Bring videos closer to the viewers', done: usesCdn },
    { text: 'Find a home for searches by title', done: usesIndex },
    { text: 'Decide how pages get fast in Asia and South America', done: (design) => usesRouter(design) || design.parts.cdn?.settings.keeps === 'pages' },
    { text: 'Choose what to watch, and think of the copies too', on: 'monitoring', done: (_, opened) => opened.has('monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Save where viewers stopped, about 600 times a second' },
    { name: 'Reads', text: 'One account or one film page at a time, up to 4,200 a second' },
    { name: 'Searches', text: 'Words from a title, about 120 times a second, unless another store does that' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: ({ speedMs, startMs, cdnShare, databaseLoad, indexAge }: GlobalMetrics) =>
    `On the slowest continent, pages took ${Math.round(speedMs)} ms and videos started after ${startTime(startMs)}. The CDN answered ${percent(cdnShare)} of requests, and the database was at ${percent(databaseLoad)} load.${
      indexAge > limits.indexAge ? ` The search index was ${age(indexAge)} behind.` : ''
    }`,
} satisfies Level;
