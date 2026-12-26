import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const network = (change: Parts = {}): Design =>
  build(
    kit,
    {
      app: { count: 4, own: 'add' },
      database: { type: 'relational', size: 'M' },
      storage: {},
      feeds: { keep: 'all' },
      queue: { remove: 'finished' },
      builders: { count: 8, repeats: 'skip' },
      monitoring: { signals: ['speed', 'feedDelay', 'mistakes', 'databaseLoad'] },
      ...change,
    },
    [['people', 'app'], ['app', 'database'], ['app', 'storage'], ['app', 'feeds'], ['app', 'queue'], ['queue', 'builders'], ['builders', 'feeds']],
  );
const alert = answer('builderStops', 'match', 'emptyStore', 'impatientApp', 'twice');

export default {
  wins: [
    { name: 'a finished feed for everybody', design: network(), play: alert },
    {
      name: 'finished feeds for active people, and the others when they come back',
      design: network({ feeds: { keep: 'active' }, builders: { count: 4, repeats: 'skip' }, database: { type: 'document', size: 'L' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'feeds that are looked up each time', design: network({ feeds: null, queue: null, builders: null, database: { type: 'relational', size: 'L' } }), play: alert },
    { name: 'servers that write all feeds themselves', design: network({ queue: null, builders: null, app: { count: 4, own: 'add' } }), play: alert },
    { name: 'too few feed builders', design: network({ builders: { count: 4, repeats: 'skip' } }) },
    { name: 'the first settings of every part', design: network({ app: {}, feeds: {}, queue: {}, builders: {} }), play: alert },
  ],
} satisfies Examples;
