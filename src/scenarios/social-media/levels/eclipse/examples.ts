import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

function day(change: Parts = {}): Design {
  const parts: Parts = {
    shedder: null,
    cdn: {},
    app: { count: 6, scale: 'ahead', peak: 24, places: 'two' },
    database: { type: 'relational', size: 'L' },
    feeds: {},
    queue: { remove: 'finished' },
    builders: { count: 16 },
    storage: {},
    releases: { tonight: 'closed' },
    monitoring: { signals: ['traffic', 'serverLoad', 'errors', 'postDelay'] },
    ...change,
  };
  const front: [string, string][] = parts.shedder ? [['people', 'shedder'], ['shedder', 'app']] : [['people', 'app']];
  return build(kit, parts, [
    ...front,
    ['app', 'database'],
    ['app', 'storage'],
    ['app', 'feeds'],
    ['app', 'queue'],
    ['queue', 'builders'],
    ['builders', 'feeds'],
    ['people', 'cdn'],
  ]);
}
const alert = answer('shadow', 'photos', 'wrongHour', 'newFeature', 'region', 'nextCountry', 'robots', 'builderStops');

export default {
  wins: [
    { name: 'enough servers before the eclipse', design: day(), play: alert },
    {
      name: 'fewer servers, and the extras go first',
      design: day({ shedder: { order: 'feeds' }, app: { count: 6, scale: 'ahead', peak: 16, places: 'two' }, database: { type: 'document', size: 'L' }, builders: { count: 32 } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'automatic scaling', design: day({ app: { count: 6, scale: 'auto', peak: 28, places: 'one' } }), play: alert },
    { name: 'servers for a normal day', design: day({ app: { count: 10, places: 'two' }, builders: { count: 4 }, releases: null }), play: alert },
    { name: 'one region, and open for new code', design: day({ app: { count: 6, scale: 'ahead', peak: 24 }, releases: null }), play: alert },
    { name: 'photos from your own servers', design: day({ cdn: null }), play: alert },
    { name: 'as many servers as it takes, all the time', design: day({ app: { count: 10, scale: 'ahead', peak: 28 }, builders: { count: 32 } }), play: alert },
  ],
} satisfies Examples;
