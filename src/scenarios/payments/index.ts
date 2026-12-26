import type { LevelInfo, Scenario } from '../format';

const levels: LevelInfo[] = [
  {
    id: 'first-payment',
    number: 1,
    name: 'First payment',
    chapter: 'Take the payment',
    difficulty: 1,
    situation: '12 shops, 5 payments per second',
    teaches: 'A payment has several steps, and any of them can stop halfway',
    unlocks: ['App server', 'Database', 'Card company link', 'Monitoring'],
    load: () => import('./levels/first-payment/level'),
  },
];

export default {
  id: 'payments',
  order: 4,
  icon: 'payments',
  name: 'Payments fintech',
  need: 'Take payments for online shops, keep their money safe, and pay it out right to the cent.',
  challenge: 'Money that must never move twice, and thieves who try to move it once',
  levels,
} satisfies Scenario;
