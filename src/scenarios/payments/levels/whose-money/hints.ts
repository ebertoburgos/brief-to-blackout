import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { canCombine, get, onlyAdds, usesCache, usesReplica, writesTogether } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'halfWritten') return 'One line without the others makes no sense. Can the ledger be told that they belong together?';
  if (problem === 'script') return 'First stop it. And then, how do you undo a line without erasing anything?';
  if (problem === 'doubleOut') return 'Ten requests look at the same balance at the same moment. Where can only one of them look at a time?';
  if (problem === 'repeat') return 'Two lines look alike. How can the ledger know if it is the same payment, or a second one?';
  if (problem === 'rounding') return 'Round 3% of $0.50, ten times. Now round 3% of $5. Which of the two is right?';
  if (problem === 'monthEnd') return 'Does last month still change? Then why work it out again for each visit?';
  if (!connected(design, 'shoppers', 'app') || !connected(design, 'shops', 'app')) return 'Two groups need your servers: people who pay, and shops who want to know what they have.';
  if (!connected(design, 'app', 'ledger')) return 'If a shop asks why its balance is $812.40, where could you look that up?';
  if (!canCombine(design)) return 'A payment changes three lines. Which kinds of database can do that as one step?';
  if (!writesTogether(design)) return 'A server stops after the first of three lines. What does your book say then?';
  if (!onlyAdds(design)) return 'You replace a balance by a new one. What was it yesterday?';
  if (get(design, 'ledger', 'busy') === 'one') return 'Of the three lines of each payment, which one always goes to the same account?';
  if (get(design, 'app', 'balance') === 'page') return 'A shop takes out all its money, twice, in one second. What does the page say to the second request?';
  if (get(design, 'cache', 'fresh') === 'minute' && usesCache(design)) return 'Your target is 5 seconds. How old can an answer of your cache be?';
  if (!usesCache(design) && !usesReplica(design)) return 'Balances are looked at far more often than they change. Does the ledger have to answer each time?';
  if (get(design, 'ledger', 'id') === 'none') return 'A message is sent again, because nobody answered. How does the ledger notice?';
  if (!has(design, 'monitoring')) return 'How would you notice that a cent is missing, among 200 payments a second?';
  return 'Your design covers what I would check. Follow $100 through your ledger, and see if every line has a partner.';
}
