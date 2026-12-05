/**
 * Monochrome line icons (24 x 24, 2 px stroke, round caps), drawn for LOSTLINK: no emoji anywhere in the UI.
 * Colour is always currentColor, so an icon is black on white, white on black, or red only where the role is danger.
 * An icon NEVER carries meaning alone (Nielsen #6 recognition, low-literacy users): it sits next to a text label and
 * is aria-hidden. Shapes stay distinct at 20 px so OK / out-of-range / SOS read without colour (colour-blind, sunlight).
 */
const P: Record<string, string> = {
  // navigation + chrome
  map: '<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/>',
  actions: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  activity: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  forward: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  locate: '<path d="M20.5 3.5 3.5 10.5l7 3 3 7z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  cross: '<path d="M7 7l10 10M17 7 7 17"/>',
  dots: '<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  speaker: '<path d="M4 9.5h4L13 5v14l-5-4.5H4z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M8 8a5.7 5.7 0 0 0 0 8M16 8a5.7 5.7 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a2.5 2.5 0 0 1 0-5h2.5"/>',
  megaphone: '<path d="M3.5 10v4h3l9 5V5l-9 5z"/><path d="M6.5 14l1.5 5.5h2.5L9.5 15"/><path d="M19 9.5a3.5 3.5 0 0 1 0 5"/>',
  template: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3 7.5a9.5 9.5 0 0 1 2.5-4M21 7.5a9.5 9.5 0 0 0-2.5-4"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  /** Alias names the markup may use. */
  'bell-ring': '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3 7.5a9.5 9.5 0 0 1 2.5-4M21 7.5a9.5 9.5 0 0 0-2.5-4"/>',
  battery: '<rect x="2.5" y="7" width="17" height="10" rx="2"/><path d="M22 10.5v3"/>',
  // templates
  bus: '<rect x="4" y="3.5" width="16" height="14" rx="2.5"/><path d="M4 11h16M8 21v-3.5M16 21v-3.5"/><circle cx="8" cy="14.3" r=".9"/><circle cx="16" cy="14.3" r=".9"/>',
  event: '<path d="M5 21V4M5 4.5h11l-2.5 4 2.5 4H5"/>',
  school: '<path d="m2.5 9 9.5-5 9.5 5-9.5 5z"/><path d="M6.5 11.2V16c1.5 1.5 3.5 2.3 5.5 2.3s4-.8 5.5-2.3v-4.8M21.5 9v5"/>',
  rescue: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 8v8M8 12h8"/>',
  car: '<path d="M5 16.5H3.5v-4l2-5h13l2 5v4H19"/><path d="M3.5 12.5h17"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/><path d="M9.5 16.5h5"/>',
  // actions
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  gather: '<circle cx="12" cy="12" r="2.2"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="m10 5 2-2 2 2M10 19l2 2 2-2M5 10l-2 2 2 2M19 10l2 2-2 2"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v7M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.5 15.6a1.5 1.5 0 0 1 2.3-1.9L8 16"/>',
  rest: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M12 3.5v2"/>',
  wait: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4 8 4.5 8 8.5s-8 4.5-8 8.5M16 3.5c0 4-8 4.5-8 8.5s8 4.5 8 8.5"/>',
  late: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
  together: '<circle cx="8" cy="8" r="2.8"/><circle cx="16" cy="8" r="2.8"/><path d="M3 20c0-2.8 2.2-5 5-5 1.6 0 3 .7 4 1.9 1-1.2 2.4-1.9 4-1.9 2.8 0 5 2.2 5 5"/>',
  landmark: '<path d="M3.5 20.5h17M5 20.5V10M9.5 20.5V10M14.5 20.5V10M19 20.5V10M3 9.5 12 4l9 5.5z"/>',
  child: '<circle cx="12" cy="6" r="2.5"/><path d="M8 11.5h8M12 9v6.5M9.5 21l2.5-5.5 2.5 5.5"/>',
  safe: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  water: '<path d="M12 3.5s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11z"/>',
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h4.5v-5h3v5H18V9.5"/>',
  lineup: '<circle cx="5.5" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18.5" cy="6" r="2"/><path d="M5.5 10v9M12 10v9M18.5 10v9"/>',
  buddy: '<circle cx="8" cy="7.5" r="2.6"/><circle cx="16" cy="7.5" r="2.6"/><path d="M4 20v-3.5a4 4 0 0 1 8 0V20M12 20v-3.5a4 4 0 0 1 8 0V20"/>',
  teacher: '<circle cx="9" cy="7.5" r="3"/><path d="M3 20.5c0-3.3 2.7-6 6-6 1.8 0 3.4.8 4.5 2"/><path d="M14.5 4.5h6.5v7h-6.5"/>',
  medical: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>',
  trapped: '<rect x="3.5" y="4" width="17" height="16" rx="1"/><path d="M3.5 9.5h17M3.5 15h17M9 4v5.5M15 9.5V15M9 15v5"/>',
  hazard: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  evac: '<path d="M5 21V4M5 4.5h12v8H5"/><path d="M9 4.5v8M13 4.5v8M5 8.5h12"/>',
  supplies: '<path d="M3.5 8 12 3.5 20.5 8v8.5L12 21l-8.5-4.5z"/><path d="M3.5 8 12 12.5 20.5 8M12 12.5V21"/>',
  coming: '<circle cx="14" cy="4.5" r="2"/><path d="m6 12 3.5-4.5h5l1.5 4 3 1.5M9.5 7.5 8.5 14l3.5 2.5V21M8.5 14 5 20.5"/>',
  stop: '<path d="M8 3.5h8L20.5 8v8L16 20.5H8L3.5 16V8z"/><path d="M8.5 12h7"/>',
  fuel: '<path d="M4.5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 13.5 5v15.5M3 20.5h12M4.5 10.5h9"/><path d="M13.5 8.5h2.5l2.5 3V17a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  slow: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17-4-4.5"/><path d="M3 17h18"/>',
  breakdown: '<path d="M14.5 6.5a4 4 0 0 0 5 5l-9 9a2.1 2.1 0 0 1-3-3l9-9a4 4 0 0 0-2-2z"/>',
  waiting: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M9.5 16.5v-9h3a3 3 0 0 1 0 6h-3"/>',
  // more UI glyphs (W4 markup pass)
  bolt: '<path d="M13 2.5 4.5 13.5h6.5l-1 8 8.5-11h-6.5z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  message: '<path d="M4 5.5h16v11H9l-5 4z"/>',
  bluetooth: '<path d="m7 7.5 10 9-5 4.5v-18l5 4.5-10 9"/>',
  airplane: '<path d="M10.5 3.5a1.5 1.5 0 0 1 3 0V9l7.5 4.5V16l-7.5-2.5V18l2.5 2v1.5L12 20.5l-4 1V20l2.5-2v-4.5L3 16v-2.5L10.5 9z"/>',
  gps: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  camera: '<path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h2.5l1.5-2.5h6l1.5 2.5H19A1.5 1.5 0 0 1 20.5 8v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><circle cx="12" cy="12.5" r="3.5"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM14 20.5h1M20.5 14v1"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  signal: '<path d="M4 20v-3M9 20v-6.5M14 20V10M19 20V5.5"/>',
  warning: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor"/>',
  relay: '<circle cx="4.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19.5" cy="12" r="2"/><path d="M6.5 12h3.5M14 12h3.5"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.5"/>',
  text: '<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  sos: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
};

export type IconName = keyof typeof P;

/** Inline SVG, aria-hidden: the text label next to it is what screen readers and low-literacy users rely on. */
export function icon(name: string, size = 22): string {
  const body = P[name] ?? P['dots']!;
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** present.ts action / template key → icon name. One place, so a new key without an icon falls back visibly to "dots". */
export const ICON_FOR: Record<string, IconName> = {
  trip: 'bus', event: 'event', school: 'school', rescue: 'rescue', convoy: 'car',
  leaving: 'clock', 'school.leaving': 'bus', meetup: 'pin', gather: 'gather', headcount: 'hand', 'school.headcount': 'hand',
  rest: 'rest', wait: 'wait', late: 'late', sos: 'sos', together: 'together', landmark: 'landmark', child: 'child',
  safe: 'safe', water: 'water', home: 'home', lineup: 'lineup', buddy: 'buddy', teacher: 'teacher', medical: 'medical',
  trapped: 'trapped', hazard: 'hazard', evac: 'evac', supplies: 'supplies', coming: 'coming', stop: 'stop', fuel: 'fuel',
  slow: 'slow', breakdown: 'breakdown', waiting: 'waiting',
};
