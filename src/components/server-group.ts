import type { ComponentType, Field, Kit, Settings } from '../engine/component';
import { configure, has, settingsOf, type Design } from '../engine/design';
import { TICKS_PER_SECOND, type Fix } from '../engine/run';
import { databaseTypes, type DatabaseSettings } from './database';
import { choice } from './choice';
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

/** Servers that only run while it is busy cost less, because you pay for them by the minute. */
const EXTRA_PRICE = { none: 0, auto: 0.8, ahead: 1.2 };
type Scale = keyof typeof EXTRA_PRICE;
/** A server that is asked for now starts to help after this long. */
export const START_SECONDS = 45;

/** Servers that can become more when it gets busy. `moment` is what everybody knows will come, such as "the match". */
export const scalingGroup = (counts: number[], peaks: number[], moment: string, extra: Partial<ComponentType> = {}): ComponentType => {
  const { defaults, fields = [], ...rest } = extra;
  const base = serverGroup(counts);
  return {
    ...base,
    startSeconds: 20,
    price: (settings) => base.price(settings) + Math.max(0, (settings.peak as number) - (settings.count as number)) * EXTRA_PRICE[settings.scale as Scale],
    describe: ({ count, peak, scale }) => (scale === 'none' ? `${count} servers` : `${count} to ${peak} servers`),
    facts: () => [
      { name: 'One server', value: `${SERVER_REQUESTS.toLocaleString('en')} requests per second` },
      { name: 'A new server', value: `Needs about ${START_SECONDS} seconds to start` },
    ],
    ...rest,
    defaults: { ...base.defaults, scale: 'none', peak: peaks[0], ...defaults },
    fields: [
      { ...base.fields[0], seconds: START_SECONDS } as Field,
      choice('scale', 'When it gets busy', { none: 'Nothing changes', auto: 'Add servers when the load is above 70%', ahead: `Add servers an hour before ${moment}` }, 10),
      {
        type: 'select',
        key: 'peak',
        label: 'Up to',
        changing: 'Starting servers',
        seconds: 15,
        shown: ({ scale }) => scale !== 'none',
        choices: ({ count, scale }) =>
          peaks.map((value) => ({
            value,
            name: `${value} servers, $${((value - (count as number)) * EXTRA_PRICE[scale as Scale]).toFixed(2)} more per hour`,
          })),
      },
      ...fields,
    ],
  };
};

/** Offers to start servers of a scaling group now. `moment` is what they are for. */
export function startServers(target: Design, pending: { key: string }[], peaks: number[], moment: string): Fix[] {
  if (!has(target, 'app')) return [];
  const { scale, peak } = target.parts.app.settings;
  if (pending.some(({ key }) => key === 'app.peak' || key === 'app.scale')) return [{ name: `More servers for ${moment}`, cost: '', used: true }];
  const next = scale === 'ahead' ? peaks.find((value) => value > (peak as number)) : (peak as number);
  if (!next) return [];
  return [
    {
      name: `Start servers now, up to ${next}`,
      cost: `15 s, $${EXTRA_PRICE.ahead.toFixed(2)} per hour for each`,
      used: false,
      change: (design) => configure(design, 'app', { scale: 'ahead', peak: next }),
    },
  ];
}

/** The servers of a scaling group during a run. Automatic scaling notices a crowd late, and then adds one server a second. */
export class Scaling {
  private added = 0;
  private busySince: number | null = null;

  step({ scale, peak, count }: Settings, load: number, time: number) {
    if (scale !== 'auto') return;
    if (load > 0.7) this.busySince ??= time;
    if (this.busySince === null || time <= this.busySince + START_SECONDS) return;
    this.added = Math.min(Math.max(0, (peak as number) - (count as number)), this.added + 1 / TICKS_PER_SECOND);
  }
  /** It has become quiet, so the extra servers are gone. */
  shrink() {
    this.added = 0;
    this.busySince = null;
  }
  servers(settings: Settings): number {
    return settings.scale === 'auto' ? (settings.count as number) + this.added : readyServers(settings);
  }
}
/** The servers that are there without waiting for automatic scaling. */
export const readyServers = ({ scale, count, peak }: Settings): number => (scale === 'ahead' ? Math.max(count as number, peak as number) : (count as number));
