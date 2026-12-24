import type { Design } from '../engine/design';
import type { Level } from '../engine/level';
import { carryOver } from '../engine/carry';
import type { Brief } from '../screens/understand/Understand';
import { isDesign, isRecord } from './progress';

const KEY = 'brief-to-blackout-draft';

/** The level that is open now, so that reloading the page does not lose it. There is only one. */
export interface Draft {
  scenario: string;
  level: string;
  code: string;
  brief: Brief;
  /** Missing while the player is still talking to the client. */
  design?: Design;
  hints: string[];
}

export function saveDraft(draft: Draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Without storage, a reload starts the level again.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // There is nothing to clear then.
  }
}

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []);

/** What the player left in this level, or undefined. Whatever the level no longer has is left out, because an update may have changed it. */
export function loadDraft(place: Pick<Draft, 'scenario' | 'level' | 'code'>, level: Level): Pick<Draft, 'brief' | 'design' | 'hints'> | undefined {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!isRecord(saved) || saved.scenario !== place.scenario || saved.level !== place.level || saved.code !== place.code || !isRecord(saved.brief)) return undefined;
    const { asked, estimate, risks, skipped } = saved.brief;
    return {
      brief: {
        asked: texts(asked).filter((id) => level.questions.some((question) => question.id === id)),
        estimate: estimate === level.estimate.answer ? level.estimate.answer : null,
        risks: texts(risks).filter((id) => level.risks.some((risk) => risk.id === id)),
        ...(skipped === true && { skipped }),
      },
      design: isDesign(saved.design) ? carryOver(level.kit, saved.design) : undefined,
      hints: texts(saved.hints),
    };
  } catch {
    return undefined;
  }
}
