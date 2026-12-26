import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, usesStorage } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'askEach') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'doubleTap') return 'Your server hears “like” twice. How could it know that this is the same person?';
  if (problem === 'festival') return 'Must somebody wait until the small copy of their photo is ready?';
  if (problem === 'popularPost') return 'How often does a phone need a new feed?';
  if (!connected(design, 'people', 'app')) return 'Every request needs a path from the people to a server that can answer it.';
  if (!connected(design, 'app', 'database')) return 'Posts have to be found again tomorrow. Which component holds records?';
  if (!usesStorage(design)) return 'A post is a few words and a large photo. Do both belong in the same place?';
  if (design.parts.database.settings.type === 'keyValue') return 'A feed asks: which posts are from people I follow? Does that question start from a key?';
  if (get(design, 'app', 'page') === 'all') return 'Most people read 20 posts. What do you do with the other 180?';
  if (get(design, 'app', 'photos') === 'original') return 'Look at your estimate. How large is a photo when it is as wide as a phone?';
  if (get(design, 'app', 'likes') === 'add') return 'A phone gets no answer, and sends the same like again. What does your server do?';
  if (!has(design, 'monitoring')) return 'How would you notice a problem before the people in town do?';
  return 'Your design covers what I would check. How much room does the server have if everybody posts at once?';
}
