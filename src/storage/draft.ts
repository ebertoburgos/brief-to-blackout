import type { Design } from '../engine/design';
import type { Level } from '../engine/level';
import { carryOver } from '../engine/carry';
import type { Brief } from '../screens/understand/Understand';
import { isDesign, isRecord } from './progress';

const KEY = 'brief-to-blackout-draft';
/** Surprise runs each have their own code, so the oldest levels are dropped at some point. */
const MOST = 30;

/** A level that was started and not finished, so that leaving it or reloading the page does not lose the work. */
export interface Draft {
  scenario: string;
  level: string;
  code: string;
  brief: Brief;
  /** Missing while the player is still talking to the client. */
  design?: Design;
  hints: string[];
  /** The kinds of component whose settings the player has looked at. */
  opened?: string[];
}
export type DraftPlace = Pick<Draft, 'scenario' | 'level' | 'code'>;

const isPlace = (value: unknown): value is Record<string, unknown> & DraftPlace =>
  isRecord(value) && typeof value.scenario === 'string' && typeof value.level === 'string' && typeof value.code === 'string';
const samePlace = (a: DraftPlace, b: DraftPlace) => a.scenario === b.scenario && a.level === b.level && a.code === b.code;

/** Every saved level, the one that was open last first. Older versions of the game kept only one. */
function readDrafts() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return (Array.isArray(saved) ? saved : [saved]).filter(isPlace);
  } catch {
    return [];
  }
}

function writeDrafts(drafts: DraftPlace[]) {
  try {
    if (drafts.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(drafts.slice(0, MOST)));
  } catch {
    // Without storage, leaving a level starts it again.
  }
}

export const saveDraft = (draft: Draft) => writeDrafts([draft, ...readDrafts().filter((other) => !samePlace(other, draft))]);

/** Forgets one level, or all of them. */
export const clearDraft = (place?: DraftPlace) => writeDrafts(place ? readDrafts().filter((other) => !samePlace(other, place)) : []);

/** Whether the player can go on with this level where they left it. */
export const hasDraft = (place: DraftPlace) => readDrafts().some((draft) => samePlace(draft, place));

/** The level that was open last, if it was not finished. */
export const lastDraft = (): DraftPlace | undefined => readDrafts()[0];

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []);

/** What the player left in this level, or undefined. Whatever the level no longer has is left out, because an update may have changed it. */
export function loadDraft(place: DraftPlace, level: Level): Pick<Draft, 'brief' | 'design' | 'hints' | 'opened'> | undefined {
  const saved = readDrafts().find((draft) => samePlace(draft, place));
  if (!saved || !isRecord(saved.brief)) return undefined;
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
    opened: texts(saved.opened),
  };
}
