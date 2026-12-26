import type { ComponentType, Field, Kit } from '../engine/component';
import { configure, has, settingsOf, type Design } from '../engine/design';
import type { Fix } from '../engine/run';
import { databaseTypes, type DatabaseSettings } from './database';
import { largerSize, serverSizes } from './server';

/** A group of large servers as one component, with its balancer built in. */
export const SERVER_REQUESTS = serverSizes.requestsPerSecond.L;
export const serverGroup = (counts: number[], extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'App servers',
  summary: 'Large servers that answer every request. A load balancer in front of them shares the work, and skips a server that stops.',
  icon: 'app',
  rank: 20,
  sends: true,
  spot: { x: 410, y: 120 },
  startSeconds: 5,
  price: ({ count }) => (count as number) * serverSizes.price.L,
  priceNote: `$${serverSizes.price.L.toFixed(2)} each`,
  describe: ({ count }) => `${count} servers`,
  facts: ({ count }) => [{ name: 'Handle', value: `${((count as number) * SERVER_REQUESTS).toLocaleString('en')} requests per second` }],
  ...extra,
  defaults: { count: counts[0], ...extra.defaults },
  fields: [countField(counts, 'Servers', serverSizes.price.L), ...(extra.fields ?? [])],
});

export const countField = (counts: number[], label: string, price: number): Field => ({
  type: 'select',
  key: 'count',
  label,
  changing: 'Changing the number',
  seconds: 5,
  choices: () => counts.map((count) => ({ value: count, name: `${count}, $${(count * price).toFixed(2)} per hour` })),
});

/** Offers the next larger number of machines, or shows that they are on their way. */
export function addMachines(target: Design, pending: { key: string }[], id: string, counts: number[], what: string, price: number): Fix[] {
  if (!has(target, id)) return [];
  const count = target.parts[id].settings.count as number;
  if (pending.some((item) => item.key === `${id}.count`)) return [{ name: `Change to ${count} ${what}`, cost: '', used: true }];
  const more = counts.find((option) => option > count);
  if (!more) return [];
  return [
    {
      name: `Go from ${count} to ${more} ${what}`,
      cost: `5 s, $${((more - count) * price).toFixed(2)} more per hour`,
      used: false,
      change: (design) => configure(design, id, { count: more }),
    },
  ];
}

/** Offers the next size of the database, or shows that it is on its way. */
export function resizeDatabase(kit: Kit, target: Design, pending: { key: string }[]): Fix[] {
  const { size, type } = settingsOf<DatabaseSettings>(kit, target, 'database');
  if (pending.some((item) => item.key === 'database.size')) return [{ name: `Resize the database to ${size}`, cost: '', used: true }];
  const bigger = largerSize[size];
  if (!bigger) return [];
  const { price } = databaseTypes[type ?? 'relational'];
  return [
    {
      name: `Resize the database to ${bigger}`,
      cost: `15 s, $${(price[bigger] - price[size]).toFixed(2)} more per hour`,
      used: false,
      change: (design) => configure(design, 'database', { size: bigger }),
    },
  ];
}
