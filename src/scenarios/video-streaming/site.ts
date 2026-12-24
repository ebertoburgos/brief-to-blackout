import type { DatabaseSettings } from '../../components/database';
import { largerSize } from '../../components/server';
import { databaseTypes } from '../../components/database';
import type { Kit } from '../../engine/component';
import { configure, connected, partsOf, settingsOf, type Design } from '../../engine/design';
import type { Fix } from '../../engine/run';

/** Shared by the levels where the site has several servers and something in front of them. */

const FRONT = ['router', 'gateway', 'balancer'];

/** The servers that viewers can reach. */
export function reachable(design: Design): string[] {
  const seen = new Set(['viewers']);
  for (const id of seen)
    for (const link of design.connections)
      if (link.from === id && FRONT.includes(design.parts[link.to].kind)) seen.add(link.to);
  const servers = partsOf(design, 'app').filter((id) => [...seen].some((from) => connected(design, from, id)));
  // Viewers and a gateway only know one address. A balancer or a router knows them all.
  const shared = servers.filter((id) => ['balancer', 'router'].some((from) => seen.has(from) && connected(design, from, id)));
  return shared.length > 0 ? shared : servers.slice(0, 1);
}

/** Puts a new part in front of whatever viewers reached before. `keep` are the kinds that viewers still reach directly. */
export function putInFront(design: Design, front: string, keep: string[] = []): Design {
  const moves = design.connections.filter(
    (link) => link.from === 'viewers' && link.to !== front && !keep.includes(design.parts[link.to].kind),
  );
  const rest = design.connections.filter((link) => !moves.includes(link));
  const added = moves.filter((link) => !connected(design, front, link.to)).map((link) => ({ from: front, to: link.to }));
  return { ...design, connections: [...rest, ...added] };
}

export function addLinks(design: Design, pairs: [string, string][]): Design {
  const missing = pairs.filter(([from, to]) => !connected(design, from, to)).map(([from, to]) => ({ from, to }));
  return { ...design, connections: [...design.connections, ...missing] };
}

/** Servers behind the same balancer or router are copies, so a new one uses the same things as the others. */
export function copyLinks(design: Design, server: string): Design {
  const used = design.connections.filter((link) => link.from !== server && design.parts[link.from].kind === 'app').map((link) => link.to);
  return addLinks(design, [...new Set(used)].map((id): [string, string] => [server, id]));
}

/** Offers the next size of the database, or shows that it is on its way. */
export function resizeDatabase(kit: Kit, target: Design, pending: { key: string }[]): Fix[] {
  const { size, type } = settingsOf<DatabaseSettings>(kit, target, 'database');
  if (pending.some((item) => item.key === 'database.size')) return [{ name: `Resize the database to ${size}`, cost: '', used: true }];
  const bigger = largerSize[size];
  if (!bigger) return [];
  const { price } = databaseTypes[type ?? 'relational'];
  return [
    {
      name: `Resize the database to ${bigger}`,
      cost: `15 s, $${(price[bigger] - price[size]).toFixed(2)} more per hour`,
      used: false,
      change: (design) => configure(design, 'database', { size: bigger }),
    },
  ];
}
