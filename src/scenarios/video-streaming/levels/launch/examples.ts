import type { DatabaseType } from '../../../../components/database';
import { configure, connect, place, startDesign, type Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from '../../kit';

const at = { x: 0, y: 0 };
const server = connect(kit, place(kit, startDesign(kit), 'app', at), 'viewers', 'app');
const withFiles = (design: Design) => connect(kit, place(kit, design, 'storage', at), 'app', 'storage');
const withDatabase = (design: Design, type: DatabaseType) =>
  connect(kit, configure(place(kit, design, 'database', at), 'database', { type }), 'app', 'database');
const watched = (design: Design) =>
  configure(place(kit, design, 'monitoring', at), 'monitoring', { signals: ['memory', 'network', 'space', 'speed'] });

export default {
  wins: [
    { name: 'a relational database', design: watched(withDatabase(withFiles(server), 'relational')), play: answer('fullDatabase') },
    { name: 'a document database', design: watched(withDatabase(withFiles(server), 'document')), play: answer('fullDatabase') },
  ],
  fails: [
    { name: 'everything on one server', design: watched(server) },
    { name: 'a key-value database', design: watched(withDatabase(withFiles(server), 'keyValue')), play: answer('fullDatabase') },
    { name: 'videos in the database', design: watched(configure(withDatabase(server, 'relational'), 'app', { videos: 'database' })) },
  ],
} satisfies Examples;
