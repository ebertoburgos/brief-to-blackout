import { connected, has, partsOf, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { reachable } from '../../site';
import { cdnKeepsPages, indexIsFed, replicaRegions, serverOf, usesCdn, usesIndex, usesRouter } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const servers = reachable(design);
  if (servers.length === 0) return 'Every request needs a path from the viewers to a server that can answer it.';
  const problem = run?.problems[0]?.kind;
  if (problem === 'carelessRelease') return 'Finding the mistake in the new code takes time. What stops the damage first?';
  if (problem === 'staleSearch') return 'The database still has every film. How can the index catch up with it?';
  if (problem === 'oldTitle') return 'Copies are always a little late. Who minds, and who does not?';
  if (!usesCdn(design)) return 'Videos are large and never change. Do they have to come from Europe each time?';
  if (!usesIndex(design)) return 'Viewers type a few words, and the database reads all 100,000 titles. Which store is made for that?';
  if (!indexIsFed(design)) return 'A film is added at noon. When does your search index hear about it?';
  const abroad = [...new Set(servers.map((id) => serverOf(design, id).region))].filter((region) => region !== 'europe');
  if (abroad.length === 0 && !cdnKeepsPages(design))
    return 'One round trip from Asia takes 150 ms, and a page needs three. Faster servers do not change that. What does?';
  if (abroad.length > 0 && !usesRouter(design)) return 'You have servers abroad. Who tells a viewer which one is closest?';
  if (abroad.some((region) => !replicaRegions(design).includes(region)))
    return 'Your server in another region answers quickly, but where does it get its data?';
  if (servers.some((id) => serverOf(design, id).ownChanges === 'nearest')) return 'A creator saves a new title and reloads the page. Which copy answers?';
  if (has(design, 'cache') && !servers.some((id) => connected(design, id, 'cache'))) return 'Your cache only helps the servers that are connected to it.';
  if (partsOf(design, 'monitoring').length === 0) return 'How would you notice a problem before your viewers do?';
  return 'Everything abroad is a copy. For each one, ask how you would notice that it has stopped being updated.';
}
