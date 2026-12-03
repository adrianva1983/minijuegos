import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const appFiles = () =>
  [
    'index.html',
    'styles.css',
    'manifest.webmanifest',
    ...walk(join(ROOT, 'src')).map((p) => relative(ROOT, p)),
    ...walk(join(ROOT, 'icons')).map((p) => relative(ROOT, p)),
  ].map((p) => p.replaceAll('\\', '/'));

function precacheList() {
  const src = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const m = src.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(m, 'sw.js must declare const ASSETS = [...]');
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

test('service worker precaches every app file', () => {
  const listed = new Set(precacheList().map((p) => p.replace(/^\.\//, '')));
  const missing = appFiles().filter((f) => !listed.has(f));
  assert.deepEqual(missing, []);
});

test('every precached file exists', () => {
  for (const p of precacheList()) {
    const rel = p.replace(/^\.\//, '');
    if (rel === '') continue;
    assert.ok(existsSync(join(ROOT, rel)), `missing ${rel}`);
  }
});
