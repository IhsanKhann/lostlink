/** Network & settings (prototype v2 §5): settings · mesh & range · internet bridge · share app · design system; modals. */
import { icon } from './icons.ts';
import { api } from '../api.ts';
import type { DemoBridge } from '../bridge/demo.ts';
import { TOKEN_PAIRS, contrastRatio } from '../design/contrast.ts';
import { L, t } from '../i18n.ts';
import { TEMPLATE_LOOK, tintCss } from '../present.ts';
import { S, SIMULATED, errText, esc, fmtDist, go, nameOf, num, on, render, roster, screen, toast, tpl, ui } from './core.ts';
import { chev } from './core.ts';
import { lastHeard, route, sbar, stPill, tabs, topBar } from './parts.ts';
import { langTiles } from './setup.ts';

let demo: DemoBridge | null = null;
export function setDemo(d: DemoBridge | null): void { demo = d; }

screen('settings', { live: true, tab: 'settings', html: () => {
  const sharing = !S.group?.paused;
  const left = Math.max(0, (S.group?.expiresAtMs ?? 0) - Date.now());
  const look = TEMPLATE_LOOK[tpl()?.key ?? 'trip']!;
  return `${sbar()}${topBar(t('settings'), null)}
  <div class="body">
   <div class="card pad row" style="${sharing ? 'background:var(--in-soft)' : ''}"><div class="sp"><b>${sharing ? t('sharingOn') : t('sharingOff')}</b><div class="faint" style="font-size:.8em">${t('pausedSub')}</div></div><button class="toggle ${sharing ? 'on' : ''}" role="switch" aria-checked="${sharing}" aria-label="${t('sharingOn')}" data-on="sharing"></button></div>
   <div class="h2">${t('screen')}</div>
   <div class="grid g3" style="margin-bottom:10px">${([['light', icon('sun'), t('day')], ['dark', icon('moon'), t('night')], ['sun', icon('contrast'), t('sun')]] as const).map(([k, ic, lb]) => `<button class="tile ${ui.theme === k ? 'on' : ''}" style="align-items:center" data-on="theme" data-arg="${k}"><span style="font-size:1.3rem">${ic}</span><b>${lb}</b></button>`).join('')}</div>
   <div class="card pad"><div class="row"><b class="sp">${t('textSize')}</b><div class="seg">${([['normal', t('normal')], ['large', t('large')]] as const).map(([k, lb]) => `<button class="${ui.size === k ? 'on' : ''}" data-on="size" data-arg="${k}">${lb}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:8px"><b class="sp">${t('language')}</b><div class="seg">${([['ur', 'اردو'], ['en', 'EN'], ['ro', 'Roman']] as const).map(([k, lb]) => `<button class="${ui.lang === k ? 'on' : ''}" data-on="lang" data-arg="${k}">${lb}</button>`).join('')}</div></div></div>
   <div class="card list-row" data-go="shareapp"><span class="ico-sq">${icon('share')}</span><div class="sp"><b>${t('giveApp')}</b><div class="faint" style="font-size:.8em;margin-top:4px">${t('quickShareLine')}</div></div>${chev()}</div>
   ${([[icon('template'), 'rep', t('tplRow', { name: look.ic + ' ' + L(look.name) }), 'tpldetail'], [icon('megaphone'), 'sell', t('tellEveryone'), 'announce'], [icon('radio'), 'buy', t('meshRow'), 'mesh'], [icon('globe'), 'sell', t('bridgeRow'), 'bridge'], [icon('palette'), 'khata', t('designRow'), 'design']] as const)
     .map(([ic, tn, lb, to]) => `<div class="card list-row" data-go="${to}"><span class="ico-sq" style="${tintCss(tn)}">${ic}</span><b class="sp">${lb}</b>${chev()}</div>`).join('')}
   ${SIMULATED ? `<div class="card list-row" data-on="openDemo"><span class="ico-sq" style="background:var(--secondary-soft);color:var(--warn)">${icon('bolt')}</span><b class="sp">${t('demoControls')}</b>${chev()}</div>` : ''}
   <div class="card pad row"><div class="sp"><b>${t('endsIn')}</b></div><span class="pill pri">${t('hm', { h: num(Math.floor(left / 3600000)), m: num(Math.floor((left % 3600000) / 60000)) })}</span></div>
   <button class="btn out" data-on="askLeave">${t('leave')}</button>
  </div>${tabs('settings')}`;
} });

on('sharing', async () => {
  const r = S.group?.paused ? await api.share.resume() : await api.share.pause();
  if (!r.ok) toast(errText(r));
  S.group && (S.group.paused = !S.group.paused); render();
});
on('askLeave', () => { ui.modal = 'leave'; render(); });
on('closeModal', () => { ui.modal = null; render(); });
on('leave', async () => {
  ui.modal = null;
  const r = await api.group.leave();
  if (!r.ok) { toast(errText(r)); return; }
  ui.overlays = []; ui.sel = null; ui.trail = null; ui.rollSeq = null; ui.ringSeq = null;
  go('templates'); toast(t('left'));
});
on('startRadio', async () => { await api.device.askPermissions(); await api.device.start(); });
on('openDemo', () => { if (SIMULATED) { ui.modal = 'demo'; render(); } });
on('demo', (what) => { demo?.trigger(what as Parameters<DemoBridge['trigger']>[0]); ui.modal = null; render(); });

export const modalLayer = (): string => {
  if (ui.modal === 'leave') return `<div class="scrim" data-on="closeModal"><div class="sheet" data-on="noop"><div class="grab"></div>
    <div class="h2">${t('leave')}</div><p class="muted" style="margin-bottom:12px">${t('leaveConfirm', { group: esc(S.group?.name ?? '') })}</p>
    <div class="grid g2"><button class="btn" data-on="closeModal">${t('cancel')}</button><button class="btn out" data-on="leave">${t('leaveYes')}</button></div></div></div>`;
  if (ui.modal === 'demo') return `<div class="scrim" data-on="closeModal"><div class="sheet" data-on="noop"><div class="grab"></div>
    <div class="h2">${icon('bolt')} ${t('demoControls')}</div><div class="warn-box">${t('demoNote')}</div>
    <div class="grid g2">${([['sos', t('tSos')], ['ring', t('tRing')], ['rollcall', t('tRc')], ['action', t('tAction')], ['lost', t('tLost')], ['back', t('tBack')]] as const)
      .map(([k, lb]) => `<button class="btn" data-on="demo" data-arg="${k}">${lb}</button>`).join('')}</div>
    <button class="btn ghost" style="margin-top:10px" data-on="closeModal">${t('close')}</button></div></div>`;
  return '';
};
on('noop', () => undefined);

// ---------------------------------------------------------------- MESH & RANGE — counts and links from the roster

const bars = (rssi: number | null | undefined): string => {
  const n = rssi === null || rssi === undefined ? 0 : rssi > -55 ? 5 : rssi > -65 ? 4 : rssi > -75 ? 3 : rssi > -85 ? 2 : 1;
  return `<span class="bars">${[4, 7, 10, 13, 16].map((h, i) => `<i class="${i < n ? 'on' : ''}" style="height:${h}px"></i>`).join('')}</span>`;
};

screen('mesh', { live: true, html: () => {
  const r = roster();
  const direct = r.filter((m) => m.hops === 0 && (m.status === 'OK' || m.status === 'STALE'));
  const relayed = r.filter((m) => m.hops > 0 && m.status !== 'LOST');
  const lost = r.filter((m) => m.status === 'LOST');
  const p = S.proof;
  return `${sbar()}${topBar(t('meshRow'), 'settings')}
  <div class="body"><div class="grid g3"><div class="card kpi"><div class="sub">${t('directK')}</div><div class="big">${direct.length}</div></div><div class="card kpi"><div class="sub">${t('relayedK')}</div><div class="big">${relayed.length}</div></div><div class="card kpi"><div class="sub">${t('lastKnownK')}</div><div class="big">${lost.length}</div></div></div>
   <div class="card pad"><b>${t('heardDirectly')}</b>${direct.length ? direct.map((m) => `<div class="row" style="margin-top:6px"><span class="sp">${nameOf(m.idx)} <span class="faint" style="font-size:.8em">${lastHeard(m)}</span></span>${m.rssi !== null && m.rssi !== undefined ? `<span class="faint num" style="font-size:.8em">${m.rssi} dBm</span>` : ''}${bars(m.rssi)}</div>`).join('') : `<div class="faint" style="font-size:.86em;margin-top:4px">${t('noneDirect')}</div>`}</div>
   ${relayed.length ? `<div class="card pad"><b>${t('relayedK')}</b>${relayed.map((m) => `<div class="row" style="margin-top:6px"><span class="sp">${nameOf(m.idx)}</span><span class="faint" style="font-size:.8em">${route(m)}</span></div>`).join('')}</div>` : ''}
   ${lost.length ? `<div class="card pad"><b>${t('lastKnownK')}</b>${lost.map((m) => `<div class="row" style="margin-top:6px"><span class="sp">${nameOf(m.idx)}</span>${stPill(m.status)}<span class="num" style="font-size:.8em">${fmtDist(m.distanceM)}</span></div>`).join('')}</div>` : ''}
   ${p ? `<div class="card pad"><div class="row"><span class="sp faint" style="font-size:.82em">${t('framesK')}</span><span class="num">${p.framesOpened} / ${p.framesHeard}</span></div>
     <div class="row" style="margin-top:6px"><span class="sp faint" style="font-size:.82em">${t('scanK')}</span><span>${p.bluetoothOn === false ? `<span class="bad">${t('btOffShort')}</span>` : p.listening ? t('scanRequested') : `<span class="bad">${t('scanOff')}</span>`}${p.scanFailures ? ` · <span class="bad">${t('scanFailed', { n: num(p.scanFailures) })}</span>` : ''}</span></div></div>` : ''}
   <div class="note-box">${t('meshNote')}</div>
   <div class="card pad row"><div class="sp"><b>${t('longRange')}</b><div class="faint" style="font-size:.8em">${t('longRangeD')}</div></div><span class="pill mute">${t('later')}</span></div>
   <button class="btn ghost" data-go="bridge">${icon('globe')} ${t('bridgeRow')} ${chev()}</button></div>`;
} });

screen('bridge', { html: () => `${sbar()}${topBar(t('bridgeTitle'), 'mesh')}
  <div class="body"><div class="card pad row"><div class="sp"><b>${t('useInternet')}</b><div class="faint" style="font-size:.8em">${t('useInternetD')}</div></div><button class="toggle" disabled aria-disabled="true" aria-label="${t('useInternet')}"></button></div>
   <div class="warn-box">${t('useInternetD')}</div>
   <div class="card pad"><b>${t('fallback')}</b><div class="tl" style="margin-top:6px">${(['f1', 'f2', 'f3', 'f4'] as const).map((k) => `<div class="ev"><span style="font-size:.88em">${t(k)}</span></div>`).join('')}</div></div>
   <div class="card pad"><b>${t('serverSees')}</b><div class="faint" style="font-size:.82em">${t('serverSeesD')}</div></div></div>` });

screen('shareapp', { html: () => `${sbar()}${topBar(t('shareTitle'), S.group ? 'settings' : 'welcome')}
  <div class="body"><div class="card pad" style="text-align:center"><div>${icon('phone', 40)} <span class="flip">${icon('forward', 28)}</span> ${icon('phone', 40)}</div><b>${t('shareH')}</b></div>
   <div class="card pad"><div class="tl">${(['s1', 's2', 's3', 's4'] as const).map((k) => `<div class="ev"><span style="font-size:.9em">${t(k)}</span></div>`).join('')}</div></div></div>
  <div class="foot"><button class="btn primary big" data-on="shareApp">${t('shareBtn')}</button></div>` });
on('shareApp', async () => { const r = await api.device.shareApp(); if (!r.ok) toast(errText(r)); });

// ---------------------------------------------------------------- DESIGN SYSTEM — contrast computed live from the CSS

screen('design', { html: () => {
  const cs = getComputedStyle(document.documentElement);
  const v = (k: string) => cs.getPropertyValue('--' + k).trim();
  const rows = TOKEN_PAIRS.map((p) => { let r = 0; try { r = contrastRatio(v(p.fg), v(p.bg)); } catch { r = 0; }
    return { ...p, r }; });
  const fails = rows.filter((p) => p.r < p.min).length;
  return `${sbar()}${topBar(t('designTitle'), 'settings')}
  <div class="body"><div class="${fails ? 'warn-box' : 'note-box'}"><b>${ui.theme === 'light' ? t('day') : ui.theme === 'dark' ? t('night') : t('sun')}:</b> ${t('pairsPass', { n: num(rows.length - fails), m: num(rows.length) })}</div>
   <div class="card pad"><table class="contrast" style="width:100%;border-collapse:collapse"><tbody>${rows.map((p) => `<tr><td><span class="sw" style="background:${v(p.bg)};color:${v(p.fg)}">Aa</span></td><td>${p.name}</td><td class="num">${p.r.toFixed(1)}:1</td><td>${p.r >= p.min ? `<span class="pill in">${icon('check', 14)} ≥${p.min}</span>` : `<span class="pill out">${icon('cross', 14)} &lt;${p.min}</span>`}</td></tr>`).join('')}</tbody></table></div>
   <div class="h2">${t('statusColours')}</div>
   <div class="chips" style="flex-wrap:wrap">${(['OK', 'STALE', 'LOST', 'PAUSED'] as const).map((s) => stPill(s)).join('')}</div>
   <div class="h2">${t('buttons')}</div><div class="grid g2"><button class="btn primary">${t('primary')}</button><button class="btn secondary">${t('secondary')}</button><button class="btn in">${t('confirm')}</button><button class="btn out">${t('danger')}</button></div>
   <div class="faint" style="font-size:.8em;margin-top:10px">${t('designFoot')}</div></div>`;
} });

void langTiles;
