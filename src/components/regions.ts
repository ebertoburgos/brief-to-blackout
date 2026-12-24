import type { ComponentType, Field, Settings } from '../engine/component';

export type Region = 'europe' | 'asia' | 'southAmerica';
export const HOME: Region = 'europe';
export const regionNames: Record<Region, string> = { europe: 'Europe', asia: 'Asia', southAmerica: 'South America' };
export const regions = Object.keys(regionNames) as Region[];
/** One round trip between two continents, and one inside a continent. */
export const roundTripMs = { far: 150, near: 20 };

export const regionField = (seconds: number): Field => ({
  type: 'select',
  key: 'region',
  label: 'Region',
  changing: 'Moving',
  seconds,
  choices: () => regions.map((region) => ({ value: region, name: regionNames[region] })),
});

export const globalRouter = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Global router',
  summary: 'Sends each user to the nearest region that has a server. It runs all over the world itself.',
  icon: 'router',
  rank: 2,
  sends: true,
  spot: { x: 200, y: 20 },
  startSeconds: 8,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: () => 'Nearest region first',
  defaults: {},
  fields: [],
  ...extra,
});

export interface CdnSettings extends Settings {
  keeps: 'files' | 'pages';
}
export const cdn = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'CDN',
  summary: 'Keeps copies in hundreds of places, close to users. It fetches what it does not have yet.',
  icon: 'cdn',
  rank: 3,
  sends: true,
  spot: { x: 200, y: 340 },
  startSeconds: 10,
  price: () => 1.5,
  priceNote: '$1.50',
  describe: ({ keeps }) => (keeps === 'pages' ? 'Files and pages' : 'Files only'),
  defaults: { keeps: 'files' },
  fields: [
    {
      type: 'select',
      key: 'keeps',
      label: 'Keep copies of',
      changing: 'Changing the CDN',
      seconds: 2,
      choices: () => [
        { value: 'files', name: 'Files only' },
        { value: 'pages', name: 'Files, and pages for one minute' },
      ],
    },
  ],
  ...extra,
});

export interface ReplicaSettings extends Settings {
  region: Region;
}
export const readReplica = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Read replica',
  summary: 'A copy of the database that only answers reads. Changes arrive a moment later than in the main one.',
  icon: 'replica',
  rank: 45,
  spot: { x: 830, y: 40 },
  startSeconds: 20,
  price: () => 2.5,
  priceNote: '$2.50',
  describe: ({ region }) => `Copy in ${regionNames[region as Region]}`,
  defaults: { region: 'asia' },
  fields: [regionField(20)],
  ...extra,
});
