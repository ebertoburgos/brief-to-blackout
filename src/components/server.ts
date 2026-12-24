import type { ComponentType, Field, Settings } from '../engine/component';

export type Size = 'S' | 'M' | 'L';
export const sizes = ['S', 'M', 'L'] as const;
export const largerSize: Record<Size, Size | null> = { S: 'M', M: 'L', L: null };

export const serverSizes = {
  price: { S: 0.6, M: 1.2, L: 2.4 },
  requestsPerSecond: { S: 400, M: 1000, L: 2500 },
  networkMbps: { S: 200, M: 400, L: 800 },
  diskGb: { S: 10, M: 20, L: 50 },
} satisfies Record<string, Record<Size, number>>;

export const RESIZE_SERVER_SECONDS = 5;

/** One button for each size, with its price. */
export const sizeField = (price: (settings: Settings, size: Size) => number, seconds: number): Field => ({
  type: 'buttons',
  key: 'size',
  label: 'Size',
  changing: 'Resizing',
  seconds,
  choices: (settings) => sizes.map((size) => ({ value: size, name: size, note: `$${price(settings, size).toFixed(2)}` })),
});

/** A machine that runs code. Add `fields` for what this scenario's server has to decide. */
export const server = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'App server',
  summary: 'Runs your code and answers every request.',
  icon: 'app',
  rank: 20,
  sends: true,
  spot: { x: 220, y: 120 },
  startSeconds: 5,
  price: ({ size }) => serverSizes.price[size as Size],
  priceNote: `$${serverSizes.price.S.toFixed(2)}`,
  describe: ({ size }) => `Size ${size}`,
  facts: ({ size }, estimate) => [
    { name: 'Handles', value: `${serverSizes.requestsPerSecond[size as Size].toLocaleString('en')} requests per second` },
    ...(estimate === null ? [] : [{ name: 'You expect', value: `${estimate.toLocaleString('en')} per second` }]),
    { name: 'Network', value: `${serverSizes.networkMbps[size as Size]} Mbps` },
    { name: 'Disk', value: `${serverSizes.diskGb[size as Size]} GB` },
  ],
  ...extra,
  defaults: { size: 'S', ...extra.defaults },
  fields: [sizeField((_, size) => serverSizes.price[size], RESIZE_SERVER_SECONDS), ...(extra.fields ?? [])],
});
