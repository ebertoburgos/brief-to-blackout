import type { DatabaseSettings } from '../../../../components/database';
import { has, settingsOf, type Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { kit, reachable } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const outcome = (kind: string) => run.moments.find((moment) => moment.kind === kind)?.outcome;

  if (reachable(firstDesign).length === 1)
    return {
      missed: 'Everything depended on one server.',
      explanation:
        'A component that stops the whole system when it fails is called a single point of failure. Put at least two servers behind a load balancer, and a crash becomes something only you notice.',
      interview: 'Point at any component in your design. What happens when it stops?',
    };
  if (!has(firstDesign, 'cache'))
    return {
      missed: 'The database worked out the same pages again and again.',
      explanation:
        'Most viewers open the same few pages. A cache keeps those answers in memory, so the database only does the work that is really new.',
      interview: 'Which answers can be a minute old without anyone minding, and which cannot?',
    };
  if (!score.requirements.alive || outcome('crash') !== 'handled')
    return {
      missed: 'The other servers could not carry the load of the one that crashed.',
      explanation:
        'Two servers that are each 80% busy cannot replace each other. Leave enough room that the rest can take over, which is often called N+1: what you need, plus one.',
      interview: 'How many servers do you need at the peak, and how many do you run? Why that many?',
    };
  if (settingsOf<DatabaseSettings>(kit, firstDesign, 'database').type === 'keyValue')
    return {
      missed: 'Support searches kept the database busy.',
      explanation:
        'A key-value database reads everything when a search does not start from the key. With 2,000 requests per second, even a few of those searches fill it.',
      interview: 'Which rare request in your system costs more than all the common ones?',
    };
  if (outcome('cacheRestart') !== 'handled')
    return {
      missed: 'The cache came back empty, and every page visit hit the database at once.',
      explanation:
        'A cache hides how much work your database would have without it. Fill a new cache before it takes over, or let in only a few requests per page until it is full.',
      interview: 'Your cache is wiped at the busiest moment of the day. What happens in the next 30 seconds?',
    };
  if (outcome('premiere') !== 'handled')
    return {
      missed: 'The premiere filled the database.',
      explanation:
        'When a crowd opens the same pages, a slightly longer memory in the cache does more than a bigger database, and it costs nothing. The price is that new films show up a little late.',
      interview: 'Traffic doubles in a minute. What can you do before a bigger machine is ready?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'No server is special, the cache takes the repeated work, and you kept room for a crash. The database is still a single one. Later levels are about that.',
    interview: 'Which single point of failure is left in your design, and when would you pay to remove it?',
  };
}
