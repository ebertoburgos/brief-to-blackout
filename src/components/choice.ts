import type { Field } from '../engine/component';

/** A setting with a few named choices that cost nothing. */
export const choice = (key: string, label: string, choices: Record<string, string>, seconds = 2): Field => ({
  type: 'select',
  key,
  label,
  changing: 'Changing',
  seconds,
  choices: () => Object.entries(choices).map(([value, name]) => ({ value, name })),
});
