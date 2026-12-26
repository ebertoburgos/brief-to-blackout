import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { asksTwice, blocks, canProve, get, guardedBy, hasBackups, limitsTries, limitsUsers, usesSignIn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'passwords') return 'They have the right password. What do they not have?';
  if (problem === 'leakedKey') return 'The key is known. Does it help to hide it now, or does it have to stop working?';
  if (problem === 'fakeTaxis') return 'A taxi was in the harbour, and four seconds later at the airport. Would you believe it?';
  if (problem === 'insider') return 'Somebody uses an account that nobody needs anymore. How do you find out which one?';
  if (problem === 'copycat') return 'How many corners of a city does a real rider look at in a minute?';
  if (problem === 'injected') return 'The database cannot tell a question from a command. Who should keep them apart?';
  if (problem === 'flood') return 'You cannot answer all of them, and most are not people. Who has enough room to sort them?';
  if (problem === 'ransom') return 'You cannot trust the key they would sell you. Where else is your data?';
  if (!usesSignIn(design)) return 'Your servers check passwords themselves, as often as somebody likes to try. Who could do that better?';
  if (!limitsTries(design) && !asksTwice(design)) return 'Look at your estimate. What stops a robot from trying every code?';
  if (!asksTwice(design)) return 'A password was stolen from another company, and it works here too. What else could you ask for?';
  if (get(design, 'app', 'seen') === 'exact') return 'Anybody can see the exact place and number of each taxi. Who needs that before they have ordered one?';
  if (get(design, 'database', 'staff') === 'all') return '400 people can open every trip of everybody. How many trips does one of them need for their work?';
  if (!has(design, 'vault')) return 'Your servers use a key for the database. Where is it written down, and how fast could you replace it?';
  if (!canProve(design)) return 'A rider asks who looked at their trips in the spring. Can you tell them?';
  if (get(design, 'app', 'trust') === 'believe') return 'A phone says that it is at the airport. Could it say that from a sofa?';
  if (!guardedBy(design, 'firewall') || !blocks(design)) return 'Some requests are not from people at all. Who looks at them before your servers do?';
  if (!limitsUsers(design)) return 'One visitor asks a thousand questions a minute. Do your servers answer all of them?';
  if (!hasBackups(design)) return 'What if somebody locks your data, instead of stealing it?';
  return 'You have locked the doors. What will you do in the first minute, when somebody is inside anyway?';
}
