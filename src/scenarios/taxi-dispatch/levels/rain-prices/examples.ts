import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const processor = { count: 10, window: 'two', change: 'step' };

function pricing(change: Parts = {}, store = 'prices'): Design {
  return build(
    kit,
    {
      app: { count: 5, quote: 'seen' },
      database: { type: 'relational', size: 'M' },
      stream: { partitions: 10, key: 'area' },
      processor,
      prices: { old: 'normal' },
      monitoring: { signals: ['delay', 'highest', 'jump', 'processorLoad'] },
      ...change,
    },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'database'], ['app', 'stream'], ['stream', 'processor'], ['processor', store], ['app', 'prices']],
  );
}
const alert = answer('burst', 'disaster', 'stopped', 'release', 'swing', 'trick');

export default {
  wins: [
    { name: 'ten machines that use fewer positions in the rain', design: pricing(), play: alert },
    {
      name: 'enough machines for the rain',
      design: pricing({ database: { type: 'document', size: 'M' }, stream: { partitions: 15, key: 'area' }, processor: { ...processor, count: 15 } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'events divided by city', design: pricing({ stream: { partitions: 10, key: 'city' } }) },
    { name: 'prices in the database', design: pricing({ prices: null, database: { type: 'relational', size: 'L' } }, 'database'), play: alert },
    { name: 'a price from the last 10 seconds, that follows at once', design: pricing({ app: { count: 5 }, processor: { count: 10 } }), play: answer('release', 'stopped') },
    { name: 'the normal price for everybody', design: pricing({ stream: null, processor: null, prices: null }), play: alert },
  ],
} satisfies Examples;
