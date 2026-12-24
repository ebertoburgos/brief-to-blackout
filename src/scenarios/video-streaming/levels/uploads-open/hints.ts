import type { QueueSettings } from '../../../../components/queue';
import { connected, has, partsOf, settingsOf, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { encodesOn, kit, limitsCreators, reachable, workersWork } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  if (reachable(design).length === 0) return 'Every request needs a path from the viewers to a server that can answer it.';
  const problem = run?.problems[0]?.kind;
  if (problem === 'crash') return 'The workers got worse right after something changed. What is the quickest way back?';
  if (problem === 'corrupt') return 'Trying again helps when the cause goes away by itself. Does it here?';
  if (problem === 'bulk') return 'More workers help the busy creator too. How would a fair waiting line work?';
  if (encodesOn(design) === 'servers') return 'Encoding takes 20 seconds of hard work. Which component should not be busy with that while viewers wait for pages?';
  if (encodesOn(design) === 'workers') return 'When every worker is busy, what happens to the next upload?';
  if (!workersWork(design)) return 'Follow one upload from the creator to file storage. Where does it stop?';
  const { type } = design.parts.database?.settings ?? {};
  if (type === 'columnar') return 'Your servers fetch and change one account at a time. Is that what this database is good at?';
  if (type === 'keyValue') return 'Support rarely knows the exact key of the account they are looking for.';
  if (partsOf(design, 'app').length < 3) return 'There are 50,000 people now. Compare what your servers handle with the requests they get.';
  const { remove, tries, order } = settingsOf<QueueSettings>(kit, design, 'queue');
  if (remove === 'taken') return 'A worker takes a job and then crashes. Who still knows about that job?';
  if (tries === 'forever') return 'Some jobs can never succeed. What does your queue do with those?';
  if (!has(design, 'failedJobs') || !connected(design, 'queue', 'failedJobs')) return 'When the queue gives up on an upload, where does it go?';
  if (order === 'arrival' && !limitsCreators(design)) return 'One creator uploads 600 videos, and you upload one a second later. When is yours ready?';
  const watched = Object.values(design.parts).flatMap(({ settings }) => (Array.isArray(settings.signals) ? settings.signals : []));
  if (!watched.includes('waiting') && !watched.includes('ready')) return 'Your servers can look healthy while the uploads pile up. What would show you that?';
  return 'Compare the number of videos your workers can handle at once with your estimate. Is there room for a bad moment?';
}
