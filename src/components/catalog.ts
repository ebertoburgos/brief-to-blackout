export type ComponentKind = 'viewers' | 'app' | 'storage' | 'database' | 'monitoring';
export type Placeable = Exclude<ComponentKind, 'viewers'>;
export type Size = 'S' | 'M' | 'L';
export type DatabaseType = 'relational' | 'document' | 'keyValue';

/** How long, in seconds, each change takes once traffic is running. */
export const delays = {
  setting: 2,
  connection: 2,
  addServer: 5,
  resizeServer: 5,
  addStorage: 5,
  addMonitoring: 5,
  moveData: 10,
  addDatabase: 15,
  resizeDatabase: 15,
  changeDatabaseType: 60,
} as const;

export const app = {
  price: { S: 0.6, M: 1.2, L: 2.4 },
  requestsPerSecond: { S: 400, M: 1000, L: 2500 },
  networkMbps: { S: 200, M: 400, L: 800 },
  diskGb: { S: 10, M: 20, L: 50 },
} satisfies Record<string, Record<Size, number>>;

export const storagePrice = 0.5;
export const monitoringPrice = 0.8;

export const databaseSizes = {
  operationsPerSecond: { S: 200, M: 600, L: 1800 },
  searchSpeed: { S: 1, M: 1.5, L: 2 },
} satisfies Record<string, Record<Size, number>>;

export const databaseSpaces = [10, 20, 50] as const;
export type DatabaseSpace = (typeof databaseSpaces)[number];
export const spacePrice: Record<DatabaseSpace, number> = { 10: 0, 20: 0.2, 50: 0.5 };

export interface DatabaseTypeInfo {
  name: string;
  goodAt: string;
  strugglesWith: string;
  price: Record<Size, number>;
  /** Work for one search that does not start from the key. */
  searchCost: number;
  searchMs: number;
}

export const databaseTypes: Record<DatabaseType, DatabaseTypeInfo> = {
  relational: {
    name: 'Relational',
    goodAt: 'Links between records, searches on any field, exact transactions',
    strugglesWith: 'Very large files, and summing billions of rows',
    price: { S: 1.25, M: 2.5, L: 5 },
    searchCost: 5,
    searchMs: 60,
  },
  document: {
    name: 'Document',
    goodAt: 'Flexible records read as a whole, searches on indexed fields',
    strugglesWith: 'Questions that combine many records',
    price: { S: 1.1, M: 2.2, L: 4.4 },
    searchCost: 12,
    searchMs: 180,
  },
  keyValue: {
    name: 'Key-value',
    goodAt: 'Fetching one item by its key, extremely fast',
    strugglesWith: 'Any search that does not start from the key',
    price: { S: 0.9, M: 1.8, L: 3.6 },
    searchCost: 60,
    searchMs: 1600,
  },
};

export const signals = {
  speed: { name: 'Page speed', short: 'Pages', on: 'viewers' },
  errors: { name: 'Errors', short: 'Errors', on: 'viewers' },
  traffic: { name: 'Requests', short: 'Requests', on: 'viewers' },
  search: { name: 'Search speed', short: 'Searches', on: 'database' },
  serverLoad: { name: 'Server load', short: 'Load', on: 'app' },
  memory: { name: 'Server memory', short: 'Memory', on: 'app' },
  network: { name: 'Server network', short: 'Network', on: 'app' },
  databaseLoad: { name: 'Database load', short: 'Load', on: 'database' },
  space: { name: 'Database space', short: 'Space', on: 'database' },
} satisfies Record<string, { name: string; short: string; on: ComponentKind }>;
export type Signal = keyof typeof signals;
export const signalSlots = 4;

export const componentInfo: Record<ComponentKind, { name: string; group: string; summary: string }> = {
  viewers: { name: 'Viewers', group: '', summary: 'The people using your app. All requests start here.' },
  app: { name: 'App server', group: 'Computing', summary: 'Runs your code and answers every request.' },
  storage: { name: 'File storage', group: 'Storage', summary: 'Holds large files and sends them straight to viewers.' },
  database: { name: 'Database', group: 'Storage', summary: 'Holds records, such as accounts and watch history.' },
  monitoring: { name: 'Monitoring', group: 'Watching', summary: 'Shows you what happens inside the system during a run.' },
};
