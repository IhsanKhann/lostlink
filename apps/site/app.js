import { MESSAGES, LOCALES } from './i18n.js';
import { qrSvg } from './qr.js';

// downloads/release.json is written by scripts/publish-apk.ps1 from a real APK (measured.json is merged into its
// "measured" field). When it is missing or has no file, the page says "no release yet": it never invents a
// checksum or a number. Before the first release, downloads/measured.json is read on its own if present.
const RELEASE_URL = 'downloads/release.json';
const MEASURED_URL = 'downloads/measured.json';
const RELEASES_PAGE = 'https://github.com/IhsanKhann/lostlink/releases';
const METRICS = ['mApk', 'mRam', 'mData', 'mRange', 'mHop', 'mBattery', 'mLowest'];

const state = { lang: 'en', theme: 'light', release: null, measured: {}, copied: false, device: detectDevice() };

function detectDevice() {
  const ua = navigator.userAgent || '';
  // iPadOS 13+ reports itself as a Mac; a touch screen gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

function load(key, allowed, fallback) {
  try { const v = localStorage.getItem(key); return allowed.includes(v) ? v : fallback; } catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode: ignore */ } }

// t('key', { size: '4 MB' }) replaces {size} in the message.
const t = (key, vars) => {
  const s = MESSAGES[state.lang][key] ?? MESSAGES.en[key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
};
const $ = (id) => document.getElementById(id);
// Wraps Latin text and numbers in a left-to-right isolate so "4.5 MB" keeps its order inside Urdu (RTL) text.
const ltr = (s) => `\u2066${s}\u2069`;

function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}

const releaseReady = () => Boolean(state.release && state.release.file && state.release.sha256);

function render() {
  const root = document.documentElement;
  root.lang = LOCALES[state.lang].html;
  root.dir = LOCALES[state.lang].dir;
  root.dataset.theme = state.theme;
  document.title = t('title');

  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === state.theme)));

  renderDevice();
  renderRelease();
  renderVerify();
  renderRange();
  renderNumbers();
}

function renderDevice() {
  const android = state.device === 'android';
  $('dev-android').hidden = !android;
  $('dev-other').hidden = android;
  $('not-iphone').hidden = state.device !== 'ios';
  if (android) return;
  const url = location.origin + location.pathname;
  const box = $('qr');
  try {
    box.replaceChildren(qrSvg(url, t('qrLabel')));
  } catch {
    box.replaceChildren(); // URL longer than the encoder supports: show the address only
  }
  $('qr-url').textContent = url;
  $('state-other').hidden = releaseReady();
}

function renderRelease() {
  const r = state.release;
  const dl = $('dl');
  const stateEl = $('state');
  if (releaseReady()) {
    dl.hidden = false;
    dl.href = `downloads/${encodeURIComponent(r.file)}`;
    dl.setAttribute('download', r.file);
    dl.removeAttribute('aria-disabled');
    const parts = [t('downloadBtn')];
    if (Number.isFinite(r.bytes)) parts.push(ltr(formatBytes(r.bytes)));
    if (r.minAndroid) parts.push(t('androidMin', { v: ltr(r.minAndroid) }));
    dl.textContent = parts.join(' · ');
    stateEl.hidden = true;
    $('dl-note').hidden = false;
  } else {
    dl.hidden = true;
    dl.href = '#download';
    dl.removeAttribute('download');
    dl.setAttribute('aria-disabled', 'true');
    stateEl.hidden = false;
    $('dl-note').hidden = true;
  }
}

function renderVerify() {
  const r = state.release;
  const ready = releaseReady();
  $('verify-none').hidden = ready;
  $('meta').hidden = !ready;
  const copy = $('copy');
  const gh = $('gh');
  if (r && r.version) {
    gh.href = `${RELEASES_PAGE}/tag/v${encodeURIComponent(r.version)}`;
    gh.textContent = t('ghLinkTag', { v: ltr(r.version) });
  } else {
    gh.href = RELEASES_PAGE;
  }
  if (!ready) { copy.hidden = true; return; }
  $('m-version').textContent = r.version ?? '';
  $('m-date').textContent = r.publishedAt ?? '';
  $('m-sha').textContent = r.sha256;
  const cert = typeof r.certSha256 === 'string' && r.certSha256.trim() ? r.certSha256.trim() : '';
  $('cert-dt').hidden = !cert;
  $('cert-dd').hidden = !cert;
  $('m-cert').textContent = cert;
  copy.hidden = !navigator.clipboard;
  copy.textContent = state.copied ? t('copied') : t('copySha');
}

function renderRange() {
  const m = state.measured.mRange;
  $('range-line').textContent = m && m.value
    ? t('rangeMeasured', { v: ltr(m.value), d: m.device ? ` (${ltr(m.device)})` : '' })
    : t('rangeUnmeasured');
}

function renderNumbers() {
  const measured = state.measured;
  const body = $('numbers');
  body.replaceChildren(...METRICS.map((key) => {
    const row = document.createElement('tr');
    const m = measured[key];
    const cells = [t(key), m && m.value ? m.value : t('notMeasured'), m && m.device ? m.device : ''];
    cells.forEach((text, i) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (i === 1 && !(m && m.value)) td.className = 'pending';
      if (i > 0) td.classList.add('num');
      row.append(td);
    });
    return row;
  }));
}

async function loadJson(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

document.addEventListener('click', async (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const langBtn = target.closest('[data-lang]');
  const themeBtn = target.closest('[data-theme-set]');
  if (langBtn) { state.lang = langBtn.dataset.lang; save('ll.lang', state.lang); render(); }
  else if (themeBtn) { state.theme = themeBtn.dataset.themeSet; save('ll.theme', state.theme); render(); }
  else if (target.closest('#dl[aria-disabled=true]')) { e.preventDefault(); }
  else if (target.closest('#copy') && state.release) {
    try { await navigator.clipboard.writeText(state.release.sha256); state.copied = true; render(); } catch { /* clipboard refused */ }
  }
});

state.lang = load('ll.lang', Object.keys(MESSAGES), 'en');
state.theme = load('ll.theme', ['light', 'dark', 'sun'], 'light');
render();
state.release = await loadJson(RELEASE_URL);
const fromRelease = state.release && state.release.measured;
const measured = fromRelease || await loadJson(MEASURED_URL);
state.measured = measured && typeof measured === 'object' ? measured : {};
render();
