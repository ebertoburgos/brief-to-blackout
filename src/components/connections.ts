import type { ComponentType } from '../engine/component';
import { choice } from './choice';

export const CONNECTION_PRICE = 0.8;
/** Machines that keep a line open to each phone, as WebSocket servers do. `counts` are the group sizes the player can choose. */
export const connectionServers = (extra: Partial<ComponentType> & { counts: number[] }): ComponentType => {
  const { counts, ...rest } = extra;
  return {
    name: 'Connection servers',
    summary: 'Keep a line open to each phone, so news can be sent the moment there is some. Nobody has to keep asking.',
    icon: 'connections',
    rank: 50,
    spot: { x: 640, y: 40 },
    startSeconds: 8,
    price: ({ count }) => (count as number) * CONNECTION_PRICE,
    priceNote: `$${CONNECTION_PRICE.toFixed(2)} each`,
    describe: ({ count }) => `${count} machines`,
    defaults: { count: counts[0], back: 'atOnce', silent: 'never' },
    fields: [
      {
        type: 'select',
        key: 'count',
        label: 'Machines',
        changing: 'Changing the number',
        seconds: 5,
        choices: () => counts.map((count) => ({ value: count, name: `${count} machines, $${(count * CONNECTION_PRICE).toFixed(2)} per hour` })),
      },
      choice('back', 'When a line breaks, the phone', { atOnce: 'Connects again at once', spread: 'Waits a moment first, each phone a different time' }),
      choice('silent', 'When a phone goes silent', { never: 'Keep its line open', check: 'Ask if it is still there, and close the line if not' }),
    ],
    ...rest,
  };
};
