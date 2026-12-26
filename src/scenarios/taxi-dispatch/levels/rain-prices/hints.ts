import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { EVENTS, get, PER_MACHINE, pricesIn, readers } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'burst') return 'Do you need every single position to know how many taxis are in an area?';
  if (problem === 'disaster') return 'Your formula does its job, and the result is still wrong. Who can overrule it?';
  if (problem === 'stopped') return 'Every machine stops at the same event. What if they did not have to read it?';
  if (problem === 'release') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'swing') return 'Drivers need ten minutes to cross the town. How fast should a price change?';
  if (problem === 'trick') return 'Forty taxis vanish in the same minute. Did they really drive away?';
  const place = pricesIn(design);
  if (!place) return 'Requests and positions happen all the time. What can read them as they arrive, and count them for each area?';
  if (get(design, 'stream', 'key') === 'city') return 'One city sends 3 in 10 of all events, and they all go to one partition. How busy is the machine that reads it?';
  if (readers(design) * PER_MACHINE < EVENTS) return 'Compare your estimate of the events with what the machines can read. Does each machine have a partition?';
  if (place === 'database') return '2,000 prices a second, and each one is out of date after 10 seconds. Where would you keep something like that?';
  if (get(design, 'processor', 'window') === 'quarter') return 'It has been raining for five minutes. What does a count of the last 15 minutes say?';
  if (get(design, 'processor', 'window') === 'ten') return 'In a few streets, two people ask in 10 seconds, and then nobody. What does that do to the price?';
  if (get(design, 'processor', 'change') === 'jump') return 'A price goes up, and drivers come. The price drops, and they leave. How do you stop that?';
  if (get(design, 'app', 'quote') === 'end') return 'A rider says yes to $14. What do they pay when the rain gets worse on the way?';
  if (get(design, 'prices', 'old') === 'keep') return 'Your calculator stops at the worst moment. Which price do riders see for the rest of the evening?';
  return 'Your formula works. Think of a day on which it works, and you still do not want its answer.';
}
