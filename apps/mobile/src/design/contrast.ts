/**
 * WCAG contrast — the same function and targets as pos-platform/packages/ui/src/contrast.ts:
 * body text >= 7:1, nothing below 4.5:1. Pairs are the role combinations LOSTLINK's screens actually use
 * (POS's sidebar pairs dropped: there is no sidebar on the phone). tests/contrast.test.ts checks Day, Night and Sunlight.
 */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) throw new Error(`not a #rrggbb colour: ${hex}`);
  const v = m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(v.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export interface TokenPair { readonly name: string; readonly fg: string; readonly bg: string; readonly min: 7 | 4.5 }

export const TOKEN_PAIRS: readonly TokenPair[] = [
  { name: 'Text', fg: 'ink', bg: 'surface', min: 7 },
  { name: 'Text on page', fg: 'ink', bg: 'bg', min: 7 },
  { name: 'Text 2', fg: 'ink-2', bg: 'surface', min: 7 },
  { name: 'Text 3', fg: 'ink-3', bg: 'bg', min: 4.5 },
  { name: 'Text 3 on card', fg: 'ink-3', bg: 'surface', min: 4.5 },
  { name: 'Primary button', fg: 'on-primary', bg: 'primary', min: 4.5 },
  { name: 'Secondary / amber alert', fg: 'on-secondary', bg: 'secondary', min: 4.5 },
  { name: 'Tertiary', fg: 'on-tertiary', bg: 'tertiary', min: 4.5 },
  { name: 'Online / in', fg: 'in-ink', bg: 'surface', min: 4.5 },
  { name: 'In button', fg: 'on-in', bg: 'in', min: 4.5 },
  { name: 'Out of range', fg: 'out-ink', bg: 'surface', min: 4.5 },
  { name: 'Out button / SOS overlay', fg: 'on-out', bg: 'out', min: 4.5 },
  { name: 'Warning', fg: 'warn', bg: 'warn-soft', min: 4.5 },
  { name: 'Selected', fg: 'primary-ink', bg: 'primary-soft', min: 4.5 },
  { name: 'Selected chip / headcount', fg: 'on-invert', bg: 'invert', min: 7 },
  { name: 'Online pill', fg: 'in-ink', bg: 'in-soft', min: 4.5 },
  { name: 'Out pill', fg: 'out-ink', bg: 'out-soft', min: 4.5 },
  { name: 'Note box', fg: 'primary-ink', bg: 'primary-soft', min: 4.5 },
  { name: 'Count badge', fg: 'on-out', bg: 'out', min: 4.5 },
  { name: 'Text on map', fg: 'ink', bg: 'map-bg', min: 7 },
  { name: 'Ring label on map', fg: 'ink-2', bg: 'map-bg', min: 4.5 },
  { name: 'Blue info overlay', fg: 'on-primary', bg: 'primary', min: 4.5 },
];
