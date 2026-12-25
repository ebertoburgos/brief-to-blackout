import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { build, errorTarget, speedTarget } from '../../site';
import { nextHint } from './hints';
import { adviceFrom, kit, limits, sameFacts, usesRegistry, usesVectors, type AdviceMetrics } from './kit';
import { mainLesson } from './lessons';
import { AdviceRun } from './simulation';

const CAUSES = ['modelLoad', 'listsLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  const from = adviceFrom(design);
  if (has(design, 'model') && from === undefined) wrong.push('Model server: no page uses its answers');
  if (has(design, 'vectors') && !usesVectors(design)) wrong.push('Vector index: not used');
  if (has(design, 'results') && from === 'live') wrong.push('Results database: not used');
  if (has(design, 'models') && !usesRegistry(design)) wrong.push('Model registry: new models go around it');
  if (has(design, 'features') && !sameFacts(design)) wrong.push('Feature store: only helps if training and the model server both use it');
  if (design.parts.results?.settings.type === 'columnar') wrong.push('Column-storage database: used to fetch single lists');
  return wrong;
}

export default {
  kit,
  start: build(kit, { monitoring: {} }, []),
  budget: 17,
  pass: 0.7,
  problems: {
    twoVersions: 'Careless rewrite that confuses the model',
    worseModel: 'New model that is worse',
    slowModel: 'New model that is slow',
    oldModel: 'Model that stopped learning',
    newcomers: 'New viewers that nobody knows',
    oldIndex: 'Index of another model',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'twoVersions', at: 35 },
        { kind: 'oldIndex', at: 80 },
        { kind: 'worseModel', at: 125 },
        { kind: 'slowModel', at: 175 },
      ],
      ['oldModel', 'newcomers'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new AdviceRun(design, plan),
  wrongParts,

  mission: 'Show every viewer something they want to watch, within 100 ms.',
  request:
    'People open our app, see the same ten popular videos as everybody else, and leave. Six in a hundred click on something! I want a home page that knows them. At least one in ten should click, and the page must still open within 100 ms, a thousand times a second.',
  questionLimit: 3,
  questions: [
    {
      id: 'back',
      text: 'What if a new model turns out to be bad?',
      answer: 'Then I want the old one back within a minute. Not tomorrow, after your machines have learned for a night.',
      reveals: 'back',
    },
    { id: 'fresh', text: 'Must the page know what somebody watched a minute ago?', answer: 'That would be great, but it is not a must. If the page knows what they liked until yesterday, that is good too.' },
    { id: 'many', text: 'How many videos can it choose from?', answer: 'About 100,000 that are good enough to show. And ten fit on the page.' },
    { id: 'change', text: 'Does what people like change quickly?', answer: 'All the time. In December it is all holidays, and in January nobody wants to see a tree.' },
    { id: 'why', text: 'Do you have to explain each choice to viewers?', answer: 'No, nobody has ever asked for that.' },
  ],
  estimate: {
    question: 'How long does it take to score a short list for one page?',
    intro: 'The model gives each video a score, one after the other. Scoring all 100,000 takes 5 seconds. So you first pick a *short list* in a cheaper way.',
    given: [
      { value: '500', name: 'videos on the short list' },
      { lead: 'times', value: '0.05 ms', name: 'to score one' },
    ],
    result: { lead: 'which takes', name: 'milliseconds' },
    example: 'A smaller example: reading 20 titles at 0.5 seconds each takes 10 seconds.',
    answer: 25,
    options: [
      { value: 2.5, feedback: 'One zero too few. 500 × 0.05 = 25.' },
      { value: 25, feedback: 'Right. 25 ms fits into a page of 100 ms. For all 100,000 videos it would be 5,000 ms.' },
      { value: 250, feedback: 'One zero too many. 500 × 0.5 would be 250.' },
      { value: 5000, feedback: 'That is the time for all 100,000 videos.' },
    ],
    unit: 'ms',
    summary: '500 videos × 0.05 ms = 25 ms, and 100,000 videos would take 5 seconds.',
    target: 'Scoring a short list',
  },
  riskLimit: 3,
  risks: [
    { id: 'skew', text: 'Training and the live page work with different facts', problem: 'twoVersions' },
    { id: 'worse', text: 'A new model is worse than the old one', problem: 'worseModel' },
    { id: 'slow', text: 'The model takes too long to answer', problem: 'slowModel' },
    { id: 'old', text: 'The model does not notice that people change', problem: 'oldModel' },
    { id: 'new', text: 'You know nothing about new people', problem: 'newcomers' },
    { id: 'index', text: 'The index does not belong to the model', problem: 'oldIndex' },
    { id: 'pay', text: 'A payment is made twice' },
  ],
  targets: [
    speedTarget(limits.speedMs, CAUSES, (design) =>
      adviceFrom(design) === 'live' && !usesVectors(design) ? { text: 'How many videos does the model score for each page?', on: 'model' } : undefined,
    ),
    errorTarget(CAUSES),
    {
      id: 'useful',
      name: 'Useful',
      value: 'A click on 1 page in 10',
      requirement: 'A click on 1 page in 10',
      known: true,
      watch: {
        signal: 'clicks',
        title: 'People do not click on what you show',
        detail: (metrics) => `It takes ${(metrics as AdviceMetrics).pagesPerClick.toFixed(1)} pages to get one click. It should be 10 at most.`,
        causes: ['modelLoad'],
        question: (design) =>
          adviceFrom(design) === undefined ? { text: 'Where does the page get its choice of videos?', on: 'viewers' } : { text: 'What does the model know, and since when?', on: 'model' },
      },
    },
    { id: 'back', name: 'A bad model', value: 'Gone within a minute', requirement: 'A bad model is gone within a minute', known: false },
  ],
  users: { one: 'viewer', many: 'viewers' },
  guide: [],
  toDo: [
    { text: 'Decide who learns from the data', done: (design) => connected(design, 'lake', 'training') },
    { text: 'Decide how a new model gets into use', done: (design) => connected(design, 'training', 'models') || connected(design, 'training', 'model') },
    { text: 'Decide how a page gets its list', done: (design) => adviceFrom(design) !== undefined },
    { text: 'Open the settings of the model server', on: 'model', done: (_, opened) => opened.has('model') },
    { text: 'Choose what to watch, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'A list for every viewer, once each night' },
    { name: 'Reads', text: 'One list, by the number of the viewer, 1,000 times a second' },
    { name: 'Searches', text: 'None' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, errorRate, pagesPerClick, modelLoad } = metrics as AdviceMetrics;
    return `Pages took ${Math.round(speedMs)} ms, and people clicked on 1 in ${pagesPerClick.toFixed(1)}. ${(errorRate * 100).toFixed(1)}% of requests failed, with the model servers at ${percent(modelLoad)} load.`;
  },
} satisfies Level;
