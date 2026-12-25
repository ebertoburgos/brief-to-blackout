import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import examples from '../src/scenarios/video-streaming/levels/launch/examples';
import level from '../src/scenarios/video-streaming/levels/launch/level';
import { clearDraft, hasDraft, lastDraft, loadDraft, saveDraft, type Draft } from '../src/storage/draft';

const place = { scenario: 'video-streaming', level: 'launch', code: 'FIRST' };
const draft: Draft = { ...place, brief: { asked: ['restart'], estimate: 20, risks: ['full'] }, design: examples.wins[0].design, hints: ['Look at the disk.'], opened: ['app'] };
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

test('an open level comes back with its brief, design and used hints', () => {
  saveDraft(draft);
  expect(loadDraft(place, level)).toEqual({ brief: draft.brief, design: draft.design, hints: draft.hints, opened: ['app'] });
});
test('another level or run code starts from the beginning', () => {
  saveDraft(draft);
  expect(loadDraft({ ...place, level: 'first-crowd' }, level)).toBeUndefined();
  expect(loadDraft({ ...place, code: 'ABCDE' }, level)).toBeUndefined();
  clearDraft();
  expect(loadDraft(place, level)).toBeUndefined();
});
test('questions, risks and components that no longer exist are left out', () => {
  const parts = { ...draft.design!.parts, gone: { kind: 'gone', position: { x: 0, y: 0 }, settings: {} } };
  saveDraft({ ...draft, brief: { asked: ['restart', 'gone'], estimate: 7, risks: ['gone'] }, design: { ...draft.design!, parts } });
  const loaded = loadDraft(place, level)!;
  expect(loaded.brief).toEqual({ asked: ['restart'], estimate: null, risks: [] });
  expect(loaded.design).toEqual(draft.design);
});
test('a damaged draft is ignored', () => {
  for (const saved of ['{', 'null', '[]', '"text"', JSON.stringify({ ...place, brief: 4 })]) {
    store.set('brief-to-blackout-draft', saved);
    expect(loadDraft(place, level)).toBeUndefined();
  }
});
test('every level that was left keeps its own design, and the last one comes first', () => {
  const second = { ...draft, level: 'first-crowd' };
  saveDraft(draft);
  saveDraft(second);
  expect(hasDraft(place)).toBe(true);
  expect(lastDraft()).toMatchObject({ level: 'first-crowd' });
  clearDraft(second);
  expect(lastDraft()).toMatchObject(place);
  expect(hasDraft(second)).toBe(false);
});
test('the one draft of an older version is kept', () => {
  const { opened: _, ...old } = draft;
  store.set('brief-to-blackout-draft', JSON.stringify(old));
  expect(loadDraft(place, level)).toEqual({ brief: draft.brief, design: draft.design, hints: draft.hints, opened: [] });
});
