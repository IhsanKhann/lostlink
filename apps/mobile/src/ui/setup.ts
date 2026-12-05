/** Setup flow (prototype v2 §1): welcome · consent · templates · template detail · announce (QR + spoken code) · join. */
import { icon } from './icons.ts';
import { failToast, sized } from './core.ts';
import { looksLikeCode, parseCode } from '../../../../packages/contracts/spoken.ts';
import { api } from '../api.ts';
import { L, setLangCode, t, type Lang } from '../i18n.ts';
import { TEMPLATE_LOOK, actionLook, tintCss } from '../present.ts';
import { qrSvg, startScan, stopScan } from '../qr.ts';
import { S, SIMULATED, TPLS, errText, esc, go, num, on, render, screen, toast, tpl, ui, type Theme } from './core.ts';
import { chev } from './core.ts';
import { sbar, topBar } from './parts.ts';
import { savePrefs, refresh, refreshPermissions } from './boot.ts';
import { codeChips, inviteGroup, loadSaved, offAirThen, pinOfferDue } from './flow.ts';

const themeTiles = (): string => ([['light', icon('sun'), t('day')], ['dark', icon('moon'), t('night')], ['sun', icon('contrast'), t('sun')]] as const)
  .map(([k, ic, lb]) => `<button class="tile ${ui.theme === k ? 'on' : ''}" style="align-items:center" data-on="theme" data-arg="${k}"><span style="font-size:1.4rem">${ic}</span><b>${lb}</b></button>`).join('');
export const langTiles = (): string => ([['ur', 'اردو'], ['en', 'English'], ['ro', 'Roman']] as const)
  .map(([k, lb]) => `<button class="tile ${ui.lang === k ? 'on' : ''}" style="align-items:center" data-on="lang" data-arg="${k}"><b>${lb}</b></button>`).join('');

on('theme', (k) => { ui.theme = k as Theme; savePrefs(); render(); });
on('lang', (k) => { ui.lang = k as Lang; setLangCode(ui.lang); savePrefs(); render(); });
on('size', (k) => { ui.size = k as 'normal' | 'large'; savePrefs(); render(); });

/** Welcome (spec): logo, one line, one big Start. Language is a small dropdown that stays visible (an Urdu-only user
 *  must find it); theme lives in Settings. */
screen('welcome', { html: () => `${sbar()}<div class="body" style="display:flex;flex-direction:column;text-align:center">
  <div style="display:flex;justify-content:flex-end"><label class="langsel">${icon('globe', 18)}<select id="langsel" data-oninput="langPick" aria-label="${t('language')}">${([['ur', 'اردو'], ['en', 'English'], ['ro', 'Roman Urdu']] as const).map(([k, lb]) => `<option value="${k}" ${ui.lang === k ? 'selected' : ''}>${lb}</option>`).join('')}</select></label></div>
  <div style="flex:1;display:grid;place-items:center"><div><div>${icon('radio', 72)}</div><div class="h1" style="font-size:2em">LOSTLINK</div><p class="muted" style="margin:6px 0 0">${t('tagline')}</p></div></div>
  <button class="btn primary big" data-go="consent">${t('start')}</button>
  <button class="btn ghost" style="margin-top:12px" data-go="shareapp">${icon('share')} ${t('giveApp')}</button><div class="faint" style="font-size:.8em;margin-top:4px">${t('quickShareLine')}</div></div>` });
on('langPick', (v) => { ui.lang = v as Lang; setLangCode(ui.lang); savePrefs(); render(); });

screen('consent', { html: () => `${sbar()}${topBar(t('beforeStart'), 'welcome')}
  <div class="body">${([[icon('gps'), t('locH'), t('locD')], [icon('bluetooth'), t('bleH'), t('bleD')], [icon('bell'), t('notifH'), t('notifD')]] as const)
    .map(([ic, h, d]) => `<div class="card pad"><div class="row"><span class="ico-sq">${ic}</span><div class="sp"><b>${h}</b><div class="faint" style="font-size:.82em">${d}</div></div></div></div>`).join('')}
   <details class="card pad"><summary style="cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center">${t('why')}</summary>
    <div style="margin-top:6px"><b>${t('promises')}</b><br>• ${t('p1')}<br>• ${t('p2')}<br>• ${t('p3')}</div>
    <div class="warn-box" style="margin-top:10px">${t('batteryWarn')}<button class="btn" style="margin-top:8px;min-height:44px" data-on="battery">${icon('battery')} ${t('batteryBtn')}</button></div></details>
   ${permBox()}</div>
  <div class="foot"><button class="btn primary big" data-on="allow">${t('allow')}</button></div>` });

export const permBox = (): string => ui.permMissing.length ? `<div class="warn-box">${t('permMissing', { list: esc(ui.permMissing.join(', ')) })}</div>` : '';

on('battery', async () => { const r = await api.device.batterySettings(); if (!r.ok) failToast(r); });
on('allow', async () => {
  await api.device.askPermissions();
  await api.device.start();
  ui.onboarded = true; savePrefs();
  await refreshPermissions();
  go(pinOfferDue() ? 'homeicon' : ui.guided ? 'groups' : 'guide');
});

screen('templates', { html: () => `${sbar()}${topBar(t('whatFor'), S.group ? 'settings' : 'groups')}
  <div class="body">${permBox()}
   <button class="tile" style="width:100%;margin-bottom:12px;flex-direction:row;align-items:center" data-go="join"><span class="ico-sq" style="${tintCss('sell')};width:48px;height:48px;font-size:1.5rem">${icon('camera', 28)}</span><div class="sp"><b>${t('joinInstead')}</b><div class="desc">${t('joinInsteadD')}</div></div><span>${chev()}</span></button>
   ${TPLS.map((tp) => { const look = TEMPLATE_LOOK[tp.key]!; return `<button class="tile ${ui.tplKey === tp.key ? 'on' : ''}" style="width:100%;margin-bottom:10px" data-on="pickTpl" data-arg="${tp.key}">
    <div class="row" style="width:100%"><span class="ico-sq" style="${tintCss(look.tint)};width:48px;height:48px;font-size:1.5rem">${sized(look.ic, 28)}</span><div class="sp"><b>${L(look.name)}</b><div class="desc">${L(look.who)}</div></div><span>${chev()}</span></div>
    <div class="chips" style="padding:4px 0 0;flex-wrap:wrap">${tp.actions.slice(0, 4).map((a) => { const al = actionLook(tp.key, a.key); return `<span class="pill mute">${al.ic} ${L(al.label)}</span>`; }).join('')}</div></button>`; }).join('')}</div>` });

on('pickTpl', (k) => { ui.tplKey = k; ui.creating = true; go('tpldetail'); });

export const rulesLine = (tp = tpl()): string => {
  if (!tp) return '';
  return t('rulesSep', { n: num(tp.separationMin) }) + (tp.radiusM ? ` · ${t('rulesRadius', { r: num(tp.radiusM) })}` : '');
};

/** Template detail: before a group exists it is the create form; inside a group it is read-only ("About this group type"). */
screen('tpldetail', { html: () => {
  // Creating (picked a purpose) shows the form, even while another group is on the air; otherwise "About this group type".
  const tp = ui.creating ? TPLS.find((x) => x.key === ui.tplKey) : tpl(); if (!tp) return '';
  const look = TEMPLATE_LOOK[tp.key]!;
  const inGroup = !ui.creating && !!S.group;
  return `${sbar()}${topBar(look.ic + ' ' + L(look.name), inGroup ? 'actions' : 'templates')}
  <div class="body"><div class="note-box">${rulesLine(tp)}</div>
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
on('create', () => {
  if (!ui.myName.trim()) { toast(t('needName')); return; }
  offAirThen(doCreate);
});
async function doCreate(): Promise<void> {
  ui.busy = true; render();
  const r = await api.group.create(ui.groupName, ui.tplKey as never, ui.myName.trim(), ui.spoken);
  ui.busy = false;
  if (!r.ok) { failToast(r); return; }
  ui.creating = false; savePrefs();
  await api.device.start();
  await refresh(); await loadSaved();
  ui.inviteTab = 'join'; go('invite');
}

on('speak', () => {
  const c = S.invite?.spokenCode; if (!c) return;
  try { const u = new SpeechSynthesisUtterance(`${S.group?.name ?? ''}. ${c.split(' ').join('. ')}`); u.rate = 0.8; speechSynthesis.speak(u); } catch { /* no TTS */ }
});
on('copyInvite', async () => { try { await navigator.clipboard.writeText(S.invite?.qr ?? ''); toast(t('copied')); } catch { toast(esc(S.invite?.qr ?? '')); } });

screen('join', { html: () => {
  const h = looksLikeCode(ui.code);
  const pc = parseCode(ui.code);
  return `${sbar()}${topBar(t('joinTitle'), 'groups')}
  <div class="body">
   ${ui.scanning ? `<div class="card pad"><video class="scan" id="scanv" playsinline muted></video><div class="faint" style="margin-top:6px">${t('scanning')}</div><button class="btn" style="margin-top:8px" data-on="stopScan">${t('stopScan')}</button></div>`
     : `<button class="tile" style="width:100%;align-items:center;margin-bottom:10px" data-on="scan"><span>${icon('camera', 40)}</span><b>${t('scanQr')}</b><span class="desc">${t('scanD')}</span></button>`}
   ${ui.cam ? `<div class="warn-box" role="alert">${t(ui.cam === 'denied' ? 'camDenied' : 'noCamera')}</div>` : ''}
   ${ui.invite ? `<div class="note-box">${t('qrFound', { group: esc(inviteGroup(ui.invite) ?? '') })}</div>` : ''}
   <div class="card pad"><b>${t('orType')}</b>
    <input class="input num" style="margin-top:8px;text-align:start" id="jcode" data-model="code" data-redraw value="${esc(ui.code)}" placeholder="${t('codePh')}" autocomplete="off" autocapitalize="none" spellcheck="false">
    <div class="faint" style="font-size:.8em;margin-top:4px">${t('codeAnySep')}</div>
    ${ui.code.trim() ? `${pc.words.length ? codeChips(pc.words, pc.digits) : ''}<div class="${h.complete ? 'in' : 'warn-ink'}" style="font-size:.8em;margin-top:4px" role="status">${h.complete ? t('wordsOk') : pc.ambiguous ? t('codeAmbig') : t('wordsSome', { n: num(pc.words.length) })}</div>` : ''}
    ${h.unknown.map((u) => u.near
      ? `<button class="btn ghost" style="width:100%;margin-top:6px;min-height:48px;justify-content:flex-start;text-align:start" data-on="useWord" data-arg="${esc(u.word)}|${esc(u.near)}">${icon('check')} ${t('didYouMean', { word: esc(u.word), near: `<b>${esc(u.near)}</b>` })}</button>`
      : `<div class="warn-box" style="margin:6px 0 0">${t('notCodeWord', { word: esc(u.word) })}</div>`).join('')}
    <input class="input" style="margin-top:8px" id="jgroup" data-model="codeGroup" value="${esc(ui.codeGroup)}" placeholder="${t('groupNamePh')}" autocomplete="off"></div>
   <div class="field"><label for="jname">${t('yourName')}</label><input class="input" id="jname" data-model="myName" value="${esc(ui.myName)}" maxlength="24" autocomplete="off"></div>
   <details class="card pad" ${ui.cam ? 'open' : ''}><summary class="faint" style="cursor:pointer">${t('inviteLink')}</summary><input class="input" style="margin-top:8px" id="jlink" data-model="invite" data-redraw value="${esc(ui.invite)}" autocomplete="off" spellcheck="false"></details>
  </div><div class="foot"><button class="btn primary big" data-on="join" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('checking') : t('join')}</button></div>`;
} });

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

/** Join asks first ("Join group 'X'?") so nobody joins a stranger's group in a crowd. */
on('join', () => {
  if (!ui.myName.trim()) { toast(t('needName')); return; }
  if (!ui.invite.trim() && !looksLikeCode(ui.code).complete) { toast(t('err_BAD_CODE')); return; }
  if (!ui.invite.trim() && !ui.codeGroup.trim()) { toast(t('err_BAD_NAME')); return; }
  stopScan(); ui.scanning = false; go('joinconfirm');
});
on('joinYes', () => offAirThen(doJoin));
async function doJoin(): Promise<void> {
  ui.busy = true; render();
  const r = ui.invite.trim()
    ? await api.group.joinByQr(ui.invite.trim(), ui.myName.trim())
    : await api.group.joinByCode(parseCode(ui.code).canonical ?? ui.code, ui.codeGroup, ui.myName.trim());
  ui.busy = false;
  if (!r.ok) { failToast(r); render(); return; }
  stopScan(); ui.scanning = false; savePrefs();
  ui.joinedAt = Date.now(); ui.invite = ''; ui.code = '';
  await api.device.start();
  await refresh(); await loadSaved();
  go('people');
}

void SIMULATED;
