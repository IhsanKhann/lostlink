/**
 * Alerts (prototype v2 §4): SOS hold → SOS sent with receipts; incoming overlays — out of range, SOS, actions,
 * ring, roll call. Colour = priority (POS roles): red urgent, amber needs reply, blue info. Every alert has an action.
 */
import { icon } from './icons.ts';
import { leaderTag } from './parts.ts';
import { sized } from './core.ts';
import { ANSWER } from '../../../../packages/contracts/index.ts';
import { api } from '../api.ts';
import { t } from '../i18n.ts';
import { S, ago, dir8, errText, eventOf, fmtDist, go, member, myEvents, nameOf, num, on, render, roster, screen, toast, tpl, ui, type Overlay } from './core.ts';
import { labelOf } from './act.ts';
import { bigArrow, lastHeard, rel, route, sbar, topBar } from './parts.ts';

// ---------------------------------------------------------------- SOS: hold 2 s

const HOLD_MS = 2000;
let holdTimer = 0;

screen('soshold', { html: () => `${sbar()}${topBar(icon('sos') + ' ' + t('sos'), 'map')}
  <div class="body"><div class="sospanel">
    <div class="sostile"><div class="h1" style="margin:0">${t('holdTitle')}</div><div class="muted">${t('holdSub')}</div></div>
    <div class="holdring" id="hold" role="button" tabindex="0" aria-label="${t('holdTitle')}">${icon('sos', 40)}<span>${t('hold')}</span></div></div>
   <div class="card pad row">${icon('people')}<div class="sp"><b>${t('sosWho', { n: num(roster().filter((m) => m.status !== 'LOST').length) })}</b><div class="faint" style="font-size:.82em">${t('sosWhat')}</div></div></div>
   <div class="card pad row">${icon('phone')}<div class="sp">${t('disclaimer')}</div></div></div>` });

/** Pointer events for the hold (a click can't be a 2-second hold); wired once at boot. */
export function wireHold(): void {
  const root = document.getElementById('app')!;
  const cancel = () => { clearTimeout(holdTimer); ui.holding = false; document.getElementById('hold')?.classList.remove('holding'); };
  root.addEventListener('pointerdown', (e) => {
    const el = (e.target as HTMLElement).closest('#hold');
    if (!el) return;
    e.preventDefault();
    ui.holding = true; el.classList.add('holding');
    holdTimer = window.setTimeout(async () => {
      ui.holding = false;
      const r = await api.sos.raise();
      if (!r.ok) { toast(errText(r)); return; }
      try { navigator.vibrate?.(400); } catch { /* none */ }
      go('sossent');
    }, HOLD_MS);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) root.addEventListener(ev, (e) => { if ((e.target as HTMLElement).closest?.('#hold') || ev !== 'pointerleave') cancel(); }, true);
}

// ---------------------------------------------------------------- SOS sent: evidence, not hope

screen('sossent', { live: true, html: () => {
  const sos = myEvents('SOS').filter((e) => !e.cancelled).pop();
  const rc = sos?.receipts ?? {};
  const rows = roster().map((m) => {
    const r = rc[m.idx];
    const [txt, cls] = r === ANSWER.COMING ? [t('pComing'), 'in'] : r === ANSWER.HERE ? [t('pSeen'), 'in'] : r === ANSWER.DELIVERED ? [t('pDelivered'), 'in']
      : m.status === 'LOST' ? [t('pOut'), 'out'] : [t('pWaiting'), 'warn'];
    return `<div class="row" style="padding:4px 0"><b class="sp">${nameOf(m.idx)}</b><span class="pill ${cls}">${txt}</span></div>`;
  }).join('');
  return `${sbar()}<div class="overlay red"><div>${icon('radio', 64)}</div><div class="big">${t('sosSent')}</div>
   <div class="card pad" style="color:var(--ink);width:100%;text-align:start;max-height:45vh;overflow:auto">${rows || `<div class="faint">${t('nobodyYet')}</div>`}</div>
   <div style="font-size:.85em;margin-top:8px">${t('disclaimer')}</div>
   ${sos || S.group?.sosActive ? `<button class="btn obtn big" data-on="cancelSos">${t('cancelSos')}</button>` : `<button class="btn obtn big" data-go="map">${t('close')}</button>`}</div>`;
} });

on('cancelSos', async () => {
  const r = await api.sos.cancel();
  if (!r.ok) { toast(errText(r)); return; }
  go('map'); toast(t('sosCancelled'));
});

// ---------------------------------------------------------------- incoming overlays (rendered above any screen)

const dropTop = (): void => { ui.overlays.shift(); render(); };
on('dismiss', () => dropTop());
on('ackTop', async (answer) => {
  const o = ui.overlays[0]; if (!o || o.kind === 'lost') return;
  const r = await api.action.ack(o.origin, o.seq, Number(answer));
  if (!r.ok) toast(errText(r));
  dropTop();
});
on('ackFind', async (answer) => {
  const o = ui.overlays[0]; if (!o) return;
  const idx = o.kind === 'lost' ? o.idx : o.origin;
  if (o.kind !== 'lost') { const r = await api.action.ack(o.origin, o.seq, Number(answer)); if (!r.ok) toast(errText(r)); }
  ui.overlays.shift(); ui.sel = idx; ui.findSamples = []; go('find');
});
on('waitForMe', async () => {
  const o = ui.overlays[0];
  const wait = tpl()?.actions.find((a) => a.key === 'wait');
  if (o && o.kind === 'action') await api.action.ack(o.origin, o.seq, ANSWER.HERE);
  if (wait) { const r = await api.action.send(wait.id, 0); if (!r.ok) toast(errText(r)); }
  dropTop();
});

function from(idx: number): string {
  const m = member(idx);
  if (!m) return nameOf(idx);
  return `${nameOf(idx)} ${m.leader ? leaderTag() : ''} · ${m.distanceM !== null ? `${num(fmtDist(m.distanceM))} ${num(dir8(m.bearingDeg))} · ` : ''}${route(m)}`;
}

function overlay(o: Overlay): string {
  if (o.kind === 'lost') {
    const m = member(o.idx);
    return `<div class="overlay red" role="alertdialog"><div>${icon('warning', 56)}</div><div class="big">${t('isOut', { name: nameOf(o.idx) })}</div>
     <div>${m ? t('lastSeenLine', { ago: lastHeard(m), d: m.distanceM !== null ? num(Math.round(m.distanceM)) : '—', dir: num(dir8(m.bearingDeg)) }) : ''}${m?.viaIdx !== null && m?.viaIdx !== undefined ? ' · ' + t('viaName', { name: nameOf(m.viaIdx) }) : ''}</div>
     ${m?.bearingDeg !== null && m?.bearingDeg !== undefined ? bigArrow(rel(m.bearingDeg), 'currentColor', 140) : ''}
     <button class="btn obtn big" data-on="ackFind" data-arg="0">${t('showWay')}</button><button class="btn obtn2" data-on="dismiss">${t('imLooking')}</button></div>`;
  }
  if (o.kind === 'sosin') {
    const ev = eventOf(o.origin, o.seq);
    return `<div class="overlay red" role="alertdialog"><div>${icon('sos', 56)}</div><div class="big">${t('sosIn', { name: nameOf(o.origin) })}</div>
     <div>${ev && ev.distanceM !== null ? `${num(fmtDist(ev.distanceM))} ${num(dir8(ev.bearingDeg))} · ` : ''}${ev ? ago(ev.rxAt) : ''}${ev && ev.viaIdx !== null ? ' · ' + route({ viaIdx: ev.viaIdx, viaName: member(ev.viaIdx)?.name ?? null, links: ev.links }) : ''}</div>
     ${ev?.bearingDeg !== null && ev?.bearingDeg !== undefined ? bigArrow(rel(ev.bearingDeg), 'currentColor') : ''}
     <button class="btn obtn big" data-on="ackFind" data-arg="${ANSWER.COMING}">${t('imGoing')}</button><button class="btn obtn2" data-on="ackTop" data-arg="${ANSWER.HERE}">${t('seen')}</button>
     <div style="font-size:.8em;margin-top:10px">${t('disclaimer')}</div></div>`;
  }
  if (o.kind === 'ring') {
    return `<div class="overlay blue" role="alertdialog"><div>${icon('bell-ring', 56)}</div><div class="big">${t('ringingYou', { name: nameOf(o.origin) })}</div>
     <div>${from(o.origin)}</div>
     <button class="btn obtn big" data-on="ackTop" data-arg="${ANSWER.HERE}">${t('heardItBtn')}</button><button class="btn obtn2" data-on="ackFind" data-arg="${ANSWER.HERE}">${icon('compass')} ${t('find')}</button></div>`;
  }
  if (o.kind === 'rollcall') {
    return `<div class="overlay amber" role="alertdialog"><div>${icon('hand', 56)}</div><div class="big">${t('rcInTitle', { name: nameOf(o.origin) })}</div>
     <div>${from(o.origin)}</div>
     <button class="btn obtn big" data-on="ackTop" data-arg="${ANSWER.HERE}">${t('rcAnswer')}</button><button class="btn obtn2" data-on="dismiss">${t('close')}</button></div>`;
  }
  // action received
  const a = tpl()?.actions.find((x) => x.id === o.actionId);
  const l = labelOf(o.actionId);
  const ev = eventOf(o.origin, o.seq);
  const color = o.priority === 'URGENT' ? 'red' : o.priority === 'NEEDS_REPLY' ? 'amber' : 'blue';
  const left = a?.kind === 'TIME' && ev ? Math.max(0, ev.rxAt + o.param * 60000 - Date.now()) : 0;
  const mm = String(Math.floor(left / 60000)).padStart(2, '0'), ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
  const coming = a?.kind === 'TIME' || a?.kind === 'POINT' || a?.kind === 'ASK';
  return `<div class="overlay ${color}" role="alertdialog"><div>${sized(l.ic, 56)}</div><div style="opacity:.9">${from(o.origin)}</div>
   <div class="big">${l.label}${a?.kind === 'TIME' ? ` — ${num(o.param)} ${t('min')}` : a?.kind === 'ASK' ? ` · ${num(o.param)}` : ''}</div>
   ${a?.kind === 'TIME' ? `<div class="num" style="font-size:2.4em;font-weight:900">${mm}:${ss}</div>` : ''}
   ${a?.kind === 'POINT' && ev && ev.bearingDeg !== null ? `${bigArrow(rel(ev.bearingDeg), 'currentColor', 120)}<div>${t('theirPin', { d: num(fmtDist(ev.distanceM)), dir: num(dir8(ev.bearingDeg)) })}</div>` : ''}
   <button class="btn obtn big" data-on="ackTop" data-arg="${coming ? ANSWER.COMING : ANSWER.HERE}">${coming ? t('seenComing') : t('seen')}</button>
   ${tpl()?.actions.some((x) => x.key === 'wait') && a?.kind === 'TIME' ? `<button class="btn obtn2" data-on="waitForMe">${t('waitForMe')}</button>` : `<button class="btn obtn2" data-on="dismiss">${t('close')}</button>`}</div>`;
}

/** The overlay layer: the first queued alert, drawn over whatever screen is open. */
export const overlayLayer = (): string => {
  const o = ui.overlays[0];
  return o ? `<div style="position:absolute;inset:0;z-index:9">${overlay(o)}</div>` : '';
};

void S;
