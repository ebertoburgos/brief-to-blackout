import * as building from '../../engine/building';
import { connected, partsOf, type Design } from '../../engine/design';
import * as service from '../../engine/service';
import type { Metrics } from '../../engine/signal';

export { addLinks, build, checkWiring, failedIn, setting } from '../../engine/building';
export { addMachines, countField, resizeDatabase, SERVER_REQUESTS, serverGroup } from '../../components/server-group';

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

export const putInFront = (design: Design, front: string, keep?: string[]) => building.putInFront(design, 'viewers', front, keep);

/** Servers behind the same balancer or router are copies, so a new one uses the same things as the others. */
export function copyLinks(design: Design, server: string): Design {
  const used = design.connections.filter((link) => link.from !== server && design.parts[link.from].kind === 'app').map((link) => link.to);
  return building.addLinks(design, [...new Set(used)].map((id): [string, string] => [server, id]));
}

export const speedSignal = <M extends Metrics>(limit: number) => service.speedSignal<M>('viewers', limit);
export const errorSignal = <M extends Metrics>(limit: number) => service.errorSignal<M>('viewers', limit);

type Question = Parameters<typeof service.errorTarget>[2];
export const speedTarget = (limit: number, causes: string[], question?: Question) => service.speedTarget('viewers', limit, causes, question);
export const errorTarget = (causes: string[], question?: Question) => service.errorTarget('viewers', causes, question);
