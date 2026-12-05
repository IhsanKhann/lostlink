/** Find people (prototype v2 §2): map · people · person + history · find arrow · call · ring. All from the roster projection. */
import { icon } from './icons.ts';
import { leaderTag } from './parts.ts';
import { afterRender, failToast, sized } from './core.ts';
import type { MemberDto } from '../../../../packages/contracts/index.ts';
import { api } from '../api.ts';
import { L, t } from '../i18n.ts';
import { actionLook } from '../present.ts';
import { S, dir8, errText, esc, eventOf, fmtDist, go, member, myIdx, nameOf, num, on, render, roster, screen, toast, tpl, ui } from './core.ts';
import { arrow, av, headStrip, lastHeard, rel, route, sbar, stColor, stPill, tabs, topBar } from './parts.ts';

const bars = (rssi: number | null | undefined): string => {
  const n = rssi === null || rssi === undefined ? 0 : rssi > -55 ? 5 : rssi > -65 ? 4 : rssi > -75 ? 3 : rssi > -85 ? 2 : 1;
  return `<span class="bars" title="${rssi ?? ''} dBm">${[4, 7, 10, 13, 16].map((h, i) => `<i class="${i < n ? 'on' : ''}" style="height:${h}px"></i>`).join('')}</span>`;
};
const distCell = (m: MemberDto): string => m.distanceM === null ? `<span class="faint" style="font-size:.76em">${t('noFix')}</span>`
  : `<div style="text-align:end"><div class="num" style="font-weight:900">${fmtDist(m.distanceM)}</div>${m.status === 'OK' ? '' : `<div class="faint" style="font-size:.72em">${t('lastKnown')}</div>`}</div>`;
const matches = (m: MemberDto): boolean => !ui.q.trim() || (m.name ?? '').toLowerCase().includes(ui.q.trim().toLowerCase());

// ---------------------------------------------------------------- MAP — offline radial "GPS view", no tiles

function mapSVG(): string {
  // Drawn at the map area's real size (no cropping), centred in the band the overlays and the sheet leave visible,
  // and fitted to the farthest person with a position (field test 0.1.1). One person alone → centred.
  const { w: W, h: H, top, bottom } = ui.mapBox;
  const cx = W / 2, cy = (top + bottom) / 2;
  const room = Math.max(40, Math.min((bottom - top) / 2 - 34, W / 2 - 64));
  const placed = roster().filter((m) => m.status !== 'PAUSED' && m.distanceM !== null && m.bearingDeg !== null);
  const far = Math.max(20, ...placed.map((m) => m.distanceM!));
  const scale = ui.fitAll ? far * 1.1 : 250;
  const R = (d: number) => Math.min(room, room * Math.sqrt(d / scale));
  const rot = ui.headingUp && ui.heading !== null ? -ui.heading : 0;
  const pos = (d: number, b: number) => { const a = (b + rot - 90) * Math.PI / 180; return [cx + R(d) * Math.cos(a), cy + R(d) * Math.sin(a)] as const; };
  const q = ui.q.trim().toLowerCase();
  const ringsAt = ui.fitAll ? [...new Set([scale / 4, scale / 2, scale].map((x) => Math.max(5, Math.round(x / 5) * 5)))] : [50, 100, 250];
  let g = `<rect width="${W}" height="${H}" fill="var(--map-bg)"/>`;
  for (let x = 0; x < W; x += 35) g += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="var(--map-grid)" stroke-width="1"/>`;
  for (let y = 0; y < H; y += 35) g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="var(--map-grid)" stroke-width="1"/>`;
  ringsAt.forEach((d) => { g += `<circle cx="${cx}" cy="${cy}" r="${R(d)}" fill="none" stroke="var(--map-ring)" stroke-width="1.5" stroke-dasharray="4 4"/><text x="${cx + 4}" y="${cy - R(d) - 4}" font-size="10" font-family="Inter,sans-serif" fill="var(--ink-2)">${fmtDist(d)}</text>`; });
  const [nx, ny] = pos(scale, 0);
  g += `<text x="${nx}" y="${Math.max(16, ny - 6)}" text-anchor="middle" font-weight="900" font-size="13" fill="var(--out-ink)">N</text>`;
  // Pins = live POINT actions (meet-up, hazard, evacuation…) — real events, with distance from the core.
  for (const e of S.events ?? []) {
    if (e.type !== 'ACTION' || e.cancelled || e.distanceM === null || e.bearingDeg === null) continue;
    const a = tpl()?.actions.find((x) => x.id === e.actionId);
    if (!a || a.kind !== 'POINT') continue;
    const look = actionLook(tpl()!.key, a.key);
    const [x, y] = pos(e.distanceM, e.bearingDeg);
    g += `${sized(look.ic, 20).replace('<svg ', `<svg x="${x - 10}" y="${y - 18}" `)}<text x="${x}" y="${y + 14}" font-size="9" text-anchor="middle" fill="var(--ink)" font-family="Inter,sans-serif" font-weight="700">${esc(L(look.label)).slice(0, 18)}</text>`;
  }
  // Selected person's trail, from their sightings log.
  if (ui.trail && ui.trail.idx === ui.sel) {
    const pts = ui.trail.points.filter((p) => p.distanceM !== null && p.bearingDeg !== null).map((p) => pos(p.distanceM!, p.bearingDeg!));
    if (pts.length > 1) g += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="var(--primary)" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/>`;
    pts.slice(1).forEach((p) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--primary)" opacity=".6"/>`; });
  }
  for (const m of roster()) {
    if (m.status === 'PAUSED' || m.distanceM === null || m.bearingDeg === null) continue;
    const [x, y] = pos(m.distanceM, m.bearingDeg);
    const hit = !!q && (m.name ?? '').toLowerCase().includes(q); const dim = !!q && !hit; const sel = ui.sel === m.idx;
    const tn = `var(--m-${['sell', 'khata', 'galla', 'stock', 'buy', 'exp', 'loan', 'rep'][m.idx % 8]}`;
    g += `<g class="marker" data-on="pick" data-arg="${m.idx}" role="button" aria-label="${esc(m.name ?? '#' + m.idx)}" opacity="${dim ? 0.25 : m.status === 'OK' ? 1 : 0.85}">
      <circle cx="${x}" cy="${y + 8}" r="26" fill="transparent"/>
      ${sel || hit ? `<circle cx="${x}" cy="${y}" r="24" fill="none" stroke="var(--primary)" stroke-width="3"/>` : ''}
      <circle cx="${x}" cy="${y}" r="17" fill="${tn}-bg)" stroke="${stColor(m.status)}" stroke-width="3.5" ${m.status !== 'OK' ? 'stroke-dasharray="5 3"' : ''}/>
      <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="${tn})" font-family="Inter,sans-serif">${esc((m.name ?? '#').slice(0, 2))}</text>
      <rect x="${x - 28}" y="${y + 20}" width="56" height="15" rx="7" fill="var(--surface)" stroke="var(--border-strong)"/>
      <text x="${x}" y="${y + 31}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--ink)" font-family="Inter,sans-serif">${esc((m.name ?? String(m.idx)).split(' ')[0]!.slice(0, 9))}${m.status === 'LOST' ? ' ?' : ''}</text></g>`;
  }
  const meRot = ui.headingUp ? 0 : ui.heading ?? 0;
  g += `${ui.heading !== null ? `<g transform="rotate(${meRot} ${cx} ${cy})"><path d="M${cx} ${cy - 26} L${cx + 11} ${cy - 4} L${cx - 11} ${cy - 4} Z" fill="var(--primary)" opacity=".85"/></g>` : ''}
     <circle cx="${cx}" cy="${cy}" r="11" fill="var(--primary)" stroke="var(--surface)" stroke-width="4"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${t('map')}">${g}</svg>`;
}

screen('map', { live: true, tab: 'map', html: () => {
  const s = member(ui.sel);
  const list = roster().filter(matches);
  const empty = roster().length === 0;
  return `${sbar()}
  <div class="mapwrap sh-${ui.sheet}">${mapSVG()}
   <div class="mapover">
    <div class="search" style="box-shadow:var(--shadow)">${icon('search')}<input id="mq" data-model="q" data-redraw placeholder="${t('search')}" value="${esc(ui.q)}" autocomplete="off"></div>
    ${headStrip()}
    <div class="row" style="gap:6px"><button class="btn" style="min-height:44px;box-shadow:var(--shadow);flex:1;white-space:nowrap;padding:0 10px" data-on="openInvite">${icon('plus')} ${t('invitePeople')}</button><button class="btn" style="min-height:44px;box-shadow:var(--shadow);white-space:nowrap;padding:0 12px" data-on="legend">${icon('question')} ${t('legendShort')}</button></div>
   </div>
   <div class="mapbtns">
    <button class="iconbtn" title="${t('layers')}" aria-label="${t('layers')}" aria-expanded="${ui.layersOpen}" data-on="layers">${icon('layers')}</button>
    <button class="iconbtn" title="${t('locateMe')}" aria-label="${t('locateMe')}" data-on="locate">${icon('locate')}</button>
    <button class="iconbtn" style="background:var(--out);color:var(--on-out);border-color:var(--out)" aria-label="${t('sos')}" data-go="soshold">${icon('sos')}</button>
   </div>
   ${ui.layersOpen ? `<div class="layers card" role="dialog" aria-label="${t('layers')}"><b>${t('layers')}</b>
     <button class="row lrow" data-on="fitAll"><span class="sp">${t('fitAll')}</span><span class="toggle ${ui.fitAll ? 'on' : ''}" aria-hidden="true"></span></button>
     <button class="row lrow" data-on="headingUp"><span class="sp">${t('headingUpL')}</span><span class="toggle ${ui.headingUp ? 'on' : ''}" aria-hidden="true"></span></button>
     <div class="faint" style="font-size:.78em">${ui.headingUp && ui.heading === null ? t('noCompass') : t('ringsNote')}</div></div>` : ''}
   <div class="sheet mapsheet snap-${ui.sheet}" style="${ui.sheetDragH !== null ? `height:${ui.sheetDragH}px;transition:none` : ''}">
    <button class="grabbtn" data-on="sheetTap" aria-expanded="${ui.sheet !== 'min'}" aria-controls="maplist" aria-label="${t('sheetLabel', { n: String(roster().length + 1) })}. ${t('sheetState_' + ui.sheet as 'sheetState_min')}. ${t('sheetHint')}">
     <span class="grab" aria-hidden="true"></span><span class="grablbl">${icon('people', 18)} ${t('peopleN', { n: num(roster().length + 1) })}<span class="faint"> · ${t('sheetState_' + ui.sheet as 'sheetState_min')}</span></span></button>
    <span class="sr" role="status" aria-live="polite">${t('sheetState_' + ui.sheet as 'sheetState_min')}</span>
    <div class="sheetbody" id="maplist" ${ui.sheet === 'min' ? 'hidden' : ''}>
    ${empty ? `<div class="pad" style="text-align:center"><b>${t('lookingTitle')}</b><div class="faint" style="font-size:.84em;margin-top:4px">${ui.joinedAt && Date.now() - ui.joinedAt > 20000 ? t('searchAdvice') : t('lookingSub')}</div>${ui.joinedAt && Date.now() - ui.joinedAt > 20000 ? `<button class="btn" style="margin-top:8px" data-on="openInvite">${icon('qr')} ${t('showCode')}</button>` : ''}</div>` : ''}
    ${s ? `<div class="row" style="padding:4px 12px 8px">${av(s)}<div class="sp"><b>${nameOf(s.idx)}</b> ${s.leader ? leaderTag() : ''}<div style="font-size:.8em">${stPill(s.status, s)} <span class="muted">${lastHeard(s)}</span></div></div>
      <div style="text-align:end"><div class="num" style="font-weight:900;font-size:1.2em">${fmtDist(s.distanceM)}</div><div class="faint num" style="font-size:.75em">${dir8(s.bearingDeg)}</div></div></div>
      <div class="ract">${roundBtn('compass', t('find'), 'data-go="find"', true)}${roundBtn('text', t('details'), `data-on="profile" data-arg="${s.idx}"`)}${roundBtn('phone', t('call'), 'data-go="call"')}${roundBtn('bell-ring', t('ringShort'), `data-on="ring" data-arg="${s.idx}"`)}</div>` : ''}
    <div class="scroll" style="border-top:1px solid var(--border)" data-keep-scroll="maplist">${list.map((m) => `<div class="list-row" data-on="pick" data-arg="${m.idx}" style="${ui.sel === m.idx ? 'background:var(--primary-soft)' : ''}">${av(m, 38)}<div class="sp"><b>${nameOf(m.idx)}</b><div class="faint" style="font-size:.76em">${m.status === 'PAUSED' ? t('paused') : lastHeard(m) + ' · ' + route(m)}</div></div>${m.status === 'PAUSED' ? '' : m.distanceM === null ? `<span class="pill mute">${t('noPosShort')}</span>` : `<span class="num" style="font-weight:800">${fmtDist(m.distanceM)}</span>${arrow(rel(m.bearingDeg), stColor(m.status), 32)}`}</div>`).join('')}</div>
   </div></div>
  </div>${tabs('map')}`;
} });

on('headingUp', () => { ui.headingUp = !ui.headingUp; render(); });
on('layers', () => { ui.layersOpen = !ui.layersOpen; render(); });
/** Locate me: back to the rings around me, nobody selected (the map is always centred on this phone). */
on('locate', () => { ui.fitAll = true; ui.sel = null; ui.layersOpen = false; render(); });

/** Measure the map's real box and the visible band; re-render once when it changed (rotation, sheet moved, fonts). */
afterRender.push(() => {
  if (ui.screen !== 'map') return;
  const wrap = document.querySelector<HTMLElement>('.mapwrap'); if (!wrap) return;
  const wr = wrap.getBoundingClientRect();
  const over = document.querySelector<HTMLElement>('.mapover')?.getBoundingClientRect();
  const sheet = document.querySelector<HTMLElement>('.mapsheet')?.getBoundingClientRect();
  const box = { w: Math.round(wr.width), h: Math.round(wr.height), top: Math.round((over?.bottom ?? wr.top) - wr.top) + 8, bottom: Math.round((sheet?.top ?? wr.bottom) - wr.top) - 8 };
  if (box.w < 50 || box.h < 50) return;
  const b = ui.mapBox;
  if (Math.abs(b.w - box.w) + Math.abs(b.h - box.h) + Math.abs(b.top - box.top) + Math.abs(b.bottom - box.bottom) > 4) { ui.mapBox = box; requestAnimationFrame(() => render()); }
});
/** Round action under the selected person (brief: round action row); the label is always visible. */
function roundBtn(ic: string, label: string, attrs: string, primary = false): string {
  return `<button class="rbtn${primary ? ' on' : ''}" ${attrs}><span class="rc">${icon(ic, 24)}</span><span class="rl">${label}</span></button>`;
}
on('fitAll', () => { ui.fitAll = !ui.fitAll; render(); });
on('pick', async (arg) => { ui.sel = Number(arg); ui.findSamples = []; if (ui.sheet === 'min') ui.sheet = 'half'; render(); await loadTrail(); });

// ---------------------------------------------------------------- people sheet on the map: handle · half · full (field test 0.1.1)
// Drag the handle (snaps to the nearest), tap it to show/hide, or use the arrow keys on it. Renders keep the dragged height.
const SNAPS = ['min', 'half', 'full'] as const;
let drag: { y: number; h: number; moved: boolean } | null = null;
let swallowTap = false;
on('sheetTap', () => { if (swallowTap) { swallowTap = false; return; } ui.sheet = ui.sheet === 'min' ? 'half' : 'min'; render(); });
const sheetEl = (): HTMLElement | null => document.querySelector<HTMLElement>('.mapsheet');
const wrapH = (): number => document.querySelector<HTMLElement>('.mapwrap')?.clientHeight ?? 600;
document.addEventListener('pointerdown', (e) => {
  const h = (e.target as HTMLElement).closest('.grabbtn'); const el = sheetEl();
  if (!h || !el) return;
  drag = { y: e.clientY, h: el.getBoundingClientRect().height, moved: false };
});
document.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dy = drag.y - e.clientY;
  if (!drag.moved && Math.abs(dy) < 6) return;
  drag.moved = true;
  ui.sheetDragH = Math.max(56, Math.min(wrapH() - 8, drag.h + dy));
  const el = sheetEl(); if (el) { el.style.transition = 'none'; el.style.height = `${ui.sheetDragH}px`; }
  e.preventDefault();
}, { passive: false });
const endDrag = (): void => {
  if (!drag) return;
  const moved = drag.moved; drag = null;
  if (!moved || ui.sheetDragH === null) return;
  const f = ui.sheetDragH / wrapH();
  ui.sheet = f < 0.25 ? 'min' : f < 0.72 ? 'half' : 'full';
  ui.sheetDragH = null; swallowTap = true; setTimeout(() => { swallowTap = false; }, 350);
  render();
};
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
document.addEventListener('keydown', (e) => {
  if (!(e.target as HTMLElement).closest?.('.grabbtn')) return;
  const i = SNAPS.indexOf(ui.sheet);
  if (e.key === 'ArrowUp' && i < 2) { ui.sheet = SNAPS[i + 1]!; render(); e.preventDefault(); (document.querySelector('.grabbtn') as HTMLElement | null)?.focus(); }
  if (e.key === 'ArrowDown' && i > 0) { ui.sheet = SNAPS[i - 1]!; render(); e.preventDefault(); (document.querySelector('.grabbtn') as HTMLElement | null)?.focus(); }
});
on('profile', async (arg) => { ui.sel = Number(arg); go('profile'); await loadTrail(); });

async function loadTrail(): Promise<void> {
  if (ui.sel === null) return;
  const r = await api.roster.trail(ui.sel);
  ui.trail = r.ok ? { idx: ui.sel, points: r.value } : null;
  render();
}

// ---------------------------------------------------------------- PEOPLE — searchable roster

screen('people', { live: true, tab: 'people', html: () => {
  const f = ui.filter;
  const list = roster().filter((m) => matches(m) && (f === 'all' || (f === 'lost' && (m.status === 'LOST' || m.status === 'STALE')) || (f === 'relayed' && m.hops > 0) || (f === 'pause' && m.status === 'PAUSED')));
  return `${sbar()}${topBar(t('people') + ' · ' + esc(S.group?.name ?? ''), null, `<button class="iconbtn" aria-label="${t('invitePeople')}" data-on="openInvite">${icon('plus')}</button>`)}
  <div class="body" data-keep-scroll="people">${headStrip()}
   <div class="search">${icon('search')}<input id="pq" data-model="q" data-redraw placeholder="${t('search')}" value="${esc(ui.q)}" autocomplete="off"></div>
   <div class="chips">${([['all', t('all')], ['lost', t('outRange')], ['relayed', t('relayed')], ['pause', t('paused')]] as const).map(([k, lb]) => `<button class="chip ${f === k ? 'on' : ''}" data-on="filter" data-arg="${k}">${lb}</button>`).join('')}</div>
   ${roster().length ? '' : `<div class="card pad" style="text-align:center" role="status"><b>${t('lookingTitle')}</b><div class="faint" style="font-size:.84em;margin-top:4px">${ui.joinedAt && Date.now() - ui.joinedAt > 20000 ? t('searchAdvice') : t('lookingSub')}</div><button class="btn" style="margin-top:10px" data-on="openInvite">${icon('qr')} ${t('showCode')}</button></div>`}
   <div class="card">${list.map((m) => `<div class="list-row" data-on="profile" data-arg="${m.idx}">${av(m)}<div class="sp"><b>${nameOf(m.idx)}</b> ${m.leader ? leaderTag() : ''}${m.sos ? `<span class="pill out">${icon('sos', 14)} ${t('sosFlag')}</span>` : ''}<div style="font-size:.78em">${stPill(m.status, m)}</div><div class="faint" style="font-size:.74em">${m.status === 'PAUSED' ? '' : lastHeard(m) + ' · ' + route(m) + ' · '}${icon('battery', 16)}${num(Math.round(m.battery * 100 / 15) + '%')}</div></div>${m.status === 'PAUSED' ? '' : `${distCell(m)}${m.bearingDeg !== null ? arrow(rel(m.bearingDeg), stColor(m.status), 36) : ''}`}</div>`).join('') || `<div class="pad faint">${roster().length ? t('noMatch') : t('lookingSub')}</div>`}</div>
  </div>${tabs('people')}`;
} });
on('filter', (k) => { ui.filter = k as typeof ui.filter; render(); });

// ---------------------------------------------------------------- PROFILE / HISTORY

function movement(): string {
  const p = (ui.trail?.idx === ui.sel ? ui.trail.points : []).filter((x) => x.distanceM !== null);
  if (p.length < 3) return t('movingUnknown');
  const diff = p[0]!.distanceM! - p[Math.min(4, p.length - 1)]!.distanceM!;
  return diff < -3 ? `↘ ${t('towardYou')}` : diff > 3 ? `↗ ${t('awayYou')}` : `■ ${t('still')}`;
}

screen('profile', { live: true, html: () => {
  const m = member(ui.sel);
  if (!m) return `${sbar()}${topBar(t('people'), 'people')}<div class="body faint">${t('err_UNKNOWN_MEMBER')}</div>`;
  const heardS = Math.round((Date.now() - m.lastNewSeqAt) / 1000);
  const pts = ui.trail?.idx === m.idx ? ui.trail.points : [];
  return `${sbar()}${topBar(nameOf(m.idx), 'people')}
  <div class="body" data-keep-scroll="profile">
   <div class="card pad"><div class="row">${av(m, 56)}<div class="sp"><div class="h1" style="margin:0">${nameOf(m.idx)} ${m.leader ? leaderTag() : ''}</div>${stPill(m.status, m)} ${m.sos ? `<span class="pill out">${icon('sos', 14)} ${t('sosFlag')}</span>` : ''}</div>${m.status === 'PAUSED' || m.bearingDeg === null ? '' : arrow(rel(m.bearingDeg), stColor(m.status), 52)}</div></div>
   <div class="grid g2">
    <div class="card kpi"><div class="sub">${t('lastSynced')}</div><div class="big">${num(heardS < 60 ? heardS + 's' : Math.round(heardS / 60) + 'm')}</div><div class="sub">${route(m)}</div></div>
    <div class="card kpi"><div class="sub">${t('distDir')}</div><div class="big">${m.distanceM === null ? '—' : num(fmtDist(m.distanceM))}</div><div class="sub">${m.distanceM === null ? t('noFix') : `${num(dir8(m.bearingDeg))} ${m.status !== 'OK' ? '· ' + t('lastKnown') : ''}`}</div></div>
    <div class="card kpi"><div class="sub">${t('movingTo')}</div><div class="big" style="font-size:1.05em;font-family:var(--font)">${movement()}</div><div class="sub num">${m.fixAgeMin ? `fix ${m.fixAgeMin} min` : ''}</div></div>
    <div class="card kpi"><div class="sub">${t('battery')} · ${t('accuracy')}</div><div class="big">${num(Math.round(m.battery * 100 / 15) + '%')}</div><div class="sub">${m.latE7 === null ? `<span class="warn-ink">${t('noPosReceived')}</span>` : `${num('±' + (m.accuracyM ?? '?') + ' m')} · ${m.fixAgeMin < 1 ? t('posFresh') : t('posAge', { n: num(m.fixAgeMin) })}`}</div></div>
   </div>
   ${m.status === 'LOST' ? `<div class="warn-box"><b>${t('lostFor', { n: num(Math.max(1, Math.round(heardS / 60))) })}</b> ${m.viaIdx !== null ? t('lostVia', { via: nameOf(m.viaIdx) }) : t('lostDirect')}</div>` : ''}
   <div class="grid g2" style="margin-bottom:10px">
    <button class="btn primary big" data-go="find">${icon('compass')} ${t('findHim')}</button>
    <button class="btn big" data-go="call">${icon('phone')} ${t('call')}</button>
    <button class="btn" data-on="ring" data-arg="${m.idx}">${icon('bell-ring')} ${t('ringMesh')}</button>
    <button class="btn" data-go="actions">${icon('message')} ${t('quickMsg')}</button>
   </div>
   <div class="h2">${t('history')}</div>
   <div class="card pad">${pts.length ? `<div class="tl">${pts.slice(0, 12).map((h) => `<div class="ev ${h.paused ? '' : h.hops > 0 ? 'warn' : 'in'}"><div class="row"><b class="sp" style="font-size:.9em">${h.paused ? t('histPaused') : h.viaIdx !== null ? t('histRelayed', { via: h.viaName ? esc(h.viaName) : num(h.viaIdx), n: num(h.links) }) : t('histDirect')}</b><span class="faint" style="font-size:.76em">${agoTs(h.rxAt)}</span></div><div class="faint" style="font-size:.76em">${h.distanceM !== null ? t('histFrom', { d: num(Math.round(h.distanceM)), dir: num(dir8(h.bearingDeg)) }) : t('histNoPos')}</div></div>`).join('')}</div>` : `<div class="faint">${t('historyEmpty')}</div>`}
    <button class="btn ghost" style="margin-top:6px" data-go="map">${icon('map')} ${t('showTrail')}</button></div>
  </div>`;
} });
const agoTs = (at: number): string => { const s = Math.round((Date.now() - at) / 1000); return s < 5 ? t('now') : s < 60 ? `${num(s + 's')} ${t('ago')}` : `${num(Math.round(s / 60))} ${t('min')} ${t('ago')}`; };

// ---------------------------------------------------------------- FIND — big arrow

function trend(): 'closer' | 'farther' | null {
  const s = ui.findSamples; if (s.length < 2) return null;
  const old = s.find((x) => Date.now() - x.at <= 8000) ?? s[0]!;
  const d = s[s.length - 1]!.d - old.d;
  return d < -2 ? 'closer' : d > 2 ? 'farther' : null;
}

screen('find', { live: true, html: () => {
  const m = member(ui.sel);
  if (!m) return `${sbar()}${topBar(t('find'), 'map')}<div class="body faint">${t('err_UNKNOWN_MEMBER')}</div>`;
  const tr = trend();
  return `${sbar()}${topBar(t('findTitle', { name: nameOf(m.idx) }), 'profile')}
  <div class="body" style="text-align:center">
   ${m.bearingDeg === null ? `<div class="warn-box" style="margin-top:20px">${t('noPosYet', { name: nameOf(m.idx) })}</div>` : `
   <div style="width:250px;height:250px;margin:8px auto;border-radius:50%;background:var(--surface);border:3px solid var(--border-strong);display:grid;place-items:center;position:relative;box-shadow:var(--shadow)">
    <span style="position:absolute;top:6px;font-weight:900;color:var(--out-ink);transform:rotate(${-(ui.heading ?? 0)}deg);transform-origin:50% 119px">N</span>
    <svg width="170" height="170" viewBox="0 0 120 120" style="transform:rotate(${rel(m.bearingDeg)}deg);transition:transform .5s" aria-hidden="true"><path d="M60 6 L86 94 L60 76 L34 94 Z" fill="${stColor(m.status)}"/></svg></div>
   <div class="num" style="font-size:2.6em;font-weight:900">${fmtDist(m.distanceM)}</div>
   <div style="font-weight:800" class="${m.status === 'OK' ? (tr === 'farther' ? 'warn-ink' : 'in') : 'warn-ink'}">${m.status === 'OK' ? (tr === 'closer' ? t('closer') : tr === 'farther' ? t('farther') : num(dir8(m.bearingDeg))) : t('lastKnownAgo', { ago: lastHeard(m) })}</div>`}
   <div class="card pad" style="text-align:start;margin-top:10px">
    <div class="row"><span class="sp">${t('accuracy')}</span><b class="num">${m.accuracyM ? '±' + (m.accuracyM + (S.me?.accuracyM ?? 0)) + ' m' : '—'}</b></div>
    <div class="row"><span class="sp">${t('path')}</span><span>${route(m)}</span>${m.hops === 0 ? bars(m.rssi) : ''}</div>
    <div class="faint" style="font-size:.8em;margin-top:6px">${t('last10')}</div>
    ${ui.heading === null ? `<div class="faint" style="font-size:.8em;margin-top:6px">${t('noCompass')}</div>` : ''}</div>
   <div class="grid g2" style="margin-top:4px"><button class="btn" data-on="ring" data-arg="${m.idx}">${icon('bell-ring')} ${t('ringMesh')}</button><button class="btn" data-go="call">${icon('phone')} ${t('call')}</button></div>
  </div>`;
} });

// ---------------------------------------------------------------- CALL — honest about the network

screen('call', { live: true, html: () => {
  const m = member(ui.sel);
  if (!m) return `${sbar()}${topBar(t('call'), 'map')}<div class="body faint">${t('err_UNKNOWN_MEMBER')}</div>`;
  return `${sbar()}${topBar(t('callTitle', { name: nameOf(m.idx) }), 'profile')}
  <div class="body">
   <div class="card pad" style="text-align:center"><div style="display:flex;justify-content:center">${av(m, 72)}</div><div class="h1" style="margin-top:8px">${nameOf(m.idx)}</div><div class="muted">${t('noNumber')}</div></div>
   <div class="card pad"><div class="row"><span class="ico-sq" style="color:var(--m-sell);background:var(--m-sell-bg)">${icon('signal')}</span><div class="sp"><b>${t('phoneCall')}</b><div class="faint" style="font-size:.8em">${t('phoneCallDesc')}</div></div><span class="pill mute">${t('notAvail')}</span></div>
    <button class="btn" style="margin-top:10px" disabled>${icon('phone')} ${t('call')}</button></div>
   <div class="card pad"><div class="row"><span class="ico-sq" style="background:var(--in-soft);color:var(--in-ink)">${icon('bluetooth')}</span><div class="sp"><b>${t('ringMeshTitle')}</b><div class="faint" style="font-size:.8em">${t('ringMeshDesc')}</div></div><span class="pill ${m.status === 'LOST' ? 'warn' : 'in'}">${m.status === 'LOST' ? t('carriedLater') : t('worksNow')}</span></div>
    <button class="btn in" style="margin-top:10px" data-on="ring" data-arg="${m.idx}">${icon('bell-ring')} ${t('ringBtn', { name: nameOf(m.idx) })}</button></div>
  </div>`;
} });

on('ring', async (arg) => {
  const r = await api.action.ring(Number(arg));
  if (!r.ok) { failToast(r); return; }
  ui.sel = Number(arg); ui.ringSeq = r.value; go('ring');
});

screen('ring', { live: true, html: () => {
  const m = member(ui.sel);
  const ev = ui.ringSeq !== null ? eventOf(myIdx(), ui.ringSeq) : undefined;
  const rc = ev?.receipts ?? {};
  const relay = m?.viaIdx ?? null;
  const relayGot = relay !== null && rc[relay] !== undefined;
  const got = m ? rc[m.idx] !== undefined : false;
  const heard = m ? rc[m.idx] === 1 : false;
  return `${sbar()}<div class="overlay blue"><div>${icon('bell-ring', 56)}</div><div class="big">${t('ringing', { name: m ? nameOf(m.idx) : '' })}</div>
   <div>${m ? t('sentRoute', { route: route(m) }) : ''}</div>
   <div class="card pad" style="margin-top:14px;color:var(--ink);width:100%">
    ${relay !== null ? `<div class="row"><span class="sp">${t('deliveredTo', { name: nameOf(relay) })}</span><span class="pill ${relayGot ? 'in' : 'warn'}">${relayGot ? icon('check', 14) : '…'}</span></div>` : ''}
    <div class="row" style="margin-top:6px"><span class="sp">${t('deliveredTo', { name: m ? nameOf(m.idx) : '' })}</span><span class="pill ${got ? 'in' : 'warn'}">${got ? icon('check', 14) : '…'}</span></div>
    <div class="row" style="margin-top:6px"><span class="sp">${t('heardIt', { name: m ? nameOf(m.idx) : '' })}</span><span class="pill ${heard ? 'in' : 'warn'}">${heard ? icon('check', 14) : '…'}</span></div>
    ${m?.status === 'LOST' ? `<div class="faint" style="font-size:.8em;margin-top:8px">${t('ringOutOfRange', { name: nameOf(m.idx) })}</div>` : ''}
   </div>
   <button class="btn obtn big" data-go="profile">${t('close')}</button></div>`;
} });

void bars; void S;
