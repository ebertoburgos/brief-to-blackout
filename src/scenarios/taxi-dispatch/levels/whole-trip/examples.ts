import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const app = { count: 3, trip: 'memory', offer: 'limit', taps: 'once' };
const QUEUED: [string, string][] = [['app', 'queue'], ['queue', 'partner'], ['partner', 'bank']];

function trip(change: Parts = {}, payments = QUEUED): Design {
  return build(
    kit,
    {
      app,
      coordinator: { stuck: 'undo' },
      database: { type: 'relational', size: 'L' },
      queue: { remove: 'finished' },
      partner: { id: 'order', retry: 'wait' },
      monitoring: { signals: ['stuck', 'payments', 'serverLoad', 'databaseLoad'] },
      ...change,
    },
    [['riders', 'app'], ['drivers', 'app'], ['app', 'coordinator'], ['app', 'database'], ['coordinator', 'database'], ...payments],
  );
}
const alert = answer('bankDown', 'silentDriver', 'release', 'doubleTap', 'restart', 'halfway');

export default {
  wins: [
    { name: 'a coordinator that leads each trip', design: trip(), play: alert },
    { name: 'servers that save each step', design: trip({ coordinator: null, app: { ...app, trip: 'database' }, database: { type: 'document', size: 'L' } }), play: alert },
  ],
  fails: [
    { name: 'trips in the memory of a server', design: trip({ coordinator: null, app: { ...app, offer: 'wait' }, database: { type: 'relational', size: 'M' } }) },
    { name: 'servers that call the payment company', design: trip({ queue: null, partner: null, app: { ...app, taps: 'each' } }, [['app', 'bank']]), play: answer('release') },
    { name: 'nobody who makes the payments', design: trip({ queue: null, partner: null }, []), play: alert },
    { name: 'the first settings of every part', design: trip({ app: { count: 3 }, coordinator: {}, queue: {}, partner: {} }) },
  ],
} satisfies Examples;
