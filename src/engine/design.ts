import type { ComponentType, Connection, Kit, Settings } from './component';

export interface Position {
  x: number;
  y: number;
}
/** One component on the canvas. */
export interface Part {
  kind: string;
  position: Position;
  settings: Settings;
}

/** The player's architecture. The first part of a kind has the kind as its id, the next one is "server-2", and so on. */
export interface Design {
  parts: Record<string, Part>;
  connections: Connection[];
}

export const typeOf = (kit: Kit, design: Design, id: string): ComponentType => kit.components[design.parts[id].kind];

/** The name on the canvas. The second part of a kind is "App server 2". */
export function nameOf(kit: Kit, design: Design, id: string): string {
  const { kind } = design.parts[id];
  const { name } = kit.components[kind];
  return id === kind ? name : `${name} ${id.slice(kind.length + 1)}`;
}

export const has = (design: Design, id: string) => id in design.parts;

export const partsOf = (design: Design, kind: string) => Object.keys(design.parts).filter((id) => design.parts[id].kind === kind);

export const connected = (design: Design, from: string, to: string) =>
  design.connections.some((link) => link.from === from && link.to === to);

/** The settings of a part, or its defaults when it is not in the design. */
export const settingsOf = <S extends Settings>(kit: Kit, design: Design, id: string) =>
  (design.parts[id]?.settings ?? kit.components[id].defaults) as S;

/** The design a level starts with. */
export function startDesign(kit: Kit): Design {
  const fixed = Object.entries(kit.components).filter(([, type]) => type.fixed);
  return {
    parts: Object.fromEntries(fixed.map(([kind, type]) => [kind, { kind, position: type.spot, settings: type.defaults }])),
    connections: [],
  };
}

export const canPlace = (kit: Kit, design: Design, kind: string) => {
  const type = kit.components[kind];
  return type !== undefined && !type.fixed && partsOf(design, kind).length < (type.limit ?? 1);
};

/** The id that the next part of this kind gets. */
export function nextId(design: Design, kind: string): string {
  let id = kind;
  for (let number = 2; id in design.parts; number++) id = `${kind}-${number}`;
  return id;
}

export function place(kit: Kit, design: Design, kind: string, position: Position): Design {
  if (!canPlace(kit, design, kind)) return design;
  const part = { kind, position, settings: kit.components[kind].defaults };
  return { ...design, parts: { ...design.parts, [nextId(design, kind)]: part } };
}

/** Moves down until the place is empty, for a component that is added without pointing at a spot. */
export function freeSpot(design: Design, spot: Position): Position {
  const taken = Object.values(design.parts).some(({ position }) => Math.abs(position.x - spot.x) < 160 && Math.abs(position.y - spot.y) < 80);
  return taken ? freeSpot(design, { x: spot.x, y: spot.y + 100 }) : spot;
}

const change = (design: Design, id: string, part: Partial<Part>): Design =>
  has(design, id) ? { ...design, parts: { ...design.parts, [id]: { ...design.parts[id], ...part } } } : design;

export const move = (design: Design, id: string, position: Position) => change(design, id, { position });

export const configure = (design: Design, id: string, settings: Settings) =>
  change(design, id, { settings: { ...design.parts[id]?.settings, ...settings } });

/** Requests always leave from the component that comes first, whichever way the line was drawn. */
export function orient(kit: Kit, design: Design, from: string, to: string): Connection | null {
  if (!has(design, from) || !has(design, to)) return null;
  const [first, second] = [typeOf(kit, design, from).rank, typeOf(kit, design, to).rank];
  if (first === undefined || second === undefined || first === second) return null;
  const link = first < second ? { from, to } : { from: to, to: from };
  return typeOf(kit, design, link.from).sends ? link : null;
}

export function connect(kit: Kit, design: Design, from: string, to: string): Design {
  const link = orient(kit, design, from, to);
  if (!link || connected(design, link.from, link.to)) return design;
  const next = { ...design, connections: [...design.connections, link] };
  return kit.connected?.(next, link) ?? next;
}

export function disconnect(kit: Kit, design: Design, from: string, to: string): Design {
  if (!connected(design, from, to)) return design;
  const next = { ...design, connections: design.connections.filter((link) => link.from !== from || link.to !== to) };
  return kit.disconnected?.(next, { from, to }) ?? next;
}

export function remove(kit: Kit, design: Design, id: string): Design {
  if (!has(design, id) || typeOf(kit, design, id).fixed) return design;
  let next = design;
  for (const link of design.connections) {
    if (link.from === id || link.to === id) next = disconnect(kit, next, link.from, link.to);
  }
  const parts = { ...next.parts };
  delete parts[id];
  return { ...next, parts };
}

/** False while the player still has to choose something, such as the type of a database. */
export const isComplete = (kit: Kit, design: Design, id: string) =>
  typeOf(kit, design, id).fields.every((field) => field.type !== 'compare' || design.parts[id].settings[field.key] !== null);

export function hourlyCost(kit: Kit, design: Design): number {
  const cost = Object.values(design.parts).reduce((sum, part) => sum + kit.components[part.kind].price(part.settings), 0);
  return Math.round(cost * 100) / 100;
}
