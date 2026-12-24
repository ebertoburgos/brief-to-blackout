import type { Scenario } from '../format';

/**
 * Copy this folder to start a new scenario. CONTRIBUTING.md explains each step.
 * The game leaves this folder out, but the tests play it, so it always works.
 */
export default {
  // The same as the name of the folder. It is part of links and of saved progress, so choose it once.
  id: '_template',
  order: 100,
  icon: 'scenarios',
  name: 'Ticket shop',
  need: 'Sell concert tickets, and stay up when everyone comes at once.',
  challenge: 'A quiet day, and then a rush',
  levels: [
    {
      id: 'first-level',
      number: 1,
      name: 'Doors open',
      chapter: 'Sell tickets',
      difficulty: 1,
      situation: '5,000 visitors, 500 requests per second',
      teaches: 'Leaving room for a rush',
      unlocks: ['Ticket server', 'Monitoring'],
      load: () => import('./levels/first-level/level'),
    },
  ],
} satisfies Scenario;
