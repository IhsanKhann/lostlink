/** Template actions (prototype v2 §3): actions panel · compose · roll call · activity. Templates are data from :core. */
import { icon } from './icons.ts';
import type { ActionDto, EventDto } from '../../../../packages/contracts/index.ts';
import { api } from '../api.ts';
import { L, t } from '../i18n.ts';
import { TEMPLATE_LOOK, actionLook, tintCss } from '../present.ts';
import { failToast, S, ago, dir8, errText, esc, fmtDist, go, myEvents, myIdx, nameOf, num, on, render, roster, screen, toast, tpl, ui } from './core.ts';
import { av, sbar, tabs, topBar } from './parts.ts';
import { rulesLine } from './setup.ts';

const pc = { URGENT: 'out', NEEDS_REPLY: 'warn', INFO: 'pri' } as const;
const priLabel = (p: ActionDto['priority']): string => p === 'URGENT' ? t('priUrgent') : p === 'NEEDS_REPLY' ? t('priReply') : t('priInfo');
const action = (): ActionDto | undefined => tpl()?.actions.find((a) => a.id === ui.actionId);
export const labelOf = (actionId: number): { ic: string; label: string } => {
  const tp = tpl(); const a = tp?.actions.find((x) => x.id === actionId);
  if (!tp || !a) return { ic: '•', label: '' };
  const look = actionLook(tp.key, a.key);
  return { ic: look.ic, label: L(look.label) };
};

screen('actions', { live: true, tab: 'actions', html: () => {
  const tp = tpl(); if (!tp) return '';
  const look = TEMPLATE_LOOK[tp.key]!;
  return `${sbar()}${topBar(t('actions') + ' · ' + look.ic + ' ' + L(look.name), null, `<button class="iconbtn" aria-label="${t('aboutTemplate')}" data-go="tpldetail">${icon('info')}</button>`)}
  <div class="body">
   <div class="note-box">${rulesLine()}</div>
   <div class="grid g2">${tp.actions.map((a) => { const al = actionLook(tp.key, a.key); const urgent = a.priority === 'URGENT'; return `<button class="tile" data-on="pickAction" data-arg="${a.id}" style="${urgent ? 'border:2px solid var(--out)' : ''}">
     <div class="row" style="width:100%"><span class="ico-sq" style="${urgent ? 'background:var(--out-soft);color:var(--out-ink)' : tintCss(look.tint)}">${al.ic}</span><span class="sp"></span><span class="pill ${pc[a.priority]}">${priLabel(a.priority)}</span></div>
     <b>${L(al.label)}</b><span class="desc">${L(al.sub)}</span></button>`; }).join('')}</div>
  </div>${tabs('actions')}`;
} });

on('pickAction', (arg) => {
  ui.actionId = Number(arg);
  const a = action(); if (!a) return;
  if (a.kind === 'SOS') { go('soshold'); return; }
  if (a.kind === 'ROLLCALL') { go('rollcall'); return; }
  ui.minutes = a.key === 'rest' ? 20 : 15; ui.count = 1;
  go('compose');
});

/** Who it reaches now, from the roster — stated plainly, including store-and-forward. */
function reachNote(): string {
  const r = roster();
  const ok = r.filter((m) => m.status === 'OK' || m.status === 'PAUSED');
  const d = ok.filter((m) => m.hops === 0).length, rel = ok.length - d;
  const out = r.filter((m) => m.status === 'LOST' || m.status === 'STALE').map((m) => nameOf(m.idx));
  if (!ok.length) return t('nobodyYet');
  return t('reachNow', { n: num(ok.length), d: num(d), r: num(rel) }) + (out.length ? ' ' + t('carried', { names: out.join(', ') }) : '');
}

screen('compose', { live: true, html: () => {
  const a = action(); const tp = tpl(); if (!a || !tp) { queueMicrotask(() => go('actions', false)); return ''; }
  const al = actionLook(tp.key, a.key); const look = TEMPLATE_LOOK[tp.key]!;
  const mins = a.key === 'rest' ? [10, 20, 30, 45] : [5, 10, 15, 30];
  const param = a.kind === 'TIME' ? `<div class="field"><label>${t('inMinutes')}</label><div class="seg">${mins.map((n) => `<button class="${ui.minutes === n ? 'on' : ''}" data-on="minutes" data-arg="${n}">${num(n)} ${t('min')}</button>`).join('')}</div></div>`
    : a.kind === 'POINT' ? `<div class="field"><label>${t('where')}</label><div class="tile on"><b>${t('mySpot')}</b><span class="desc num">${S.me ? `${(S.me.latE7 / 1e7).toFixed(5)}°, ${(S.me.lonE7 / 1e7).toFixed(5)}° · ±${S.me.accuracyM} m` : ''}</span>${S.me ? '' : `<span class="desc warn-ink">${t('noFixPoint')}</span>`}</div></div>`
    : a.kind === 'ASK' ? `<div class="field"><label>${t('howMany')}</label><div class="seg">${[1, 2, 3, 5, 10].map((n) => `<button class="${ui.count === n ? 'on' : ''}" data-on="count" data-arg="${n}">${num(n)}</button>`).join('')}</div></div>`
    : `<div class="faint">${t('oneTap')}</div>`;
  const preview = a.kind === 'TIME' ? `${L(al.label)} — ${num(ui.minutes)} ${t('min')}` : a.kind === 'ASK' ? `${L(al.label)} · ${num(ui.count)}` : L(al.label);
  return `${sbar()}${topBar(al.ic + ' ' + L(al.label), 'actions')}
  <div class="body">${param}
   <div class="h2">${t('everyoneSees')}</div>
   <div class="card pad" style="border:2px solid ${a.priority === 'URGENT' ? 'var(--out)' : 'var(--primary)'}"><div class="row"><span class="ico-sq" style="${tintCss(look.tint)}">${al.ic}</span><div class="sp"><b>${preview}</b><div class="faint" style="font-size:.8em">${t('fromName', { name: nameOf(myIdx()) })}</div></div></div>${a.priority !== 'INFO' ? `<div class="faint" style="font-size:.8em;margin-top:8px">${t('mustSeen', { seen: `<b>${t('seen')}</b>` })}</div>` : ''}</div>
   <div class="note-box">${reachNote()}</div>
  </div><div class="foot"><button class="btn ${a.priority === 'URGENT' ? 'out' : 'primary'} big" data-on="sendAction">${icon('megaphone')} ${t('send')}</button></div>`;
} });

on('minutes', (n) => { ui.minutes = Number(n); render(); });
on('count', (n) => { ui.count = Number(n); render(); });
on('sendAction', async () => {
  const a = action(); if (!a) return;
  const param = a.kind === 'TIME' ? ui.minutes : a.kind === 'ASK' ? ui.count : 0;
  const r = await api.action.send(a.id, param);
  if (!r.ok) { failToast(r); return; }
  go('activity'); toast(t('sentToast'));
});

// ---------------------------------------------------------------- ROLL CALL

/** The roll call on screen is my latest one (the core keeps it in the event log). */
function myRollcall(): EventDto | undefined {
  const rc = myEvents('ROLLCALL'); return rc[rc.length - 1];
}

screen('rollcall', { live: true, html: () => {
  const tp = tpl(); if (!tp) return '';
  const a = tp.actions.find((x) => x.id === ui.actionId && x.kind === 'ROLLCALL') ?? tp.actions.find((x) => x.kind === 'ROLLCALL')!;
  const al = actionLook(tp.key, a.key);
  const ev = myRollcall();
  if (ev && ui.rollSeq !== ev.eventSeq) { ui.rollSeq = ev.eventSeq; ui.rollResult = null; }
  if (ev) void fetchRoll(ev.eventSeq);
  const o = roster(); const res = ui.rollResult ?? {};
  const state = (idx: number) => res[idx] ?? (ev?.receipts[idx] === undefined ? 'NOT_REACHED' : ev.receipts[idx] === 0 ? 'DELIVERED' : 'HERE');
  const n = o.filter((m) => state(m.idx) === 'HERE').length + 1;
  const missing = o.filter((m) => state(m.idx) !== 'HERE');
  return `${sbar()}${topBar(al.ic + ' ' + L(al.label), 'actions')}
  <div class="body" data-keep-scroll="roll">
   ${ev ? `<div class="card pad" style="text-align:center"><div class="num" style="font-size:3em;font-weight:900;line-height:1.1">${n}/${o.length + 1}</div><div class="muted">${t('saidHere')} · ${t('startedAgo', { ago: ago(ev.rxAt) })}</div>
    <div style="height:10px;border-radius:5px;background:var(--surface-2);margin-top:10px;overflow:hidden"><div style="height:100%;width:${n / (o.length + 1) * 100}%;background:var(--in)"></div></div></div>
   <div class="card">${o.map((m) => { const r = state(m.idx); return `<div class="list-row" data-on="profile" data-arg="${m.idx}">${av(m, 38)}<b class="sp">${nameOf(m.idx)}</b>${r === 'HERE' ? `<span class="pill in">${t('hereP')}</span>` : r === 'DELIVERED' ? `<span class="pill warn">${t('deliveredP')}</span>` : `<span class="pill out">${t('notReachedP')}</span>`}</div>`; }).join('')}</div>
   ${missing.length ? `<div class="warn-box"><b>${t('missing', { n: num(missing.length) })}</b> ${missing.map((m) => state(m.idx) === 'DELIVERED' ? t('missingDelivered', { name: nameOf(m.idx) })
      : t('missingNotReached', { name: nameOf(m.idx) }) + (m.distanceM !== null ? ` — ${num(fmtDist(m.distanceM))} ${num(dir8(m.bearingDeg))}` : '')).join(' · ')}</div>` : `<div class="note-box">${t('allHere')}</div>`}`
   : `<div class="card pad" style="text-align:center"><div>${icon('hand', 56)}</div><div class="muted" style="margin-top:6px">${t('rcNone')}</div></div>`}
  </div><div class="foot">${ev ? `<button class="btn" data-on="startRoll" data-arg="${a.id}">${t('askAgain')}</button>${(() => { const lost = missing.find((m) => state(m.idx) === 'NOT_REACHED'); return lost ? `<button class="btn out" data-on="findMember" data-arg="${lost.idx}">${t('findName', { name: nameOf(lost.idx) })}</button>` : ''; })()}`
    : `<button class="btn primary big" data-on="startRoll" data-arg="${a.id}">${t('startRc', { label: L(al.label) })}</button>`}</div>`;
} });

let rollBusy = false;
async function fetchRoll(seq: number): Promise<void> {
  if (rollBusy) return; rollBusy = true;
  const r = await api.rollcall.result(seq);
  rollBusy = false;
  if (r.ok && ui.rollSeq === seq && JSON.stringify(r.value) !== JSON.stringify(ui.rollResult)) { ui.rollResult = r.value; render(); }
}

on('startRoll', async (arg) => {
  const a = tpl()?.actions.find((x) => x.id === Number(arg));
  const r = a && a.id !== 2 ? await api.action.send(a.id, 0) : await api.rollcall.start();
  if (!r.ok) { failToast(r); return; }
  ui.rollSeq = r.value; ui.rollResult = null; render();
});
on('findMember', (arg) => { ui.sel = Number(arg); ui.findSamples = []; go('find'); });

// ---------------------------------------------------------------- ACTIVITY — the group's log, newest first

interface Item { at: number; cls: string; title: string; sub?: string; btn?: string; kind: 'alerts' | 'actions' }

function items(): Item[] {
  const out: Item[] = [];
  const total = roster().length;
  for (const a of S.alerts ?? []) {
    switch (a.kind) {
      case 'OutOfRange': { const m = roster().find((x) => x.idx === a.idx); out.push({ at: a.atMs, cls: 'out', kind: 'alerts', title: t('aOut', { name: nameOf(a.idx) }),
        sub: m && m.distanceM !== null && a.viaIdx !== null ? t('aOutVia', { d: num(Math.round(m.distanceM)), dir: num(dir8(m.bearingDeg)), via: nameOf(a.viaIdx) }) : t('aOutKept'),
        btn: `<button class="btn out" style="margin-top:6px;min-height:44px" data-on="findMember" data-arg="${a.idx}">${t('find')}</button>` }); break; }
      case 'FarFromGroup': out.push({ at: a.atMs, cls: 'warn', kind: 'alerts', title: t('aFar', { name: nameOf(a.idx), d: num(Math.round(a.distanceM)) }) }); break;
      case 'SosIn': out.push({ at: a.atMs, cls: 'out', kind: 'alerts', title: t('aSos', { name: nameOf(a.origin) }),
        btn: `<button class="btn out" style="margin-top:6px;min-height:44px" data-on="findMember" data-arg="${a.origin}">${t('find')}</button>` }); break;
      case 'SosCancelled': out.push({ at: a.atMs, cls: 'in', kind: 'alerts', title: t('aSosCancel', { name: nameOf(a.origin) }) }); break;
      case 'RingIn': out.push({ at: a.atMs, cls: '', kind: 'alerts', title: t('aRing', { name: nameOf(a.origin) }) }); break;
      case 'RollcallIn': out.push({ at: a.atMs, cls: '', kind: 'alerts', title: t('aRc', { name: nameOf(a.origin) }) }); break;
      case 'IndexChanged': out.push({ at: a.atMs, cls: '', kind: 'alerts', title: t('aIdx') }); break;
      default: break;
    }
  }
  for (const e of S.events ?? []) {
    const mine = e.origin === myIdx();
    const seen = Object.entries(e.receipts).filter(([k, v]) => Number(k) !== e.origin && v >= 1).length;
    if (e.type === 'ACTION') {
      const l = labelOf(e.actionId);
      const a = tpl()?.actions.find((x) => x.id === e.actionId);
      const p = a?.kind === 'TIME' ? ` — ${num(e.param)} ${t('min')}` : a?.kind === 'ASK' ? ` · ${num(e.param)}` : '';
      out.push({ at: e.rxAt, cls: a?.priority === 'URGENT' ? 'out' : a?.priority === 'NEEDS_REPLY' ? 'warn' : '', kind: 'actions',
        title: `${l.ic} ${nameOf(e.origin)}: ${esc(l.label)}${p}`,
        sub: [a && a.priority !== 'INFO' && mine ? t('seenBy', { n: num(seen), m: num(total) }) : '', e.distanceM !== null && !mine ? `${num(fmtDist(e.distanceM))} ${num(dir8(e.bearingDeg))}` : ''].filter(Boolean).join(' · ') });
    } else if (mine && e.type === 'SOS') out.push({ at: e.rxAt, cls: 'out', kind: 'actions', title: t('eMySos'), sub: t('seenBy', { n: num(seen), m: num(total) }) });
    else if (mine && e.type === 'RING') out.push({ at: e.rxAt, cls: '', kind: 'actions', title: t('eRing', { name: nameOf(e.target) }) });
    else if (mine && e.type === 'ROLLCALL') out.push({ at: e.rxAt, cls: 'in', kind: 'actions', title: t('eRc', { n: num(seen + 1), m: num(total + 1) }) });
  }
  return out.sort((x, y) => y.at - x.at);
}

screen('activity', { live: true, tab: 'activity', html: () => {
  const list = items().filter((i) => ui.actFilter === 'all' || i.kind === ui.actFilter);
  return `${sbar()}${topBar(t('activity'), null)}
  <div class="body" data-keep-scroll="activity"><div class="chips">${([['all', t('all')], ['alerts', t('alertsF')], ['actions', t('actionsF')]] as const).map(([k, lb]) => `<button class="chip ${ui.actFilter === k ? 'on' : ''}" data-on="actFilter" data-arg="${k}">${lb}</button>`).join('')}</div>
   <div class="card pad">${list.length ? `<div class="tl">${list.slice(0, 60).map((i) => `<div class="ev ${i.cls}"><div class="row"><b class="sp">${i.title}</b><span class="faint" style="font-size:.76em">${ago(i.at)}</span></div>${i.sub ? `<div class="faint" style="font-size:.8em">${i.sub}</div>` : ''}${i.btn ?? ''}</div>`).join('')}</div>` : `<div class="faint">${t('emptyActivity')}</div>`}</div>
  </div>${tabs('activity')}`;
} });
on('actFilter', (k) => { ui.actFilter = k as typeof ui.actFilter; render(); });

void esc;
