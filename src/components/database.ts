import type { ComponentType, Kit, Settings } from '../engine/component';
import { settingsOf, type Design } from '../engine/design';
import { sizeField, type Size } from './server';

export type DatabaseType = 'relational' | 'document' | 'keyValue' | 'columnar' | 'wideColumn' | 'timeSeries';

export const databaseSizes = {
  operationsPerSecond: { S: 200, M: 600, L: 1800 },
  searchSpeed: { S: 1, M: 1.5, L: 2 },
} satisfies Record<string, Record<Size, number>>;

export type DatabaseSpace = 10 | 20 | 50;
export const databaseSpaces: DatabaseSpace[] = [10, 20, 50];
export const spacePrice: Record<DatabaseSpace, number> = { 10: 0, 20: 0.2, 50: 0.5 };
export const moreSpace: Record<DatabaseSpace, DatabaseSpace | null> = { 10: 20, 20: 50, 50: null };
export const ADD_SPACE_SECONDS = 2;

interface DatabaseTypeInfo {
  name: string;
  goodAt: string;
  strugglesWith: string;
  price: Record<Size, number>;
  /** Work for one search that does not start from the key. */
  searchCost: number;
  searchMs: number;
  /** Work for reading or changing a single record. */
  readCost: number;
  writeCost: number;
}

export const databaseTypes: Record<DatabaseType, DatabaseTypeInfo> = {
  relational: {
    name: 'Relational',
    goodAt: 'Links between records, searches on any field, exact transactions',
    strugglesWith: 'Very large files, and summing billions of rows',
    price: { S: 1.25, M: 2.5, L: 5 },
    searchCost: 5,
    searchMs: 60,
    readCost: 1,
    writeCost: 1,
  },
  document: {
    name: 'Document',
    goodAt: 'Flexible records read as a whole, searches on indexed fields',
    strugglesWith: 'Questions that combine many records',
    price: { S: 1.1, M: 2.2, L: 4.4 },
    searchCost: 12,
    searchMs: 180,
    readCost: 1,
    writeCost: 1,
  },
  keyValue: {
    name: 'Key-value',
    goodAt: 'Fetching one item by its key, extremely fast',
    strugglesWith: 'Any search that does not start from the key',
    price: { S: 0.9, M: 1.8, L: 3.6 },
    searchCost: 60,
    searchMs: 1600,
    readCost: 1,
    writeCost: 1,
  },
  columnar: {
    name: 'Column storage',
    goodAt: 'Adding up a few columns over billions of rows',
    strugglesWith: 'Changing or fetching one record at a time',
    price: { S: 1.3, M: 2.6, L: 5.2 },
    searchCost: 10,
    searchMs: 250,
    readCost: 4,
    writeCost: 12,
  },
  wideColumn: {
    name: 'Wide-column',
    goodAt: 'Writing without a pause, and reading everything of one user in order',
    strugglesWith: 'Questions you did not plan for',
    price: { S: 1.4, M: 2.8, L: 5.6 },
    searchCost: 60,
    searchMs: 1600,
    readCost: 0.5,
    writeCost: 0.2,
  },
  timeSeries: {
    name: 'Time series',
    goodAt: 'Numbers over time, such as plays per minute',
    strugglesWith: 'A separate series for every user, and changing old values',
    price: { S: 1.3, M: 2.6, L: 5.2 },
    searchCost: 60,
    searchMs: 1600,
    readCost: 0.5,
    writeCost: 0.2,
  },
};

/** Column storage is offered from the third video level, once there is enough data to be tempted by it. */
const FIRST_TYPES: DatabaseType[] = ['relational', 'document', 'keyValue'];

const infoOf = ({ type }: Settings) => databaseTypes[(type ?? 'relational') as DatabaseType];

export interface DatabaseSettings extends Settings {
  type: DatabaseType | null;
  size: Size;
  space: DatabaseSpace;
}

export const database = (extra: Partial<ComponentType> & { chooserTitle: string; types?: DatabaseType[] }): ComponentType => {
  const { chooserTitle, types = FIRST_TYPES, ...rest } = extra;
  return {
    name: 'Database',
    summary: 'Holds records, and finds them again.',
    icon: 'database',
    rank: 40,
    spot: { x: 440, y: 200 },
    startSeconds: 15,
    defaults: { type: null, size: 'S', space: 10 },
    price: (settings) => infoOf(settings).price[settings.size as Size] + spacePrice[settings.space as DatabaseSpace],
    priceNote: `from $${databaseTypes.keyValue.price.S.toFixed(2)}`,
    describe: (settings) => (settings.type ? `${infoOf(settings).name}, ${settings.size}` : 'Choose a type'),
    fields: [
      {
        type: 'compare',
        key: 'type',
        label: 'Type',
        title: chooserTitle,
        changing: 'Moving data',
        seconds: 60,
        choices: types.map((value) => {
          const { name, goodAt, strugglesWith, price } = databaseTypes[value];
          return { value, name, goodAt, strugglesWith, note: `$${price.S.toFixed(2)} per hour, size S` };
        }),
      },
      { ...sizeField((settings, size) => infoOf(settings).price[size], 15), shown: (settings) => settings.type !== null },
      {
        type: 'select',
        key: 'space',
        label: 'Space',
        changing: 'Adding space',
        seconds: ADD_SPACE_SECONDS,
        choices: () =>
          databaseSpaces.map((space) => ({
            value: space,
            name: `${space} GB${spacePrice[space] > 0 ? `, $${spacePrice[space].toFixed(2)} more per hour` : ''}`,
          })),
      },
    ],
    ...rest,
  };
};

/** A database whose space does not matter in a level, so there is no setting for it. */
export function records(extra: Parameters<typeof database>[0]): ComponentType {
  const type = database(extra);
  return { ...type, fields: type.fields.filter((field) => field.key !== 'space') };
}

interface Work {
  /** Fetching or changing one record, per second. */
  reads?: number;
  writes?: number;
  /** Questions that do not start from the key, per second. */
  searches?: number;
}
/** How full a database is with this work, from 0 to 1 and beyond. */
export function databaseLoad(kit: Kit, design: Design, id: string, { reads = 0, writes = 0, searches = 0 }: Work): number {
  const { type, size } = settingsOf<{ type: DatabaseType | null; size: Size }>(kit, design, id);
  const { readCost, writeCost, searchCost } = databaseTypes[type ?? 'relational'];
  return (reads * readCost + writes * writeCost + searches * searchCost) / databaseSizes.operationsPerSecond[size];
}
