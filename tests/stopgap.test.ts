import { expect, test } from 'vitest';
import { stolenPasswords } from '../src/components/attacks';
import type { Kit } from '../src/engine/component';
import { IncidentRun } from '../src/engine/incidents';

const kit: Kit = { components: {}, signals: {}, check: () => ({ blocking: false, text: '' }) };

class Attacked extends IncidentRun {
  protected readonly complaintTexts = {};
  protected readonly incidents = { passwords: stolenPasswords({ on: 'app', seenBy: ['signIns'] }) };
  constructor() {
    super(kit, { parts: {}, connections: [] }, { code: 'TEST', duration: 200, events: [{ kind: 'passwords', at: 10 }] });
  }
  override watching() {
    return true;
  }
  protected advance() {}
  protected measure() {
    return { requests: 0, speedMs: 0, errorRate: 0 };
  }
  protected breaches() {
    return [];
  }
  protected feelings() {
    return [];
  }
  wait(until: number) {
    while (this.time < until) this.step();
    return this.problems[0];
  }
}
const outcome = (run: Attacked) => run.moments[0]?.outcome;

test('a stopgap holds an attack back for a while, and then it returns', () => {
  const run = new Attacked();
  run.wait(12);
  run.act('stopgap passwords');
  expect(run.wait(25)).toMatchObject({ failing: false, secondsLeft: 15 });
  expect(run.problems[0].note).toContain('for now');
  expect(run.wait(41)).toMatchObject({ failing: true, secondsLeft: null });
  run.wait(200);
  expect(outcome(run)).toBe('missed');
});

test('a stopgap leaves time to close the hole', () => {
  const run = new Attacked();
  run.wait(18);
  run.act('stopgap passwords');
  run.wait(24);
  run.act('secondProof');
  expect(run.wait(40)).toBeUndefined();
  run.wait(200);
  expect(outcome(run)).toBe('handled');
});

test('a stopgap alone does not solve an attack that has hurt already', () => {
  const run = new Attacked();
  run.wait(30);
  run.act('stopgap passwords');
  run.wait(200);
  expect(outcome(run)).not.toBe('handled');
});
