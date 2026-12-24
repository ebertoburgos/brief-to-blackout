import type { IconName } from '../ui/Icon';
import type { Design, Position } from './design';
import type { Signal } from './signal';

export type Value = string | number | null | string[];
export type Settings = Record<string, Value>;

export interface Choice {
  value: string | number;
  name: string;
  note?: string;
}
/** One card in a dialog that compares the choices side by side. */
export interface Comparison extends Choice {
  goodAt: string;
  strugglesWith: string;
}

interface FieldBase {
  key: string;
  label: string;
  /** Shown while the change is on its way during a run, such as "Resizing". */
  changing: string;
  /** How long the change takes during a run. */
  seconds: number;
  /** Where data is kept. A new component starts with the default, because data takes time to move. */
  movesData?: boolean;
  /** The change waits until this is true. */
  ready?(live: Design, value: Value): boolean;
  shown?(settings: Settings): boolean;
}
/** A setting that the player can change. The settings panel is drawn from these. */
export type Field = FieldBase &
  (
    | { type: 'buttons'; choices(settings: Settings): Choice[] }
    | { type: 'select'; choices(settings: Settings, design: Design, id: string): Choice[] }
    /** Has no default. The component cannot start until the player has chosen. */
    | { type: 'compare'; title: string; choices: Comparison[] }
    | { type: 'signals'; slots: number }
  );

/** A building block: what it is called, what it costs and what can be set. */
export interface ComponentType {
  name: string;
  summary: string;
  icon: IconName;
  /** Lines run from a lower to a higher number. Leave it out for a component that takes no lines. */
  rank?: number;
  /** True when lines can start here. */
  sends?: boolean;
  /** Its settings do not open by themselves when it is placed, because the guide teaches how to open them. */
  staysClosed?: boolean;
  /** Already on the canvas, and cannot be removed. */
  fixed?: boolean;
  /** How many a design can hold. One if left out. */
  limit?: number;
  /** Where it goes when it is added with the keyboard. */
  spot: Position;
  defaults: Settings;
  fields: Field[];
  /** Seconds before a new one works during a run. */
  startSeconds: number;
  price(settings: Settings): number;
  /** Shown in the tray. */
  priceNote: string;
  /** One short line on its card. */
  describe(settings: Settings, design: Design, id: string): string;
  facts?(settings: Settings, estimate: number | null): { name: string; value: string }[];
  note?: string;
  /** For a component that takes no lines: a sentence that says how it works without them. */
  alone?: string;
  /** Something a later level unlocks. */
  locked?: { name: string; note: string };
}

export interface Connection {
  from: string;
  to: string;
}
/** A line that a level does something with, between two kinds of component. */
export interface Way extends Connection {
  /** What travels along it, as in "the events to add up". */
  carries: string;
  /**
   * A component needs at least one line in and one line out, if it has ways for them.
   * "needed" asks for this line in any case, and "optional" lets both components work without it.
   * "taken" is needed at its end only, as a database works well without a copy of it.
   */
  rule?: 'needed' | 'optional' | 'taken';
}
export interface Check {
  /** The run cannot start until this is fixed. */
  blocking: boolean;
  text: string;
}

/** The components a level offers, and the rules for connecting them. */
export interface Kit {
  /** In the order of the tray. */
  components: Record<string, ComponentType>;
  signals: Record<string, Signal>;
  /** Every line that means something here. The player is told when a line is missing, or does nothing. */
  ways?: Way[];
  /** What else changes when a line is drawn or removed. */
  connected?(design: Design, link: Connection): Design;
  disconnected?(design: Design, link: Connection): Design;
  /** True when removing the component would delete data the system is using. */
  holdsData?(design: Design, id: string): boolean;
  /** Checks wiring only. It never comments on whether the design is good. */
  check(design: Design): Check;
}
