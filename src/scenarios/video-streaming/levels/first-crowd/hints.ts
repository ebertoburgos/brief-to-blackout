import { connected, has, partsOf, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { reachable } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const servers = reachable(design);
  if (servers.length === 0) return 'Every request needs a path from the viewers to a server that can answer it.';
  if (run?.metrics && run.problems.some((problem) => problem.kind === 'cacheRestart'))
    return 'An empty cache helps nobody. What could be ready before the old one restarts?';
  if (!has(design, 'cache')) return 'Most viewers open the same few pages. Does the database have to work out each one again?';
  if (!servers.some((id) => connected(design, id, 'cache'))) return 'Your cache only helps the servers that are connected to it.';
  if (partsOf(design, 'app').length === 1) return 'If your only server stops, what do 20,000 viewers see?';
  if (servers.length === 1) return 'Viewers only know one address. Which component can share their requests between servers?';
  if (servers.some((id) => design.parts[id].settings.size === 'S'))
    return 'The balancer gives a small server a small share. Without your largest server, can the others carry the rest?';
  if (design.parts.database?.settings.type === 'keyValue') return 'Support rarely knows the exact key of the account they are looking for.';
  const watched = Object.values(design.parts).flatMap(({ settings }) => (Array.isArray(settings.signals) ? settings.signals : []));
  if (watched.length === 0) return 'How would you notice a problem before your viewers do?';
  if (!watched.includes('cacheMemory')) return 'Your cache keeps everything in memory. Would you notice when that runs out?';
  if (!watched.includes('databaseLoad')) return 'When more viewers come, which component behind your servers gets busy first?';
  return 'Take away one server in your head. Can the others carry all requests?';
}
