import { MESSAGES, LOCALES } from './i18n.js';
import { qrSvg } from './qr.js';

// downloads/release.json is written by scripts/publish-apk.ps1 from a real APK (measured.json is merged into its
// "measured" field). When it is missing or has no file, the page says "no release yet": it never invents a
// checksum or a number. Before the first release, downloads/measured.json is read on its own if present.
const RELEASE_URL = 'downloads/release.json';
const MEASURED_URL = 'downloads/measured.json';
const RELEASES_PAGE = 'https://github.com/IhsanKhann/lostlink/releases';
const METRICS = ['mApk', 'mRam', 'mData', 'mRange', 'mHop', 'mBattery', 'mLowest'];

const state = {
  lang: 'en', theme: 'light', release: null, measured: {},
  device: detectDevice(), view: null, // view: null = follow the device; 'android' or 'qr' = the visitor switched
  role: null, dlStarted: false, shaCopied: false, linkCopied: false, stickyOn: false,
};

function detectDevice() {
  const ua = navigator.userAgent || '';
  // iPadOS 13+ reports itself as a Mac; a touch screen gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}
// What the hero shows: the download ('android'), the QR for a computer ('other') or the iPhone path ('ios').
const heroMode = () => (state.view === 'android' ? 'android'
  : state.view === 'qr' ? (state.device === 'ios' ? 'ios' : 'other')
  : state.device);

function load(key, allowed, fallback) {
  try { const v = localStorage.getItem(key); return allowed.includes(v) ? v : fallback; } catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode: ignore */ } }

const $ = (id) => document.getElementById(id);
const raw = (key) => MESSAGES[state.lang][key] ?? MESSAGES.en[key] ?? key;
const arrow = () => (LOCALES[state.lang].dir === 'rtl' ? '←' : '→');
// Wraps Latin text and numbers in a left-to-right isolate so "4.5 MB" keeps its order inside Urdu (RTL) text.
const ltr = (s) => `⁦${s}⁩`;
const TOKEN = /\{@(\w+)\}|\{>\}|\{(\w+)\}/g;

// Plain text: t('key', { size: '4 MB' }). {@label} becomes the label's text, {>} an arrow.
function t(key, vars) {
  return raw(key).replace(TOKEN, (m, label, v) => (label ? raw(label) : v ? (vars && v in vars ? String(vars[v]) : m) : arrow()));
}

// Rich text into an element: {@label} becomes <b class="lbl">, built as DOM nodes (no innerHTML).
function fill(el, key, vars) {
  const s = raw(key);
  const nodes = [];
  let last = 0;
  for (const m of s.matchAll(TOKEN)) {
    if (m.index > last) nodes.push(s.slice(last, m.index));
    if (m[1]) { const b = document.createElement('b'); b.className = 'lbl'; b.textContent = raw(m[1]); nodes.push(b); }
    else if (m[2]) nodes.push(vars && m[2] in vars ? String(vars[m[2]]) : m[0]);
    else nodes.push(arrow());
    last = m.index + m[0].length;
  }
  if (last < s.length) nodes.push(s.slice(last));
  el.replaceChildren(...nodes);
}

function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}
function formatDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(s)) return s ?? '';
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return s;
  try { return d.toLocaleDateString(LOCALES[state.lang].date, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  catch { return s.slice(0, 10); }
}
const androidMajor = (v) => String(v).replace(/(\.0)+$/, '');

const releaseReady = () => Boolean(state.release && state.release.file && state.release.sha256);
const pageUrl = () => location.origin + location.pathname;
const apkHref = () => `downloads/${encodeURIComponent(state.release.file)}`;
function dlLabel() {
  const r = state.release;
  const parts = [];
  if (Number.isFinite(r.bytes)) parts.push(ltr(formatBytes(r.bytes)));
  if (r.minAndroid) parts.push(t('androidMin', { v: ltr(androidMajor(r.minAndroid)) }));
  return parts.join(' · ');
}

function render() {
  const root = document.documentElement;
  root.lang = LOCALES[state.lang].html;
  root.dir = LOCALES[state.lang].dir;
  root.dataset.theme = state.theme;
  document.title = t('title');

  document.querySelectorAll('[data-i18n]').forEach((el) => fill(el, el.dataset.i18n));
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  document.querySelectorAll('[data-theme-set]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.themeSet === state.theme));
    b.title = t({ light: 'themeDay', dark: 'themeNight', sun: 'themeSun' }[b.dataset.themeSet]);
  });

  renderHero();
  renderSticky();
  renderVerify();
  renderRange();
  renderNumbers();
}

function renderHero() {
  const mode = heroMode();
  const ready = releaseReady();
  $('cta-android').hidden = mode !== 'android';
  $('android-more').hidden = mode !== 'android';
  $('cta-other').hidden = mode !== 'other';
  $('cta-ios').hidden = mode !== 'ios';
  $('link-actions').hidden = mode === 'android';
  $('qr-card').hidden = mode === 'android';
  $('qr-card-page').hidden = true;
  $('phone-art').hidden = mode !== 'android';
  document.body.dataset.mode = mode;

  // The switch between the two views, for a misdetected device or for passing the page on
  const toggle = $('view-toggle');
  toggle.textContent = mode === 'android' ? t('viewQr') : t('viewDownload');

  if (mode !== 'android') {
    // With a release, the main QR is the stable /download link (a 302 to the current APK, set by
    // publish-apk.ps1): scanning it starts the download with no page to tap through. The page QR
    // sits beside it for people who want the steps and checksums. Without a release, only the page.
    const drawQr = (box, label, url, urlEl) => {
      try { $(box).replaceChildren(qrSvg(url, label)); }
      catch { $(box).replaceChildren(); } // URL longer than the encoder supports: the address still shows
      $(urlEl).textContent = url.replace(/^https?:\/\//, '');
    };
    const page = pageUrl();
    if (ready) {
      drawQr('qr', t('qrDlLabel'), location.origin + '/download', 'qr-url');
      drawQr('qr-page', t('qrLabel'), page, 'qr-page-url');
    } else drawQr('qr', t('qrLabel'), page, 'qr-url');
    $('qr-card').querySelector('.qr-cap').textContent = ready ? t('qrDlCaption') : t('qrCaption');
    $('qr-card-page').hidden = !ready;
    $('no-release-other').hidden = ready;
    $('copy-link-text').textContent = state.linkCopied ? t('linkCopied') : t('copyLink');
    return;
  }

  const dl = $('dl');
  const r = state.release;
  dl.hidden = !ready;
  $('norel').hidden = ready;
  if (ready) {
    dl.href = apkHref();
    dl.setAttribute('download', r.file);
    $('dl-sub').textContent = dlLabel();
    const bits = [];
    if (r.version) bits.push(r.publishedAt ? t('relStatus', { v: ltr(r.version), d: formatDate(r.publishedAt) }) : ltr(`v${r.version}`));
    $('rel-status').textContent = bits.join('');
  } else {
    dl.removeAttribute('href');
    dl.removeAttribute('download');
    $('rel-status').textContent = '';
  }
  $('dl-started').textContent = state.dlStarted ? t('dlStarted') : '';
  $('dl-started').hidden = !state.dlStarted;

  document.querySelectorAll('[data-role]').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.role === state.role)));
  $('role-start').hidden = state.role !== 'start';
  $('role-join').hidden = state.role !== 'join';
}

function renderSticky() {
  const mode = heroMode();
  const btn = $('sticky-btn');
  const usable = mode !== 'android' || releaseReady();
  if (mode === 'android' && releaseReady()) {
    btn.href = apkHref();
    btn.setAttribute('download', state.release.file);
    const r = state.release; // short enough for one line on a 360px phone: the hero button carries the Android version
    btn.textContent = Number.isFinite(r.bytes) ? `${t('downloadBtn')} · ${ltr(formatBytes(r.bytes))}` : t('downloadBtn');
  } else {
    btn.href = '#qr-card';
    btn.removeAttribute('download');
    btn.textContent = t('stickyQr');
  }
  const show = usable && state.stickyOn;
  $('sticky').hidden = !show;
  document.body.classList.toggle('has-sticky', show);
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
  $('m-date').textContent = formatDate(r.publishedAt);
  $('m-sha').textContent = r.sha256;
  const cert = typeof r.certSha256 === 'string' && r.certSha256.trim() ? r.certSha256.trim() : '';
  $('cert-dt').hidden = !cert;
  $('cert-dd').hidden = !cert;
  $('m-cert').textContent = cert;
  copy.hidden = !navigator.clipboard;
  copy.textContent = state.shaCopied ? t('copied') : t('copySha');
}

// A range number appears only when measured.json has mRange; otherwise the page says it is not measured.
function renderRange() {
  const m = state.measured.mRange;
  const text = m && m.value
    ? t('rangeMeasured', { v: ltr(m.value), d: m.device ? ` (${ltr(m.device)})` : '' })
    : t('rangeUnmeasured');
  document.querySelectorAll('.range-line').forEach((el) => { el.textContent = text; });
}

function renderNumbers() {
  const measured = state.measured;
  $('numbers').replaceChildren(...METRICS.map((key) => {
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

function flash(key) {
  state[key] = true; render();
  setTimeout(() => { state[key] = false; render(); }, 2500);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

document.addEventListener('click', async (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const langBtn = target.closest('[data-lang]');
  const themeBtn = target.closest('[data-theme-set]');
  const roleBtn = target.closest('[data-role]');
  if (langBtn) { state.lang = langBtn.dataset.lang; save('ll.lang', state.lang); render(); }
  else if (themeBtn) { state.theme = themeBtn.dataset.themeSet; save('ll.theme', state.theme); render(); }
  else if (roleBtn) { state.role = state.role === roleBtn.dataset.role ? null : roleBtn.dataset.role; render(); }
  else if (target.closest('#view-toggle')) { state.view = heroMode() === 'android' ? 'qr' : 'android'; render(); }
  else if (target.closest('#dl, #sticky-btn[download]')) { if (releaseReady()) { state.dlStarted = true; render(); } }
  else if (target.closest('#copy-link')) {
    if (await copyText(pageUrl())) flash('linkCopied');
    else { // no clipboard (plain http, old browser): select the address so the visitor can copy it
      const sel = getSelection(); const range = document.createRange();
      range.selectNodeContents($('qr-url')); sel.removeAllRanges(); sel.addRange(range);
    }
  }
  else if (target.closest('#copy') && releaseReady()) { if (await copyText(state.release.sha256)) flash('shaCopied'); }
});

// The sticky bar appears once the hero's main action (download button or QR) has scrolled up out of view.
function watchHero() {
  let queued = false;
  const check = () => {
    queued = false;
    const primary = heroMode() === 'android' ? (releaseReady() ? $('dl') : $('norel')) : $('qr-card');
    const on = primary.getBoundingClientRect().bottom < 0;
    if (on !== state.stickyOn) { state.stickyOn = on; renderSticky(); }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
}

const prefersDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
const prefersUrdu = /^ur\b/i.test(navigator.language || '');
state.lang = load('ll.lang', Object.keys(MESSAGES), prefersUrdu ? 'ur' : 'en');
state.theme = load('ll.theme', ['light', 'dark', 'sun'], prefersDark ? 'dark' : 'light');
render();
watchHero();
state.release = await loadJson(RELEASE_URL);
const fromRelease = state.release && state.release.measured;
const measured = fromRelease || await loadJson(MEASURED_URL);
state.measured = measured && typeof measured === 'object' ? measured : {};
render();
