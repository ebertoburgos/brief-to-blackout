import type { Connection, Kit, Settings } from './component';
import { connected, orient, partsOf, startDesign, type Design } from './design';
import type { Level } from './level';

/** Keeps the signals when this level has them all. Otherwise the ones it recommends come first, so nobody starts with less than a new player. */
function fitSignals(kit: Kit, old: string[], recommended: string[], slots: number): string[] {
  const kept = old.filter((signal) => signal in kit.signals);
  return (kept.length < old.length ? [...new Set([...recommended, ...kept])] : kept).slice(0, slots);
}

/** Keeps the settings that this level still has. The rest comes from its ready-made design, or else from its defaults. */
function fitSettings(kit: Kit, design: Design, id: string, start?: Design): Settings {
  const { kind, settings: old } = design.parts[id];
  const { defaults, fields } = kit.components[kind];
  const settings = { ...defaults, ...start?.parts[kind]?.settings };
  for (const field of fields) {
    const value = old[field.key];
    if (field.type === 'signals') {
      if (Array.isArray(value)) settings[field.key] = fitSignals(kit, value, defaults[field.key] as string[], field.slots);
      continue;
    }
    const choices =
      field.type === 'compare' ? field.choices : field.type === 'buttons' ? field.choices(settings) : field.choices(settings, design, id);
    if (choices.some((choice) => choice.value === value)) settings[field.key] = value;
  }
  return settings;
}

/** Lines that go around the parts that are gone, so that what was behind a gateway can still be reached without it. */
function bridges(old: Design, isKept: (id: string) => boolean): Connection[] {
  const beyond = (id: string, seen: string[] = []): string[] =>
    old.connections
      .filter((link) => link.from === id && !seen.includes(link.to))
      .flatMap(({ to }) => (isKept(to) ? [to] : beyond(to, [...seen, to])));
  return old.connections.filter(({ from, to }) => isKept(from) && !isKept(to)).flatMap(({ from, to }) => beyond(to, [to]).map((end) => ({ from, to: end })));
}

/** Fits a design from one level to the components of another. What the new level does not offer is left out. */
export function carryOver(kit: Kit, old: Design, start?: Design): Design {
  let design = startDesign(kit);
  for (const [id, part] of Object.entries(old.parts)) {
    const type = Object.hasOwn(kit.components, part.kind) ? kit.components[part.kind] : undefined;
    if (!type || (!type.fixed && partsOf(design, part.kind).length >= (type.limit ?? 1))) continue;
    design = { ...design, parts: { ...design.parts, [id]: structuredClone(part) } };
  }
  const fits = ({ from, to }: Connection) => {
    const link = orient(kit, design, from, to);
    return link?.from === from && link.to === to;
  };
  design = { ...design, connections: structuredClone(old.connections.filter(fits)) };
  const isNeeded = ({ from, to }: Connection) =>
    kit.ways?.some((way) => way.from === design.parts[from].kind && way.to === design.parts[to].kind && way.rule !== 'optional');
  for (const line of bridges(old, (id) => id in design.parts)) {
    if (fits(line) && isNeeded(line) && !connected(design, line.from, line.to)) design = { ...design, connections: [...design.connections, line] };
  }
  const parts = Object.entries(design.parts).map(([id, part]) => [id, { ...part, settings: fitSettings(kit, design, id, start) }]);
  return { ...design, parts: Object.fromEntries(parts) };
}

/**
 * What is on the canvas when a level opens. A level with a `start` continues from the player's own design.
 * Its `start` is used when there is no such design, or when that design cannot run here.
 */
export function openingDesign({ kit, start }: Pick<Level, 'kit' | 'start'>, own: Design | undefined): Design {
  if (!start) return startDesign(kit);
  const carried = own && carryOver(kit, own, start);
  return carried && !kit.check(carried).blocking ? carried : start;
}
