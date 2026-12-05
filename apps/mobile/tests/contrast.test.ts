// Same gate as POS tokens.test.ts: every pair meets its target, in Day, Night AND Sunlight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOKEN_PAIRS, contrastRatio } from '../src/design/contrast.ts';

const CSS = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
function block(selector: string): Map<string, string> {
  const at = CSS.indexOf(`${selector}{`);
  assert.ok(at >= 0, `no block ${selector}`);
  const body = CSS.slice(at, CSS.indexOf('}', at));
  return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}
const DAY = block(':root');
const THEMES = { Day: DAY, Night: new Map([...DAY, ...block('html[data-theme=dark]')]), Sunlight: new Map([...DAY, ...block('html[data-theme=sun]')]) };

test('monochrome: black and white roles, red only for danger', () => {
  assert.equal(DAY.get('surface'), '#ffffff'); assert.equal(DAY.get('primary'), '#0a0a0a');
  assert.equal(DAY.get('in'), '#0a0a0a'); assert.equal(DAY.get('out'), '#c8102e'); assert.equal(DAY.get('warn'), '#0a0a0a');
  // No hue anywhere except --out*: every other colour token is a grey (r = g = b) in all three themes.
  for (const [theme, vars] of Object.entries(THEMES)) for (const [k, v] of vars) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(v);
    if (!m || k.startsWith('out')) continue;
    assert.ok(m[1] === m[2] && m[2] === m[3], `${theme}: --${k} ${v} is not grey`);
  }
});
for (const [theme, vars] of Object.entries(THEMES)) {
  for (const p of TOKEN_PAIRS) {
    test(`${theme}: ${p.name} (--${p.fg} on --${p.bg}) >= ${p.min}:1`, () => {
      const r = contrastRatio(vars.get(p.fg)!, vars.get(p.bg)!);
      assert.ok(r >= p.min, `${r.toFixed(2)}:1`);
    });
  }
}
// Field test 0.1.1 on 3 phones (Ihsan): 17/19 px was too big; the floor is now 15 px, Urdu 17 px (Large: 17 / 19).
test('text floor: >= 15 px, Urdu >= 17 px', () => {
  assert.match(CSS, /--fs:15px/); assert.match(CSS, /html\[lang=ur\]\{[^}]*--fs:17px/);
});
