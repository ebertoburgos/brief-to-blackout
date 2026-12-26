import { describe, expect, test } from 'vitest';
import type { Settings } from '../src/engine/component';
import { configure, connect, disconnect, place, remove, startDesign, type Design } from '../src/engine/design';
import type { Level } from '../src/engine/level';
import { checkDesign } from '../src/engine/wiring';
import scenario from '../src/scenarios/payments';
import breakIn from '../src/scenarios/payments/levels/break-in/level';
import guarded from '../src/scenarios/payments/levels/break-in/examples';
import midnight from '../src/scenarios/payments/levels/midnight-sale/level';
import nights from '../src/scenarios/payments/levels/midnight-sale/examples';
import secrets from '../src/scenarios/payments/levels/secret-numbers/level';
import vaults from '../src/scenarios/payments/levels/secret-numbers/examples';

const SPOT = { x: 0, y: 0 };

describe('a line that goes around a guard', () => {
  const cases: [string, Level, Design, [string, string], string][] = [
    ['the web firewall of the vault', secrets, vaults.wins[1].design, ['shoppers', 'gateway'], 'web firewall'],
    ['the API gateway', secrets, vaults.wins[0].design, ['shoppers', 'app'], 'API gateway'],
    ['the web firewall during the break-in', breakIn, guarded.wins[0].design, ['shoppers', 'app'], 'web firewall'],
    ['the load shedder at midnight', midnight, nights.wins[1].design, ['shoppers', 'app'], 'load shedder'],
  ];
  test.each(cases)('is pointed out: %s', (_, level, design, [from, to], guard) => {
    expect(checkDesign(level.kit, design).fine).toBe(true);
    const around = connect(level.kit, design, from, to);
    expect(checkDesign(level.kit, around)).toEqual({ blocking: false, fine: false, text: `Some requests go around your ${guard}` });
  });
  test('cannot stay when the load shedder is placed in front', () => {
    const design = connect(midnight.kit, place(midnight.kit, nights.wins[0].design, 'shedder', SPOT), 'shoppers', 'shedder');
    expect(checkDesign(midnight.kit, design).fine).toBe(true);
  });
});

describe('a design that still has a hole says so', () => {
  const [{ design: vault }] = vaults.wins;
  const [{ design: guard }] = guarded.wins;
  const [{ design: night }] = nights.wins;
  const cases: [string, Level, Design, string][] = [
    ['no vault for card numbers', secrets, remove(secrets.kit, vault, 'cardVault'), 'your own database'],
    ['a vault that cannot reach the card company', secrets, disconnect(secrets.kit, vault, 'cardVault', 'link'), 'needs a line to Card company link'],
    ['no sign-in for the staff', breakIn, remove(breakIn.kit, guard, 'signIn'), 'a password opens every door'],
    ['payments wait, and there is no queue', midnight, remove(midnight.kit, night, 'queue'), 'there is no queue'],
    ['a queue that is never used', midnight, configure(night, 'app', { full: 'refuse' }), 'Your queue is never used'],
  ];
  test.each(cases)('%s', (_, level, design, text) => {
    const check = checkDesign(level.kit, design);
    expect(check.fine).toBe(false);
    expect(check.text).toContain(text);
  });
});

test('a backup of the last hour does not help against somebody who has waited', () => {
  const [{ design }] = guarded.wins;
  const step = breakIn.toDo.find(({ text }) => text.includes('your data can come back'))!;
  expect(step.done(design)).toBe(true);
  expect(step.done(configure(design, 'backups', { keep: 'last' }))).toBe(false);
});

test('every text on a card fits on it', async () => {
  for (const info of scenario.levels) {
    const { kit, start }: Level = (await info.load!()).default;
    const design = start ?? startDesign(kit);
    for (const [id, type] of Object.entries(kit.components)) {
      const settings = type.fields.reduce<Settings[]>(
        (all, field) => {
          if (field.type === 'signals') return all;
          return all.flatMap((chosen) => {
            const choices = typeof field.choices === 'function' ? field.choices(chosen, design, id) : field.choices;
            return choices.map(({ value }) => ({ ...chosen, [field.key]: value }));
          });
        },
        [type.defaults],
      );
      for (const chosen of settings) {
        const text = type.describe(chosen, design, id);
        expect(text.length, `${info.id}: ${text}`).toBeLessThanOrEqual(22);
      }
    }
  }
});
