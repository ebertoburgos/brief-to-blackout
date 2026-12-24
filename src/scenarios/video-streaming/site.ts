import { databaseTypes, type DatabaseSettings } from '../../components/database';
import { largerSize, serverSizes } from '../../components/server';
import type { Check, ComponentType, Field, Kit, Settings } from '../../engine/component';
import { configure, connect, connected, has, isComplete, partsOf, place, settingsOf, startDesign, type Design } from '../../engine/design';
import type { Fix, Run } from '../../engine/run';
import type { Target } from '../../engine/level';
import { milliseconds, percent, TIMEOUT_MS, type Metrics, type Signal } from '../../engine/signal';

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

export interface Need {
  /** Two parts that need a line between them. With one, the part only has to exist. */
  link: [string, string?];
  text: string;
}
/**
 * Checks the wiring of a level where every kind appears once: first what a run cannot do without, then loose ends.
 * The parts in the `background` do their work out of sight, so they may stand alone.
 */
export function checkWiring(kit: Kit, design: Design, needs: Need[], background: string[] = []): Check {
  for (const { link, text } of needs) {
    const [from, to] = link;
    if (!has(design, from) || (to && !connected(design, from, to))) return { blocking: true, text };
  }
  const name = (id: string) => kit.components[design.parts[id].kind].name;
  const incomplete = Object.keys(design.parts).find((id) => !isComplete(kit, design, id));
  if (incomplete) return { blocking: true, text: `Choose a type for your ${name(incomplete)}` };
  const loose = Object.keys(design.parts).find((id) => {
    const { rank, fixed } = kit.components[design.parts[id].kind];
    return rank !== undefined && !fixed && !background.includes(id) && !design.connections.some((link) => link.to === id);
  });
  return loose ? { blocking: false, text: `Nothing is connected to your ${name(loose)}` } : { blocking: false, text: 'Everything is connected' };
}

/** From level 5 on, a group of large servers is one component, with its balancer built in. */
export const SERVER_REQUESTS = serverSizes.requestsPerSecond.L;
export const serverGroup = (counts: number[], extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'App servers',
  summary: 'Large servers that answer every request. A load balancer in front of them shares the work, and skips a server that stops.',
  icon: 'app',
  rank: 20,
  sends: true,
  spot: { x: 410, y: 120 },
  startSeconds: 5,
  price: ({ count }) => (count as number) * serverSizes.price.L,
  priceNote: `$${serverSizes.price.L.toFixed(2)} each`,
  describe: ({ count }) => `${count} servers`,
  facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * SERVER_REQUESTS).toLocaleString('en')} requests per second` }],
  ...extra,
  defaults: { count: counts[0], ...extra.defaults },
  fields: [countField(counts, 'Servers', serverSizes.price.L), ...(extra.fields ?? [])],
});

export const countField = (counts: number[], label: string, price: number): Field => ({
  type: 'select',
  key: 'count',
  label,
  changing: 'Changing the number',
  seconds: 5,
  choices: () => counts.map((count) => ({ value: count, name: `${count}, $${(count * price).toFixed(2)} per hour` })),
});

/** A setting with a few named choices. */
export const choose = (key: string, label: string, choices: Record<string, string>, seconds = 2): Field => ({
  type: 'select',
  key,
  label,
  changing: 'Changing',
  seconds,
  choices: () => Object.entries(choices).map(([value, name]) => ({ value, name })),
});

/** Offers the next larger number of machines, or shows that they are on their way. */
export function addMachines(target: Design, pending: { key: string }[], id: string, counts: number[], what: string, price: number): Fix[] {
  if (!has(target, id)) return [];
  const count = target.parts[id].settings.count as number;
  if (pending.some((item) => item.key === `${id}.count`)) return [{ name: `Change to ${count} ${what}`, cost: '', used: true }];
  const more = counts.find((option) => option > count);
  if (!more) return [];
  return [
    {
      name: `Go from ${count} to ${more} ${what}`,
      cost: `5 s, $${((more - count) * price).toFixed(2)} more per hour`,
      used: false,
      change: (design) => configure(design, id, { count: more }),
    },
  ];
}
/** Offers a change of one setting that takes a moment and costs nothing. */
export const setting = (target: Design, id: string, change: Settings, name: string, note = 'free'): Fix[] =>
  has(target, id)
    ? [
        {
          name,
          cost: `2 s, ${note}`,
          used: Object.entries(change).every(([key, value]) => target.parts[id].settings[key] === value),
          change: (design) => configure(design, id, change),
        },
      ]
    : [];

/** Places parts and draws lines. Used for ready-made designs, and for the designs that the tests play. */
export function build(kit: Kit, parts: Record<string, Settings>, links: [string, string][], spots: Record<string, [number, number]> = {}): Design {
  let design = startDesign(kit);
  for (const [id, settings] of Object.entries(parts)) {
    const [x, y] = spots[id] ?? [kit.components[id].spot.x, kit.components[id].spot.y];
    design = configure(place(kit, design, id, { x, y }), id, settings);
  }
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}

export const speedSignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Page speed',
  short: 'Pages',
  on: 'viewers',
  value: (m) => m.speedMs,
  text: (m) => milliseconds(m.speedMs),
  limit: () => limit,
});
export const errorSignal = <M extends Metrics>(limit: number): Signal<M> => ({
  name: 'Errors',
  short: 'Errors',
  on: 'viewers',
  value: (m) => m.errorRate,
  text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
  limit: () => limit,
});

type Watch = NonNullable<Target['watch']>;
export const speedTarget = (limit: number, causes: string[], question?: Watch['question']): Target => ({
  id: 'speed',
  name: 'Page speed',
  value: `95% within ${limit} ms`,
  requirement: `Pages within ${limit} ms`,
  known: true,
  watch: {
    signal: 'speed',
    title: 'Pages are slow for viewers',
    detail: ({ speedMs }) => `${speedMs >= TIMEOUT_MS ? 'Pages time out' : `Pages take ${milliseconds(speedMs)}`}. The target is ${limit} ms.`,
    causes,
    question,
  },
});
export const errorTarget = (causes: string[], question?: Watch['question']): Target => ({
  id: 'errors',
  name: 'Errors',
  value: 'Under 1%',
  requirement: 'Errors under 1%',
  known: true,
  watch: {
    signal: 'errors',
    title: 'Viewers are getting errors',
    detail: ({ errorRate }) => `${percent(errorRate)} of requests fail. The target is under 1%.`,
    causes,
    question,
  },
});

export const failedIn = (run: Run) => (kind: string) =>
  ['late', 'missed'].includes(run.moments.find((moment) => moment.kind === kind)?.outcome ?? 'handled');
