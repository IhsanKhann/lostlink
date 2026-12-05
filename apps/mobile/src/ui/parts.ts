/** Shared chrome and components — ported 1:1 from prototype v2 (sbar, topBar, tabs, headStrip, av, pill, arrow). */
import { icon } from './icons.ts';
import type { MemberDto, Status } from '../../../../packages/contracts/index.ts';
import { L, t } from '../i18n.ts';
import { TEMPLATE_LOOK, tintCss, tintOf } from '../present.ts';
import { hearing } from './proof.ts';
import { S, SIMULATED, counts, esc, initials, isUr, num, tpl, ui } from './core.ts';

export const stKey = (s: Status): 'ok' | 'stale' | 'lost' | 'pause' => ({ OK: 'ok', STALE: 'stale', LOST: 'lost', PAUSED: 'pause' } as const)[s];
export const stColor = (s: Status): string => ({ OK: 'var(--in)', STALE: 'var(--warn-line)', LOST: 'var(--out)', PAUSED: 'var(--ink-3)' })[s];
/** Status in words a family understands: "Not heard for 4 min" rather than a technical state (spec, Nielsen #2). */
export const stPill = (s: Status, m?: { lastNewSeqAt: number }): string => ({
  OK: `<span class="pill in">● ${t('online')}</span>`, STALE: `<span class="pill warn">◐ ${t('stale')}</span>`,
  LOST: `<span class="pill out">${icon('cross', 14)} ${m ? t('notHeardMin', { n: num(Math.max(1, Math.round((Date.now() - m.lastNewSeqAt) / 60000))) }) : t('offline')}</span>`,
  PAUSED: `<span class="pill mute">‖ ${t('paused')}</span>`,
})[s];

/** "via Sara · 2 hops" or "direct". Field test 0.1.1: on 3 phones nobody could tell whether the middle phone forwarded,
 *  so a relayed member shows who carried it and how many links (hops + 1), with the relay icon. Sequence numbers stay off. */
export const route = (m: { viaIdx: number | null; viaName: string | null; links: number }): string =>
  m.viaIdx !== null
    ? `${icon('relay', 14)} ${t('viaHops', { name: m.viaName ? esc(m.viaName) : num(m.viaIdx), n: num(m.links) })}`
    : t('direct');

export const av = (m: { idx: number; status: Status }, size = 44): string =>
  `<div class="av" style="${tintCss(tintOf(m.idx))};width:${size}px;height:${size}px">${initials(m.idx)}<span class="sd" style="background:${stColor(m.status)}"></span></div>`;

export const arrow = (deg: number, col: string, s = 40): string =>
  `<svg width="${s}" height="${s}" viewBox="0 0 40 40" style="transform:rotate(${deg}deg);transition:transform .5s;flex:none" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="var(--surface-2)"/><path d="M20 4 L29 30 L20 25 L11 30 Z" fill="${col}"/></svg>`;
export const bigArrow = (deg: number, fill: string, size = 130): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 120 120" style="margin:8px;transform:rotate(${deg}deg);transition:transform .5s" aria-hidden="true"><path d="M60 6 L86 94 L60 76 L34 94 Z" fill="${fill}"/></svg>`;

/** Arrow angle on screen: bearing minus the phone's heading (north-up when there is no compass). */
export const rel = (bearing: number | null | undefined): number => (bearing ?? 0) - (ui.heading ?? 0);

/**
 * Live proof strip (DONE_PLAN R2) in place of the prototype's fake phone status bar. Every value comes from Android:
 * ✈ airplane · network · bytes used · Bluetooth · last packet heard. In the browser demo it says DEMO instead.
 * Bluetooth off is a red banner (R1).
 */
export function sbar(): string {
  const p = S.proof;
  if (SIMULATED || !p) {
    const demo = SIMULATED ? `<button class="demo" data-on="openDemo">${t('demo')}</button>` : '';
    const gps = S.me ? `${icon('gps', 14)} ${num('±' + S.me.accuracyM + ' m')}` : `<span class="bad">${icon('gps', 14)} ${t('gpsNone')}</span>`;
    return `<div class="sbar">${demo}<span>${S.serviceRunning ? `${icon('bluetooth', 14)} ${t('radioOn')}` : `<button class="bad" data-on="startRadio">${icon('bluetooth', 14)} ${t('radioOff')}</button>`} · ${gps}</span></div>`;
  }
  // A failed read must never look like proof (field test R5): unknown is shown as unknown, in warning colour.
  const bytes = p.uidRxBytes === null || p.uidTxBytes === null ? `<span class="warn-ink">${t('bytesNa')}</span>` : num(fmtBytes(p.uidRxBytes + p.uidTxBytes));
  const netUnread = p.activeNetwork.startsWith('unknown') || p.activeNetwork.startsWith('error');
  const net = p.activeNetwork === 'none' ? t('netNone') : netUnread ? `<span class="warn-ink">${t('netUnknown')}</span>` : `<span class="bad">${esc(p.activeNetwork)}</span>`;
  const air = p.airplaneMode === true ? `<b class="air">${icon('airplane', 14)} ${t('airplaneOn')}</b>`
    : p.airplaneMode === false ? `<span class="bad">${icon('airplane', 14)} ${t('airplaneOff')}</span>` : `<span class="warn-ink">${icon('airplane', 14)} ${t('airplaneUnknown')}</span>`;
  const hear = hearing(p);
  const last = hear.state === 'hearing' ? `${icon('bluetooth', 14)} ${num(hear.secs + t('sec'))}`
    : hear.state === 'btOff' || hear.state === 'notRunning' ? `<span class="bad">${icon('bluetooth', 14)} ${t(hear.state === 'btOff' ? 'btOffShort' : 'scanOff')}</span>`
    : `<span class="warn-ink">${icon('bluetooth', 14)} ${t(hear.state === 'notStarted' ? 'scanNotStarted' : hear.state === 'quiet' ? 'heardAgo' : 'nothingHeard', { n: num(hear.secs) })}</span>`;
  const btOff = p.bluetoothOn === false || !S.serviceRunning || !p.listening;
  return `<div class="sbar proof"><span>${air} · ${net} · ${bytes}</span>
    <span>${last}${S.me ? ` · ${icon('gps', 14)}${num('±' + S.me.accuracyM + 'm')}` : ` · <span class="bad">${icon('gps', 14)} ${t('gpsNone')}</span>`}</span></div>
    ${btOff ? `<button class="btoff" data-on="startRadio">${icon('warning')} ${p.bluetoothOn === false ? t('btOffBanner') : !S.serviceRunning ? t('radioOffBanner') : t('scanOffBanner')}</button>` : ''}`;
}
/** Leader marker: always a text label next to the icon (no emoji, no icon-only meaning). */
export const leaderTag = (): string => `<span class="pill mute">${icon('megaphone', 14)} ${t('leader')}</span>`;
const fmtBytes = (b: number): string => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

export const topBar = (title: string, back: string | null, right = ''): string =>
  `<div class="top">${back ? `<button class="iconbtn" data-go="${back}" aria-label="${t('back')}"><span class="flip">${icon('back')}</span></button>` : ''}<div class="ttl">${title}</div>${right}</div>`;

export function tabs(on: string): string {
  const c = counts();
  const unread = (S.alerts ?? []).filter((a) => a.atMs > ui.activitySeenAt && a.kind !== 'IndexChanged').length;
  return `<nav class="tabs">${([['map', icon('map'), t('map')], ['people', icon('people'), t('people')], ['actions', icon('actions'), t('actions')], ['activity', icon('activity'), t('activity')], ['settings', icon('more'), t('more')]] as const)
    .map(([id, ic, lb]) => `<button class="${on === id ? 'on' : ''}" data-go="${id}"><span class="ti">${ic}</span>${lb}${id === 'people' && c.lost ? `<span class="dotc">${c.lost}</span>` : ''}${id === 'activity' && unread ? `<span class="dotc">${unread}</span>` : ''}</button>`).join('')}</nav>`;
}

export function headStrip(): string {
  const c = counts();
  const look = TEMPLATE_LOOK[tpl()?.key ?? 'trip']!;
  return `<div class="card" style="margin-bottom:8px;background:var(--invert);color:var(--on-invert);border-color:var(--invert)"><div class="row pad" style="padding:10px 14px">
    <div class="num" style="font-size:1.9em;font-weight:900;line-height:1">${c.here}/${c.total}</div>
    <div class="sp">${t('here')} · <b dir="auto">${esc(S.group?.name ?? '')}</b><div style="font-size:.74em;opacity:.8">${look.ic} ${L(look.name)} · ${t('directRelayed', { d: num(c.direct), r: num(c.relayed) })}</div></div>
    ${c.lost ? `<span class="pill out">${num(c.lost)} ${icon('cross', 14)}</span>` : ''}${c.stale ? `<span class="pill warn">${num(c.stale)} ◐</span>` : ''}</div></div>`;
}

export const lastHeard = (m: MemberDto): string => m.status === 'PAUSED' ? t('paused') : `${agoShort(m.lastNewSeqAt)}`;
function agoShort(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return s < 5 ? t('now') : s < 60 ? `${num(s + t('sec'))} ${t('ago')}` : `${num(Math.round(s / 60))} ${t('min')} ${t('ago')}`;
}
