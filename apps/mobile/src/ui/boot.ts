/** Boot and the core's event stream: prefs, the first state, alert → overlay routing, permission checks. */
import type { AlertDto, StateDto } from '../../../../packages/contracts/index.ts';
import { api } from '../api.ts';
import { setLangCode, t, type Lang } from '../i18n.ts';
import { startHeading } from '../sensors.ts';
import { loadSaved, route } from './flow.ts';
import { S, SCREENS, SIMULATED, applyLook, go, nameOf, render, renderLive, setState, setTemplates, toast, ui, type Overlay, type Theme } from './core.ts';

const PREFS = 'lostlink.prefs';

export function savePrefs(): void {
  localStorage.setItem(PREFS, JSON.stringify({ theme: ui.theme, lang: ui.lang, size: ui.size, onboarded: ui.onboarded, myName: ui.myName, guided: ui.guided, pinOffered: ui.pinOffered, pinUnsupported: ui.pinUnsupported }));
}
function loadPrefs(): void {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<{ theme: Theme; lang: Lang; size: 'normal' | 'large'; onboarded: boolean; myName: string; guided: boolean; pinOffered: boolean; pinUnsupported: boolean }>;
    if (p.theme) ui.theme = p.theme; if (p.size) ui.size = p.size;
    // First run: the phone's own language (Urdu phones open in Urdu); the dropdown on Welcome changes it.
    ui.lang = p.lang ?? (/^ur\b/i.test(navigator.language) ? 'ur' : 'en');
    ui.onboarded = !!p.onboarded; ui.myName = p.myName ?? ''; ui.guided = !!p.guided;
    ui.pinOffered = !!p.pinOffered; ui.pinUnsupported = !!p.pinUnsupported;
  } catch { /* first run */ }
  setLangCode(ui.lang);
}

export async function refresh(): Promise<void> { onState(await api.roster.state()); }

export async function refreshPermissions(): Promise<void> {
  try {
    const p = await api.device.permissions();
    ui.permMissing = Object.entries(p).filter(([, v]) => !v).map(([k]) => k.replace(/_/g, ' ').toLowerCase());
  } catch { ui.permMissing = []; }
}

function onState(s: StateDto): void {
  const hadGroup = !!S.group;
  setState(s);
  if (hadGroup && !s.group && !ui.switching) { ui.overlays = []; void loadSaved().then(() => go('groups')); return; }   // left or expired (J12)
  if (ui.screen === 'find' && ui.sel !== null) {
    const d = s.roster?.find((m) => m.idx === ui.sel)?.distanceM;
    if (d !== null && d !== undefined) { ui.findSamples.push({ at: Date.now(), d }); ui.findSamples = ui.findSamples.slice(-20); }
  }
  renderLive();
}

/** Urgent first (golden rule): SOS jumps the overlay queue; info-only actions go to Activity without an overlay. */
function onAlert(a: AlertDto): void {
  let o: Overlay | null = null;
  switch (a.kind) {
    case 'OutOfRange': o = { kind: 'lost', idx: a.idx, atMs: a.atMs }; break;
    case 'SosIn': o = { kind: 'sosin', origin: a.origin, seq: a.eventSeq }; break;
    case 'RingIn': o = { kind: 'ring', origin: a.origin, seq: a.eventSeq }; buzz(); break;
    case 'RollcallIn': o = { kind: 'rollcall', origin: a.origin, seq: a.eventSeq }; break;
    case 'ActionIn': if (a.priority !== 'INFO') o = { kind: 'action', origin: a.origin, seq: a.eventSeq, actionId: a.actionId, param: a.param, priority: a.priority }; break;
    case 'SosCancelled':
      ui.overlays = ui.overlays.filter((x) => !(x.kind === 'sosin' && x.origin === a.origin));
      toast(t('aSosCancel', { name: nameOf(a.origin) })); break;
    case 'FarFromGroup': toast(t('aFar', { name: nameOf(a.idx), d: Math.round(a.distanceM) })); break;
    case 'IndexChanged': break;
  }
  if (o) {
    if (o.kind === 'sosin') ui.overlays.unshift(o); else ui.overlays.push(o);
    if (o.kind === 'sosin' || (o.kind === 'action' && o.priority === 'URGENT') || o.kind === 'lost') buzz();
  }
  render();
}

function buzz(): void { try { navigator.vibrate?.([300, 120, 300, 120, 600]); } catch { /* no vibrator */ } }

export async function boot(): Promise<void> {
  loadPrefs();
  applyLook();
  ui.screen = 'startup'; ui.startupLine = 'stStarting'; render();   // one status line while the core comes up
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (ui.theme === 'auto') render(); });
  setTemplates(await api.group.templates());
  api.roster.watch(onState, onAlert);
  await refresh();
  await refreshPermissions();
  // Hide the home-screen offer up front on launchers that cannot pin (a check only, no dialog).
  if (!SIMULATED && !ui.pinUnsupported) { const r = await api.device.pinShortcutSupported(); if (r.ok && !r.value.supported) { ui.pinUnsupported = true; savePrefs(); } }
  // Requirement: ages ("heard 12s ago", last frame, countdowns) tick live even when nothing new arrives.
  // Every age is computed from a timestamp at render time, so a 1 s redraw of live screens is enough.
  window.setInterval(() => { if (!document.hidden) renderLive(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { void refreshPermissions().then(refresh); } });
  startHeading(() => { if (ui.screen === 'find' || ui.screen === 'map' || ui.overlays.length) render(); });

  // Deep links for screenshot checks, as in the prototype: #map&theme=dark&lang=ur
  const parts = location.hash.slice(1).split('&').filter(Boolean);
  let target = '';
  for (const p of parts) {
    const [k, v] = p.split('=');
    if (v === undefined) target = k ?? '';
    else if (k === 'theme') ui.theme = v as Theme; else if (k === 'lang') { ui.lang = v as Lang; setLangCode(ui.lang); }
    else if (k === 'size') ui.size = v as 'normal' | 'large'; else if (k === 'tpl') ui.tplKey = v; else if (k === 'sel') ui.sel = Number(v);
  }
  if (S.group && !S.serviceRunning) await api.device.start();
  const home = await route();
  if (target === 'sos') target = S.group ? 'soshold' : '';   // notification action / deep link
  history.replaceState({ s: home }, '', `#${home}`);
  go(target && SCREENS[target] ? target : home, !!target && target !== home);
}
