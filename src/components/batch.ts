import type { ComponentType } from '../engine/component';

/** Something with a few named choices that cost nothing. */
const choice = (key: string, label: string, choices: Record<string, string>) => ({
  type: 'select' as const,
  key,
  label,
  changing: 'Changing',
  seconds: 2,
  choices: () => Object.entries(choices).map(([value, name]) => ({ value, name })),
});

export const dataLake = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Data lake',
  summary: 'Cheap space for all events, as files that many machines can read at the same time.',
  icon: 'lake',
  rank: 30,
  sends: true,
  spot: { x: 220, y: 100 },
  startSeconds: 8,
  price: () => 0.6,
  priceNote: '$0.60',
  describe: ({ format, folders }) => `${format === 'columns' ? 'By column' : 'By row'}, ${folders === 'day' ? 'a folder per day' : 'one folder'}`,
  defaults: { format: 'rows', folders: 'one' },
  fields: [
    choice('format', 'Files store the events', { rows: 'Row by row, as they arrive', columns: 'Column by column' }),
    choice('folders', 'Files are kept in', { one: 'One large folder', day: 'A folder for each day' }),
  ],
  ...extra,
});

export const JOB_MACHINE_PRICE = 0.4;
const MEMORY_PRICE = 0.3;
/** Many machines that work on one large pile of data together, as Spark does. */
export const batchJob = (extra: Partial<ComponentType> & { counts: number[]; keys: Record<string, string> }): ComponentType => {
  const { counts, keys, fields = [], defaults, ...rest } = extra;
  const each = (settings: { memory?: unknown }) => JOB_MACHINE_PRICE + (settings.memory === 'large' ? MEMORY_PRICE : 0);
  return {
    name: 'Distributed batch job',
    summary: 'Divides one large pile of data over many machines, which work on it together, as Spark does. It has a beginning and an end.',
    icon: 'workers',
    rank: 35,
    sends: true,
    spot: { x: 420, y: 100 },
    startSeconds: 8,
    price: (settings) => (settings.count as number) * each(settings),
    priceNote: `from $${JOB_MACHINE_PRICE.toFixed(2)} each`,
    describe: ({ count, memory }) => `${count} machines${memory === 'large' ? ', large memory' : ''}`,
    defaults: { count: counts[0], memory: 'small', key: Object.keys(keys)[0], write: 'add', ...defaults },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: (settings) => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * each(settings)).toFixed(2)} per hour` })),
      },
      {
        type: 'select',
        key: 'memory',
        label: 'Memory of each machine',
        changing: 'Changing the memory',
        seconds: 5,
        choices: () => [
          { value: 'small', name: '8 GB' },
          { value: 'large', name: `32 GB, $${MEMORY_PRICE.toFixed(2)} more for each machine` },
        ],
      },
      choice('key', 'Divide the work', keys),
      choice('write', 'Write the results', { add: 'Add them to what is there', replace: 'Replace everything for that day' }),
      ...fields,
    ],
    ...rest,
  };
};

export const scheduler = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Scheduler',
  summary: 'Starts jobs at the right moment and in the right order, every day, without a person.',
  icon: 'clock',
  rank: 32,
  sends: true,
  spot: { x: 420, y: 240 },
  startSeconds: 5,
  price: () => 0.4,
  priceNote: '$0.40',
  describe: ({ start }) => (start === 'complete' ? 'When the data is complete' : 'Every night at 00:30'),
  defaults: { start: 'clock' },
  fields: [choice('start', 'Start the job', { clock: 'Every night at 00:30', complete: 'When all events of the day are in' })],
  ...extra,
});
