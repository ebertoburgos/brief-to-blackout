import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, makesLists, PER_MACHINE, readers, WORDS } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'robots') return 'Two hundred accounts look like a hundred thousand posts. What do you count?';
  if (problem === 'hotSubject') return 'Adding machines does not help one partition. What decides which partition a word goes to?';
  if (problem === 'quake') return 'Do you need every word to see that everybody writes about an earthquake?';
  if (problem === 'hungryCode') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'goodMorning') return 'It is large every day. What would make it interesting?';
  if (problem === 'rumour') return 'It is on your list because people see it on your list. Who knows if it is true?';
  if (!connected(design, 'app', 'stream')) return 'Your database is made for posts. What can take in 40,000 words a second, and let somebody else read them?';
  if (!makesLists(design)) return 'The words arrive. Who counts them, where does the finished list go, and who shows it?';
  if (readers(design) * PER_MACHINE < WORDS) return 'Count the partitions, and the machines. The smaller number decides how much you can handle.';
  if (get(design, 'processor', 'list') === 'most') return 'What do people write every single day? Would it be on your list?';
  if (get(design, 'processor', 'counted') === 'posts') return 'One account writes the same word a thousand times. What does your list say?';
  if (get(design, 'processor', 'memory') === 'exact' && readers(design) <= 10) return 'Look at your estimate. Who needs an exact number for a subject that three people use?';
  if (get(design, 'processor', 'place') === 'one') return 'Somebody lives in a small country. How often is it on a list for the whole world?';
  if (get(design, 'stream', 'key') === 'subject') return 'All words about one subject share a partition. What if everybody writes about the same one?';
  if (!has(design, 'monitoring')) return 'How would you notice that the list is old?';
  return 'Your list is new and honest. Do you have room for a day on which something terrible happens?';
}
