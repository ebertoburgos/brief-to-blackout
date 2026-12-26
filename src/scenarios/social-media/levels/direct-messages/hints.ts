import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, isOrdered, keepsLines, LINES, PER_MACHINE, usesDirectory, wakesPhones } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'brokenLines') return 'A hundred thousand phones knock on the door in the same second. What if each one waited a little?';
  if (problem === 'hugeGroup') return 'Do 50,000 phones need each message at once, also those that are not looking?';
  if (problem === 'worm') return 'You lock one account, and its friends have opened the link already. What do all these messages have in common?';
  if (problem === 'everyLetter') return 'Who will read tomorrow that somebody was typing today?';
  if (problem === 'slowPhones') return 'Somebody gets ten messages in a minute. How often must the phone wake up?';
  if (problem === 'wrongClock') return 'No two phones have the same time. Who sees all messages of a chat?';
  if (!keepsLines(design)) return 'A phone asks every 30 seconds, and there is almost never an answer. How could it be told instead?';
  if (get<number>(design, 'connections', 'count') * PER_MACHINE <= LINES) return 'Compare the machines with your estimate. And where do phones go if one of them stops?';
  if (!usesDirectory(design) && get<number>(design, 'connections', 'count') < 30) return 'A message is for one phone. How many of your connection servers have to look at it?';
  if (design.parts.messages?.settings.type !== 'wideColumn') return 'Thousands of small texts every second, and always read chat by chat, in order. Which database is made for that?';
  if (!wakesPhones(design)) return 'Most phones are in a pocket, and have no open line. How do they hear of a message?';
  if (get(design, 'app', 'confirm') === 'arrived') return 'A server tells the sender “sent”, and stops a moment later. Where is the message?';
  if (!isOrdered(design)) return 'Two people write at the same time, and one phone sends its message twice. Does everybody see the same conversation?';
  if (get(design, 'connections', 'back') === 'atOnce') return 'One machine stops. What do its 100,000 phones do in the next second?';
  if (!has(design, 'monitoring')) return 'How would you notice that messages arrive late?';
  return 'Follow one message from thumb to thumb. What if a phone, a line or a server disappears on the way?';
}
