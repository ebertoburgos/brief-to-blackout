import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, isFrozen, matchServers, shedsExtras, standsApart, usesCache } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'crowd') return 'New servers need time that you do not have. What can people live without for ten minutes?';
  if (problem === 'feed') return 'You cannot repair a cable from here. Who else has pictures of the match?';
  if (problem === 'signIn') return 'What is worse tonight: a few people who watch for free, or everybody outside?';
  if (problem === 'halfTime') return 'Automatic scaling only knows the last few minutes. What do you know that it does not?';
  if (problem === 'goal') return 'You decide when that message goes out. Does everybody have to get it in the same second?';
  if (problem === 'cdnRegion') return 'There are copies of the video in other places as well. How could these viewers get there?';
  if (problem === 'newFeature') return 'It is the final. Do you need that feature tonight?';
  if (!usesCache(design)) return 'Fifty thousand people a second ask nearly the same thing. Must the database answer each of them?';
  if (get(design, 'app', 'scale') === 'none') return 'Look at your estimate, and divide it by what one server can do. Do you have that many?';
  if (get(design, 'app', 'scale') === 'auto') return 'The crowd arrives within a minute. How long does a new server need to start?';
  if (matchServers(design) < 24 && !shedsExtras(design)) return 'You have fewer servers than the crowd needs. Which requests could you refuse without anybody missing the match?';
  if (!standsApart(design)) return 'Somebody is watching, and the account system breaks. Why should they notice?';
  if (get(design, 'encoder', 'lines') === 'one') return 'How many ways are there from the stadium to you?';
  if (get(design, 'cdn', 'regions') === 'one') return 'All of your video goes out through one company. What if it has a bad evening?';
  if (!isFrozen(design)) return 'Twelve developers are watching the match as well, with their laptops open. What can they change tonight?';
  return 'If you could save only one thing tonight, it would be the match. What does it still depend on?';
}
