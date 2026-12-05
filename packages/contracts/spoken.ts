/**
 * The 128 spoken-code words, copied from :core SpokenCode.WORDS (domain/Join.kt) so the Join screen can say
 * "✓ words recognised" while typing. tests/contracts.test.ts fails if this list drifts from the Kotlin one.
 * The core still decides: joinByCode normalises and refuses BAD_CODE itself.
 */
export const SPOKEN_WORDS: readonly string[] = `
aasman chai patang chand suraj tara badal barish hawa pani dariya pahar jungle phool patta
darakht seb aam kela anaar angoor tarbooz gajar aloo tamatar piyaz roti chawal daal doodh
lassi shehad cheeni namak mirch haldi kitab qalam kaghaz basta kursi mez darwaza khirki
chabi taala ghari chashma topi joota mozay chadar takia kambal diya chiragh lalten rassi
balti lota kashti gaari cycle rail jahaz pul sarak gali bazaar masjid school bagh maidan
shehar gaon nehar kuan khet bakri gaaye bhains ghora oont hiran sher cheetah bandar
tota maina bulbul kabootar morni machli titli makhi chiri baaz uqaab hathi khargosh billi
kutta lomri bhalu sona chandi lohay heera moti neela peela laal hara safaid kaala gulabi
ek do teen char paanch chay saat aath nau das sau hazar
`.trim().split(/\s+/);

/** UI-side hint only (same rule as SpokenCode.normalize): 3 known words + 2 digits. */
/** Levenshtein with adjacent transposition (optimal string alignment): "goan" → "gaon" is 1. Mirrors SpokenCode.editDistance. */
export function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const cost = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}

/** The closest list word within 2 edits, only if no other word ties: never guess (mirrors SpokenCode.nearest, core 9852161). */
export function nearestWord(word: string): string | null {
  const w = word.toLowerCase().trim();
  if (SPOKEN_WORDS.includes(w)) return w;
  const scored = SPOKEN_WORDS.map((x) => [x, editDistance(w, x)] as const).filter(([, n]) => n <= 2).sort((p, q) => p[1] - q[1]);
  if (!scored.length) return null;
  return scored.length > 1 && scored[1]![1] === scored[0]![1] ? null : scored[0]![0];
}

/** Every way to cut [letters] into exactly [n] list words ("laalaathsarak" → [["laal","aath","sarak"]]). */
function segmentations(letters: string, n: number): string[][] {
  if (n === 0) return letters ? [] : [[]];
  const out: string[][] = [];
  for (const w of SPOKEN_WORDS) if (letters.startsWith(w)) for (const rest of segmentations(letters.slice(w.length), n - 1)) out.push([w, ...rest]);
  return out;
}

/**
 * Field test 0.1.1: people type the code as "laal.aath.sarak.79", "LAAL AATH SARAK 79" or "laalaathsarak79".
 * Any separator and any case; run-together words are cut into list words only when exactly one cut fits
 * (never guess). [canonical] is the form the core accepts ("laal aath sarak 79"), null until complete.
 */
export function parseCode(input: string): { words: string[]; digits: string | null; canonical: string | null; ambiguous: boolean } {
  const tokens = input.toLowerCase().replace(/[·.,\-_/:;|]/g, ' ').trim().split(/\s+/).filter(Boolean)
    .flatMap((x) => { const m = /^([a-z]+)(\d+)$/.exec(x); return m ? [m[1]!, m[2]!] : [x]; });
  const letters = tokens.filter((x) => /^[a-z]+$/.test(x));
  const nums = tokens.filter((x) => /^\d+$/.test(x));
  const digits = nums.length === 1 && /^\d{2}$/.test(nums[0]!) && tokens[tokens.length - 1] === nums[0] ? nums[0]! : null;
  if (letters.length === 3 && letters.every((w) => SPOKEN_WORDS.includes(w))) {
    return { words: letters, digits, canonical: digits ? `${letters.join(' ')} ${digits}` : null, ambiguous: false };
  }
  if (letters.length >= 1 && letters.length < 3 && tokens.length === letters.length + nums.length) {
    const cuts = segmentations(letters.join(''), 3);
    if (cuts.length === 1) return { words: cuts[0]!, digits, canonical: digits ? `${cuts[0]!.join(' ')} ${digits}` : null, ambiguous: false };
    if (cuts.length > 1) return { words: letters, digits, canonical: null, ambiguous: true };
  }
  return { words: letters.filter((w) => SPOKEN_WORDS.includes(w)), digits, canonical: null, ambiguous: false };
}

export function looksLikeCode(input: string): { words: number; known: number; digits: boolean; complete: boolean; unknown: { word: string; near: string | null }[] } {
  const p = parseCode(input);
  if (p.canonical) return { words: 3, known: 3, digits: true, complete: true, unknown: [] };
  const parts = input.toLowerCase().replace(/[·.,\-_/]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const words = parts.slice(0, 3);
  const known = words.filter((w) => SPOKEN_WORDS.includes(w)).length;
  const digits = /^\d{2}$/.test(parts[3] ?? '');
  // A word still being typed (the last one, no space after it) is not judged yet.
  const typing = !/\s$/.test(input) && parts.length <= 3 ? parts.length - 1 : -1;
  const unknown = words.map((w, i) => ({ w, i })).filter(({ w, i }) => i !== typing && !SPOKEN_WORDS.includes(w)).map(({ w }) => ({ word: w, near: nearestWord(w) }));
  return { words: words.length, known, digits, complete: parts.length === 4 && known === 3 && digits, unknown };
}
