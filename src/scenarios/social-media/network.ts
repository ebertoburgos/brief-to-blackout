import { database, databaseSizes, databaseTypes, type DatabaseType } from '../../components/database';
import { largerSize, RESIZE_SERVER_SECONDS, serverSizes, type Size } from '../../components/server';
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
