import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const network = (change: Parts = {}): Design =>
  build(
    kit,
    {
      cdn: {},
      app: { count: 8, holds: 'numbers' },
      cache: {},
      database: { type: 'relational', size: 'L' },
      storage: {},
      feeds: {},
      queue: { remove: 'finished', order: 'fair' },
      builders: { count: 8, stars: 'pull' },
      monitoring: { signals: ['starDelay', 'friendDelay', 'serverLoad', 'databaseLoad'] },
      ...change,
    },
    [
      ['people', 'app'],
      ['app', 'cache'],
      ['app', 'database'],
      ['app', 'storage'],
      ['app', 'feeds'],
      ['app', 'queue'],
      ['queue', 'builders'],
      ['builders', 'feeds'],
      ['people', 'cdn'],
    ],
  );
const alert = answer('starPost', 'comments', 'concert', 'newName', 'repeatedJobs');

export default {
  wins: [
    { name: 'posts of the star are added when a feed is opened', design: network(), play: alert },
    {
      name: 'many builders who take turns',
      design: network({ cache: null, app: { count: 8, holds: 'copies' }, builders: { count: 24, stars: 'push' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'the design that was made for friends', design: network({ cdn: null, cache: null, app: { count: 8 }, queue: {}, builders: { count: 8 }, database: { type: 'relational', size: 'M' } }) },
    { name: 'more builders, but still the oldest post first', design: network({ cache: null, app: { count: 8 }, queue: {}, builders: { count: 16 } }) },
    { name: 'asking the database for her posts each time', design: network({ cache: null }), play: alert },
    { name: 'photos from your own servers', design: network({ cdn: null }), play: alert },
  ],
} satisfies Examples;
