import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { comparesTotals, get, holdsBack, jobHours, limits, refuses, usesChecks } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'repeats') return 'Two events look the same. How can you know whether somebody watched twice, or a phone sent it twice?';
  if (problem === 'renamed') return 'Old and new versions of the app will exist side by side for weeks. Which names should your job understand?';
  if (problem === 'missing') return 'The job did not fail. What would have told you that a country was missing?';
  if (problem === 'sixMonths') return 'You need the original events, and time to go through them. Do you have both?';
  if (problem === 'twoDays') return 'When it is midnight here, it is not midnight there. Which midnight do you mean?';
  if (problem === 'robots') return 'Would you delete these plays, or keep them where you can still show them?';
  if (!connected(design, 'scheduler', 'job')) return 'A report needs somebody to start it, every night.';
  if (get(design, 'job', 'repeats') === 'count') return 'Look at your estimate. Ten million events a day come twice. Who takes them out?';
  if (get(design, 'job', 'repeats') === 'similar') return 'Two people watch the same video in the same minute. Do those events look the same?';
  if (jobHours(design) > limits.hours) return 'Comparing all events takes extra time. Is the job still ready at 06:00?';
  if (get(design, 'live', 'late') === 'arrival') return 'A phone was offline yesterday. The report counts its plays for yesterday. What do the live counts do?';
  if (get(design, 'lake', 'raw') !== 'keep') return 'A creator does not believe a number of last month. What can you show them?';
  if (!usesChecks(design)) return 'Who looks at the results before 4 million dollars are paid?';
  if (!holdsBack(design) || !comparesTotals(design)) return 'Your checks notice something strange at three in the night. What happens to the payment at six?';
  if (!has(design, 'registry') || !refuses(design)) return 'Another team changes the app. How do they find out that your report needs the old field?';
  return 'For every number you show: could you explain where it comes from, step by step?';
}
