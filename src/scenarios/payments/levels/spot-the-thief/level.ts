import { connected, has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { nextHint } from './hints';
import { asksWhenInDoubt, get, hasFacts, kit, limits, PAYMENTS, PER_MODEL, streamRoom, usesModel, usesRules, type ThiefMetrics } from './kit';
import { mainLesson } from './lessons';
import { ThiefRun } from './simulation';

const PIPE = { stream: 'Event stream', processor: 'Stream processor', features: 'Feature store' };

function wrongParts(design: Design): string[] {
  const wrong = Object.entries(PIPE).filter(([id]) => has(design, id) && !hasFacts(design)).map(([, name]) => `${name}: its facts reach nobody`);
  if (hasFacts(design) && get(design, 'stream', 'key') === 'shop') wrong.push('Event stream: one card is spread over many partitions');
  const type = design.parts.database?.settings.type;
  if (type === 'columnar') wrong.push('Column-storage database: used for single payments');
  if (type === 'keyValue') wrong.push('Key-value database: used for searches');
  return wrong;
}

export default {
  kit,
  budget: 31,
  pass: 0.6,
  problems: {
    newTrick: 'Trick that nobody has seen before',
    slowModel: 'Model that takes too long',
    stale: 'Facts that are half an hour old',
    christmas: 'Day on which everybody shops strangely',
    badModel: 'New model that is worse',
    lateComplaints: 'Complaints that arrive weeks later',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'newTrick', at: 30 },
        { kind: 'slowModel', at: 80 },
        { kind: 'stale', at: 125 },
        { kind: 'christmas', at: 170 },
      ],
      ['badModel', 'lateComplaints'],
    ),
  trial: { code: 'JUDGE', duration: 80, events: [{ kind: 'slowModel', at: 25 }] },
  createRun: (design, plan) => new ThiefRun(design, plan),
  wrongParts,

  mission: 'Stop payments with stolen cards, and do not treat honest shoppers like thieves.',
  request:
    'Thieves cost us a fortune! They pay with stolen cards, and weeks later we have to give the money back. Just block everything that looks strange! Under 0.1% of the money may be stolen. But my mother was refused last week when she bought a drum kit, so under 1% of honest people, please. And you have 100 milliseconds, because they are still looking at the page.',
  questionLimit: 3,
  questions: [
    {
      id: 'why',
      text: 'What do you tell somebody who was refused?',
      answer: 'That is the problem! They call, and support says “the computer said no”. We have to be able to give the reason, for each of them.',
      reveals: 'explain',
    },
    { id: 'weeks', text: 'When do you hear about a stolen card?', answer: 'When its owner reads the bill. That takes three weeks, or six.' },
    { id: 'trick', text: 'What do the thieves do?', answer: 'Something new every month. Last time they all bought gift cards. Before that, it was chainsaws.' },
    { id: 'doubt', text: 'What can you do if you are not sure?', answer: 'The bank can ask the shopper for a code in its app. Honest people grumble, and type it. Thieves cannot.' },
    { id: 'mother', text: 'Did your mother get the drum kit?', answer: 'She did. The neighbours have written to me.' },
  ],
  estimate: {
    question: 'How many of the payments that you flag are really stolen?',
    intro: 'Of 1,000,000 payments, about 1,000 are stolen. Say that your check finds *all of them*, and is wrong about only 1% of the others. That is 10,000 honest people. So it flags 11,000 payments.',
    given: [
      { value: '11,000', name: 'payments that you flag' },
      { lead: 'divided by', value: '1,000', name: 'that are really stolen' },
    ],
    result: { lead: 'so stolen is 1 in', name: 'flagged payments' },
    example: 'A smaller example: an alarm rings 20 times, and 2 times it was a burglar. That is 1 in 10.',
    answer: 11,
    options: [
      { value: 1, feedback: 'That would be a check that is never wrong. This one is wrong about 10,000 honest people.' },
      { value: 11, feedback: 'Right. 11,000 ÷ 1,000 = 1 in 11. For each thief, ten honest people get flagged. So do not refuse them all: ask.' },
      { value: 100, feedback: 'You used the 1%. But 1% of nearly a million people is a lot more than there are thieves.' },
      { value: 1000, feedback: 'That is how rare thieves are among all payments. Among the flagged ones, there are far more.' },
    ],
    unit: 'flagged payments',
    summary: '11,000 flagged payments ÷ 1,000 thieves = only 1 in 11 is a thief.',
    target: 'Thieves among the flagged',
  },
  riskLimit: 3,
  risks: [
    { id: 'new', text: 'Thieves do something that you have never seen', problem: 'newTrick' },
    { id: 'slow', text: 'The decision takes too long', problem: 'slowModel' },
    { id: 'old', text: 'You decide with old facts', problem: 'stale' },
    { id: 'season', text: 'Honest people suddenly behave differently', problem: 'christmas' },
    { id: 'worse', text: 'A new model knows less than the old one', problem: 'badModel' },
    { id: 'blind', text: 'You find out weeks later that you were wrong', problem: 'lateComplaints' },
    { id: 'disk', text: 'A disk fills up with files' },
  ],
  targets: [
    {
      id: 'stolen',
      name: 'Stolen money',
      value: 'Under 0.1%',
      requirement: 'Stolen money under 0.1%',
      known: true,
      watch: {
        signal: 'stolen',
        title: 'Thieves get through',
        detail: (metrics) => `${((metrics as ThiefMetrics).stolen * 100).toFixed(2)}% of the money comes from stolen cards. The target is under 0.1%.`,
        causes: ['factAge', 'modelLoad'],
        question: (design) =>
          usesModel(design) ? { text: 'What does your model know about the last ten minutes of a card?', on: 'model' } : { text: 'Can a few simple limits recognise most thieves?', on: 'rules' },
      },
    },
    {
      id: 'honest',
      name: 'Honest shoppers',
      value: 'Under 1% refused',
      requirement: 'Under 1% of honest shoppers refused',
      known: true,
      watch: {
        signal: 'refused',
        title: 'You refuse honest people',
        detail: (metrics) => `${((metrics as ThiefMetrics).refused * 100).toFixed(1)}% of the honest shoppers cannot pay. The target is under 1%.`,
        causes: [],
        question: () => ({ text: 'Is there something between yes and no?', on: 'rules' }),
      },
    },
    {
      id: 'quick',
      name: 'A decision',
      value: 'Within 100 ms',
      requirement: 'A decision within 100 ms',
      known: true,
      watch: {
        signal: 'decide',
        title: 'Decisions take too long',
        detail: (metrics) => `A decision takes ${Math.round((metrics as ThiefMetrics).decideMs)} ms. The target is 100 ms.`,
        causes: ['modelLoad'],
        question: () => ({ text: 'For how long do you wait for the model?', on: 'model' }),
      },
    },
    { id: 'explain', name: 'Each refusal', value: 'Can be explained', requirement: 'Each refusal can be explained', known: false },
  ],
  users: { one: 'shopper', many: 'shoppers' },
  guide: [],
  toDo: [
    { text: 'Decide who looks at each payment', done: (design) => usesRules(design) || usesModel(design) },
    { text: 'Decide what happens when nobody is sure', done: asksWhenInDoubt },
    { text: 'Compare your model servers with 500 payments per second', done: (design) => usesModel(design) && get<number>(design, 'model', 'count') * PER_MODEL > PAYMENTS },
    { text: 'If your model should know the last ten minutes, find a way for them', done: (design) => hasFacts(design) && streamRoom(design) > PAYMENTS },
    { text: 'Decide what you tell somebody who was refused, then press Run', done: (design) => connected(design, 'app', 'rules') && get(design, 'rules', 'reason') === 'save' },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 100 orders a second that need a new record' },
    { name: 'Reads', text: 'One order or one shop at a time, 250 a second' },
    { name: 'Searches', text: 'Support looks for payments by email or name, about 10 times a second' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { stolen, refused, decideMs } = metrics as ThiefMetrics;
    return `${(stolen * 100).toFixed(2)}% of the money came from stolen cards, and the target is under ${limits.stolen * 100}%. ${(refused * 100).toFixed(1)}% of the honest shoppers were refused, and a decision took ${Math.round(decideMs)} ms.`;
  },
} satisfies Level;
