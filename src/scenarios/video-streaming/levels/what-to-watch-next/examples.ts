import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

type Links = [string, string][];
const LEARN: Links = [['lake', 'training'], ['training', 'models'], ['models', 'model']];
const FACTS: Links = [['lake', 'features'], ['features', 'training'], ['features', 'model']];
const LIVE: Links = [['viewers', 'model'], ['model', 'vectors']];
const LISTS: Links = [['model', 'results'], ['viewers', 'results']];

const monitoring = { signals: ['speed', 'errors', 'clicks', 'modelLoad'] };
const training = { often: 'day', test: 'compare' };
const models = { rollout: 'few' };
const advice = (parts: Record<string, Settings>, links: Links): Design => build(kit, { monitoring, ...parts }, links);
const alert = answer('twoVersions', 'worseModel', 'slowModel', 'oldModel', 'newcomers', 'oldIndex');

export default {
  wins: [
    {
      name: 'a short list from the vector index, ranked live',
      design: advice({ features: {}, training, models, model: { count: 8, late: 'popular' }, vectors: { rebuild: 'model' } }, [...LEARN, ...FACTS, ...LIVE]),
      play: alert,
    },
    {
      name: 'lists made at night, in a key-value database',
      design: advice({ features: {}, training, models, model: { count: 4, when: 'night' }, results: { type: 'keyValue', size: 'L' } }, [...LEARN, ...FACTS, ...LISTS]),
      play: alert,
    },
  ],
  fails: [
    { name: 'a model that looks at all videos', design: advice({ features: {}, training, models, model: { count: 10 } }, [...LEARN, ...FACTS, ['viewers', 'model']]), play: alert },
    { name: 'nobody uses the model', design: advice({ training, models, model: { count: 8 } }, LEARN), play: alert },
    {
      name: 'new models that replace the old one, on too few machines',
      design: advice({ training: {}, model: { count: 4 }, vectors: {} }, [['lake', 'training'], ['training', 'model'], ...LIVE]),
      play: alert,
    },
  ],
} satisfies Examples;
