import type { Kit } from './component';
import type { Design } from './design';
import type { RunPlan } from './plan';
import type { Run } from './run';
import type { Score } from './score';
import type { Metrics } from './signal';

/** Something the client expects from the system. */
export interface Target {
  id: string;
  name: string;
  value: string;
  /** The value as it reads in the score, such as "Errors under 1%". */
  requirement: string;
  /** False when the player has to ask about it first. */
  known: boolean;
  /** Leave this out for a target that no signal shows, such as never losing data. */
  watch?: {
    signal: string;
    /** The title of the card that appears when the target is broken. */
    title: string;
    detail(metrics: Metrics): string;
    /** The signals of the places where the cause could be. */
    causes: string[];
    /** Something about the design that is worth questioning, and the part it is about. */
    question?(design: Design): { text: string; on: string } | undefined;
  };
}

/** What the engine needs to run and score a level. */
export interface LevelRules {
  kit: Kit;
  /** The most the design may cost per hour. */
  budget: number;
  targets: Target[];
  /** The share of all points that passes, from 0 to 1. Half of them if left out, and more in a hard level. */
  pass?: number;
  /** The name of each problem that can happen. A replay can have other ones than the first run, but as many. */
  problems: Record<string, string>;
  plan(code: string): RunPlan;
  /** The run that decides which targets the first design met: busy, but with little trouble. */
  trial: RunPlan;
  createRun(design: Design, plan: RunPlan): Run;
  /** Components that do a job they are unsuited to, or that could be removed without changing anything. */
  wrongParts(design: Design): string[];
}

export interface Question {
  id: string;
  text: string;
  answer: string;
  /** The target this answer reveals, if any. Some questions turn out not to matter. */
  reveals?: string;
}
export interface Risk {
  id: string;
  text: string;
  /** The problem this risk describes, if it is one that happens in this level. */
  problem?: string;
}

/** A sum the player makes before building, to know how much the system has to handle. */
export interface Estimate {
  question: string;
  /** Words between asterisks are shown in bold. */
  intro: string;
  /** The numbers the player gets, in order. `lead` is the text before a number. */
  given: { lead?: string; value: string; name: string }[];
  result: { lead: string; name: string };
  example: string;
  answer: number;
  options: { value: number; feedback: string }[];
  /** Follows a number on a button, such as "per second". */
  unit: string;
  /** The whole sum in one sentence, for the brief. */
  summary: string;
  /** How the answer is listed next to the targets. */
  target: string;
}

export interface Step {
  text: string;
  /** The same step in words for a touch screen, when `text` names a mouse action such as dragging. */
  touch?: string;
  /** The kind of component this step names. The board and the tray point at it, so leave it out when that would give the answer away. */
  on?: string;
  /** `opened` has the kinds of component whose settings the player has looked at. */
  done(design: Design, opened: ReadonlySet<string>): boolean;
}

export interface Lesson {
  missed: string;
  explanation: string;
  interview: string;
}

/** Everything in a level: what the client says, how it is scored, and what the player learns. */
export interface Level extends LevelRules {
  /**
   * A working design to start from. With it, the level continues from the design the player passed the level before with,
   * and this one is for players who skipped that level. Without it, the level starts empty.
   */
  start?: Design;
  mission: string;
  request: string;
  questionLimit: number;
  questions: Question[];
  estimate: Estimate;
  riskLimit: number;
  risks: Risk[];
  /** What to call the people who use the system. */
  users: { one: string; many: string };
  /** Teaches the controls, one message at a time. It never gives the answer away. */
  guide: Step[];
  /** Says what to do next, never whether the design is good. */
  toDo: Step[];
  /** What a component has to be good at, for the dialog that compares its types. */
  needs(kind: string, asked: string[]): { name: string; text: string }[];
  /** The most useful hint for the design as it stands. It points at a question, not at the answer. */
  hint(design: Design, run: Run | null): string;
  /** The time of day at a second of the run, for a level where the run stands for a longer time. */
  clock?(second: number): string;
  /** The one lesson that matters most, because a list of ten would teach nothing. */
  lesson(run: Run, firstDesign: Design, score: Score): Lesson;
  /** One or two sentences about a moment of the run, for the debrief. */
  describe(metrics: Metrics): string;
}
