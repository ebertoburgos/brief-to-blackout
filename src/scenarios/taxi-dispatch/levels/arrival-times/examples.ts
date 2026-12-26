import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const LINKS: [string, string][] = [
  ['riders', 'app'],
  ['app', 'roads'],
  ['app', 'model'],
  ['trips', 'features'],
  ['trips', 'training'],
  ['features', 'training'],
  ['features', 'model'],
  ['training', 'models'],
  ['models', 'model'],
];

function promise(change: Parts = {}, links = LINKS): Design {
  return build(
    kit,
    {
      app: { count: 2, nearby: 'few', match: 'group' },
      roads: { count: 8, traffic: 'live' },
      features: {},
      training: { often: 'day', test: 'compare' },
      models: { rollout: 'few' },
      model: { count: 4, late: 'roads' },
      monitoring: { signals: ['speed', 'off', 'wait', 'roadsLoad'] },
      ...change,
    },
    links,
  );
}
const alert = answer('bridge', 'newModel', 'snow', 'release', 'slowModel', 'towers');

export default {
  wins: [
    { name: 'a model that can be left out when it is slow', design: promise(), play: alert },
    {
      name: 'fewer machines for routes, and more for the model',
      design: promise({ roads: { count: 6, traffic: 'live' }, training: { often: 'season', test: 'compare' }, model: { count: 6, late: 'wait' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'straight lines', design: promise({ roads: null, features: null, training: null, models: null, model: null }), play: alert },
    { name: 'the way for all 200 taxis', design: promise({ app: { count: 2, nearby: 'all', match: 'group' }, roads: { count: 12, traffic: 'live' } }) },
    { name: 'speed limits, and no model', design: promise({ app: { count: 2, nearby: 'few' }, roads: { count: 8 }, features: null, training: null, models: null, model: null }), play: answer('bridge', 'snow') },
    {
      name: 'a model without a registry or shared facts',
      design: promise({ app: { count: 2, nearby: 'few' }, features: null, training: {}, models: null, model: { count: 4 } }, [...LINKS, ['training', 'model']]),
    },
  ],
} satisfies Examples;
