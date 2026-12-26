import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, homeOf, isExact, screens, usesRouter } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'twoPlaces') return 'Both regions said yes, and both of them were right, as far as they knew. Who should have been asked?';
  if (problem === 'tableChange') return 'Four billion lines in one step. What if it were four billion steps, with room between them?';
  if (problem === 'regionCut') return 'You cannot reach that region. Can you be sure that it is not still sending money?';
  if (problem === 'noAnswer') return 'It is not a yes, and it is not a no. What can you honestly tell the person at the till?';
  if (problem === 'newList') return 'Your customers are the same as an hour ago. What has changed, and how often does it change?';
  if (problem === 'wrongName') return 'They send the money themselves, and they believe the voice. What could make them stop for a moment?';
  if (problem === 'oldRate') return 'The rate was right an hour ago. For how long should you believe it?';
  if (!has(design, 'app') || !connected(design, 'app', 'ledger')) return 'A transfer changes two balances. Where are they, and who changes them?';
  if (!connected(design, 'app', 'bankLink') || !connected(design, 'bankLink', 'banks')) return 'Most people have an account at another bank. How does the money get there?';
  if (!isExact(design)) return 'One balance goes down, and another goes up. What if only the first of the two happens?';
  if (homeOf(design) === 'any') return 'Two phones, two continents, one account with $300. Both send $300 at the same second. What does your ledger do?';
  if (homeOf(design) === 'one') return 'Your ledger is in one region. What do the other two continents do when it is gone?';
  if (!usesRouter(design)) return 'People live on three continents. How does each of them find servers that are close, and that work?';
  if (!screens(design)) return 'There are people whom nobody may pay. Which part of your design knows their names?';
  if (get(design, 'screening', 'when') === 'each') return 'You have 10 seconds. How many of them go into comparing names?';
  if (get(design, 'bankLink', 'unknown') === 'assume') return 'After 10 seconds, you do not know if the other bank has the money. What if you give it back, and it does?';
  if (get(design, 'app', 'name') === 'none') return 'One wrong digit, and the rent goes to a stranger. When could you have said something?';
  if (!has(design, 'monitoring')) return 'You have 22 minutes a month. How many have you used today?';
  return 'Your design covers what I would check. Take away one region, and count what the other two have to do.';
}
