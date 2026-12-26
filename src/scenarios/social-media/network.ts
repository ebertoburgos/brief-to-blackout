import { database, databaseSizes, databaseTypes, type DatabaseType } from '../../components/database';
import { largerSize, RESIZE_SERVER_SECONDS, serverSizes, type Size } from '../../components/server';
import { workers } from '../../components/workers';
import type { ComponentType, Kit } from '../../engine/component';
import { configure, settingsOf, type Design } from '../../engine/design';
import type { Fix } from '../../engine/run';

/** Shared by the levels of this scenario. */

export const MANY = 'people';

/** A database whose space does not matter in this scenario, so there is no setting for it. */
export function records(extra: Parameters<typeof database>[0]): ComponentType {
  const type = database(extra);
  return { ...type, fields: type.fields.filter((field) => field.key !== 'space') };
}

/** Reads one setting. A part that is missing has its defaults. */
export const reader =
  (kit: Kit) =>
  <T>(design: Design, id: string, key: string) =>
    settingsOf(kit, design, id)[key] as T;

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

/** Offers the next size of a single server, or shows that it is on its way. */
export function resizeServer(target: Design, pending: { key: string }[]): Fix[] {
  const size = target.parts.app?.settings.size as Size | undefined;
  if (!size) return [];
  if (pending.some(({ key }) => key === 'app.size')) return [{ name: `Resize the server to ${size}`, cost: '', used: true }];
  const bigger = largerSize[size];
  if (!bigger) return [];
  return [
    {
      name: `Resize the server to ${bigger}`,
      cost: `${RESIZE_SERVER_SECONDS} s, $${(serverSizes.price[bigger] - serverSizes.price[size]).toFixed(2)} more per hour`,
      used: false,
      change: (design) => configure(design, 'app', { size: bigger }),
    },
  ];
}

/** Entries that one machine writes into feeds each second. */
export const PER_BUILDER = 10_000;

/** Ready-made feeds in memory. Without it, each feed is looked up at the moment somebody opens it. */
export const feedStore = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Feed store',
  summary: 'Keeps a finished feed for each person in memory, so it opens at once. Somebody has to add new posts to it.',
  icon: 'feeds',
  rank: 45,
  spot: { x: 830, y: 40 },
  startSeconds: 8,
  price: () => 2,
  priceNote: '$2.00',
  describe: () => 'Finished feeds',
  defaults: {},
  fields: [],
  ...extra,
});

/** Machines that add each new post to the feeds of all followers. */
export const feedBuilders = (counts: number[], extra: Partial<ComponentType> = {}): ComponentType => {
  const { fields = [], defaults, ...rest } = extra;
  const base = workers({ counts });
  return {
    ...base,
    name: 'Feed builders',
    summary: 'Machines that take a new post, and write it into the feed of every follower.',
    facts: ({ count }) => [{ name: 'Write', value: `${((count as number) * PER_BUILDER).toLocaleString('en')} feeds per second` }],
    spot: { x: 830, y: 220 },
    ...rest,
    defaults: { ...base.defaults, ...defaults },
    fields: [...base.fields, ...fields],
  };
};
