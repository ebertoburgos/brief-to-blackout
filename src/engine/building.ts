import type { Check, Kit, Settings } from './component';
import { configure, connect, connected, has, isComplete, place, settingsOf, startDesign, type Design } from './design';
import type { Fix, Run } from './run';

/** Helpers for the kits, the ready-made designs and the simulations of any scenario. */

/** Reads one setting. A part that is missing has its defaults. */
export const reader =
  (kit: Kit) =>
  <T>(design: Design, id: string, key: string) =>
    settingsOf(kit, design, id)[key] as T;

/** Puts a new part in front of whatever its `users` reached before. `keep` are the kinds that they still reach directly. */
export function putInFront(design: Design, users: string, front: string, keep: string[] = []): Design {
  const moves = design.connections.filter(
    (link) => link.from === users && link.to !== front && !keep.includes(design.parts[link.to].kind),
  );
  const rest = design.connections.filter((link) => !moves.includes(link));
  const added = moves.filter((link) => !connected(design, front, link.to)).map((link) => ({ from: front, to: link.to }));
  return { ...design, connections: [...rest, ...added] };
}

export function addLinks(design: Design, pairs: [string, string][]): Design {
  const missing = pairs.filter(([from, to]) => !connected(design, from, to)).map(([from, to]) => ({ from, to }));
  return { ...design, connections: [...design.connections, ...missing] };
}

/** Whether everything from the `users` to a part goes through the `guard`. One line that goes around it is enough to make it useless. */
export const allPass = (design: Design, users: string, guard: string, to: string) =>
  connected(design, users, guard) && connected(design, guard, to) && !connected(design, users, to);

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

/** The parts of a design. One that is null is left out, together with its lines. */
export type Parts = Record<string, Settings | null>;

/** Places parts and draws lines. Used for ready-made designs, and for the designs that the tests play. */
export function build(kit: Kit, parts: Parts, links: [string, string][], spots: Record<string, [number, number]> = {}): Design {
  let design = startDesign(kit);
  for (const [id, settings] of Object.entries(parts)) {
    if (!settings) continue;
    const [x, y] = spots[id] ?? [kit.components[id].spot.x, kit.components[id].spot.y];
    design = configure(place(kit, design, id, { x, y }), id, settings);
  }
  return links.reduce((next, [from, to]) => connect(kit, next, from, to), design);
}

/** Tells whether a kind of problem reached the users in this run. */
export const failedIn = (run: Run) => (kind: string) =>
  ['late', 'missed'].includes(run.moments.find((moment) => moment.kind === kind)?.outcome ?? 'handled');
