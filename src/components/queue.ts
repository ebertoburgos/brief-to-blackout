import type { ComponentType, Settings } from '../engine/component';

export interface QueueSettings extends Settings {
  /** When a job leaves the queue for good. */
  remove: 'taken' | 'finished';
  tries: 'forever' | 'three';
  order: 'arrival' | 'fair';
}

/** `turns` names who takes turns, such as "One job per creator in turn". */
export const queue = (extra: Partial<ComponentType> & { turns: string }): ComponentType => {
  const { turns, ...rest } = extra;
  return {
    name: 'Queue',
    summary: 'Holds jobs until a worker is free, so nobody has to wait for slow work. Each job goes to one worker.',
    icon: 'queue',
    rank: 25,
    sends: true,
    spot: { x: 620, y: 400 },
    startSeconds: 8,
    price: () => 0.4,
    priceNote: '$0.40',
    describe: () => 'Jobs that wait',
    defaults: { remove: 'taken', tries: 'forever', order: 'arrival' },
    fields: [
      {
        type: 'select',
        key: 'remove',
        label: 'Remove a job',
        changing: 'Changing the queue',
        seconds: 2,
        choices: () => [
          { value: 'taken', name: 'When a worker takes it' },
          { value: 'finished', name: 'When a worker has finished it' },
        ],
      },
      {
        type: 'select',
        key: 'tries',
        label: 'When a job fails',
        changing: 'Changing the queue',
        seconds: 2,
        choices: () => [
          { value: 'forever', name: 'Try again until it works' },
          { value: 'three', name: 'Give up after 3 tries' },
        ],
      },
      {
        type: 'select',
        key: 'order',
        label: 'Which job goes first',
        changing: 'Changing the queue',
        seconds: 2,
        choices: () => [
          { value: 'arrival', name: 'The oldest job' },
          { value: 'fair', name: turns },
        ],
      },
    ],
    ...rest,
  };
};

/** Where a queue puts jobs that keep failing. */
export const failedJobs = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Failed-job queue',
  summary: 'Keeps jobs that a queue has given up on, so a person can look at them later.',
  icon: 'failed',
  rank: 45,
  spot: { x: 830, y: 480 },
  startSeconds: 5,
  price: () => 0.2,
  priceNote: '$0.20',
  describe: () => 'Jobs set aside',
  defaults: {},
  fields: [],
  ...extra,
});
