import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { cityFirst, get, isNear, PER_INDEX, POSITIONS } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'airport') return 'All of these taxis are in one area, so on one machine. What if there were more areas?';
  if (problem === 'indexStop') return 'The positions are gone. Who knows where every taxi is, and tells you every 4 seconds?';
  if (problem === 'release') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'border') return 'A search stops at the edge of its area. Do taxis stop there too?';
  if (problem === 'carnival') return 'Most of the work is not rides. What could you ask the phones to do less often?';
  if (problem === 'centre') return 'There are still servers elsewhere. How do phones find out?';
  const split = get(design, 'index', 'split');
  if (split === 'driver') return 'The taxis near one rider can be on any machine. How many machines does a search have to ask?';
  if (split === 'city') return 'One city has 3 in 10 of all drivers. How much work does its machine have?';
  if (get<number>(design, 'index', 'count') * PER_INDEX * 0.8 < POSITIONS) return 'Compare what the machines of your location index can do with the positions that arrive.';
  if (!isNear(design)) return 'How far is it from Osaka to your servers? And back, five times?';
  if (get(design, 'index', 'edges') === 'own') return 'A rider stands at the edge of an area, and a taxi on the other side of the street. Do they find each other?';
  if (!cityFirst(design)) return 'You have fifty cities. Do they all have to try your new code at the same moment?';
  if (get(design, 'index', 'copy') === 'none') return 'What does a machine remember after it stops? How long until you know it again?';
  return 'The total has room to spare. Is there one place where everybody could go at once?';
}
