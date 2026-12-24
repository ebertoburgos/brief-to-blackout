export type EdgeCase = 'restart' | 'popularVideo' | 'fullDatabase';

export interface Scenario {
  code: string;
  duration: number;
  /** Second at which each edge case shows its first warning sign. */
  events: { kind: EdgeCase; at: number }[];
}

export const FIRST_RUN = 'FIRST';
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomFrom(seed: string) {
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

/** The first run is fixed. Any other code always gives the same order and timing for that code. */
export function levelOneScenario(code: string): Scenario {
  const kinds: EdgeCase[] = ['restart', 'popularVideo', 'fullDatabase'];
  if (code === FIRST_RUN) {
    return { code, duration: 240, events: kinds.map((kind, index) => ({ kind, at: [40, 95, 160][index] })) };
  }
  const random = randomFrom(code);
  for (let index = kinds.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [kinds[index], kinds[other]] = [kinds[other], kinds[index]];
  }
  return {
    code,
    duration: 240,
    events: kinds.map((kind, index) => ({ kind, at: 30 + index * 62 + Math.floor(random() * 14) })),
  };
}
