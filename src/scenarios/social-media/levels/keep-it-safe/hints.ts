import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { asksPeople, DOUBTFUL, filters, get, hasDesk, hearsObjections, limitsEach, PER_PERSON } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'spam') return 'Accounts cost them nothing. What could make each one a little expensive?';
  if (problem === 'newTrick') return 'Your people have removed this picture a hundred times. How could the machine learn from that at once?';
  if (problem === 'filterStops') return 'Something simple that works may be better now than something clever that does not.';
  if (problem === 'massReport') return 'Are 10,000 reports 10,000 opinions? What do you know about the people who sent them?';
  if (problem === 'carelessRule') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'otherLanguage') return 'Who understands what is written there, and what is happening outside?';
  if (!filters(design)) return 'Nobody can read two million posts a day. What can look at all of them, even if it is sometimes wrong?';
  if (!hasDesk(design)) return 'A machine is not sure about 1 post in 100. Who should decide then?';
  if (get(design, 'filter', 'doubt') === 'remove') return 'If every doubt counts against a post, how many good ones do you lose?';
  if (!asksPeople(design)) return 'The filter wants to ask a person. Is there a line to one?';
  if (get<number>(design, 'review', 'count') * PER_PERSON < DOUBTFUL) return 'Compare the people at your desk with your estimate.';
  if (get(design, 'review', 'first') === 'oldest') return 'Fake shoes were reported at nine, and a threat at ten. What should somebody look at first?';
  if (!hearsObjections(design)) return 'You will make mistakes. What can somebody do whose post was removed by one?';
  if (!limitsEach(design)) return 'How many posts can one account write in an hour, and how many does a person write?';
  if (!has(design, 'monitoring')) return 'How would you notice that harmful posts stay longer than yesterday?';
  return 'Think of somebody who wants to misuse your rules, not break them. What would they do?';
}
