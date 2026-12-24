import type { Design } from '../../design/design';
import type { Moment, Simulation } from '../../simulation/simulation';
import type { Score } from '../../scoring/score';

export interface Lesson {
  missed: string;
  explanation: string;
  interview: string;
}

/** Picks the one lesson that matters most, because a list of ten would teach nothing. */
export function mainLesson(simulation: Simulation, firstDesign: Design, score: Score): Lesson {
  const outcome = (kind: Moment['kind']) => simulation.moments.find((moment) => moment.kind === kind)?.outcome;
  const { app, database } = firstDesign.settings;

  if (!score.requirements.kept || outcome('restart') !== 'handled')
    return {
      missed: 'Something important lived only on the server’s disk.',
      explanation:
        'A server is replaceable, and its disk goes with it. Keep files in file storage and records in a database, so a restart costs you two seconds and not your data.',
      interview: 'Your app server dies right now. What exactly have you lost?',
    };
  if (app.videos === 'database')
    return {
      missed: 'The database was carrying the video files.',
      explanation:
        'Large files keep a database busy moving data, so quick lookups wait behind them. Put the file in file storage and only its address in the database.',
      interview: 'Where do you store large files, and what do you keep in the database about them?',
    };
  if (!score.requirements.search)
    return {
      missed: database.type === 'keyValue' ? 'Support searches had to read every record.' : 'Support searches were too slow.',
      explanation:
        'A key-value database finds an item instantly if you know its key. Support knows an email or a plan, so each search reads everything. A relational or document database can index those fields.',
      interview: 'Which questions will people ask of this data, and does your database answer them without reading all of it?',
    };
  if (outcome('popularVideo') !== 'handled')
    return {
      missed: 'Every film passed through your app server.',
      explanation:
        'One popular film filled the server’s network, so even simple pages slowed down. With file storage, viewers fetch the film from there and the server only sends pages.',
      interview: 'One file gets half of all your traffic. Which component feels it first?',
    };
  if (outcome('fullDatabase') !== 'handled')
    return {
      missed: 'The database ran out of space before you acted.',
      explanation:
        'Space runs out slowly and then stops every write at once. Watch it, warn yourself early, and decide in advance whether to grow it or to archive old records.',
      interview: 'How would you know a week ahead that your database is about to fill up?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'Files, records and code each live in the right place. There is still only one server, so a crash stops everyone for a moment. That is what level 2 is about.',
    interview: 'Your design has one app server. What happens to viewers while it restarts, and what would you add?',
  };
}
