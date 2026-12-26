import { describe, expect, test } from 'vitest';
import type { Kit } from '../src/engine/component';
import { remove, type Design } from '../src/engine/design';
import type { Example, Examples } from '../src/engine/examples';
import { judgeTargets } from '../src/engine/judge';
import type { Level } from '../src/engine/level';
import { FIRST_RUN } from '../src/engine/plan';
import { scoreRun, starLevels } from '../src/engine/score';
import { scenarios } from '../src/scenarios';
import template from '../src/scenarios/_template';

const examples = import.meta.glob<Examples>('../src/scenarios/*/levels/*/examples.ts', { eager: true, import: 'default' });
/** The template is tested too, so that a copy of it always starts from something that works. */
const ready = [...scenarios, template].flatMap((scenario) => scenario.levels.filter((info) => info.load).map((info) => ({ scenario, info })));

const codes = ['ABCDE', 'QWERT', 'ZZZ99', 'K3M7P', 'H2H2H', 'TR4FF'];

function play(level: Level, { design, play }: Example, code: string) {
  const act = play?.();
  const run = level.createRun(design, level.plan(code));
  while (!run.finished) {
    run.step();
    act?.(run);
  }
  return scoreRun(level, run, design, 0);
}
const report = (name: string, lines: { text: string; points: number }[]) =>
  `${name}\n${lines.map((line) => `${line.points} ${line.text}`).join('\n')}`;

/** The same parts and lines, with the settings that nobody has looked at yet. */
const bare = (kit: Kit, design: Design): Design => ({
  ...design,
  parts: Object.fromEntries(Object.entries(design.parts).map(([id, part]) => [id, { ...part, settings: { ...kit.components[part.kind].defaults, ...('type' in part.settings && { type: part.settings.type }) } }])),
});

describe.each(ready)('$scenario.id/$info.id', async ({ scenario, info }) => {
  const level: Level = (await info.load!()).default;
  const { wins, fails } = examples[`../src/scenarios/${scenario.id}/levels/${info.id}/examples.ts`];
  const [pass] = starLevels(level);

  test('has at least two good answers and one typical mistake', () => {
    expect(wins.length).toBeGreaterThanOrEqual(2);
    expect(fails.length).toBeGreaterThanOrEqual(1);
  });

  test.each(wins)('good: $name earns three stars, and passes in any order', (example) => {
    const { stars, lines } = play(level, example, FIRST_RUN);
    expect(stars, report(example.name, lines)).toBe(3);
    for (const code of codes) {
      const other = play(level, example, code);
      expect(other.total, report(`${example.name}, ${code}`, other.lines)).toBeGreaterThanOrEqual(pass);
    }
  });

  test.each(fails)('mistake: $name does not pass', (example) => {
    const { total, lines } = play(level, example, FIRST_RUN);
    expect(total, report(example.name, lines)).toBeLessThan(pass);
  });

  test.each(wins.filter((example) => example.play))('$name does not pass when nobody looks after it', ({ name, design }) => {
    const { total, lines } = play(level, { name, design }, FIRST_RUN);
    expect(total, report(name, lines)).toBeLessThan(pass);
  });

  test.runIf(level.start)('its ready-made design runs, but does not pass by itself', () => {
    const start = level.start!;
    expect(level.kit.check(start).blocking).toBe(false);
    expect(play(level, { name: 'ready-made', design: start }, FIRST_RUN).total).toBeLessThan(pass);
  });

  test('has no target that every design meets', () => {
    const designs = [...fails.map(({ design }) => design), ...wins.flatMap(({ design }) => [bare(level.kit, design), ...Object.keys(design.parts).map((id) => remove(level.kit, design, id))]), ...(level.start ? [level.start] : [])];
    const missed = new Set(designs.flatMap((design) => Object.entries(judgeTargets(level, design)).flatMap(([id, met]) => (met ? [] : [id]))));
    expect([...missed].sort()).toEqual(level.targets.map(({ id }) => id).sort());
  });

  test('refers only to things that exist', () => {
    const { kit, targets, questions, risks, problems } = level;
    const targetIds = targets.map(({ id }) => id);
    for (const { reveals } of questions) if (reveals) expect(targetIds).toContain(reveals);
    for (const { problem } of risks) if (problem) expect(Object.keys(problems)).toContain(problem);
    for (const { watch } of targets) for (const signal of watch ? [watch.signal, ...watch.causes] : []) expect(kit.signals).toHaveProperty(signal);
    for (const { on } of Object.values(kit.signals)) expect(kit.components).toHaveProperty(on);
    const drawn = [FIRST_RUN, ...codes, ...Array.from({ length: 40 }, (_, index) => `CODE${index}`)].map((code) => level.plan(code).events);
    for (const events of drawn) {
      expect(events.length).toBe(drawn[0].length);
      expect(new Set(events.map(({ kind }) => kind)).size).toBe(events.length);
    }
    expect([...new Set(drawn.flat().map(({ kind }) => kind))].sort()).toEqual(Object.keys(problems).sort());
    for (const target of targets.filter((item) => !item.known)) expect(questions.map(({ reveals }) => reveals)).toContain(target.id);
    expect(level.estimate.options.map(({ value }) => value)).toContain(level.estimate.answer);
  });
});
