import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { capacity, get, isFrozen, readyFor, servesFrom, sheds, shedsExtras, usesCdn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'shadow') return 'New servers need time that you do not have. What can people live without for ten minutes?';
  if (problem === 'photos') return 'Two hundred followers get each photo. Do all of them have to get it in the same minute?';
  if (problem === 'wrongHour') return 'The posts are there, but in the wrong place. Which clock is the same for everybody?';
  if (problem === 'newFeature') return 'There is a real shadow outside. Do you need one in the app as well?';
  if (problem === 'region') return 'You cannot repair a power station. Where else could your servers run?';
  if (problem === 'nextCountry') return 'Automatic scaling only knows the last few minutes. What do you know that it does not?';
  if (problem === 'robots') return 'These are not people. Who could tell them apart before they reach you?';
  if (problem === 'builderStops') return 'The posts have left the queue. Where else does each of them still exist?';
  if (!usesCdn(design)) return 'Everybody will look at the same black sun. Who sends all these photos?';
  if (get(design, 'app', 'scale') === 'none' && !sheds(design)) return 'Look at your estimate, and divide it by what one server can do. Do you have that many?';
  if (get(design, 'app', 'scale') === 'auto') return 'Everybody comes within a few seconds. How long does a new server need to start?';
  if (readyFor(design) < 24 && !shedsExtras(design)) return 'You have fewer servers than the eclipse needs. Which requests could you refuse without anybody missing a photo?';
  if (servesFrom(design) === 'one') return 'How many power stations does your whole network depend on?';
  if (!isFrozen(design)) return 'Your developers are in a field today, with their laptops. What can they change?';
  if (capacity(design) < 160_000) return 'A post is written into many feeds, not into one. Are your builders ready for millions of them?';
  if (get(design, 'queue', 'remove') === 'taken') return 'A builder takes a post from the queue, and stops. Who else knows about that post?';
  if (!has(design, 'monitoring') || !connected(design, 'app', 'queue')) return 'How would you notice that posts are late?';
  return 'You know the minute when everybody will come. What can you still do before that?';
}
