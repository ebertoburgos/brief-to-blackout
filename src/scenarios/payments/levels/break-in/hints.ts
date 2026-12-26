import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { blocks, canRestore, cannotBeFooled, hasLog, hasVault, keepsLog, limitsRefunds, smallRights, usesSignIn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'refunds') return 'The attacker is already signed in. What does a new password change about that?';
  if (problem === 'key') return 'They have a copy of the key. What makes that copy worthless?';
  if (problem === 'copying') return 'One account reads far too much. How do you find out which one it is, and stop only that one?';
  if (problem === 'traces') return 'You want to clean up. What will you need tomorrow, that is still there now?';
  if (problem === 'library') return 'The code is easy to remove. What has it seen, while it was there?';
  if (problem === 'passwords') return 'The passwords are right, and the people are wrong. What else could you ask them for?';
  if (problem === 'locked') return 'Paying buys a promise from a thief. Do you have your data anywhere else?';
  const watched = (design.parts.monitoring?.settings.signals ?? []) as string[];
  if (!has(design, 'monitoring')) return 'An attacker breaks nothing. What would you see right now, if one were inside?';
  if (!watched.includes('toThief')) return 'All your lights are green. Would any of them turn red if somebody sent your money away?';
  if (!usesSignIn(design)) return 'Somebody says that they are one of your staff. How do your servers check that?';
  if (!cannotBeFooled(design)) return 'Your colleague typed the password and the code into a false page. Which proof could not be typed anywhere?';
  if (!smallRights(design)) return 'One stolen account can do whatever its owner can do. How much is that?';
  if (!limitsRefunds(design)) return 'Send yourself a refund of $90, in your mind. Then a thousand of them. When does somebody ask you why?';
  if (!hasVault(design)) return 'The key is in the code. If you have to replace it tonight, how long does that take?';
  if (!hasLog(design) || !keepsLog(design)) return 'Ask the client who has to know, when it is over. What would you tell them?';
  if (!canRestore(design)) return 'They have been inside for weeks, and now they lock your data. Is there a copy from before that?';
  if (!blocks(design)) return 'Shops have passwords as well. What happens when somebody tries a million of them?';
  return 'Your design covers what I would check. Imagine that you are the thief. Where would you try next?';
}
