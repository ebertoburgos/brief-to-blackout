import {
  app,
  databaseTypes,
  monitoringPrice,
  spacePrice,
  storagePrice,
  type DatabaseSpace,
  type DatabaseType,
  type Placeable,
  type ComponentKind,
  type Signal,
  type Size,
} from '../components/catalog';

export interface Position {
  x: number;
  y: number;
}
export interface AppSettings {
  size: Size;
  videos: 'disk' | 'storage' | 'database';
  accounts: 'disk' | 'database';
}
export interface DatabaseSettings {
  type: DatabaseType | null;
  size: Size;
  space: DatabaseSpace;
}
export interface MonitoringSettings {
  signals: Signal[];
}
export interface Settings {
  app: AppSettings;
  database: DatabaseSettings;
  monitoring: MonitoringSettings;
}
export interface Connection {
  from: ComponentKind;
  to: ComponentKind;
}

/** Level 1 needs at most one component of each kind, so the kind identifies it. */
export interface Design {
  positions: Partial<Record<ComponentKind, Position>>;
  settings: Settings;
  connections: Connection[];
}

const defaultSettings: Settings = {
  app: { size: 'S', videos: 'disk', accounts: 'disk' },
  database: { type: null, size: 'S', space: 10 },
  monitoring: { signals: ['speed', 'errors'] },
};

export const emptyDesign: Design = {
  positions: { viewers: { x: 0, y: 120 } },
  settings: defaultSettings,
  connections: [],
};

export const has = (design: Design, kind: ComponentKind) => design.positions[kind] !== undefined;

export const connected = (design: Design, from: ComponentKind, to: ComponentKind) =>
  design.connections.some((link) => link.from === from && link.to === to);

export function place(design: Design, kind: Placeable, position: Position): Design {
  if (has(design, kind)) return design;
  return { ...design, positions: { ...design.positions, [kind]: position } };
}

export function move(design: Design, kind: ComponentKind, position: Position): Design {
  return { ...design, positions: { ...design.positions, [kind]: position } };
}

export function configure<K extends keyof Settings>(design: Design, kind: K, change: Partial<Settings[K]>): Design {
  return { ...design, settings: { ...design.settings, [kind]: { ...design.settings[kind], ...change } } };
}

/** Requests always leave from the viewers or the app server, whichever way the line was drawn. */
export function orient(from: ComponentKind, to: ComponentKind): Connection | null {
  if (from === to || from === 'monitoring' || to === 'monitoring') return null;
  const rank: Record<ComponentKind, number> = { viewers: 0, app: 1, storage: 2, database: 2, monitoring: 3 };
  return rank[from] <= rank[to] ? { from, to } : { from: to, to: from };
}

/** Connecting a store starts using it, so a line on the canvas always means something. */
export function connect(design: Design, from: ComponentKind, to: ComponentKind): Design {
  const link = orient(from, to);
  if (!link || connected(design, link.from, link.to)) return design;
  const next = { ...design, connections: [...design.connections, link] };
  if (link.from === 'app' && link.to === 'storage') return configure(next, 'app', { videos: 'storage' });
  if (link.from === 'app' && link.to === 'database') return configure(next, 'app', { accounts: 'database' });
  return next;
}

export function disconnect(design: Design, from: ComponentKind, to: ComponentKind): Design {
  const next = {
    ...design,
    connections: design.connections.filter((link) => link.from !== from || link.to !== to),
  };
  if (from !== 'app') return next;
  const { videos, accounts } = design.settings.app;
  return configure(next, 'app', {
    videos: videos === to ? 'disk' : videos,
    accounts: accounts === to ? 'disk' : accounts,
  });
}

export function remove(design: Design, kind: ComponentKind): Design {
  if (kind === 'viewers' || !has(design, kind)) return design;
  let next = design;
  for (const link of design.connections) {
    if (link.from === kind || link.to === kind) next = disconnect(next, link.from, link.to);
  }
  const positions = { ...next.positions };
  delete positions[kind];
  return { ...next, positions, settings: { ...next.settings, [kind]: defaultSettings[kind as keyof Settings] } };
}

/** True when removing the component would delete data the app is using. */
export function holdsData(design: Design, kind: ComponentKind): boolean {
  const { videos, accounts } = design.settings.app;
  if (!connected(design, 'app', kind)) return false;
  return videos === kind || accounts === kind;
}

export function hourlyCost(design: Design): number {
  const { settings } = design;
  let cost = 0;
  if (has(design, 'app')) cost += app.price[settings.app.size];
  if (has(design, 'storage')) cost += storagePrice;
  if (has(design, 'monitoring')) cost += monitoringPrice;
  if (has(design, 'database')) {
    cost += databaseTypes[settings.database.type ?? 'relational'].price[settings.database.size];
    cost += spacePrice[settings.database.space];
  }
  return Math.round(cost * 100) / 100;
}

export interface Check {
  /** The run cannot start until this is fixed. */
  blocking: boolean;
  text: string;
}

/** Checks wiring only. It never comments on whether the design is good. */
export function checkWiring(design: Design): Check {
  if (!has(design, 'app')) return { blocking: true, text: 'Viewers need something to connect to' };
  if (!connected(design, 'viewers', 'app')) return { blocking: true, text: 'Viewers cannot reach your app server' };
  if (has(design, 'database') && !design.settings.database.type)
    return { blocking: true, text: 'Choose a type for your database' };
  for (const kind of ['database', 'storage'] as const) {
    if (has(design, kind) && !connected(design, 'app', kind))
      return { blocking: false, text: `Your ${kind === 'storage' ? 'file storage' : 'database'} is not connected` };
  }
  return { blocking: false, text: 'Everything is connected' };
}
