import type { Kit, Settings } from './component';
import { orient, partsOf, startDesign, type Design } from './design';
import type { Level } from './level';

/** Keeps the settings that this level still has, and uses its defaults for the rest. */
function fitSettings(kit: Kit, design: Design, id: string): Settings {
  const { kind, settings: old } = design.parts[id];
  const { defaults, fields } = kit.components[kind];
  const settings = { ...defaults };
  for (const field of fields) {
    const value = old[field.key];
    if (field.type === 'signals') {
      if (Array.isArray(value)) settings[field.key] = value.filter((signal) => signal in kit.signals).slice(0, field.slots);
      continue;
    }
    const choices =
      field.type === 'compare' ? field.choices : field.type === 'buttons' ? field.choices(settings) : field.choices(settings, design, id);
    if (choices.some((choice) => choice.value === value)) settings[field.key] = value;
  }
  return settings;
}

/** Fits a design from one level to the components of another. What the new level does not offer is left out. */
export function carryOver(kit: Kit, old: Design): Design {
  let design = startDesign(kit);
  for (const [id, part] of Object.entries(old.parts)) {
    const type = Object.hasOwn(kit.components, part.kind) ? kit.components[part.kind] : undefined;
    if (!type || (!type.fixed && partsOf(design, part.kind).length >= (type.limit ?? 1))) continue;
    design = { ...design, parts: { ...design.parts, [id]: structuredClone(part) } };
  }
  const connections = old.connections.filter(({ from, to }) => {
    const link = orient(kit, design, from, to);
    return link?.from === from && link.to === to;
  });
  design = { ...design, connections: structuredClone(connections) };
  const parts = Object.entries(design.parts).map(([id, part]) => [id, { ...part, settings: fitSettings(kit, design, id) }]);
  return { ...design, parts: Object.fromEntries(parts) };
}

/**
 * What is on the canvas when a level opens. A level with a `start` continues from the player's own design.
 * Its `start` is used when there is no such design, or when that design cannot run here.
 */
export function openingDesign({ kit, start }: Pick<Level, 'kit' | 'start'>, own: Design | undefined): Design {
  if (!start) return startDesign(kit);
  const carried = own && carryOver(kit, own);
  return carried && !kit.check(carried).blocking ? carried : start;
}
