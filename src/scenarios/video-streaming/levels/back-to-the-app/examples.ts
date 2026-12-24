import type { Settings } from '../../../../engine/component';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { build } from '../../site';
import { kit } from './kit';

const PAY: [string, string][] = [['warehouse', 'partner'], ['partner', 'bank']];
const TO_DATABASE: [string, string][] = [['warehouse', 'publisher'], ['publisher', 'results'], ['viewers', 'results']];
const TO_FILES: [string, string][] = [['warehouse', 'publisher'], ['publisher', 'storage'], ['viewers', 'cdn'], ['cdn', 'storage']];

const monitoring = { signals: ['speed', 'published', 'paid', 'doubled'] };
const partner = { pace: 'limit', id: 'order', retry: 'wait' };
const publisher = { pace: 'steady', change: 'switch', test: 'compare' };
const delivery = (parts: Record<string, Settings>, links: [string, string][]): Design => build(kit, { monitoring, ...parts }, links);
const alert = answer('refused', 'noAnswer', 'nonsense', 'corrected', 'halfway', 'partnerDown');

export default {
  wins: [
    {
      name: 'a key-value database, filled in small groups',
      design: delivery({ publisher, results: { type: 'keyValue', size: 'L' }, partner }, [...TO_DATABASE, ...PAY]),
      play: alert,
    },
    {
      name: 'a file for each page, behind a CDN',
      design: delivery({ publisher: { pace: 'all', change: 'switch', test: 'compare' }, storage: {}, cdn: {}, partner: { ...partner, retry: 'again' } }, [...TO_FILES, ...PAY]),
      play: alert,
    },
  ],
  fails: [
    { name: 'pages that ask the report database', design: delivery({ partner }, [['viewers', 'warehouse'], ...PAY]), play: alert },
    { name: 'the first settings of every part', design: delivery({ publisher: {}, results: { type: 'keyValue', size: 'L' }, partner: {} }, [...TO_DATABASE, ...PAY]), play: alert },
    { name: 'a copy in column storage', design: delivery({ publisher, results: { type: 'columnar', size: 'L' }, partner: {} }, [...TO_DATABASE, ...PAY]), play: alert },
    { name: 'nobody pays the creators', design: delivery({ publisher: { change: 'switch' }, results: { type: 'keyValue', size: 'L' } }, TO_DATABASE), play: alert },
  ],
} satisfies Examples;
