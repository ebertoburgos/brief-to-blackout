import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { HOLDS } from '../../company';
import { get, keepsFailed, later, finishes, PAYMENTS, PER_WORKER, JOBS } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'slowCards') return 'You cannot make them faster. How long do you want your servers to wait with them?';
  if (problem === 'release') return 'What changed just before each payment got slower?';
  if (problem === 'poison') return 'The same job fails again and again. How often should it be tried?';
  if (problem === 'serverDown') return 'How many open payments fit in the servers that are left?';
  if (problem === 'workerStops') return 'At which moment may a queue forget a job?';
  if (problem === 'offers') return 'Must a receipt wait until everybody has a coupon?';
  if (problem === 'expiring') return 'Which of these approvals can wait until tomorrow, and which cannot?';
  if (!connected(design, 'shoppers', 'app') || !connected(design, 'app', 'database')) return 'Start with what you know from the first payment. What has to be there at least?';
  if (!connected(design, 'app', 'link') || !connected(design, 'link', 'cards')) return 'Only the card company can move the money. How do your servers reach it?';
  if (!later(design)) return 'A yes from the card company holds the money for days. What does the shopper still wait for?';
  if (!finishes(design)) return 'The shopper has left with a yes. Who collects the money now, and who sends the receipt?';
  if (get<number>(design, 'app', 'count') * HOLDS <= PAYMENTS * 2) return 'Compare your servers with the estimate. What happens if one of them fails?';
  if (get<number>(design, 'workers', 'count') * PER_WORKER <= PAYMENTS * JOBS) return 'Each payment leaves two jobs behind. How many jobs per second can your workers do?';
  if (get(design, 'queue', 'remove') === 'taken') return 'A worker takes a job, and then it stops. Who still knows about that job?';
  if (!keepsFailed(design)) return 'Your queue gives up on a payment. Where does that money go?';
  if (get(design, 'app', 'limit') === 'wait') return 'The card company needs 8 seconds on its worst days. How full are your servers then?';
  if (!has(design, 'monitoring')) return 'Payments that nobody collects make no noise. How would you notice them?';
  return 'Your design covers what I would check. Which of your numbers has the least room?';
}
