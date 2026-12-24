import type { Kit, Way } from './component';
import { nameOf, typeOf, type Design } from './design';

/** Describes one use for a line, for `ways` in a kit. */
export const way = (from: string, to: string, carries: string, rule?: Way['rule']): Way => ({ from, to, carries, rule });

/** Something that a component cannot work without. */
export interface Gap {
  /** The id of the part. */
  on: string;
  /** Short enough for its card. */
  short: string;
  text: string;
}

type End = 'from' | 'to';
const other = { from: 'to', to: 'from' } as const;

/** The ways that end at a kind of component, or start there. */
export const waysOf = (kit: Kit, kind: string, end: End) => (kit.ways ?? []).filter((way) => way[end] === kind);

export const isUsed = (kit: Kit, design: Design, line: { from: string; to: string }) =>
  !kit.ways || kit.ways.some((way) => way.from === design.parts[line.from].kind && way.to === design.parts[line.to].kind);

/** Whether lines can end at a part, or start there. A line that is already drawn always keeps its ends. */
export const hasEnd = (kit: Kit, design: Design, id: string, end: End) => {
  const { rank, fixed, sends } = typeOf(kit, design, id);
  const possible = end === 'to' ? rank !== undefined && !fixed : sends;
  return Boolean(possible) && (!kit.ways || waysOf(kit, design.parts[id].kind, end).length > 0 || design.connections.some((line) => line[end] === id));
};

/** The lines that this level does nothing with. */
export const unusedLines = (kit: Kit, design: Design) => design.connections.filter((line) => !isUsed(kit, design, line));

/** Says what each part still needs before it can do anything. It never says whether the part is a good idea. */
export function gaps(kit: Kit, design: Design): Gap[] {
  const kindOf = (id: string) => design.parts[id].kind;
  const names = (ways: Way[], end: End) => ways.map((way) => kit.components[way[end]].name).join(' or ');
  return Object.keys(design.parts)
    .filter((id) => !typeOf(kit, design, id).fixed)
    .flatMap((id) =>
      (['to', 'from'] as const).flatMap((end) => {
        const ways = waysOf(kit, kindOf(id), end);
        const drawn = (way: Way) => design.connections.some((line) => line[end] === id && kindOf(line[other[end]]) === way[other[end]]);
        const needed = ways.find((way) => (way.rule === 'needed' || (way.rule === 'taken' && end === 'to')) && !drawn(way));
        // Without a rule, any one of the ways will do.
        const oneOf = ways.some(drawn) ? [] : ways.filter((way) => way.rule === undefined);
        const options = needed ? [needed] : oneOf;
        return options.slice(0, 1).map(({ carries }) => {
          const line = `a line ${other[end]} ${names(options, other[end])}`;
          return {
            on: id,
            short: `Needs ${line}`,
            text: `${nameOf(kit, design, id)} needs ${line}${end === 'to' ? `, for ${carries}` : ''}.`,
          };
        });
      }),
    );
}

/** What to say about the wiring as a whole: what stops a run first, then what is missing, then what does nothing. */
export function checkDesign(kit: Kit, design: Design): { blocking: boolean; fine: boolean; text: string } {
  const own = kit.check(design);
  if (own.blocking) return { ...own, fine: false };
  const [gap] = gaps(kit, design);
  if (gap) return { blocking: false, fine: false, text: gap.text };
  const [line] = unusedLines(kit, design);
  if (line)
    return { blocking: false, fine: false, text: `The line from ${nameOf(kit, design, line.from)} to ${nameOf(kit, design, line.to)} does nothing in this level.` };
  return { ...own, fine: own.text === 'Everything is connected' };
}
