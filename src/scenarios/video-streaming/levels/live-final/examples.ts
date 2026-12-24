import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

function evening(change: Record<string, Settings | null> = {}): Design {
  const parts: Record<string, Settings | null> = {
    encoder: { lines: 'two' },
    cdn: { regions: 'two' },
    shedder: null,
    app: { count: 6, scale: 'ahead', peak: 24, signIn: 'remember' },
    cache: {},
    database: { type: 'keyValue', size: 'L' },
    releases: { tonight: 'closed' },
    monitoring: { signals: ['playing', 'errors', 'serverLoad', 'traffic'] },
    ...change,
  };
  const used = Object.fromEntries(Object.entries(parts).filter((entry): entry is [string, Settings] => entry[1] !== null));
  const front: [string, string][] = 'shedder' in used ? [['viewers', 'shedder'], ['shedder', 'app']] : [['viewers', 'app']];
  const wires: [string, string][] = [...front, ['app', 'cache'], ['app', 'database'], ['viewers', 'cdn'], ['stadium', 'encoder'], ['encoder', 'cdn']];
  return build(kit, used, wires.filter(([from, to]) => (from === 'viewers' || from === 'stadium' || from in used) && to in used));
}
const alert = answer('crowd', 'feed', 'signIn', 'halfTime', 'goal', 'cdnRegion', 'newFeature');

export default {
  wins: [
    { name: 'enough servers before the match', design: evening(), play: alert },
    {
      name: 'fewer servers, and the extras go first',
      design: evening({
        shedder: { order: 'match' },
        app: { count: 6, scale: 'ahead', peak: 16, signIn: 'remember' },
      }),
      play: alert,
    },
  ],
  fails: [
    { name: 'automatic scaling', design: evening({ app: { count: 6, scale: 'auto', peak: 28, signIn: 'always' } }), play: alert },
    { name: 'servers for a normal evening', design: evening({ app: { count: 10 }, encoder: {} }), play: alert },
    { name: 'one of everything', design: evening({ encoder: {}, cdn: {}, releases: null }), play: alert },
    { name: 'no cache', design: evening({ cache: null }), play: alert },
    { name: 'as many servers as it takes, all the time', design: evening({ encoder: {}, app: { count: 10, scale: 'ahead', peak: 28, signIn: 'always' } }), play: alert },
  ],
} satisfies Examples;
