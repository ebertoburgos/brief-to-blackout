import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { percent } from '../../../../engine/signal';
import { failedTarget, matchTarget } from '../../city';
import { seconds } from '../../kit';
import { nextHint } from './hints';
import { get, kit, limits, PER_MACHINE, pushes, RIDERS, type MapMetrics } from './kit';
import { mainLesson } from './lessons';
import { MapRun } from './simulation';

const CAUSES = ['serverLoad', 'linesLoad', 'databaseLoad'];

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'connections') && !pushes(design)) wrong.push('Connection servers: have nothing to send');
  if (has(design, 'topic') && pushes(design) !== 'topic') wrong.push('Topic: nobody receives its messages');
  return wrong;
}

export default {
  kit,
  start: build(
    kit,
    { app: {}, index: {}, database: { type: 'relational' }, monitoring: {} },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'index'], ['app', 'database']],
  ),
  budget: 17,
  problems: {
    lineServer: 'Phones that all call back at once',
    deadLines: 'Lines to phones that are gone',
    stadium: 'End of the match',
    allTaxis: 'Careless release that loads every taxi',
    jumps: 'Positions in the wrong order',
    stalker: 'Riders who can follow a driver home',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'lineServer', at: 35 },
        { kind: 'deadLines', at: 95 },
        { kind: 'stadium', at: 155 },
      ],
      ['allTaxis', 'jumps', 'stalker'],
    ),
  trial: { code: 'JUDGE', duration: 100, events: [{ kind: 'lineServer', at: 50 }] },
  createRun: (design, plan) => new MapRun(design, plan),
  wrongParts,

  mission: 'Show every rider where their taxi is, while 30,000 people look at the map.',
  request:
    'Riders love us, but they keep calling: “Where is my taxi?” So the app now has a map! Up to 30,000 people will have it open at the same time, and 6,000 drivers are on the road. The taxi on the map must never be more than 5 seconds behind. Finding a driver still has to work within 2 seconds.',
  questionLimit: 3,
  questions: [
    {
      id: 'break',
      text: 'What if one of the machines behind the map stops?',
      answer: 'The map must come back by itself, for everybody. If the rest of the app goes down with it, I will be on the phone all night.',
      reveals: 'back',
    },
    { id: 'move', text: 'How often does a taxi really move?', answer: 'Each phone sends a new position every 4 seconds. In between, there is nothing new to show.' },
    { id: 'tunnel', text: 'Do riders close the app properly?', answer: 'Never! They walk into the metro, or their battery is empty. We just stop hearing from them.' },
    { id: 'busy', text: 'When do most people look at the map?', answer: 'After a match. The stadium holds 60,000, and they all want to go home.' },
    { id: 'car', text: 'Should the little taxi on the map be yellow?', answer: 'Of course. And it should turn when the road turns!' },
  ],
  estimate: {
    question: 'How many questions would the phones ask?',
    intro: 'The simplest map asks your servers *“Where is my taxi?”* again and again. Work out what that costs before you choose.',
    given: [
      { value: RIDERS.toLocaleString('en'), name: 'riders with the map open' },
      { lead: 'each asks once every', value: '2', name: 'seconds' },
    ],
    result: { lead: 'so your servers get', name: 'questions per second' },
    example: 'A smaller example: 10 children who each ask “Are we there yet?” every 2 minutes, ask 5 times a minute.',
    answer: 15_000,
    options: [
      { value: 1500, feedback: 'That is how many positions the drivers send. The riders would ask ten times as often.' },
      { value: 15_000, feedback: 'Right. 30,000 ÷ 2 = 15,000, and a large server handles 2,500. Most answers would be “nothing new”.' },
      { value: 30_000, feedback: 'That would be true if they asked every second. They ask every 2 seconds.' },
      { value: 60_000, feedback: 'You multiplied. The questions are spread out, so divide by the 2 seconds.' },
    ],
    unit: 'per second',
    summary: '30,000 riders ÷ 2 seconds = 15,000 questions per second, if every phone keeps asking.',
    target: 'If phones keep asking',
  },
  riskLimit: 3,
  risks: [
    { id: 'return', text: 'Everybody reconnects at the same moment', problem: 'lineServer' },
    { id: 'silent', text: 'Phones disappear without a word', problem: 'deadLines' },
    { id: 'match', text: 'A stadium empties', problem: 'stadium' },
    { id: 'code', text: 'New code asks for far too much', problem: 'allTaxis' },
    { id: 'order', text: 'Messages overtake each other', problem: 'jumps' },
    { id: 'privacy', text: 'Someone sees more than they should', problem: 'stalker' },
    { id: 'paint', text: 'The map has the wrong colours' },
  ],
  targets: [
    {
      id: 'map',
      name: 'The map',
      value: 'At most 5 seconds behind',
      requirement: 'The map at most 5 seconds behind',
      known: true,
      watch: {
        signal: 'map',
        title: 'The map shows where taxis used to be',
        detail: (metrics) => {
          const { mapDelay } = metrics as MapMetrics;
          return `${mapDelay >= 60 ? 'It is standing still' : `It is ${Math.round(mapDelay)} seconds behind`}. The target is 5 seconds.`;
        },
        causes: CAUSES,
        question: (design) =>
          pushes(design) ? { text: 'How many phones fit on your connection servers?', on: 'connections' } : { text: 'Phones ask, and mostly hear “nothing new”. Who knows first that a taxi moved?', on: 'app' },
      },
    },
    matchTarget(limits.speedMs, CAUSES),
    failedTarget(CAUSES),
    { id: 'back', name: 'If a machine behind the map stops', value: 'The map comes back by itself', requirement: 'The map comes back when a machine stops', known: false },
  ],
  users: { one: 'rider', many: 'riders' },
  guide: [],
  toDo: [
    { text: 'Decide how a phone hears that its taxi moved', done: (design) => pushes(design) !== undefined },
    { text: 'Make room for 30,000 open lines', done: (design) => pushes(design) !== undefined && get<number>(design, 'connections', 'count') * PER_MACHINE > RIDERS },
    { text: 'Decide what phones do when their line breaks', done: (_, opened) => opened.has('connections') },
    { text: 'Choose what to watch', on: 'monitoring', done: (design, opened) => has(design, 'monitoring') && opened.has('monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'Save each ride and its payment, about 15 times a second' },
    { name: 'Reads', text: 'Load a rider or a ride by its number' },
    { name: 'Searches', text: 'None. Positions are in the location index' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { mapDelay, speedMs, serverLoad, linesLoad } = metrics as MapMetrics;
    return `The map was ${mapDelay >= 60 ? 'standing still' : `${Math.round(mapDelay)} seconds behind`}, and finding a driver took ${seconds(speedMs)}. The servers were at ${percent(serverLoad)} load${linesLoad > 0 ? `, and ${percent(linesLoad)} of the open lines were in use` : ''}.`;
  },
} satisfies Level;
