import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const careful = { size: 'M', page: 'twenty', photos: 'small', likes: 'once' };

const town = (change: Parts = {}): Design =>
  build(
    kit,
    {
      app: careful,
      storage: {},
      database: { type: 'relational', size: 'M' },
      monitoring: { signals: ['speed', 'serverLoad', 'databaseLoad', 'likesEach'] },
      ...change,
    },
    [['people', 'app'], ['app', 'storage'], ['app', 'database']],
  );
const alert = answer('askEach', 'doubleTap', 'festival', 'popularPost');

export default {
  wins: [
    { name: 'a relational database', design: town(), play: alert },
    { name: 'a document database', design: town({ database: { type: 'document', size: 'M' } }), play: alert },
  ],
  fails: [
    { name: 'the first settings of the server', design: town({ app: { size: 'M' } }) },
    { name: 'photos in the database', design: town({ storage: null }), play: alert },
    { name: 'a key-value database', design: town({ database: { type: 'keyValue', size: 'L' } }), play: alert },
    { name: 'feeds with every post', design: town({ app: { ...careful, page: 'all' } }), play: alert },
  ],
} satisfies Examples;
