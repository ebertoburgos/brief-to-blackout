import { connected, has, type Design } from '../../../../engine/design';
import { videoSettings } from '../../kit';
import type { VideoRun } from '../../simulation';

/** Returns the most useful hint for the design as it stands. A hint points at a question, not at the answer. */
export function nextHint(design: Design, run: VideoRun | null): string {
  const { app, database } = videoSettings(design);
  const monitoring = design.parts.monitoring;
  if (!has(design, 'app') || !connected(design, 'viewers', 'app')) return 'Every request needs a path from the viewers to something that can answer it.';
  if (run) {
    const { networkLoad, spaceUsedGb, spaceGb } = run.metrics;
    if (networkLoad >= 1) return 'Your server’s network is full. What is passing through it that does not have to?';
    if (spaceUsedGb >= spaceGb && app.accounts === 'disk')
      return 'The server’s small disk is full, so saving fails. Which component is made for holding records?';
    if (spaceUsedGb >= spaceGb) return 'Something has no room left, so nothing new can be saved. Which component stores the watch history?';
  }
  if (app.accounts === 'disk') return 'Think about what is left on the server’s disk after it restarts.';
  if (app.videos === 'disk') return 'Every film a viewer watches passes through your server. What if they all pick the same one?';
  if (app.videos === 'database') return 'A database answers small questions quickly. A film is not a small question.';
  if (database.type === 'keyValue') return 'Support rarely knows the exact key of the account they are looking for.';
  if (!monitoring) return 'How would you notice a problem before your viewers do?';
  if (!(monitoring.settings.signals as string[]).includes('space')) return 'Which of your components can slowly run out of something?';
  if (database.space === 10) return 'Watch history only ever grows.';
  return 'Your design covers what I would check. Watch your signals during the run.';
}
