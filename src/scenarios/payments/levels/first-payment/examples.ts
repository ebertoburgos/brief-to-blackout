import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const shop = (change: Parts = {}): Design =>
  build(
    kit,
    {
      app: { size: 'S', press: 'once', order: 'save' },
      link: { id: 'order', retry: 'again' },
      database: { type: 'relational', size: 'M' },
      monitoring: { signals: ['speed', 'errors', 'wrong', 'databaseLoad'] },
      ...change,
    },
    [['shoppers', 'app'], ['app', 'link'], ['link', 'cards'], ['app', 'database']],
  );
const alert = answer('pressTwice', 'release', 'noAnswer', 'support', 'restart', 'lostCent');

export default {
  wins: [
    { name: 'a payment number for each order', design: shop(), play: alert },
    { name: 'a document database, and questions before a repeat', design: shop({ link: { id: 'none', retry: 'ask' }, database: { type: 'document', size: 'M' } }), play: alert },
  ],
  fails: [
    { name: 'the first settings of every part', design: shop({ app: {}, link: {} }) },
    { name: 'a key-value database', design: shop({ app: {}, database: { type: 'keyValue', size: 'S' } }), play: alert },
    { name: 'nobody watches', design: shop({ app: {}, link: {}, monitoring: null }) },
  ],
} satisfies Examples;
