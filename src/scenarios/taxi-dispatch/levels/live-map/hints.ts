import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, PER_MACHINE, pushes, RIDERS } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'lineServer') return 'Ten thousand phones lose their line. Do they all have to call back in the same second?';
  if (problem === 'deadLines') return 'A phone in the metro looks just like a phone that is quiet. How could you tell them apart?';
  if (problem === 'stadium') return 'Everybody stands at the same door. Can the app bring people to where the taxis are?';
  if (problem === 'allTaxis') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'jumps') return 'Two positions arrive. How does the phone know which one is newer?';
  if (problem === 'stalker') return 'Who needs to see this taxi, and until when?';
  const by = pushes(design);
  if (!by) return 'A taxi moves every 4 seconds, and 30,000 phones keep asking. Could the news come to the phones instead?';
  const count = get<number>(design, 'connections', 'count');
  if (count * PER_MACHINE <= RIDERS) return 'Compare the number of riders with the lines that your connection servers can keep open.';
  if (get(design, 'connections', 'back') === 'atOnce') return 'One connection server stops. What do its 10,000 phones do in the next second?';
  if ((count - 1) * PER_MACHINE < RIDERS) return 'If one connection server stops, where do its phones go?';
  if (get(design, 'connections', 'silent') === 'never') return 'A rider walks into the metro. When does your side of the line find out?';
  if (by === 'direct' && get<number>(design, 'app', 'count') < 4) return 'Your servers tell every connection server about every taxi. How much work is that, and who could pass it on for them?';
  return 'Your design covers what I would check. Think about what a full stadium does to it.';
}
