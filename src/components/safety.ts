import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** Keeps what the data was. A copy of a database does not, because it copies mistakes as well. */
export const backups = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Backups',
  summary: 'Stores the whole database every hour, away from the database itself.',
  icon: 'backups',
  rank: 50,
  spot: { x: 830, y: 200 },
  startSeconds: 8,
  price: ({ keep }) => (keep === 'month' ? 1 : 0.6),
  priceNote: 'from $0.60',
  describe: ({ keep }) => (keep === 'month' ? 'Every hour, for 30 days' : 'The last hour only'),
  defaults: { keep: 'last' },
  fields: [
    {
      type: 'select',
      key: 'keep',
      label: 'Keep',
      changing: 'Changing the backups',
      seconds: 2,
      choices: () => [
        { value: 'last', name: 'Only the newest one' },
        { value: 'month', name: 'All of the last 30 days, $0.40 more per hour' },
      ],
    },
  ],
  ...extra,
});

const TEST_PRICE = 1.5;
/** Brings new code to the servers. It has no lines, because it is about people changing the system. */
export const releasePipeline = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Release pipeline',
  summary: 'Brings new code to your servers, and keeps the version before it. Without one, developers copy files by hand.',
  alone: 'All new code goes through it as soon as it is there.',
  icon: 'release',
  spot: { x: 200, y: 380 },
  startSeconds: 5,
  price: ({ checks }) => 1 + (checks === 'tests' ? TEST_PRICE : 0),
  priceNote: 'from $1.00',
  describe: ({ rollout }) => (rollout === 'few' ? 'A few users first' : 'Everyone at once'),
  defaults: { rollout: 'all', checks: 'none' },
  fields: [
    {
      type: 'select',
      key: 'rollout',
      label: 'New code goes to',
      changing: 'Changing the pipeline',
      seconds: 2,
      choices: () => [
        { value: 'all', name: 'Everyone at once' },
        { value: 'few', name: '5% of users first, then the rest' },
      ],
    },
    {
      type: 'select',
      key: 'checks',
      label: 'Before that',
      changing: 'Changing the pipeline',
      seconds: 2,
      choices: () => [
        { value: 'none', name: 'The developer decides' },
        { value: 'review', name: 'Another developer reads it' },
        { value: 'tests', name: `A review, and tests with real amounts of data, $${TEST_PRICE.toFixed(2)} more per hour` },
      ],
    },
  ],
  ...extra,
});

/** A release pipeline for one special evening. `during` is a phrase such as "During the match". */
export const releaseGate = (during: string, extra: Partial<ComponentType> = {}): ComponentType =>
  releasePipeline({
    summary: 'Brings new code to your servers, and keeps the version before it. It can also refuse to do so for an evening.',
    price: () => 1,
    priceNote: '$1.00',
    describe: ({ tonight }) => (tonight === 'closed' ? 'Closed tonight' : 'Open tonight'),
    defaults: { tonight: 'open' },
    fields: [choice('tonight', during, { open: 'Developers can release', closed: 'Nobody can release anything' })],
    ...extra,
  });
