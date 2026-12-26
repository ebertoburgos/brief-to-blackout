import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, hasLimit, isFrozen, keepsPayments, nightServers, shedsExtras, survives } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'midnight') return 'New servers need time that you do not have. What can people live without for ten minutes?';
  if (problem === 'ghosts') return 'Making an account costs them nothing. What could you ask for that somebody with 5,000 accounts does not have?';
  if (problem === 'fireworks') return 'There are enough fireworks outside. Does your app need them tonight?';
  if (problem === 'centre') return 'Nothing in that building will help you tonight. Where else could the rides go on?';
  if (problem === 'bankDown') return 'What is worse tonight: a few rides that nobody pays for, or nobody who gets home?';
  if (problem === 'network') return 'All these phones ask in the same second. Do they have to?';
  if (problem === 'robots') return 'You cannot answer all of them, and most are not people. Who has enough room to sort them?';
  if (get(design, 'app', 'scale') === 'none') return 'Midnight brings 40,000 requests per second, and one server handles 2,500. How many do you have?';
  if (get(design, 'app', 'scale') === 'auto') return 'You know when midnight is. Why should your servers find out by themselves?';
  if (nightServers(design) < 20 && !shedsExtras(design)) return 'You have fewer servers than midnight needs. Which requests could you refuse, and still bring everybody home?';
  if (!hasLimit(design)) return 'There are far more riders than taxis tonight. What will your formula make of that?';
  if (!survives(design)) return 'Imagine that one building is gone. Which rides do you still know about?';
  if (!keepsPayments(design)) return 'A ride is over, and the payment company is closed. Who remembers that somebody has to pay?';
  if (!isFrozen(design)) return 'It is the busiest night of the year. Who can still change your code?';
  return 'You cannot bring everybody home at once. What do you tell the ones who wait?';
}
