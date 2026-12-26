import type { ComponentType } from '../engine/component';
import { choice } from './choice';

/** Leads a job with many steps from the first to the last, as a workflow engine does. */
export const coordinator = (extra: Partial<ComponentType> = {}): ComponentType => ({
  name: 'Workflow coordinator',
  summary: 'Leads each job from its first step to its last. It writes down every step, so it can go on after a crash.',
  icon: 'coordinator',
  rank: 22,
  sends: true,
  spot: { x: 420, y: 120 },
  startSeconds: 8,
  price: () => 1.5,
  priceNote: '$1.50',
  describe: ({ stuck }) => (stuck === 'undo' ? 'Undoes what cannot finish' : 'Tries until it works'),
  defaults: { stuck: 'again' },
  fields: [choice('stuck', 'When a step keeps failing', { again: 'Try again until it works', undo: 'Try a few times, then undo the steps before it' })],
  ...extra,
});
