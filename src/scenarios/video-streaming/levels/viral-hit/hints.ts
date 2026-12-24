import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, limits, notifiedBy, FOLLOWERS, PER_NOTIFIER, spreadsPopular, usesCache, usesCdn, usesHistory } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'evenBigger') return 'You have 20 seconds. Do viewers need everything on the page right now?';
  if (problem === 'counter') return 'Must a view count be one number that everybody changes?';
  if (problem === 'slowReceiver') return 'Your workers are waiting, not working. How long is that worth?';
  if (problem === 'carelessRetry') return 'Something changed just before this started. What is the fastest way back?';
  if (!has(design, 'app')) return 'Every request needs a path from the viewers to a server that can answer it.';
  if (!usesCdn(design)) return 'One in five requests is for the video itself. Who else could answer those?';
  if (!usesCache(design)) return 'Nearly everyone opens the same page. Does the database have to work it out each time?';
  if (!spreadsPopular(design)) return 'Your cache has four machines. On how many of them is the one popular video?';
  if (get(design, 'cache', 'expired') === 'everyone') return 'The popular answer expires. Thousands of requests arrive before there is a new one. Who asks the database?';
  if (notifiedBy(design) !== 'topic') return 'A creator presses “publish”. Must the servers wait until two million people know about it?';
  if (FOLLOWERS / (get<number>(design, 'notifier', 'count') * PER_NOTIFIER) > limits.notifySeconds)
    return 'Compare what your notification workers can do each second with your estimate.';
  if (!usesHistory(design) && get<number>(design, 'database', 'shards') === 1)
    return '2,000 times a second, somebody’s position in a video is saved. Which database is made for that?';
  if (get(design, 'notifier', 'repeats') === 'send') return 'A worker stops after sending, but before saying so. What does the next worker do?';
  return 'The total has room to spare. Is there one machine, one row or one message that everybody needs?';
}
