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
  {
    id: 'saturday-sale',
    number: 2,
    name: 'Saturday sale',
    chapter: 'Take the payment',
    difficulty: 2,
    situation: '100 payments per second, each waiting for the card company',
    teaches: 'What must happen while the shopper waits, and what can wait',
    unlocks: ['App servers', 'Queue', 'Payment workers', 'Failed-job queue'],
    load: () => import('./levels/saturday-sale/level'),
  },
  {
    id: 'secret-numbers',
    number: 3,
    name: 'Secret numbers',
    chapter: 'Take the payment',
    difficulty: 3,
    situation: '2 million saved cards, and robots that test stolen ones',
    teaches: 'Keeping dangerous data in one place, and limits for each shop',
    unlocks: ['API gateway', 'Web firewall', 'Card vault', 'Release pipeline'],
    load: () => import('./levels/secret-numbers/level'),
  },
  {
    id: 'whose-money',
    number: 4,
    name: 'Whose money is it?',
    chapter: 'Keep the books',
    difficulty: 3,
    situation: '200 payments per second, and shops now keep a balance',
    teaches: 'A ledger that only adds lines, and an account that everybody changes',
    unlocks: ['Ledger', 'Read replica', 'Cache'],
    load: () => import('./levels/whose-money/level'),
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
