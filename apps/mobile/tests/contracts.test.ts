// Drift guards between the TS side and :core (the Kotlin source is the truth).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPOKEN_WORDS } from '../../../packages/contracts/spoken.ts';
import { DEMO_TEMPLATES } from '../src/bridge/demo.ts';

const core = (p: string) => readFileSync(new URL(`../android/core/src/main/kotlin/pk/lostlink/core/${p}`, import.meta.url), 'utf8');

test('spoken words = SpokenCode.WORDS', () => {
  const src = core('domain/Join.kt');
  const kt = src.slice(src.indexOf('"""') + 3, src.indexOf('"""', src.indexOf('"""') + 3)).trim().split(/\s+/);
  assert.deepEqual([...SPOKEN_WORDS], kt);
  assert.equal(SPOKEN_WORDS.length, 128);
});
test('demo templates = Templates.kt (ids, keys, kinds, priorities, timers)', () => {
  const src = core('domain/Templates.kt');
  const shared: Record<string, string> = {};
  for (const m of src.matchAll(/val (\w+) = (Action\([^)]*\))/g)) shared[m[1]!] = m[2]!;
  for (const t of DEMO_TEMPLATES) {
    const m = new RegExp(`Template\\(${t.id}, "${t.key}", separationMin = (\\d+), radiusM = (\\d+), actions = listOf\\(([\\s\\S]*?)\\)\\)\\n`).exec(src);
    assert.ok(m, t.key);
    assert.equal(Number(m[1]), t.separationMin); assert.equal(Number(m[2]), t.radiusM);
    const items = m[3]!.split(/,\s*(?=Action\(|[A-Z]+\b(?!\.))/).map((s) => s.trim()).filter(Boolean);
    const acts = items.map((s) => shared[s] ?? s).map((s) => /Action\((\d+), "(\w+)", ActionKind\.(\w+), Priority\.(\w+)\)/.exec(s)!)
      .map((x) => ({ id: Number(x[1]), key: x[2], kind: x[3], priority: x[4] }));
    assert.deepEqual(acts, t.actions, t.key);
  }
});

test('nearest code word mirrors SpokenCode.nearest (R7): ≤2 edits, no ties, never guess', async () => {
  const { nearestWord, editDistance, looksLikeCode } = await import('../../../packages/contracts/spoken.ts');
  assert.equal(editDistance('goan', 'gaon'), 1, 'adjacent swap is one edit');
  assert.equal(nearestWord('goan'), 'gaon');
  assert.equal(nearestWord('patng'), 'patang');
  assert.equal(nearestWord('chai'), 'chai');
  assert.equal(nearestWord('xyzzyq'), null);
  assert.deepEqual(looksLikeCode('aasman goan patang 47').unknown, [{ word: 'goan', near: 'gaon' }]);
  assert.deepEqual(looksLikeCode('aasman cha').unknown, [], 'the word being typed is not judged yet');
});
