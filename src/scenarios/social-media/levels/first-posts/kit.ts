import { choice } from '../../../../components/choice';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { server } from '../../../../components/server';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, type Design } from '../../../../engine/design';
import { errorSignal, speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { MANY, reader, records } from '../../network';

export interface PostMetrics extends Metrics {
  /** What a phone loads to show a feed. */
  feedMb: number;
  /** How often one person is counted under one post. */
  likesEach: number;
  serverLoad: number;
  databaseLoad: number;
}

export const FEEDS = 100;
export const POSTS_SHOWN = { all: 200, twenty: 20 };
export const PHOTO_MB = { original: 4, small: 0.1 };
export const limits = { speedMs: 500, errorRate: 0.01, feedMb: 2 };

const signals: Record<string, Signal<PostMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  errors: errorSignal(MANY, limits.errorRate),
  feedMb: {
    name: 'Data for one feed',
    short: 'Feed',
    on: MANY,
    value: (m) => m.feedMb,
    text: (m) => `${m.feedMb < 10 ? m.feedMb.toFixed(1) : Math.round(m.feedMb)} MB`,
    limit: () => limits.feedMb,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  likesEach: {
    name: 'Likes from one person on one post',
    short: 'Likes',
    on: 'database',
    value: (m) => m.likesEach,
    text: (m) => (m.likesEach > 1 ? `up to ${m.likesEach}` : '1'),
    limit: () => 1.5,
  },
};

export const kit: Kit = {
  components: {
    people: users('People', 'Everybody in town who has the app. They read much more than they post.', '2,000 online'),
    app: server({
      defaults: { page: 'all', photos: 'original', likes: 'add' },
      fields: [
        choice('page', 'A feed has', { all: 'Every post there is', twenty: 'The newest 20 posts, and more when somebody scrolls' }),
        choice('photos', 'Photos in a feed are', { original: 'As the phone took them, 4 MB each', small: 'A small copy, 0.1 MB each' }),
        choice('likes', 'When somebody likes a post', { add: 'Add 1 to its number', once: 'Save who liked it, and count each person once' }),
      ],
      staysClosed: true,
      locked: { name: '1 server', note: 'Several servers come in level 2' },
    }),
    storage: fileStorage({
      summary: 'Holds the photos and sends them straight to phones. Without it, photos go into the database.',
      describe: () => 'Photos',
      spot: { x: 460, y: 40 },
    }),
    database: records({
      summary: 'Holds accounts, posts, likes, and who follows whom.',
      chooserTitle: 'Choose a database for posts, likes and who follows whom',
      spot: { x: 460, y: 200 },
    }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('people', 'app', 'feeds, new posts and likes'),
    way('app', 'storage', 'the photos'),
    way('app', 'database', 'posts, likes and who follows whom'),
  ],
  holdsData: (design, id) => ['database', 'storage'].includes(id) && connected(design, 'app', id),
  check: (design) =>
    checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach a server yet' },
      { link: ['app', 'database'], text: 'Your server needs a database to save posts' },
    ]),
};

export const get = reader(kit);
export const usesStorage = (design: Design) => connected(design, 'app', 'storage');
