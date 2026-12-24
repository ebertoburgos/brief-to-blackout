import { connected, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { countsIn, get, keepsEvents, readers } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'slowCode') return 'The same few videos are looked up thousands of times a second. Is that needed?';
  if (problem === 'hotVideo') return 'Adding machines does not help one partition. What decides which partition an event goes to?';
  if (problem === 'late') return 'An event has two times: when it happened, and when you heard about it. Which one do creators care about?';
  if (problem === 'restart') return 'Two things were saved one after the other. What if a machine stops in between?';
  if (problem === 'stopped') return 'Everybody waits behind one strange event. Must it be handled right now?';
  if (problem === 'perViewer') return 'How many lines does the chart of one video need?';
  if (!connected(design, 'app', 'stream')) return 'Your database can do about 2,000 writes a second. How many events arrive? Something has to take them in first.';
  if (countsIn(design) === undefined) return 'The events are safe in a stream now. Who turns them into counts, and where do those go?';
  if (readers(design) < 10) return 'Look at your estimate. Count the partitions, and the machines. The smaller number decides.';
  if (countsIn(design) === 'database') return 'Can the database with everybody’s account also take thousands of new counts each second?';
  if (!['timeSeries', 'wideColumn'].includes(get(design, 'counts', 'type'))) return 'Plays per minute are written all the time, and read in order of time. Which type is made for that?';
  if (!keepsEvents(design)) return 'You find a mistake in the counting code. It has been there for five days. What can you do?';
  if (get(design, 'stream', 'key') === 'video') return 'Events of one video share a partition. What if everybody watches the same video?';
  if (get(design, 'processor', 'late') !== 'moment') return 'Somebody watches a video in a plane. When do you hear about it, and in which minute does it belong?';
  if (get(design, 'processor', 'position') === 'apart') return 'A machine restarts. How does it know what it has already counted?';
  return 'Follow one event from the phone to the chart. Where could it get lost, wait, or be counted twice?';
}
