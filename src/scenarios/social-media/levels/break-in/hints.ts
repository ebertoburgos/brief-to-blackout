import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { absorbs, blocks, get, guards, hasBackups, keepsLog, limitsEach, secondProof, shortTickets, usesSignIn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'passwords') return 'The passwords are right, and the people are not. What does the owner have that a thief does not?';
  if (problem === 'search') return 'You can hide the search for a moment. But why does the database run what a visitor types?';
  if (problem === 'key') return 'Assume that somebody has copied the key. What makes a copy worthless?';
  if (problem === 'robots') return 'More servers will not be enough. Who has machines all over the world that can take this in?';
  if (problem === 'copies') return 'They have a hundred accounts. What do all of them do that a person never does?';
  if (problem === 'oldAccount') return 'Which account is it? Who has written down who opened what?';
  if (problem === 'locked') return 'Do you need their key, if you have your data somewhere else?';
  if (!usesSignIn(design)) return 'Your own servers check the passwords. Who could do that better, and ask for more than a password?';
  if (!secondProof(design)) return 'Look at your estimate. These people all have the right password.';
  if (!shortTickets(design)) return 'A phone is stolen. For how long does its ticket open the door?';
  if (!has(design, 'vault')) return 'The password of the database is in the code. Who can read the code, and how do you change it tonight?';
  if (!has(design, 'log')) return 'Something was taken. How will you know what, and whose?';
  if (!keepsLog(design)) return 'Break-ins are often found weeks later. How far back does your log go?';
  if (!guards(design) || (!blocks(design) && !absorbs(design))) return 'Everybody on the internet can talk to your servers directly. Who looks at a request first?';
  if (get(design, 'app', 'rights') === 'all') return 'One server is tricked. How much can it read?';
  if (!limitsEach(design) && !hasBackups(design)) return 'You guard the doors. What if somebody is inside already?';
  if (!has(design, 'monitoring')) return 'A thief does not make anything fail. How would you notice one?';
  return 'You have several guards. For each one, ask what happens if it fails.';
}
