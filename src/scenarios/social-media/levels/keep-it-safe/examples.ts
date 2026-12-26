import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];

const network = (change: Parts = {}, front: Links = [['people', 'gateway'], ['gateway', 'app']]): Design =>
  build(
    kit,
    {
      gateway: { perUser: 'limited' },
      app: { count: 4 },
      filter: { when: 'before', doubt: 'ask', down: 'hold' },
      database: { type: 'relational', size: 'M' },
      review: { count: 50, first: 'harm', objections: 'person' },
      monitoring: { signals: ['speed', 'harm', 'wrong', 'reviewLoad'] },
      ...change,
    },
    [...front, ['app', 'database'], ['app', 'filter'], ['app', 'review'], ['filter', 'review']],
  );
const alert = answer('spam', 'newTrick', 'filterStops', 'massReport', 'carelessRule', 'otherLanguage');

export default {
  wins: [
    { name: 'a look before a post is published', design: network(), play: alert },
    {
      name: 'a look right after, and more people',
      design: network(
        { gateway: null, filter: { when: 'after', doubt: 'ask', down: 'publish' }, review: { count: 60, first: 'harm', objections: 'person' }, database: { type: 'document', size: 'M' } },
        [['people', 'app']],
      ),
      play: alert,
    },
  ],
  fails: [
    { name: 'a filter that decides everything', design: network({ filter: { when: 'before', doubt: 'remove', down: 'publish' }, review: null }), play: alert },
    { name: 'only people, who wait for reports', design: network({ filter: null, review: { count: 60, first: 'harm', objections: 'person' } }), play: alert },
    { name: 'far too few people', design: network({ review: { count: 10, first: 'oldest', objections: 'none' } }), play: alert },
    { name: 'the first settings of every part', design: network({ gateway: {}, filter: {}, review: {} }), play: alert },
  ],
} satisfies Examples;
