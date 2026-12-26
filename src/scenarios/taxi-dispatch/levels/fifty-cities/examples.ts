import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

function cities(change: Parts = {}): Design {
  const parts: Parts = {
    router: {},
    app: { count: 10, places: 'three' },
    index: { count: 6, split: 'area', edges: 'near', copy: 'none' },
    database: { type: 'relational', size: 'L' },
    releases: { rollout: 'few' },
    monitoring: { signals: ['speed', 'errors', 'serverLoad', 'indexLoad'] },
    ...change,
  };
  const front: [string, string][] = parts.router ? [['riders', 'router'], ['drivers', 'router'], ['router', 'app']] : [['riders', 'app'], ['drivers', 'app']];
  return build(kit, parts, [...front, ['app', 'index'], ['app', 'database']]);
}
const alert = answer('airport', 'indexStop', 'release', 'border', 'carnival', 'centre');

export default {
  wins: [
    { name: 'small areas, each with a copy', design: cities({ app: { count: 8, places: 'three' }, index: { count: 6, split: 'area', edges: 'near', copy: 'second' } }), play: alert },
    { name: 'small areas on more machines, without copies', design: cities({ index: { count: 8, split: 'area', edges: 'near', copy: 'none' }, database: { type: 'document', size: 'L' } }), play: alert },
  ],
  fails: [
    { name: 'taxis divided by driver', design: cities({ index: { count: 8, split: 'driver', copy: 'second' } }), play: alert },
    { name: 'taxis divided by city', design: cities({ index: { count: 8, split: 'city', edges: 'near', copy: 'none' } }), play: alert },
    { name: 'one data centre for the whole world', design: cities({ router: null, app: { count: 10, places: 'one' }, releases: null }), play: alert },
    { name: 'too few machines for the positions', design: cities({ index: { count: 4, split: 'area', edges: 'own', copy: 'none' } }) },
  ],
} satisfies Examples;
