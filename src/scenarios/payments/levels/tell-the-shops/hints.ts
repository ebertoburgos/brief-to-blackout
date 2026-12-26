import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, keepsMessages, leavesNothingOut, MESSAGES, ownLines, PER_SENDER, routes } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'shopDown') return 'One shop does not answer. Why do the others have to wait for it?';
  if (problem === 'release') return 'What does a shop really need to know to pack a box?';
  if (problem === 'falsePaid') return 'A shop gets two messages that look the same. What could only you have written?';
  if (problem === 'refundFirst') return 'Messages can overtake each other. How does a shop know which one is the newest?';
  if (problem === 'comeBack') return 'It could not answer for a night. Can it answer 288,000 calls now?';
  if (problem === 'neverLeft') return 'Two things are written, one after the other. What if there were only one?';
  if (problem === 'senderStops') return 'When may you forget a message: when somebody takes it, or when the shop has it?';
  if (!connected(design, 'webhook', 'shops')) return 'Shops cannot see your ledger. Which part can call them?';
  if (routes(design).length === 0) return 'Your sender is ready, and has nothing to say. How does it hear about a payment?';
  if (!leavesNothingOut(design)) return 'A server saves a payment, and stops before it writes the message. Which part would still notice the payment?';
  if (!keepsMessages(design)) return 'The sender takes a message, and stops. Who still has it?';
  if (!ownLines(design)) return 'One in ten messages goes to one shop. What happens to the others when it does not answer?';
  if (get<number>(design, 'webhook', 'count') * PER_SENDER <= MESSAGES) return 'Compare your machines with 800 messages per second. Is there room for a bad day?';
  if (get(design, 'webhook', 'sign') === 'none') return 'If a shop gets a message that says “paid”, how does it know that you wrote it?';
  if (get(design, 'webhook', 'retry') === 'three') return 'Ask the client how long a shop can be away.';
  if (get(design, 'webhook', 'label') === 'none') return 'A message arrives twice, or after the one that came later. Could the shop tell?';
  if (!has(design, 'monitoring')) return 'A message that never arrives does not complain. How would you notice?';
  return 'Your design covers what I would check. Take one message, and stop each part while it holds it.';
}
