import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

type Links = [string, string][];
const EVERYBODY: Links = [['changes', 'search'], ['changes', 'feeds']];

const network = (change: Parts = {}, copies: Links = EVERYBODY): Design =>
  build(
    kit,
    {
      cdn: { address: 'signed', remove: 'clear' },
      app: { count: 8, check: 'posting' },
      cache: null,
      database: { type: 'relational', size: 'L' },
      storage: {},
      changes: {},
      feeds: {},
      search: {},
      monitoring: { signals: ['gone', 'leaks', 'serverLoad', 'databaseLoad'] },
      ...change,
    },
    [
      ['people', 'app'],
      ['app', 'cache'],
      ['app', 'database'],
      ['app', 'storage'],
      ['app', 'feeds'],
      ['app', 'search'],
      ['database', 'changes'],
      ...copies,
      ['people', 'cdn'],
      ['cdn', 'storage'],
    ],
  );
const alert = answer('sharedAddress', 'feedStops', 'wrongAudience', 'bigCleanUp', 'scraper');

export default {
  wins: [
    { name: 'every copy follows the change feed', design: network(), play: alert },
    {
      name: 'a check each time somebody reads',
      design: network({ app: { count: 10, check: 'reading' }, cache: {}, cdn: { address: 'signed', remove: 'expire' } }, [['changes', 'search']]),
      play: alert,
    },
  ],
  fails: [
    { name: 'a design in which copies hear nothing', design: network({ cdn: {}, changes: null }, []), play: alert },
    { name: 'words that are searched in the database', design: network({ search: null }, [['changes', 'feeds']]), play: alert },
    { name: 'a check for each feed, straight from the database', design: network({ app: { count: 10, check: 'reading' } }), play: alert },
    { name: 'photo addresses that work for everybody', design: network({ cdn: {} }), play: answer('feedStops') },
  ],
} satisfies Examples;
