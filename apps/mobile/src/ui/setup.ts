/** Setup flow (prototype v2 §1): welcome · consent · templates · template detail · announce (QR + spoken code) · join. */
import { icon } from './icons.ts';
import { sized } from './core.ts';
import { looksLikeCode } from '../../../../packages/contracts/spoken.ts';
import { api } from '../api.ts';
import { L, setLangCode, t, type Lang } from '../i18n.ts';
import { TEMPLATE_LOOK, actionLook, tintCss } from '../present.ts';
import { qrSvg, startScan, stopScan } from '../qr.ts';
import { S, SIMULATED, TPLS, errText, esc, go, num, on, render, screen, toast, tpl, ui, type Theme } from './core.ts';
import { chev } from './core.ts';
import { sbar, topBar } from './parts.ts';
import { savePrefs, refresh, refreshPermissions } from './boot.ts';

const themeTiles = (): string => ([['light', icon('sun'), t('day')], ['dark', icon('moon'), t('night')], ['sun', icon('contrast'), t('sun')]] as const)
  .map(([k, ic, lb]) => `<button class="tile ${ui.theme === k ? 'on' : ''}" style="align-items:center" data-on="theme" data-arg="${k}"><span style="font-size:1.4rem">${ic}</span><b>${lb}</b></button>`).join('');
export const langTiles = (): string => ([['ur', 'اردو'], ['en', 'English'], ['ro', 'Roman']] as const)
  .map(([k, lb]) => `<button class="tile ${ui.lang === k ? 'on' : ''}" style="align-items:center" data-on="lang" data-arg="${k}"><b>${lb}</b></button>`).join('');

on('theme', (k) => { ui.theme = k as Theme; savePrefs(); render(); });
on('lang', (k) => { ui.lang = k as Lang; setLangCode(ui.lang); savePrefs(); render(); });
on('size', (k) => { ui.size = k as 'normal' | 'large'; savePrefs(); render(); });

screen('welcome', { html: () => `${sbar()}<div class="body" style="display:flex;flex-direction:column;justify-content:center;text-align:center">
  <div>${icon('radio', 64)}</div><div class="h1" style="font-size:1.9em">LOSTLINK</div><p class="muted" style="margin:4px 0 18px">${t('tagline')}</p>
  <div class="grid g3">${langTiles()}</div>
  <div class="h2" style="margin-top:16px">${t('screen')}</div>
  <div class="grid g3">${themeTiles()}</div>
  <button class="btn primary big" style="margin-top:18px" data-go="consent">${t('start')}</button>
  <button class="btn ghost" style="margin-top:12px" data-go="shareapp">${icon('share')} ${t('giveApp')}</button><div class="faint" style="font-size:.8em;margin-top:4px">${t('quickShareLine')}</div></div>` });

screen('consent', { html: () => `${sbar()}${topBar(t('beforeStart'), 'welcome')}
  <div class="body">${([[icon('gps'), 'sell', t('locH'), t('locD')], [icon('bluetooth'), 'buy', t('bleH'), t('bleD')], [icon('bell'), 'galla', t('notifH'), t('notifD')]] as const)
    .map(([ic, tn, h, d]) => `<div class="card pad"><div class="row"><span class="ico-sq" style="${tintCss(tn)}">${ic}</span><div class="sp"><b>${h}</b><div class="faint" style="font-size:.82em">${d}</div></div></div></div>`).join('')}
   <div class="note-box"><b>${t('promises')}</b><br>• ${t('p1')}<br>• ${t('p2')}<br>• ${t('p3')}</div>
   <div class="warn-box">${t('batteryWarn')}<button class="btn" style="margin-top:8px;min-height:44px" data-on="battery">${icon('battery')} ${t('batteryBtn')}</button></div>
   ${permBox()}</div>
  <div class="foot"><button class="btn primary big" data-on="allow">${t('allow')}</button></div>` });

export const permBox = (): string => ui.permMissing.length ? `<div class="warn-box">${t('permMissing', { list: esc(ui.permMissing.join(', ')) })}</div>` : '';

on('battery', async () => { const r = await api.device.batterySettings(); if (!r.ok) toast(errText(r)); });
on('allow', async () => {
  await api.device.askPermissions();
  await api.device.start();
  ui.onboarded = true; savePrefs();
  await refreshPermissions();
  go('templates');
});

screen('templates', { html: () => `${sbar()}${topBar(t('whatFor'), 'consent')}
  <div class="body">${permBox()}
   <button class="tile" style="width:100%;margin-bottom:12px;flex-direction:row;align-items:center" data-go="join"><span class="ico-sq" style="${tintCss('sell')};width:48px;height:48px;font-size:1.5rem">${icon('camera', 28)}</span><div class="sp"><b>${t('joinInstead')}</b><div class="desc">${t('joinInsteadD')}</div></div><span>${chev()}</span></button>
   ${TPLS.map((tp) => { const look = TEMPLATE_LOOK[tp.key]!; return `<button class="tile ${ui.tplKey === tp.key ? 'on' : ''}" style="width:100%;margin-bottom:10px" data-on="pickTpl" data-arg="${tp.key}">
    <div class="row" style="width:100%"><span class="ico-sq" style="${tintCss(look.tint)};width:48px;height:48px;font-size:1.5rem">${sized(look.ic, 28)}</span><div class="sp"><b>${L(look.name)}</b><div class="desc">${L(look.who)}</div></div><span>${chev()}</span></div>
    <div class="chips" style="padding:4px 0 0;flex-wrap:wrap">${tp.actions.slice(0, 4).map((a) => { const al = actionLook(tp.key, a.key); return `<span class="pill mute">${al.ic} ${L(al.label)}</span>`; }).join('')}</div></button>`; }).join('')}</div>` });

on('pickTpl', (k) => { ui.tplKey = k; go('tpldetail'); });

export const rulesLine = (): string => {
  const tp = tpl(); if (!tp) return '';
  return t('rulesSep', { n: num(tp.separationMin) }) + (tp.radiusM ? ` · ${t('rulesRadius', { r: num(tp.radiusM) })}` : '');
};

/** Template detail: before a group exists it is the create form; inside a group it is read-only ("About this group type"). */
screen('tpldetail', { html: () => {
  const tp = tpl(); if (!tp) return '';
  const look = TEMPLATE_LOOK[tp.key]!;
  const inGroup = !!S.group;
  return `${sbar()}${topBar(look.ic + ' ' + L(look.name), inGroup ? 'actions' : 'templates')}
  <div class="body"><div class="note-box">${rulesLine()}</div>
   <div class="h2">${t('journey')}</div>
   <div class="card pad"><div class="tl">${look.journey.map(([h, d]) => `<div class="ev"><b>${L(h)}</b><div class="faint" style="font-size:.82em">${L(d)}</div></div>`).join('')}</div></div>
   <div class="h2">${t('actionsIn')}</div>
   <div class="grid g2">${tp.actions.map((a) => { const al = actionLook(tp.key, a.key); return `<div class="card pad" style="margin:0;padding:10px"><span>${al.ic}</span> <b style="font-size:.9em">${L(al.label)}</b></div>`; }).join('')}</div>
   ${inGroup ? '' : `
   <div class="field" style="margin-top:12px"><label for="gname">${t('groupName')}</label><input class="input" id="gname" data-model="groupName" value="${esc(ui.groupName)}" autocomplete="off"></div>
   <div class="field"><label for="myname">${t('yourName')}</label><input class="input" id="myname" data-model="myName" value="${esc(ui.myName)}" maxlength="24" autocomplete="off"></div>
   <div class="row card pad"><div class="sp"><b>${t('spokenToggle')}</b><div class="faint" style="font-size:.8em">${t('spokenToggleD')}</div></div><button class="toggle ${ui.spoken ? 'on' : ''}" role="switch" aria-checked="${ui.spoken}" aria-label="${t('spokenToggle')}" data-on="spoken"></button></div>
   <div class="row card pad"><div class="sp"><b>${t('endsAuto')}</b><div class="faint" style="font-size:.8em">${t('endsAutoD')}</div></div><span class="pill pri">${num('24 h')}</span></div>`}
  </div>${inGroup ? '' : `<div class="foot"><button class="btn primary big" data-on="create" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('checking') : t('create')}</button></div>`}`;
} });

on('spoken', () => { ui.spoken = !ui.spoken; render(); });
on('create', async () => {
  if (!ui.myName.trim()) { toast(t('needName')); return; }
  ui.busy = true; render();
  const r = await api.group.create(ui.groupName, ui.tplKey as never, ui.myName.trim(), ui.spoken);
  ui.busy = false;
  if (!r.ok) { toast(errText(r)); return; }
  await api.device.start();
  await refresh();
  go('announce');
});

screen('announce', { live: true, html: () => {
  const inv = S.invite; const look = TEMPLATE_LOOK[tpl()?.key ?? 'trip']!;
  const code = inv?.spokenCode?.toUpperCase().split(' ').join(' · ');
  return `${sbar()}${topBar(t('tellEveryone'), S.group ? 'settings' : 'tpldetail')}
  <div class="body" style="text-align:center"><div class="h1">${look.ic} ${esc(S.group?.name ?? '')}</div>
   ${inv ? qrSvg(inv.qr) : ''}<div class="faint" style="font-size:.82em">${t('qrHint')}</div>
   ${code ? `<div class="faint" style="margin-top:8px">${t('orSay')}</div><div class="code">${esc(code)}</div>
    <div class="grid g2"><button class="btn" data-on="speak">${t('readAloud')}</button><button class="btn" data-on="copyInvite">${icon('link')} ${t('inviteLink').split(' ')[0]}</button></div>
    <div class="note-box" style="text-align:start;margin-top:10px">${t('crowdNote', { code: `<b>${esc(inv!.spokenCode!.toUpperCase())}</b>`, group: `<b>${esc(S.group?.name ?? '')}</b>` })}</div>`
    : `<div class="note-box" style="text-align:start;margin-top:10px">${t('qrOnly')}</div>`}
   <button class="btn ghost" style="width:100%;margin-top:4px;justify-content:flex-start;text-align:start" data-go="shareapp">${icon('share')} ${t('noAppYet')}</button>
  </div><div class="foot"><button class="btn primary big" data-go="map">${t('doneMap')}</button></div>`;
} });

on('speak', () => {
  const c = S.invite?.spokenCode; if (!c) return;
  try { const u = new SpeechSynthesisUtterance(c.split(' ').join('. ')); u.rate = 0.8; speechSynthesis.speak(u); } catch { /* no TTS */ }
});
on('copyInvite', async () => { try { await navigator.clipboard.writeText(S.invite?.qr ?? ''); toast(t('copied')); } catch { toast(esc(S.invite?.qr ?? '')); } });

screen('join', { html: () => {
  const h = looksLikeCode(ui.code);
  return `${sbar()}${topBar(t('joinTitle'), 'templates')}
  <div class="body">
   ${ui.scanning ? `<div class="card pad"><video class="scan" id="scanv" playsinline muted></video><div class="faint" style="margin-top:6px">${t('scanning')}</div><button class="btn" style="margin-top:8px" data-on="stopScan">${t('stopScan')}</button></div>`
     : `<button class="tile" style="width:100%;align-items:center;margin-bottom:10px" data-on="scan"><span>${icon('camera', 40)}</span><b>${t('scanQr')}</b><span class="desc">${t('scanD')}</span></button>`}
   ${ui.cam ? `<div class="warn-box" role="alert">${t(ui.cam === 'denied' ? 'camDenied' : 'noCamera')}</div>` : ''}
   ${ui.invite ? `<div class="note-box">${t('qrFound', { group: esc(inviteGroup(ui.invite) ?? '') })}</div>` : ''}
   <div class="card pad"><b>${t('orType')}</b>
    <input class="input num" style="margin-top:8px;text-align:start" id="jcode" data-model="code" data-redraw value="${esc(ui.code)}" placeholder="${t('codePh')}" autocomplete="off" autocapitalize="none" spellcheck="false">
    ${ui.code.trim() ? `<div class="${h.complete ? 'in' : 'warn-ink'}" style="font-size:.8em;margin-top:6px">${h.complete ? t('wordsOk') : t('wordsSome', { n: num(h.known) })}</div>` : ''}
    ${h.unknown.map((u) => u.near
      ? `<button class="btn ghost" style="width:100%;margin-top:6px;min-height:48px;justify-content:flex-start;text-align:start" data-on="useWord" data-arg="${esc(u.word)}|${esc(u.near)}">${icon('check')} ${t('didYouMean', { word: esc(u.word), near: `<b>${esc(u.near)}</b>` })}</button>`
      : `<div class="warn-box" style="margin:6px 0 0">${t('notCodeWord', { word: esc(u.word) })}</div>`).join('')}
    <input class="input" style="margin-top:8px" id="jgroup" data-model="codeGroup" value="${esc(ui.codeGroup)}" placeholder="${t('groupNamePh')}" autocomplete="off"></div>
   <div class="field"><label for="jname">${t('yourName')}</label><input class="input" id="jname" data-model="myName" value="${esc(ui.myName)}" maxlength="24" autocomplete="off"></div>
   <details class="card pad" ${ui.cam ? 'open' : ''}><summary class="faint" style="cursor:pointer">${t('inviteLink')}</summary><input class="input" style="margin-top:8px" id="jlink" data-model="invite" data-redraw value="${esc(ui.invite)}" autocomplete="off" spellcheck="false"></details>
  </div><div class="foot"><button class="btn primary big" data-on="join" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('checking') : t('join')}</button></div>`;
} });

const inviteGroup = (uri: string): string | null => {
  const m = /^lostlink:\/\/join\?(.*)$/.exec(uri.trim()); if (!m) return null;
  return new URLSearchParams(m[1]).get('g');
};

on('scan', async () => {
  ui.scanning = true; render();
  const v = document.getElementById('scanv') as HTMLVideoElement | null;
  const r = v ? await startScan(v, (text) => { ui.invite = text; ui.scanning = false; ui.cam = ''; stopScan(); render(); }) : 'none';
  if (r !== 'ok') { ui.scanning = false; ui.cam = r; render(); document.getElementById('jcode')?.focus(); }
});
/** One tap accepts the suggested code word (R7), replacing only that word. */
on('useWord', (arg) => {
  const [word, near] = arg.split('|') as [string, string];
  const parts = ui.code.trim().split(/\s+/);
  const i = parts.findIndex((p) => p.toLowerCase().replace(/[·.,\-_/]/g, '') === word);
  if (i >= 0) parts[i] = near;
  ui.code = parts.join(' ') + (parts.length < 4 ? ' ' : '');
  render(); document.getElementById('jcode')?.focus();
});
on('stopScan', () => { stopScan(); ui.scanning = false; render(); });

on('join', async () => {
  if (!ui.myName.trim()) { toast(t('needName')); return; }
  ui.busy = true; render();
  const r = ui.invite.trim()
    ? await api.group.joinByQr(ui.invite.trim(), ui.myName.trim())
    : await api.group.joinByCode(ui.code, ui.codeGroup, ui.myName.trim());
  ui.busy = false;
  if (!r.ok) { toast(errText(r)); render(); return; }
  stopScan(); ui.scanning = false;
  await api.device.start();
  await refresh();
  go('map');
});

void SIMULATED;
