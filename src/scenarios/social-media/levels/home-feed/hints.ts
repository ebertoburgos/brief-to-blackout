import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { builtBy, capacity, get, usesFeeds } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'builderStops') return 'When is a post really done: when a builder takes it, or when it is in all feeds?';
  if (problem === 'match') return 'Half of the followers are asleep. Whose feed is urgent?';
  if (problem === 'emptyStore') return 'Must everybody get a perfect feed in this minute?';
  if (problem === 'impatientApp') return 'How often does something new appear in a feed? How often do the phones ask?';
  if (problem === 'twice') return 'A builder gets a post that is in the feed already. How would it know?';
  if (!usesFeeds(design)) return 'Twenty people read for each one who posts. Which of the two moments should do the work?';
  if (builtBy(design) === 'servers') return 'Somebody posts, and 200 feeds have to change. Must that person wait for it?';
  if (capacity(design) < (get(design, 'feeds', 'keep') === 'all' ? 50_000 : 25_000)) return 'Compare what your builders write each second with your estimate.';
  if (get(design, 'queue', 'remove') === 'taken') return 'A builder takes a post from the queue, and stops. Who else knows about that post?';
  if (get(design, 'app', 'own') === 'wait') return 'You post something and look at your feed. What do you want to see?';
  if (get(design, 'builders', 'repeats') === 'add') return 'What happens to a feed if two builders work on the same post?';
  if (!has(design, 'monitoring')) return 'How would you notice that posts are piling up?';
  return 'Follow one new post from the phone of its author to the feed of a friend. Where could it wait, get lost, or arrive twice?';
}
