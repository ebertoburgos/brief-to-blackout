import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { dispatch } from '../../kit';

export function nextHint(design: Design, run: Run | null): string {
  if (!connected(design, 'riders', 'app') || !connected(design, 'drivers', 'app'))
    return 'Two groups of people have to meet. Which component hears from both?';
  if (!connected(design, 'app', 'database')) return 'A ride has to be remembered after it ends. Which component holds records?';
  const { positions, booking, forgetAfter } = dispatch(design);
  if (positions === 'nowhere') return 'To find a driver nearby, your server has to know where they are. Where does it keep that?';
  if (run && run.problems.some((problem) => problem.kind === 'rain')) return 'Most of the server’s work is not rides. What sends it 500 messages every second?';
  if (positions === 'database') return 'Every position is out of date after 4 seconds. Is a database made for records that nobody needs a minute later?';
  if (booking === 'check') return 'Two riders ask for a taxi at the same moment, and both see the same free driver. What happens next?';
  if (forgetAfter === 0) return 'A phone stops sending. How long do you believe its last position?';
  if (forgetAfter === 10) return 'Phones send a position every 4 seconds, and sometimes one gets lost. How patient is your server?';
  if (!has(design, 'monitoring')) return 'How would you notice a problem before your riders do?';
  return 'Your design covers what I would check. Watch your server load during the run.';
}
