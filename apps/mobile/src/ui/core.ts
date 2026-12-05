/**
 * UI kernel (L1): the screen state, navigation, rendering and the small helpers every screen uses.
 * Screens are functions that return HTML (the prototype v2 approach, kept for a 1:1 port).
 * Data comes only from the core's state snapshot (StateDto) through api.ts — no geo maths here.
 */
import { icon } from './icons.ts';
import type { EventDto, MemberDto, Result, SavedGroupDto, StateDto, TemplateDto, TrailPointDto } from '../../../../packages/contracts/index.ts';
import { getLang, t, type Key, type Lang } from '../i18n.ts';

export type Theme = 'auto' | 'light' | 'dark' | 'sun';
export type Overlay =
  | { kind: 'lost'; idx: number; atMs: number }
  | { kind: 'sosin'; origin: number; seq: number }
  | { kind: 'action'; origin: number; seq: number; actionId: number; param: number; priority: string }
  | { kind: 'ring'; origin: number; seq: number }
  | { kind: 'rollcall'; origin: number; seq: number };

/** Screen state: what is shown. Not domain state (that is [S], pushed by the core). */
export const ui = {
  screen: 'startup', theme: 'auto' as Theme, lang: 'en' as Lang, size: 'normal' as 'normal' | 'large', onboarded: false,
  sel: null as number | null, q: '', filter: 'all' as 'all' | 'lost' | 'relayed' | 'pause',
  headingUp: false, fitAll: true, layersOpen: false, heading: null as number | null, sheetOpen: true,
  sheet: 'min' as 'min' | 'half' | 'full', sheetDragH: null as number | null,
  /** The map's real drawing box, measured after each render: size, and the band left between the top overlay and the sheet. */
  mapBox: { w: 360, h: 600, top: 230, bottom: 540 },
  // setup
  tplKey: 'trip', groupName: '', myName: '', spoken: false, code: '', codeGroup: '', invite: '', busy: false, scanning: false, cam: '' as '' | 'denied' | 'none',
  permMissing: [] as string[],
  // actions
  actionId: 0, minutes: 15, count: 1, rollSeq: null as number | null, rollResult: null as Record<string, string> | null,
  ringSeq: null as number | null, actFilter: 'all' as 'all' | 'alerts' | 'actions', activitySeenAt: 0,
  trail: null as { idx: number; points: TrailPointDto[] } | null, findSamples: [] as { at: number; d: number }[],
  // chrome
  overlays: [] as Overlay[], modal: null as null | 'leave' | 'demo' | 'confirm' | 'legend' | 'exit', toast: '' , holding: false,
  toastFix: null as null | { label: string; attrs: string },
  // flow: startup, My groups, invite, guide
  saved: [] as SavedGroupDto[], startupLine: 'stStarting' as Key, startupProblem: false, switching: false, creating: false,
  inviteTab: 'join' as 'app' | 'join', guideStep: 0, guided: false, joinedAt: 0,
  pinOffered: false, pinUnsupported: false,
  confirm: null as null | { text: string; yes: string; danger: boolean },
};

/** Latest snapshot from the core, and the templates (data from :core Templates.kt). */
export let S: StateDto = { serviceRunning: false, group: null };
export let TPLS: TemplateDto[] = [];
export let SIMULATED = false;
export function setState(s: StateDto): void { S = s; }
export function setTemplates(x: TemplateDto[]): void { TPLS = x; }
export function setSimulated(v: boolean): void { SIMULATED = v; }

// ---------------------------------------------------------------- helpers

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** Digits always in .num: Inter, tabular, LTR-isolated, never mirrored (POS rule). */
export const num = (x: string | number): string => `<span class="num">${x}</span>`;
export const fmtDist = (m: number | null | undefined): string =>
  m === null || m === undefined ? '—' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
export const dir8 = (b: number | null | undefined): string =>
  b === null || b === undefined ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((b % 360) + 360) % 360) / 45) % 8]!;
export function ago(atMs: number): string {
  const s = Math.max(0, Math.round((Date.now() - atMs) / 1000));
  if (s < 5) return t('now');
  return s < 60 ? `${num(s + t('sec'))} ${t('ago')}` : `${num(Math.round(s / 60))} ${t('min')} ${t('ago')}`;
}
export const isUr = (): boolean => getLang() === 'ur';
/** "Go into" chevron, mirrored for Urdu (RTL). */
export const chev = (): string => `<span class="flip">${icon('chevron', 18)}</span>`;
/** Re-size an icon() SVG (look.ic is drawn at 22 px). */
export const sized = (svg: string, n: number): string => svg.replace(/width="\d+" height="\d+"/, `width="${n}" height="${n}"`);

export const tpl = (): TemplateDto | undefined => TPLS.find((x) => x.key === (S.group?.template ?? ui.tplKey));
export const roster = (): MemberDto[] => S.roster ?? [];
export const member = (idx: number | null): MemberDto | undefined => roster().find((m) => m.idx === idx);
export const myIdx = (): number => S.group?.myIdx ?? -1;
export function nameOf(idx: number | null | undefined): string {
  if (idx === null || idx === undefined) return '';
  if (idx === myIdx()) return esc(S.group?.myName || t('you'));
  const n = member(idx)?.name;
  return n ? esc(n) : t('unknownMember', { n: num(idx) });
}
export const firstName = (idx: number): string => nameOf(idx).split(' ')[0] ?? '';
export const initials = (idx: number): string => {
  const n = member(idx)?.name ?? (idx === myIdx() ? S.group?.myName : null);
  if (!n) return '#';
  const w = n.trim().split(/\s+/);
  return esc(w.length > 1 ? (w[0]![0]! + w[1]![0]!).toUpperCase() : [...n.trim()].slice(0, 2).join(''));
};
export const myEvents = (type: EventDto['type']): EventDto[] => (S.events ?? []).filter((e) => e.origin === myIdx() && e.type === type);
export const eventOf = (origin: number, seq: number): EventDto | undefined => (S.events ?? []).find((e) => e.origin === origin && e.eventSeq === seq);

export function counts() {
  const o = roster();
  return {
    here: o.filter((m) => m.status === 'OK').length + 1, total: o.length + 1,
    lost: o.filter((m) => m.status === 'LOST').length, stale: o.filter((m) => m.status === 'STALE').length,
    direct: o.filter((m) => m.status === 'OK' && m.hops === 0).length + 1, relayed: o.filter((m) => m.status !== 'LOST' && m.hops > 0).length,
  };
}

/** A refusal in plain words (POS U5), never the code. */
export function errText(r: Result<unknown>): string {
  if (r.ok) return '';
  const k = `err_${r.code}` as Key;
  return t(k) === k ? t('err_INTERNAL') : t(k);
}

// ---------------------------------------------------------------- screens, handlers, rendering

export type Screen = { html: () => string; live?: boolean; tab?: string };
export const SCREENS: Record<string, Screen> = {};
const HANDLERS: Record<string, (arg: string, el: HTMLElement) => void | Promise<void>> = {};
export function screen(id: string, s: Screen): void { SCREENS[id] = s; }
export function on(name: string, fn: (arg: string, el: HTMLElement) => void | Promise<void>): void { HANDLERS[name] = fn; }

let overlayHtml: () => string = () => '';
let modalHtml: () => string = () => '';
export function setLayers(o: () => string, m: () => string): void { overlayHtml = o; modalHtml = m; }

/** Screens that make sense before joining a group; every other screen needs one. */
const NO_GROUP_OK = new Set(['startup', 'welcome', 'consent', 'guide', 'groups', 'templates', 'tpldetail', 'join', 'joinconfirm', 'design', 'shareapp', 'settings', 'limits', 'bridge']);

const root = (): HTMLElement => document.getElementById('app')!;

export function applyLook(): void {
  const h = document.documentElement;
  h.dataset.theme = ui.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : ui.theme; h.dataset.size = ui.size; h.lang = ui.lang === 'ur' ? 'ur' : 'en';
  h.dir = ui.lang === 'ur' ? 'rtl' : 'ltr';
}

/** Redraw, keeping focus, caret and scroll positions (the prototype's renderKeep, generalised). */
let lastHtml = '';
let lastScreen = '';
/** True while a finger is down or a scroll is still moving (cleared 800 ms after): timer redraws wait. */
let touching = false;
let touchTimer = 0;
const touchEnd = (): void => { clearTimeout(touchTimer); touchTimer = window.setTimeout(() => { touching = false; }, 800); };

export function render(): void {
  if (ui.holding) return;
  applyLook();
  const r = root();
  const active = document.activeElement as HTMLInputElement | null;
  const focusId = active && r.contains(active) ? active.id : '';
  const caret = focusId && 'selectionStart' in active! ? active!.selectionStart : null;
  const scrolls = [...r.querySelectorAll<HTMLElement>('[data-keep-scroll]')].map((el) => [el.dataset.keepScroll!, el.scrollTop] as const);
  // Same screen: every scrollable area keeps its place, not only the ones marked data-keep-scroll (field test 0.1.1).
  const sameScreen = lastScreen === ui.screen;
  const areas = sameScreen ? [...r.querySelectorAll<HTMLElement>('.body,.scroll')].map((el) => el.scrollTop) : [];
  if (!S.group && !NO_GROUP_OK.has(ui.screen)) ui.screen = ui.onboarded ? 'groups' : 'welcome';   // left, expired or fresh start
  const sc = SCREENS[ui.screen] ?? SCREENS.welcome!;
  const html = sc.html() + overlayHtml() + modalHtml() + (ui.toast ? `<div class="toast" role="status">${ui.toast}${ui.toastFix ? ` <button class="btn" style="min-height:40px;margin-inline-start:8px" ${ui.toastFix.attrs}>${ui.toastFix.label}</button>` : ''}</div>` : '');
  if (html === lastHtml && sameScreen) return;   // nothing changed: leave the DOM (and touch momentum) alone
  lastHtml = html; lastScreen = ui.screen;
  r.innerHTML = html;
  for (const f of afterRender) f();
  if (sameScreen) r.querySelectorAll<HTMLElement>('.body,.scroll').forEach((el, i) => { if (areas[i] !== undefined) el.scrollTop = areas[i]!; });
  for (const [k, top] of scrolls) { const el = r.querySelector<HTMLElement>(`[data-keep-scroll="${k}"]`); if (el) el.scrollTop = top; }
  if (focusId) {
    const n = document.getElementById(focusId) as HTMLInputElement | null;
    if (n) { n.focus(); if (caret !== null && caret !== undefined) try { n.setSelectionRange(caret, caret); } catch { /* not a text input */ } }
  }
}

/** Ticks from the core redraw only screens that show live data, and never mid-typing on a setup form. */
/** Screens may measure the drawn DOM and ask for one more render (the map fits itself to the visible band). */
export const afterRender: (() => void)[] = [];

export function renderLive(): void {
  if (touching) return;   // a timer redraw mid-scroll kills the momentum; alerts call render() directly and are not held
  if (ui.overlays.length || SCREENS[ui.screen]?.live) render();
}

export function go(id: string, push = true): void {
  ui.screen = id;
  if (id === 'activity') ui.activitySeenAt = Date.now();
  if (push) history.pushState({ s: id }, '', `#${id}`);
  render();
  root().querySelector('.body')?.scrollTo(0, 0);
}

let toastTimer = 0;
/** One line of plain words; [fix] adds the one button that solves it, where there is one (Nielsen #9). */
export function toast(msg: string, fix: { label: string; attrs: string } | null = null): void {
  ui.toast = msg; ui.toastFix = fix; render();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { ui.toast = ''; ui.toastFix = null; render(); }, fix ? 6000 : 3200);
}
/** A refusal as words plus its fix: Bluetooth/permission → start the radio (asks again), expired → join again. */
export function failToast(r: Result<unknown>): void {
  if (r.ok) return;
  const fix = /BLUETOOTH|BT_OFF/.test(r.code) ? { label: t('fixTurnOn'), attrs: 'data-on="startRadio"' }
    : /PERMISSION/.test(r.code) ? { label: t('fixAllow'), attrs: 'data-on="startRadio"' }
    : r.code === 'EXPIRED' ? { label: t('joinGroup'), attrs: 'data-go="join"' } : null;
  toast(errText(r), fix);
}

/** One delegated listener: data-go="screen", data-on="handler" data-arg="…", data-model="field" (inputs). */
export function wire(): void {
  const r = root();
  r.addEventListener('click', (ev) => {
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-go],[data-on]');
    if (!el || !r.contains(el) || (el as HTMLButtonElement).disabled) return;
    if (el.dataset.on) { void HANDLERS[el.dataset.on]?.(el.dataset.arg ?? '', el); return; }
    if (el.dataset.go) go(el.dataset.go);
  });
  for (const ev of ['touchstart', 'pointerdown'] as const) r.addEventListener(ev, () => { touching = true; clearTimeout(touchTimer); }, { passive: true });
  for (const ev of ['touchend', 'touchcancel', 'pointerup', 'pointercancel'] as const) r.addEventListener(ev, touchEnd, { passive: true });
  r.addEventListener('scroll', () => { touching = true; touchEnd(); }, { passive: true, capture: true });
  r.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement;
    if (el.dataset.oninput) { void HANDLERS[el.dataset.oninput]?.(el.value, el); return; }
    const f = el.dataset.model as keyof typeof ui | undefined;
    if (!f) return;
    (ui as Record<string, unknown>)[f] = el.type === 'range' ? Number(el.value) : el.value;
    if (el.dataset.redraw !== undefined) render();
  });
  window.addEventListener('popstate', () => {
    const id = location.hash.slice(1).split('&')[0] ?? '';
    if (ui.overlays.length) { ui.overlays.shift(); render(); return; }
    if (ui.modal) { ui.modal = null; render(); return; }
    if (SCREENS[id]) go(id, false); else go(S.group ? 'map' : 'groups', false);
  });
}
