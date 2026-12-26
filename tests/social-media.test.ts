import { describe, expect, test } from 'vitest';
import type { Settings } from '../src/engine/component';
import { connect, disconnect, place, startDesign, type Design } from '../src/engine/design';
import type { Level } from '../src/engine/level';
import { checkDesign } from '../src/engine/wiring';
import liveFinal from '../src/scenarios/video-streaming/levels/live-final/level';
import finals from '../src/scenarios/video-streaming/levels/live-final/examples';
import scenario from '../src/scenarios/social-media';
import breakIn from '../src/scenarios/social-media/levels/break-in/level';
import guarded from '../src/scenarios/social-media/levels/break-in/examples';
import friends from '../src/scenarios/social-media/levels/only-for-friends/level';
import copies from '../src/scenarios/social-media/levels/only-for-friends/examples';
import midnight from '../src/scenarios/social-media/levels/midnight/level';
import evenings from '../src/scenarios/social-media/levels/midnight/examples';

describe('a line that goes around a guard', () => {
  const cases: [string, Level, Design, [string, string], string][] = [
    ['a load shedder at midnight', midnight, evenings.wins[1].design, ['people', 'app'], 'load shedder'],
    ['a load shedder during the match', liveFinal, finals.wins[1].design, ['viewers', 'app'], 'load shedder'],
    ['a web firewall', breakIn, guarded.wins[0].design, ['people', 'gateway'], 'web firewall'],
  ];
  test.each(cases)('is pointed out, and makes %s useless', (_, level, design, [from, to], guard) => {
    expect(checkDesign(level.kit, design).fine).toBe(true);
    const around = connect(level.kit, design, from, to);
    expect(checkDesign(level.kit, around)).toEqual({ blocking: false, fine: false, text: `Some requests go around your ${guard}` });
    expect(level.wrongParts(around)).toHaveLength(level.wrongParts(design).length + 1);
  });
  test('cannot stay when the load shedder is placed in front', () => {
    const without = place(midnight.kit, evenings.wins[0].design, 'shedder', { x: 0, y: 0 });
    const design = connect(midnight.kit, without, 'people', 'shedder');
    expect(checkDesign(midnight.kit, design).fine).toBe(true);
  });
});

test('a copy that does not hear about deleted posts is pointed out', () => {
  const [{ design }] = copies.wins;
  expect(checkDesign(friends.kit, design).fine).toBe(true);
  for (const [copy, name] of [['search', 'search index'], ['feeds', 'feed store']]) {
    const { fine, text } = checkDesign(friends.kit, disconnect(friends.kit, design, 'changes', copy));
    expect(fine).toBe(false);
    expect(text).toContain(name);
  }
});

test('every text on a card fits on it', async () => {
  for (const info of scenario.levels) {
    const { kit, start }: Level = (await info.load!()).default;
    for (const [id, type] of Object.entries(kit.components)) {
      const settings = type.fields.reduce<Settings[]>(
        (all, field) => {
          if (field.type === 'signals') return all;
          return all.flatMap((chosen) => {
            const choices = typeof field.choices === 'function' ? field.choices(chosen, start ?? startDesign(kit), id) : field.choices;
            return choices.map(({ value }) => ({ ...chosen, [field.key]: value }));
          });
        },
        [type.defaults],
      );
      for (const chosen of settings) {
        const text = type.describe(chosen, start ?? startDesign(kit), id);
        expect(text.length, `${info.id}: ${text}`).toBeLessThanOrEqual(22);
      }
    }
  }
});
