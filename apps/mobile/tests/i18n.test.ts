// "No hard-coded UI text": every key exists in en, ro and ur; every template and action has all three labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGUES } from '../src/i18n.ts';
import { ACTION_LOOK, TEMPLATE_LOOK } from '../src/present.ts';
import { DEMO_TEMPLATES } from '../src/bridge/demo.ts';

test('ro and ur have every en key, none empty', () => {
  const keys = Object.keys(CATALOGUES.en);
  for (const l of ['ro', 'ur'] as const) {
    const missing = keys.filter((k) => !(CATALOGUES[l] as Record<string, string>)[k]?.trim());
    assert.deepEqual(missing, [], `${l} missing`);
  }
});
test('placeholders match across languages', () => {
  for (const [k, v] of Object.entries(CATALOGUES.en)) {
    const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    for (const l of ['ro', 'ur'] as const) assert.equal(ph((CATALOGUES[l] as Record<string, string>)[k]!), ph(v), `${l}.${k}`);
  }
});
test('every template and every action of every template has a look in 3 languages', () => {
  for (const t of DEMO_TEMPLATES) {
    const look = TEMPLATE_LOOK[t.key]; assert.ok(look, t.key);
    for (const a of t.actions) {
      const al = ACTION_LOOK[`${t.key}.${a.key}`] ?? ACTION_LOOK[a.key];
      assert.ok(al, `${t.key}.${a.key}`);
      for (const l of ['en', 'ro', 'ur'] as const) assert.ok(al.label[l].trim(), `${a.key}.${l}`);
    }
  }
});
