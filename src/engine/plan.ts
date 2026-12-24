/** The problems of one run, and when each one starts. */
export interface RunPlan {
  code: string;
  duration: number;
  /** The second at which each problem shows its first warning sign. */
  events: { kind: string; at: number }[];
}

export const FIRST_RUN = 'FIRST';
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomFrom(seed: string) {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function newRunCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join('');
}

/**
 * The plan of a level with a few problems in four minutes: three, and up to five in the hardest level. The first run uses the given times.
 * Any other code draws its problems from these and the `others`, and always gives the same ones, order and timing.
 */
export function planRun(code: string, first: RunPlan['events'], others: string[] = []): RunPlan {
  const duration = 240;
  if (code === FIRST_RUN) return { code, duration, events: first };
  const kinds = [...first.map((event) => event.kind), ...others];
  const random = randomFrom(code);
  const apart = Math.floor(186 / first.length);
  for (let index = kinds.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [kinds[index], kinds[other]] = [kinds[other], kinds[index]];
  }
  return { code, duration, events: kinds.slice(0, first.length).map((kind, index) => ({ kind, at: 30 + index * apart + Math.floor(random() * 14) })) };
}
