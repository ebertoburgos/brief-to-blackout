import type { ComponentType } from '../engine/component';

const PARTITION_PRICE = 0.25;
const WEEK_PRICE = 1;
export const PARTITIONS = [2, 5, 10, 15, 20];

/** `keys` are the ways to divide the events, by the value that each one has in the settings. */
export const eventStream = (extra: Partial<ComponentType> & { keys: Record<string, string> }): ComponentType => {
  const { keys, ...rest } = extra;
  return {
    name: 'Event stream',
    summary: 'Keeps a long list of everything that happened, in order. Many readers can follow it, each at its own speed, and read it again.',
    icon: 'stream',
    rank: 25,
    sends: true,
    spot: { x: 410, y: 280 },
    startSeconds: 10,
    price: ({ partitions, keep }) => (partitions as number) * PARTITION_PRICE + (keep === 'week' ? WEEK_PRICE : 0),
    priceNote: `$${PARTITION_PRICE.toFixed(2)} per partition`,
    describe: ({ partitions, keep }) => `${partitions} partitions, ${keep === 'week' ? '7 days' : '1 hour'}`,
    defaults: { partitions: PARTITIONS[0], key: Object.keys(keys)[0], keep: 'hour' },
    fields: [
      {
        type: 'select',
        key: 'partitions',
        label: 'Divide it into partitions',
        changing: 'Adding partitions',
        seconds: 6,
        choices: () => PARTITIONS.map((count) => ({ value: count, name: `${count}, $${(count * PARTITION_PRICE).toFixed(2)} per hour` })),
      },
      {
        type: 'select',
        key: 'key',
        label: 'Events in one partition share',
        changing: 'Dividing differently',
        seconds: 3,
        choices: () => Object.entries(keys).map(([value, name]) => ({ value, name })),
      },
      {
        type: 'select',
        key: 'keep',
        label: 'Keep events for',
        changing: 'Changing the stream',
        seconds: 2,
        choices: () => [
          { value: 'hour', name: '1 hour' },
          { value: 'week', name: `7 days, $${WEEK_PRICE.toFixed(2)} more per hour` },
        ],
      },
    ],
    ...rest,
  };
};

export const PROCESSOR_PRICE = 0.5;
/** Machines that work on events as they arrive, and share the work by partition. */
export const streamProcessor = (extra: Partial<ComponentType> & { counts: number[] }): ComponentType => {
  const { counts, ...rest } = extra;
  return {
    name: 'Stream processor',
    summary: 'A group of machines that works on events as they arrive. Each partition is read by one machine, so more machines than partitions do not help.',
    icon: 'processor',
    rank: 35,
    sends: true,
    spot: { x: 620, y: 280 },
    startSeconds: 8,
    price: ({ count }) => (count as number) * PROCESSOR_PRICE,
    priceNote: `$${PROCESSOR_PRICE.toFixed(2)} each`,
    describe: ({ count }) => `${count} machines`,
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * PROCESSOR_PRICE).toFixed(2)} per hour` })),
      },
      ...(rest.fields ?? []),
    ],
    ...Object.fromEntries(Object.entries(rest).filter(([key]) => key !== 'fields')),
    defaults: { count: counts[0], ...rest.defaults },
  };
};
