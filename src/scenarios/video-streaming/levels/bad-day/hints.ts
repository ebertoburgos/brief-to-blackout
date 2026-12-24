import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { canGoBack, get, hasBackups, queuesPayments, releases, serversLeft, usesCache } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'zone') return 'A zone is gone. What would happen if a second machine failed now?';
  if (problem === 'flood') return 'Do you need to understand a bad release before you stop it?';
  if (problem === 'deleted') return 'A copy has the same data as the original, mistakes included. What has older data?';
  if (problem === 'twoLeaders') return 'Two machines cannot settle an argument about who is alive. How many can?';
  if (problem === 'slowServer') return 'The server is on. Is that the same as working?';
  if (problem === 'lostMessage') return 'Two steps, and a server can stop in between. Could they become one step?';
  if (!has(design, 'app')) return 'Every request needs a path from the viewers to a server that can answer it.';
  if (!usesCache(design)) return 'Can your database answer every page view by itself?';
  if (get<number>(design, 'app', 'zones') === 1) return 'All your servers are in one building. What if its power goes out?';
  if (serversLeft(design) < 10) return 'Take away one zone. Are there still enough servers to handle the peak?';
  if (get(design, 'database', 'copy') !== 'other') return 'Your servers can lose a zone now. Can your database?';
  if (get(design, 'database', 'failover') === 'person') return 'It is 3 in the morning and the database stops. Who switches to the second one?';
  if (!queuesPayments(design)) return 'A server asks the bank for money, and then the server stops. Who still knows about it?';
  if (get(design, 'queue', 'remove') === 'taken') return 'A worker takes a payment message and then stops. Where is the message now?';
  if (get(design, 'worker', 'repeats') === 'charge') return 'If messages are sent again after a failure, some arrive twice. What does a payment worker do then?';
  if (!hasBackups(design) || !canGoBack(design)) return 'Somebody deletes the wrong thing today, and you notice tomorrow. Where is yesterday’s data?';
  if (!releases(design, 'rollout')) return 'Most bad days start with a release. How does new code reach your servers, and how does it leave again?';
  return 'Go through your design one part at a time. What happens when exactly this one stops?';
}
