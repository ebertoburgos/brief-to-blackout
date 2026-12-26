import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { blocksRobots, get, hasPipeline, limitsShops, numbersStayOut } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'bots') return 'A real shopper buys something. What do these visitors do that a shopper never would?';
  if (problem === 'newForm') return 'The numbers are in the log because of new code. What has to go, besides the code?';
  if (problem === 'stolenKey') return 'What did the thief steal, and how do you make it worthless without closing the shop?';
  if (problem === 'securityCode') return 'Who needs the code on the back, once a payment is done?';
  if (problem === 'vaultBusy') return 'Does all of this have to happen in the middle of the day?';
  if (problem === 'price') return 'Who knows the real price, and cannot be changed by the shopper?';
  if (!connected(design, 'app', 'link') || !connected(design, 'link', 'cards')) return 'Only the card company can move the money. How do your servers reach it?';
  if (!has(design, 'cardVault')) return 'Imagine that a thief copies your whole database. What would you like them to find instead of card numbers?';
  if (!connected(design, 'cardVault', 'link')) return 'A token means nothing to the card company. Who can turn it back into a number?';
  if (!numbersStayOut(design)) return 'The auditor visits every system that has seen a number. Which of yours could avoid that visit?';
  if (get(design, 'cardVault', 'token') === 'shop') return 'Ask the client where a saved card is used.';
  if (!limitsShops(design) && !blocksRobots(design)) return 'Somebody has a list of 50,000 stolen cards. What would stop them from trying all of them in your smallest shop?';
  if (get(design, 'cardVault', 'keep') === 'both') return 'Your vault keeps two things of each card. Does it need both after the payment?';
  if (get(design, 'app', 'price') === 'page') return 'A page runs on the computer of the shopper. Which of its answers can you believe?';
  if (!hasPipeline(design)) return 'New code reaches all shops at once, by hand. How long does it take to get the old code back?';
  if (!has(design, 'monitoring')) return 'How would you notice that a card number has slipped out?';
  return 'Your design covers what I would check. Follow a card number with your finger, from the shopper to the bank.';
}
