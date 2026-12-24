import { expect, test } from 'vitest';

const files = import.meta.glob<string>('../src/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });

/** The folder of each file that a file imports, seen from src/. */
function imports(path: string, code: string): string[] {
  return [...code.matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)].map(([, target]) =>
    new URL(target, `file:///${path.replace('../src/', '')}`).pathname.slice(1),
  );
}
const all = Object.entries(files).map(([path, code]) => ({ path: path.replace('../src/', ''), targets: imports(path, code) }));

test('shared code never imports a scenario', () => {
  const shared = all.filter(({ path }) => !path.startsWith('scenarios/'));
  expect(shared.length).toBeGreaterThan(20);
  for (const { path, targets } of shared)
    for (const target of targets) expect(`${path} -> ${target}`).not.toMatch(/-> scenarios\/(?!format$).+/);
});

test('scenarios never import each other', () => {
  for (const { path, targets } of all) {
    const [root, own, ...inside] = path.split('/');
    if (root !== 'scenarios' || inside.length === 0) continue;
    for (const target of targets) if (target.startsWith('scenarios/')) expect([own, 'format']).toContain(target.split('/')[1]);
  }
});

test('the engine and the building blocks import nothing that needs a browser', () => {
  for (const [path, code] of Object.entries(files))
    if (/src\/(engine|components)\//.test(path)) expect(code, path).not.toMatch(/^import (?!type).*(ui|screens|react)/m);
});
