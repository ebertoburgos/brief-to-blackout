import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** `extras` says what it can refuse first, and `first` is the value of that choice in the settings. */
export const loadShedder = (extra: Partial<ComponentType> & { extras: string; first: string }): ComponentType => {
  const { extras, first, ...rest } = extra;
  return {
    name: 'Load shedder',
    summary: 'Stands in front of your servers. When they are nearly full, it refuses part of the requests, so the rest gets through.',
    icon: 'gateway',
    rank: 10,
    sends: true,
    spot: { x: 200, y: 0 },
    startSeconds: 5,
    price: () => 0.8,
    priceNote: '$0.80',
    describe: ({ order }) => (order === first ? 'Extras go first' : 'Refuses at random'),
    defaults: { order: 'alike' },
    fields: [choice('order', 'What it refuses first', { alike: 'Any request, by chance', [first]: extras })],
    ...rest,
  };
};
