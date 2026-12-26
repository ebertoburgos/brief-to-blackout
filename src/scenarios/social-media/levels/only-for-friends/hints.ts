import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { checksEachTime, follows, get, goneFrom, isSigned, limits, usesCache, usesSearch } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'sharedAddress') return 'Whoever knows the address gets in. What would make an address useless for a stranger?';
  if (problem === 'feedStops') return 'The feed remembers how far it got. What did the copies miss since then?';
  if (problem === 'wrongAudience') return 'Every second, more strangers read private posts. What is quicker than repairing it?';
  if (problem === 'bigCleanUp') return 'Must two million posts be erased this minute, or must nobody see them?';
  if (problem === 'scraper') return 'You can close one account. How many can they open? What do all of them do that people do not?';
  if (!usesSearch(design)) return 'Finding posts by a word means reading all of them, unless something is made for it.';
  if (!follows(design, 'search')) return 'The search has its own copy of each post. Who tells it that one is gone?';
  if (goneFrom(design).feeds > limits.blockSeconds) return 'A post is in the feeds of friends already. Then one of them is blocked. What happens to that feed?';
  if (checksEachTime(design) && !usesCache(design)) return 'Compare your estimate with what a database can do. How often does the list of friends change?';
  if (goneFrom(design).photos > limits.goneSeconds) return 'A photo is deleted. How long do the copies around the world stay?';
  if (!isSigned(design)) return 'A long address is hard to guess, but easy to pass on. Who should it work for?';
  if (get(design, 'cdn', 'remove') === 'expire') return 'An address may be useless soon, and the copy is still there. Is that good enough for you?';
  if (!has(design, 'monitoring')) return 'How would you notice that something private is public? Nothing fails when that happens.';
  return 'Write down every place that has a copy of a post. Does each one hear about a deletion, and what if it stops listening?';
}
