import { connected, has } from '../../../../engine/design';
import type { Level } from '../../../../engine/level';
import { planRun } from '../../../../engine/plan';
import { milliseconds, percent } from '../../../../engine/signal';
import { kit, limits, serverSize, type TicketMetrics } from '../../kit';
import { TicketRun } from '../../simulation';

export default {
  // The rules.
  kit,
  budget: 3,
  problems: { rush: 'Rush for tickets' },
  plan: (code) => planRun(code, [{ kind: 'rush', at: 90 }]),
  trial: { code: 'JUDGE', duration: 60, events: [] },
  createRun: (design, plan) => new TicketRun(design, plan),
  wrongParts: () => [],
  targets: [
    {
      id: 'errors',
      name: 'Errors',
      value: 'Under 1%',
      requirement: 'Errors under 1%',
      known: true,
      watch: {
        signal: 'errors',
        title: 'Visitors are getting errors',
        detail: ({ errorRate }) => `${percent(errorRate)} of requests fail. The target is under 1%.`,
        causes: ['serverLoad'],
      },
    },
    {
      id: 'speed',
      name: 'Page speed',
      value: '95% within 500 ms',
      requirement: 'Pages within 500 ms',
      // The player only finds out by asking the question that reveals it.
      known: false,
      watch: {
        signal: 'speed',
        title: 'Pages are slow for visitors',
        detail: ({ speedMs }) => `Pages take ${milliseconds(speedMs)}. The target is ${limits.speedMs} ms.`,
        causes: ['serverLoad'],
      },
    },
  ],

  // What the client says.
  mission: 'Sell tickets to 5,000 visitors for four minutes.',
  request: 'We open the ticket shop tonight! About 5,000 people will be looking at once, and it should almost never fail.',
  questionLimit: 1,
  questions: [
    { id: 'speed', text: 'How fast must a page load?', answer: 'Within half a second. Fans do not wait.', reveals: 'speed' },
    { id: 'rush', text: 'Are some days busier?', answer: 'When a famous band comes, it gets more than twice as busy.' },
  ],
  estimate: {
    question: 'How busy will your server be?',
    intro: 'Each page someone opens is a *request*. You need to know how many arrive each second.',
    given: [
      { value: '5,000', name: 'visitors' },
      { lead: 'each opens a page every', value: '10', name: 'seconds' },
    ],
    result: { lead: 'so the server gets', name: 'requests per second' },
    example: 'A smaller example: 100 visitors, each opening a page every 10 seconds, make 10 requests per second.',
    answer: 500,
    options: [
      { value: 500, feedback: 'Right. 5,000 visitors ÷ 10 seconds = 500 requests every second.' },
      { value: 50000, feedback: 'You multiplied. The pages are spread out, so divide the visitors by the 10 seconds.' },
    ],
    unit: 'per second',
    summary: '5,000 visitors ÷ 10 seconds = 500 requests per second.',
    target: 'Traffic at the peak',
  },
  riskLimit: 1,
  risks: [
    { id: 'rush', text: 'Everyone comes at once', problem: 'rush' },
    { id: 'paper', text: 'The printer runs out of paper' },
  ],
  users: { one: 'visitor', many: 'visitors' },

  // What helps the player.
  guide: [],
  toDo: [
    { text: 'Connect the visitors to a server', done: (design) => connected(design, 'visitors', 'app') },
    { text: 'Add monitoring, so you can see what happens', on: 'monitoring', done: (design) => has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: () => false },
  ],
  // Only used by components with types to compare, such as a database.
  needs: () => [],
  hint: (design) => {
    if (!connected(design, 'visitors', 'app')) return 'Every request needs a path from the visitors to something that can answer it.';
    if (serverSize(design) === 'S') return 'Compare what your server handles with what you expect.';
    return 'What happens if twice as many people come?';
  },
  lesson: (run) =>
    run.moments.every((moment) => moment.outcome === 'handled')
      ? {
          missed: 'Nothing. You were ready for the rush.',
          explanation: 'You saw the load rise and acted before the server was full.',
          interview: 'Would you rather pay for a bigger server all day, or let people wait for a minute?',
        }
      : {
          missed: 'The server had no room for a rush.',
          explanation: 'A full server does not slow down a little. It gets slow very suddenly, and then it fails.',
          interview: 'At which load would you want to be warned, and why not at 100%?',
        },
  describe: ({ speedMs, serverLoad }: TicketMetrics) => `Pages took ${Math.round(speedMs)} ms, and the server’s load was ${percent(serverLoad)}.`,
} satisfies Level;
