/**
 * The flow around a group (4e's flow spec + the invite flow): startup · My groups (join-first when empty) ·
 * join confirm · Invite people (send the app / let them join, with a live joined counter) · first-run guide ·
 * legend · "What this app cannot do" · Android back button and lostlink:// links.
 * Data only from api.ts (the core's shelf and state); nothing here invents a group, a count or a person.
 */
import type { SavedGroupDto } from '../../../../packages/contracts/index.ts';
import { api } from '../api.ts';
import { L, t } from '../i18n.ts';
import { TEMPLATE_LOOK } from '../present.ts';
import { parseCode } from '../../../../packages/contracts/spoken.ts';
import { qrSvg } from '../qr.ts';
import { icon } from './icons.ts';
import { S, SIMULATED, TPLS, tpl, counts, chev, esc, failToast, go, num, on, render, roster, screen, sized, toast, ui } from './core.ts';
import { sbar, stPill, topBar } from './parts.ts';
import { refresh, savePrefs } from './boot.ts';

// ---------------------------------------------------------------- confirm sheet (switch, forget, exit)

let pending: (() => Promise<void> | void) | null = null;
/** One confirm sheet for every "are you sure": the words say what happens, the main button says the verb. */
export function confirmThen(text: string, yes: string, fn: () => Promise<void> | void, danger = false): void {
  pending = fn; ui.confirm = { text, yes, danger }; ui.modal = 'confirm'; render();
}
on('confirmYes', async () => { const f = pending; pending = null; ui.modal = null; ui.confirm = null; render(); await f?.(); });

export function flowModal(): string {
  if (ui.modal === 'confirm' && ui.confirm) {
    return `<div class="scrim" data-on="closeModal"><div class="sheet" data-on="noop" role="dialog" aria-modal="true"><div class="grab"></div>
    <p style="margin:6px 0 14px;font-weight:600">${ui.confirm.text}</p>
    <div class="grid g2"><button class="btn" data-on="closeModal">${t('cancel')}</button><button class="btn ${ui.confirm.danger ? 'out' : 'primary'}" data-on="confirmYes">${ui.confirm.yes}</button></div></div></div>`;
  }
  if (ui.modal === 'legend') {
    const row = (pill: string, d: string) => `<div class="row" style="margin:8px 0;align-items:flex-start"><span style="flex:0 0 150px">${pill}</span><span class="sp" style="font-size:.9em">${d}</span></div>`;
    return `<div class="scrim" data-on="closeModal"><div class="sheet" data-on="noop" role="dialog" aria-modal="true"><div class="grab"></div>
    <div class="h2">${t('legendH')}</div>
    ${row(stPill('OK'), t('lgOk'))}${row(stPill('STALE'), t('lgStale'))}${row(stPill('LOST'), t('lgLost'))}${row(stPill('PAUSED'), t('lgPaused'))}
    ${row(`<span class="pill mute">${icon('relay', 14)} ${t('via')}</span>`, t('lgRelay'))}
    <button class="btn primary" style="width:100%;margin-top:8px" data-on="closeModal">${t('done')}</button></div></div>`;
  }
  if (ui.modal === 'exit') {
    return `<div class="scrim" data-on="closeModal"><div class="sheet" data-on="noop" role="dialog" aria-modal="true"><div class="grab"></div>
    <div class="h2">${t('exitH')}</div><p class="muted" style="margin-bottom:12px">${S.group ? t('exitD') : t('exitD0')}</p>
    <div class="grid g2"><button class="btn primary" data-on="closeModal">${t('stay')}</button><button class="btn" data-on="exitApp">${t('closeApp')}</button></div></div></div>`;
  }
  return '';
}
on('legend', () => { ui.modal = 'legend'; render(); });

// ---------------------------------------------------------------- startup: one status line, then it routes itself

screen('startup', { html: () => `<div class="body" style="display:grid;place-items:center;text-align:center">
  <div><div>${icon('radio', 64)}</div><div class="h1" style="font-size:1.9em;margin-top:6px">LOSTLINK</div>
   <p class="muted" role="status" aria-live="polite">${t(ui.startupLine)}</p>
   ${ui.startupProblem ? `<div class="warn-box" style="text-align:start">${t('stShelfBad')}</div><button class="btn primary big" data-on="afterStartup">${t('continue')}</button>` : ''}</div></div>` });
on('afterStartup', () => { ui.startupProblem = false; go('groups'); });

/** Saved groups from the core's shelf (most recent first). */
export async function loadSaved(): Promise<void> { const r = await api.groups.list(); ui.saved = r.ok ? r.value : []; }

/** Startup routing (spec): active group → Group home · saved groups → My groups · first run → Welcome. */
export async function route(): Promise<string> {
  ui.startupLine = 'stPerms'; render();
  const b = await api.groups.boot();
  ui.startupLine = 'stRestore'; render();
  await loadSaved();
  if (b.ok && !b.value.shelfOk) { ui.startupProblem = true; return 'startup'; }
  if (S.group) return 'people';   // group home: the roster, "is everyone here?"
  if (b.ok && b.value.savedCount > 0) return 'groups';
  return ui.onboarded ? 'groups' : 'welcome';
}

// ---------------------------------------------------------------- My groups (join-first when there are none)

const gear = (): string => `<button class="iconbtn" aria-label="${t('settings')}" data-go="settings">${icon('gear')}</button>`;
const hoursLeft = (g: SavedGroupDto): string => {
  const ms = g.expiresAt - Date.now();
  return ms <= 0 ? t('ended') : t('endsInH', { h: num(Math.max(1, Math.round(ms / 3600000))) });
};

function joinFirst(): string {
  return `${sbar()}${topBar(t('myGroups'), null, gear())}
  <div class="body"><div class="h1" style="margin-top:8px">${t('joinH')}</div><p class="muted" style="margin:4px 0 16px">${t('joinSub')}</p>
   <button class="btn primary big" style="width:100%" data-on="scanNow">${icon('camera')} ${t('scanLeader')}</button>
   <button class="btn big" style="width:100%;margin-top:10px" data-on="typeCode">${icon('text')} ${t('typeCode')}</button>
   <div class="faint" style="margin:26px 0 8px;text-align:center">${t('noGroupsYet')}</div>
   <button class="btn ghost" style="width:100%" data-go="templates">${icon('plus')} ${t('startNew')}</button>
   <button class="btn ghost" style="width:100%;margin-top:10px" data-go="shareapp">${icon('share')} ${t('giveApp')}</button></div>`;
}

screen('groups', { live: true, html: () => {
  if (!ui.saved.length) return joinFirst();
  const [top, ...rest] = ui.saved as [SavedGroupDto, ...SavedGroupDto[]];
  const look = TEMPLATE_LOOK[top.template] ?? TEMPLATE_LOOK.trip!;
  const c = counts();
  const near = top.active && S.group ? t('nearbyN', { n: num(c.here), m: num(c.total) }) : t('notOnAir');
  return `${sbar()}${topBar(t('myGroups'), null, gear())}
  <div class="body">
   <div class="card pad" style="border:2px solid var(--ink)">
    <div class="row"><span class="ico-sq" style="width:56px;height:56px">${sized(look.ic, 32)}</span>
     <div class="sp"><div class="faint" style="font-size:.78em">${t('recent')}</div><b style="font-size:1.25em">${esc(top.name)}</b></div></div>
    <div style="font-size:1.5em;font-weight:900;margin:10px 0 2px">${near}</div>
    <div class="faint" style="font-size:.85em">${hoursLeft(top)}${top.iAmLeader ? ` · ${t('youLead')}` : ''}</div>
    <button class="btn primary big" style="width:100%;margin-top:12px" data-on="openGroup" data-arg="${esc(top.id)}">${t('open')}</button>
   </div>
   ${rest.length ? `<div class="h2">${t('otherGroups')}</div><div class="card">${rest.map((g) => `<div class="list-row">
     <span class="ico-sq">${sized((TEMPLATE_LOOK[g.template] ?? TEMPLATE_LOOK.trip!).ic, 24)}</span>
     <button class="sp" style="border:0;background:none;text-align:start;cursor:pointer;color:inherit;font:inherit;min-height:48px" data-on="openGroup" data-arg="${esc(g.id)}"><b>${esc(g.name)}</b><div class="faint" style="font-size:.8em">${hoursLeft(g)}</div></button>
     <button class="iconbtn" aria-label="${t('forget')}: ${esc(g.name)}" data-on="forgetGroup" data-arg="${esc(g.id)}">${icon('trash')}</button></div>`).join('')}</div>` : ''}
   <div class="grid g2" style="margin-top:12px"><button class="btn big" data-go="templates">${icon('plus')} ${t('create')}</button><button class="btn big" data-go="join">${icon('camera')} ${t('joinGroup')}</button></div>
   <button class="btn ghost" style="width:100%;margin-top:10px" data-go="shareapp">${icon('share')} ${t('giveApp')}</button>
  </div>`;
} });

on('scanNow', () => { go('join'); (document.querySelector('[data-on="scan"]') as HTMLElement | null)?.click(); });
on('typeCode', () => { go('join'); document.getElementById('jcode')?.focus(); });

/** Only one group is on the air: opening another one switches, and says so first. */
on('openGroup', async (id) => {
  const g = ui.saved.find((x) => x.id === id); if (!g) return;
  if (g.active && S.group) { go('people'); return; }
  const open = async () => {
    ui.switching = true;
    const r = await api.groups.open(id);
    if (!r.ok) { ui.switching = false; failToast(r); return; }
    await api.device.start(); await refresh(); ui.switching = false; await loadSaved(); go('people');
  };
  if (S.group) confirmThen(t('switchWarn', { group: esc(S.group.name) }), t('switchYes'), open); else await open();
});
on('forgetGroup', (id) => {
  const g = ui.saved.find((x) => x.id === id); if (!g) return;
  confirmThen(t('forgetConfirm', { group: esc(g.name) }), t('forgetYes'), async () => {
    const r = await api.groups.forget(id); if (!r.ok) { failToast(r); return; }
    await loadSaved(); render();
  }, true);
});

/** Before Create or Join while another group is on the air: confirm, take it off the air (it stays saved), then go on. */
export function offAirThen(next: () => Promise<void>): void {
  if (!S.group) { void next(); return; }
  confirmThen(t('switchWarn', { group: esc(S.group.name) }), t('switchYes'), async () => {
    ui.switching = true; await api.groups.close(); await refresh(); ui.switching = false; await next();
  });
}

// ---------------------------------------------------------------- join confirm (prevents joining the wrong group in a crowd)

export const inviteGroup = (uri: string): string | null => {
  const m = /^lostlink:\/\/join\?(.*)$/.exec(uri.trim()); if (!m) return null;
  return new URLSearchParams(m[1]).get('g');
};

/** The code as people say it: lowercase words in separate chips, then the number (field test 0.1.1). */
export const codeChips = (words: string[], digits: string | null, big = false): string =>
  `<div class="codechips${big ? ' big' : ''}" dir="ltr" lang="ur-Latn">${words.map((w) => `<span>${esc(w)}</span>`).join('')}${digits ? `<span class="num">${esc(digits)}</span>` : ''}</div>`;

/** What the invite itself carries before joining: name, type, end time. Never a leader or a head count it cannot know. */
function inviteFacts(uri: string): { name: string; type: string; endsH: number | null } {
  const m = /^lostlink:\/\/join\?(.*)$/.exec(uri.trim()); const q = new URLSearchParams(m?.[1] ?? '');
  const tp = TPLS.find((x) => String(x.id) === q.get('t'));
  const x = Number(q.get('x'));
  return { name: q.get('g') ?? '', type: tp ? L(TEMPLATE_LOOK[tp.key]!.name) : '', endsH: x > 0 ? Math.max(0, Math.round((x * 60000 - Date.now()) / 3600000)) : null };
}

screen('joinconfirm', { html: () => {
  const byQr = !!ui.invite.trim();
  const f = byQr ? inviteFacts(ui.invite) : { name: ui.codeGroup.trim(), type: '', endsH: null };
  const pc = parseCode(ui.code);
  const facts = [f.type, f.endsH !== null ? t('endsInH', { h: num(f.endsH) }) : ''].filter(Boolean).join(' · ');
  return `${sbar()}${topBar(t('jcTitle'), 'join')}
  <div class="body"><div class="card pad" style="text-align:center;border:2px solid var(--ink)">
    <div>${icon('people', 48)}</div>
    <div class="h1" style="margin:8px 0">${t('jcGroup', { group: `<span dir="auto">${esc(f.name)}</span>` })}</div>
    ${facts ? `<div class="muted">${facts}</div>` : ''}
    ${!byQr && pc.canonical ? codeChips(pc.words, pc.digits) : ''}
    <p class="muted">${t('jcYou', { name: `<b>${esc(ui.myName.trim())}</b>` })}</p>
    <div class="faint" style="font-size:.84em">${t('jcLater')}</div></div>
   <div class="note-box">${byQr ? t('jcCheck') : t('jcCheckCode')}</div>
  </div><div class="foot"><button class="btn" style="flex:1" data-go="join">${t('back')}</button><button class="btn primary big" style="flex:2" data-on="joinYes" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('checking') : t('jcYes')}</button></div>`;
} });

// ---------------------------------------------------------------- Invite people: send the app · let them join

function inviteHtml(): string {
  const inv = S.invite;
  const pc = inv?.spokenCode ? parseCode(inv.spokenCode) : null;
  const others = roster().slice().sort((a, b) => b.lastNewSeqAt - a.lastNewSeqAt);
  const look = TEMPLATE_LOOK[tpl()?.key ?? 'trip']!;
  const seg = `<div class="seg" role="tablist" style="width:100%;margin-bottom:10px">${(['app', 'join'] as const).map((k) =>
    `<button role="tab" aria-selected="${ui.inviteTab === k}" class="${ui.inviteTab === k ? 'on' : ''}" style="flex:1" data-on="inviteTab" data-arg="${k}">${k === 'app' ? `${icon('share', 18)} ${t('tabApp')}` : `${icon('qr', 18)} ${t('tabJoin')}`}</button>`).join('')}</div>`;
  const body = ui.inviteTab === 'app'
    ? `<div class="card pad"><div class="h2" style="margin-top:0">${t('tabAppH')}</div>
        <ol style="padding-inline-start:20px;margin:6px 0 12px;line-height:1.6"><li>${t('sendApp1')}</li><li>${t('sendApp2')}</li><li>${t('sendApp3')}</li></ol>
        <button class="btn primary big" style="width:100%" data-on="shareNow">${icon('share')} ${t('shareBtn')}</button>
        <div class="faint" style="font-size:.8em;margin-top:6px;text-align:center">${t('quickShareLine')}</div></div>
       <button class="btn ghost" style="width:100%" data-on="inviteTab" data-arg="join">${t('thenJoin')} ${chev()}</button>`
    : `<div class="joinline" role="status" aria-live="polite">${others.length
          ? `<b class="num">${num(others.length)}</b> ${t('joinedK')} <span class="names">${others.slice(0, 6).map((m) => esc(m.name ?? '#' + m.idx)).join(', ')}${others.length > 6 ? ' …' : ''}</span>`
          : `<span class="dotw" aria-hidden="true"></span> ${t('joinedNone')}`}</div>
       <div class="card pad invcard">
        <div class="faint" style="font-size:.78em">${t('groupLbl')} · ${L(look.name)}</div>
        <div class="h1" dir="auto" style="margin:2px 0 6px;font-size:1.6em">${esc(S.group?.name ?? '')}</div>
        ${inv ? qrSvg(inv.qr) : ''}<div class="faint" style="font-size:.8em;margin-bottom:4px">${t('qrHint')} · ${t('orSay')}</div>
        ${pc ? `${codeChips(pc.words, pc.digits, true)}
          <div class="faint" style="font-size:.82em;text-align:start">${t('codeHowTo', { group: `<b dir="auto">${esc(S.group?.name ?? '')}</b>` })}</div>
          <button class="btn" style="width:100%;margin-top:8px;min-height:48px" data-on="speak">${icon('speaker')} ${t('readAloud')}</button>`
          : `<div class="note-box" style="text-align:start;margin-top:8px">${t('qrOnly')}</div>`}
       </div>
       <button class="btn ghost" style="width:100%;justify-content:flex-start;text-align:start" data-on="inviteTab" data-arg="app">${icon('share')} ${t('noAppYet')}</button>
       ${inv ? `<button class="btn ghost" style="width:100%;min-height:44px;font-size:.85em;margin-top:6px" data-on="copyInvite">${icon('link', 18)} ${t('copyLink')}</button>` : ''}`;
  return `${sbar()}${topBar(t('invitePeople'), 'people')}
  <div class="body">${seg}${body}</div>
  <div class="foot"><button class="btn primary big" style="flex:1" data-go="people">${t('done')}</button></div>`;
}
screen('invite', { live: true, html: inviteHtml });
screen('announce', { live: true, html: inviteHtml });   // old name, kept for links
on('inviteTab', (k) => { ui.inviteTab = k as 'app' | 'join'; render(); });
on('openInvite', () => { ui.inviteTab = 'join'; go('invite'); });
on('shareNow', async () => { const r = await api.device.shareApp(); if (!r.ok) failToast(r); });

// ---------------------------------------------------------------- first-run guide (3 steps, skippable)

const STEPS = [['people', 'g1H', 'g1D'], ['map', 'g2H', 'g2D'], ['warning', 'g3H', 'g3D']] as const;
screen('guide', { html: () => {
  const [ic, h, d] = STEPS[ui.guideStep] ?? STEPS[0];
  const last = ui.guideStep >= STEPS.length - 1;
  return `${sbar()}<div class="body" style="display:flex;flex-direction:column;justify-content:center;text-align:center">
   <div style="display:flex;justify-content:flex-end"><button class="btn ghost" style="min-height:44px" data-on="guideDone">${t('skip')}</button></div>
   <div style="flex:1;display:grid;place-items:center"><div><div>${icon(ic, 72)}</div><div class="h1" style="margin:12px 0 6px">${t(h)}</div><p class="muted">${t(d)}</p>
    <div aria-hidden="true" style="margin-top:14px;letter-spacing:6px">${STEPS.map((_, i) => (i === ui.guideStep ? '●' : '○')).join('')}</div>
    <div class="faint" style="font-size:.8em">${t('stepN', { n: num(ui.guideStep + 1), m: num(STEPS.length) })}</div></div></div>
   <button class="btn primary big" data-on="${last ? 'guideDone' : 'guideNext'}">${last ? t('done') : t('next')}</button></div>`;
} });
on('guideNext', () => { ui.guideStep++; render(); });
on('guideDone', () => { ui.guided = true; ui.guideStep = 0; savePrefs(); go('groups'); });

// ---------------------------------------------------------------- home-screen icon (sideloaded apps get none)

/** Offered once after Start, on a phone only; Android asks "Add to Home screen?" itself, nothing is added without a tap. */
export const pinOfferDue = (): boolean => !SIMULATED && !ui.pinOffered && !ui.pinUnsupported;
const afterPin = (): void => { ui.pinOffered = true; savePrefs(); go(ui.guided ? 'groups' : 'guide'); };
screen('homeicon', { html: () => `${sbar()}<div class="body" style="display:flex;flex-direction:column;text-align:center">
  <div style="flex:1;display:grid;place-items:center"><div><div>${icon('home', 72)}</div><div class="h1" style="margin:12px 0 6px">${t('pinH')}</div><p class="muted">${t('pinD')}</p></div></div>
  <button class="btn primary big" data-on="pinAsk">${icon('plus')} ${t('pinAdd')}</button>
  <button class="btn ghost" style="margin-top:10px" data-on="pinLater">${t('notNow')}</button></div>` });
on('pinAsk', async () => {
  const r = await api.device.pinShortcut();
  if (r.ok && !r.value.supported) { ui.pinUnsupported = true; toast(t('pinNo')); }
  else if (!r.ok) failToast(r);
  if (ui.screen === 'homeicon') afterPin(); else savePrefs();
});
on('pinLater', afterPin);

// ---------------------------------------------------------------- what this app cannot do

screen('limits', { html: () => `${sbar()}${topBar(t('limitsH'), 'settings')}
  <div class="body">${(['lim1', 'lim2', 'lim3', 'lim4', 'lim5'] as const).map((k, i) =>
    `<div class="card pad row" style="align-items:flex-start">${icon(['phone', 'radio', 'warning', 'speaker', 'gps'][i]!)}<div class="sp">${t(k)}</div></div>`).join('')}</div>` });

// ---------------------------------------------------------------- Android back button and lostlink:// links (native only)

const HOME = new Set(['map', 'people', 'groups', 'welcome', 'startup']);
export function onBack(): void {
  if (ui.overlays.length) { ui.overlays.shift(); render(); return; }
  if (ui.modal) { ui.modal = null; ui.confirm = null; render(); return; }
  if (HOME.has(ui.screen)) { ui.modal = 'exit'; render(); return; }
  history.back();
}
let exitApp: () => void = () => undefined;
on('exitApp', () => { ui.modal = null; exitApp(); });

/** lostlink://join?… opens Join prefilled, still behind the confirm screen; lostlink://sos opens the SOS hold. */
export function onLink(url: string): void {
  if (url.startsWith('lostlink://join')) { ui.invite = url; ui.code = ''; go(ui.onboarded ? 'join' : 'welcome'); if (ui.onboarded) toast(t('qrFound', { group: esc(inviteGroup(url) ?? '') })); }
  else if (url.startsWith('lostlink://sos') && S.group) go('soshold');
}

export async function wireNative(): Promise<void> {
  const { App } = await import('@capacitor/app');
  exitApp = () => { void App.exitApp(); };
  await App.addListener('backButton', onBack);
  await App.addListener('appUrlOpen', ({ url }) => onLink(url));
  const launch = await App.getLaunchUrl().catch(() => undefined);
  if (launch?.url) onLink(launch.url);
}
