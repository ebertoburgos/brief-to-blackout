import { has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, isFair, limits, pulls, starSeconds, usesCache, usesCdn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'starPost') return 'Ten million feeds get the same line. Is there another moment when it could be added?';
  if (problem === 'comments') return 'How many of the 400,000 comments does anybody read?';
  if (problem === 'concert') return 'What on the page would nobody miss for ten minutes?';
  if (problem === 'newName') return 'Her name is written down ten million times. In how many places should it be?';
  if (problem === 'repeatedJobs') return 'Something changed just before this started. What is the fastest way back?';
  if (!usesCdn(design)) return 'Everybody in the country loads the same photo. Must it come from your own servers each time?';
  if (!pulls(design) && starSeconds(design) > limits.starDelay) return 'Compare your estimate with the minute that she has. Then look at how a builder treats people with many followers.';
  if (!pulls(design) && !isFair(design)) return 'Somebody writes to three friends, one second after the star has posted. When is it their turn?';
  if (pulls(design) && !usesCache(design)) return 'Each feed now needs the newest posts of the star. That is the same answer 12,000 times a second.';
  if (get(design, 'app', 'holds') === 'copies') return 'What happens to all these feeds if somebody changes their name?';
  if (!has(design, 'monitoring')) return 'How would you notice that the posts of friends are late?';
  return 'Your design treats her and her fans differently from everybody else. Is there still something that they share?';
}
