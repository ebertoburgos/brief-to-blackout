import { build } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent, TIMEOUT_MS } from '../../../../engine/signal';
import { MANY } from '../../network';
import { nextHint } from './hints';
import { get, keepsLines, kit, limits, LINES, PER_MACHINE, usesDirectory, wakesPhones, waiting, type ChatMetrics } from './kit';
import { mainLesson } from './lessons';
import { ChatRun } from './simulation';

function wrongParts(design: Design): string[] {
  const wrong: string[] = [];
  if (has(design, 'connections') && !keepsLines(design)) wrong.push('Connection servers: not used');
  if (has(design, 'directory') && (!usesDirectory(design) || !keepsLines(design))) wrong.push('Phone directory: not used');
  if (has(design, 'notifier') && !wakesPhones(design)) wrong.push('Notification workers: get no messages');
  const type = design.parts.messages?.settings.type;
  if (type === 'columnar') wrong.push('Column-storage database: used for single messages');
  if (type === 'timeSeries') wrong.push('Time series database: used for texts, with a series for every chat');
  return wrong;
}

export default {
  kit,
  start: build(kit, { app: { count: 6 }, messages: { type: 'relational', size: 'L' }, monitoring: {} }, [['people', 'app'], ['app', 'messages']]),
  budget: 45,
  pass: 0.55,
  problems: {
    brokenLines: 'Phones that all come back at once',
    hugeGroup: 'Group with 50,000 members',
    worm: 'Message that sends itself',
    everyLetter: 'Careless release that saves every letter',
    slowPhones: 'Phones that are hard to wake',
    wrongClock: 'Phones with a wrong clock',
  },
  plan: (code) =>
    planRun(
      code,
      [
        { kind: 'brokenLines', at: 35 },
        { kind: 'hugeGroup', at: 90 },
        { kind: 'worm', at: 155 },
      ],
      ['everyLetter', 'slowPhones', 'wrongClock'],
    ),
  trial: { code: 'JUDGE', duration: 90, events: [] },
  createRun: (design, plan) => new ChatRun(design, plan),
  wrongParts,

  mission: 'Let people talk to each other, and deliver every message at once.',
  request:
    'Everybody shares things on our network, and then they talk about it somewhere else! I want messages. They must arrive within half a second, and if we say “sent”, a message may never be lost. Phones that are asleep must hear of it within 30 seconds. At the peak, 1.5 million people have the app open.',
  questionLimit: 3,
  questions: [
    {
      id: 'order',
      text: 'What makes a conversation confusing?',
      answer: 'When an answer comes before the question, or the same message twice! It happened to me on a train. I almost broke up with my wife.',
      reveals: 'order',
    },
    { id: 'now', text: 'How do phones get messages today?', answer: 'They ask every 30 seconds if there is something new. Nearly always, there is not.' },
    { id: 'groups', text: 'How large can a group be?', answer: 'Oh, I never set a limit. My family has 14 people. What could go wrong?' },
    { id: 'old', text: 'Do people read old messages?', answer: 'They open a chat, look at the last few, and sometimes scroll up. Always one chat at a time.' },
    { id: 'secret', text: 'May our staff read messages?', answer: 'Never! Not even I may.' },
  ],
  estimate: {
    question: 'How many connection servers does it take to keep all lines open?',
    intro: 'A phone that keeps *a line open* does not have to ask for news. An open line costs little, but there are very many of them.',
    given: [
      { value: '1,500,000', name: 'phones with the app open' },
      { lead: 'and one machine keeps', value: '100,000', name: 'lines open' },
    ],
    result: { lead: 'so you need', name: 'machines, all of them full' },
    example: 'A smaller example: 240 guests at tables for 8 need 30 tables.',
    answer: 15,
    options: [
      { value: 5, feedback: 'That would be right for 500,000 phones.' },
      { value: 15, feedback: 'Right. 1,500,000 ÷ 100,000 = 15, and then every machine is completely full. If one stops, its phones need a place too.' },
      { value: 67, feedback: 'You divided by too little. 1,500,000 ÷ 100,000 = 15.' },
      { value: 150, feedback: 'One zero too many. 1,500,000 ÷ 100,000 = 15.' },
    ],
    unit: 'machines',
    summary: '1,500,000 phones ÷ 100,000 lines for each machine = 15 machines without any spare room.',
    target: 'Machines for open lines',
  },
  riskLimit: 3,
  risks: [
    { id: 'return', text: 'All phones connect again in the same second', problem: 'brokenLines' },
    { id: 'group', text: 'One message goes to a great many people', problem: 'hugeGroup' },
    { id: 'link', text: 'A dangerous link spreads from friend to friend', problem: 'worm' },
    { id: 'letters', text: 'A release saves things that nobody needs', problem: 'everyLetter' },
    { id: 'wake', text: 'The company that wakes up phones is slow', problem: 'slowPhones' },
    { id: 'clock', text: 'Phones do not agree what time it is', problem: 'wrongClock' },
    { id: 'map', text: 'A map shows an old position' },
  ],
  targets: [
    {
      id: 'speed',
      name: 'Messages arrive',
      value: `95% within ${limits.speedMs} ms`,
      requirement: `Messages arrive within ${limits.speedMs} ms`,
      known: true,
      watch: {
        signal: 'speed',
        title: 'Messages arrive too late',
        detail: ({ speedMs }) => `${speedMs >= TIMEOUT_MS ? 'It takes many seconds until a message arrives' : `A message takes ${milliseconds(speedMs)}`}. The target is ${limits.speedMs} ms.`,
        causes: ['linesLoad', 'serverLoad', 'messagesLoad'],
        question: (design) => (keepsLines(design) ? undefined : { text: 'A phone asks every 30 seconds. How could it hear of a message at once?', on: 'app' }),
      },
    },
    { id: 'kept', name: 'After “sent”', value: 'No message is lost', requirement: 'No message lost after “sent”', known: true },
    {
      id: 'asleep',
      name: 'Phones that are asleep',
      value: 'Woken within 30 seconds',
      requirement: 'Sleeping phones woken within 30 seconds',
      known: true,
      watch: {
        signal: 'asleep',
        title: 'Sleeping phones do not hear of messages',
        detail: (metrics) => {
          const time = waiting((metrics as ChatMetrics).asleepDelay);
          return time === 'never' ? 'Nobody wakes them up. The target is 30 seconds.' : `They hear of a message after ${time}. The target is 30 seconds.`;
        },
        causes: [],
        question: (design) => (wakesPhones(design) ? { text: 'How many phones does one worker wake each second?', on: 'notifier' } : { text: 'A phone in a pocket has no open line. Who tells it?', on: 'app' }),
      },
    },
    { id: 'order', name: 'Conversations', value: 'Each message once, in order', requirement: 'Each message once, and in order', known: false },
  ],
  users: { one: 'person', many: MANY },
  guide: [],
  toDo: [
    { text: 'Decide how a phone hears of a new message', done: keepsLines },
    { text: 'Compare your connection servers with the estimate', done: (design) => keepsLines(design) && get<number>(design, 'connections', 'count') * PER_MACHINE > LINES },
    { text: 'Decide who wakes up phones that are asleep', done: wakesPhones },
    { text: 'Open the settings of your servers', on: 'app', done: (_, opened) => opened.has('app') },
    { text: 'Check that the message database fits, then press Run', done: () => false },
  ],
  needs: () => [
    { name: 'Writes', text: 'About 4,000 new messages a second, and more every month' },
    { name: 'Reads', text: 'The newest messages of one chat, 1,000 times a second' },
    { name: 'Searches', text: 'None. Phones search in their own copy' },
  ],
  hint: nextHint,
  lesson: mainLesson,
  describe: (metrics) => {
    const { speedMs, asleepDelay, linesLoad, serverLoad, messagesLoad } = metrics as ChatMetrics;
    return `Messages took ${milliseconds(speedMs)}, and sleeping phones heard of them after ${waiting(asleepDelay)}. The connection servers were at ${percent(linesLoad)} load, the app servers at ${percent(serverLoad)} and the message database at ${percent(messagesLoad)}.`;
  },
} satisfies Level;
