import type { DatabaseSettings } from '../../../../components/database';
import { settingsOf, type Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { encodesOn, kit } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const outcome = (kind: string) => run.moments.find((moment) => moment.kind === kind)?.outcome;
  const failed = (kind: string) => ['late', 'missed'].includes(outcome(kind) ?? 'handled');
  const place = encodesOn(firstDesign);

  if (place === 'servers')
    return {
      missed: 'Your servers encoded videos while viewers waited for pages.',
      explanation:
        'Slow work does not belong in the path of a request. Save the upload, put a job in a queue, answer at once, and let workers do the rest in the background.',
      interview: 'Which work in your system can happen after the user has already got an answer?',
    };
  if (place === 'workers')
    return {
      missed: 'Your servers waited for the workers, and uploads failed when all of them were busy.',
      explanation:
        'A queue between two components lets one of them be slow or down for a while. Jobs wait instead of failing, and the servers are free again at once.',
      interview: 'Your workers are gone for five minutes. What do users notice with a queue, and what without one?',
    };
  if (settingsOf<DatabaseSettings>(kit, firstDesign, 'database').type === 'columnar')
    return {
      missed: 'A column-storage database had to handle accounts, one record at a time.',
      explanation:
        'It keeps each column together, which is ideal for adding up billions of values. Changing one account touches every column, so small changes pile up. Its time comes when you need reports.',
      interview: 'What does each database store next to each other on disk, and which questions does that make cheap?',
    };
  if (!score.requirements.speed || !score.requirements.errors)
    return {
      missed: 'Your servers or database had too little room for 50,000 viewers.',
      explanation:
        'A design that was right for 20,000 viewers is not right forever. Each time the crowd grows, compare every component with the new numbers before you add something new.',
      interview: 'Traffic grows two and a half times. Which component do you check first, and why?',
    };
  if (!score.requirements.ready)
    return {
      missed: 'There were too few workers for the uploads.',
      explanation:
        'Multiply how often jobs arrive by how long each one takes: 5 per second × 20 seconds = 100 at once. With fewer places than that, the queue only ever grows.',
      interview: 'A queue is getting longer. How do you tell a short peak from too few workers?',
    };
  if (failed('crash'))
    return {
      missed: 'Workers stopped, and the uploads they were working on were lost or late.',
      explanation:
        'Remove a job from the queue only when it is finished. If its worker stops, another one takes it. The price is that a job can run twice, so running it twice must do no harm.',
      interview: 'What is the difference between “at most once” and “at least once”, and which one do you want here?',
    };
  if (failed('corrupt'))
    return {
      missed: 'One damaged file could stop a worker each time it was tried.',
      explanation:
        'A job that can never succeed is called a poison message. Give up after a few tries and set it aside in a failed-job queue, often called a dead-letter queue, so somebody can look at it.',
      interview: 'How many times do you try a failed job again, and what happens after the last time?',
    };
  if (!score.requirements.fair || failed('bulk'))
    return {
      missed: 'One busy creator made everyone else wait.',
      explanation:
        'A single line is only fair when everyone brings about the same amount of work. Limit what each user can send, or let users take turns, so that one of them cannot fill the whole system.',
      interview: 'One customer sends a thousand times more than the others. How do you protect the rest?',
    };
  if (failed('longFilms'))
    return {
      missed: 'Films that took too long were encoded again and again.',
      explanation:
        'A queue cannot see whether a worker is slow or gone, so it has a time limit. Workers on a long job should report that they are still busy, which extends that limit.',
      interview: 'How long may a job take before you give it to somebody else? What if you are wrong?',
    };
  if (failed('twice'))
    return {
      missed: 'The same upload was handled twice.',
      explanation:
        'Networks fail after the work is done but before the answer arrives, so clients try again. With one ID for each upload, the second try changes nothing. That is called an idempotent request.',
      interview: 'A client sends the same request twice. How does your system know?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'Slow work waits in a queue, workers can stop without losing a job, and no creator can block the others. All your viewers still depend on one location. The next level is about that.',
    interview: 'Where else in your design does a user wait for work that could happen later?',
  };
}
