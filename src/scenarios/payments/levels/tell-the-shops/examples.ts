import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];
const good = { count: 8, lines: 'each', retry: 'days', sign: 'signed', label: 'number' };

const news = (change: Parts = {}, way: Links = [['payments', 'feed'], ['feed', 'webhook']]): Design =>
  build(kit, { webhook: good, monitoring: { signals: ['delay', 'lost', 'mistakes', 'senderLoad'] }, ...change }, [...way, ['webhook', 'shops']]);
const alert = answer('shopDown', 'release', 'falsePaid', 'refundFirst', 'comeBack', 'neverLeft', 'senderStops');
const QUEUE: Links = [['payments', 'queue'], ['queue', 'webhook']];

export default {
  wins: [
    { name: 'a feed that reads the ledger', design: news({ feed: {} }), play: alert },
    { name: 'messages that are saved with the payment', design: news({ queue: { save: 'together', remove: 'finished' }, webhook: { ...good, count: 12 } }, QUEUE), play: alert },
  ],
  fails: [
    { name: 'a call to the shop during the payment', design: news({}, [['payments', 'webhook']]) },
    { name: 'one line for everybody', design: news({ feed: {}, webhook: { count: 8 } }) },
    { name: 'far too few machines', design: news({ feed: {}, webhook: { ...good, count: 2 } }), play: alert },
    { name: 'the first settings of every part', design: news({ queue: {}, webhook: {} }, QUEUE), play: alert },
  ],
} satisfies Examples;
