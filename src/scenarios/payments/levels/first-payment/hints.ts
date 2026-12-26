import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'pressTwice') return 'Two presses, one order. What does your server know that could tell them apart from two orders?';
  if (problem === 'release') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'noAnswer') return 'You cannot know if they heard you. How could they know that they have heard this before?';
  if (problem === 'support') return 'Does support need payments from last year to help with the email of today?';
  if (problem === 'restart') return 'What does your database know about a payment, in the second before the answer arrives?';
  if (problem === 'lostCent') return 'Try to write a third as a decimal fraction. What if you never had fractions at all?';
  if (!connected(design, 'shoppers', 'app')) return 'Every payment needs a path from a shopper to a server that can answer.';
  if (!connected(design, 'app', 'link') || !connected(design, 'link', 'cards')) return 'Only the card company can move the money. How does your server reach it?';
  if (!connected(design, 'app', 'database')) return 'Tomorrow, a shop asks what it sold today. Which component holds records?';
  if (design.parts.database.settings.type === 'keyValue') return 'A shopper calls and only knows an email address. Does that question start from a key?';
  if (get(design, 'app', 'press') === 'each') return 'Your page is slow for a moment. What do you do yourself when a button seems not to work?';
  if (get(design, 'link', 'id') === 'none' && get(design, 'link', 'retry') === 'again') return 'A call gets no answer. Is it safe to send the same payment again?';
  if (get(design, 'app', 'order') === 'charge') return 'Your server stops right after the card company said yes. Who still knows about it?';
  if (!has(design, 'monitoring')) return 'How would you notice that people pay twice, before they call?';
  return 'Your design covers what I would check. How much room do the server and the database have when something goes wrong?';
}
