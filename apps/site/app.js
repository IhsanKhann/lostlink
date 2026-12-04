import { MESSAGES, LOCALES } from './i18n.js';

// downloads/release.json is written by scripts/publish-apk.ps1 from a real APK.
// When it is missing or has no file, the page says "no release yet": it never invents a checksum or a number.
const RELEASE_URL = 'downloads/release.json';
const METRICS = ['mApk', 'mRam', 'mData', 'mRange', 'mHop', 'mBattery', 'mLowest'];

const state = { lang: 'en', theme: 'light', release: null, copied: false };

function load(key, allowed, fallback) {
  try { const v = localStorage.getItem(key); return allowed.includes(v) ? v : fallback; } catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode: ignore */ } }

const t = (key) => MESSAGES[state.lang][key] ?? MESSAGES.en[key] ?? key;
const $ = (id) => document.getElementById(id);

function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  return n >= 1048576 ? `${(n / 1048576).toFixed(2)} MB` : `${Math.round(n / 1024)} KB`;
}

function render() {
  const root = document.documentElement;
  root.lang = LOCALES[state.lang].html;
  root.dir = LOCALES[state.lang].dir;
  root.dataset.theme = state.theme;
  document.title = t('title');

  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === state.theme)));

  renderRelease();
  renderNumbers();
}

function renderRelease() {
  const r = state.release;
  const ready = Boolean(r && r.file && r.sha256);
  const dl = $('dl');
  const stateEl = $('state');
  if (ready) {
    dl.href = `downloads/${encodeURIComponent(r.file)}`;
    dl.setAttribute('download', r.file);
    dl.removeAttribute('aria-disabled');
    stateEl.className = 'state ok';
    stateEl.textContent = t('releaseReady');
    $('meta').hidden = false;
    $('m-version').textContent = r.version ?? '';
    $('m-size').textContent = formatBytes(r.bytes);
    $('m-android').textContent = r.minAndroid ?? '';
    $('m-date').textContent = r.publishedAt ?? '';
    $('m-sha').textContent = r.sha256;
    const copy = $('copy');
    copy.hidden = !navigator.clipboard;
    copy.textContent = state.copied ? t('copied') : t('copySha');
  } else {
    dl.href = '#download';
    dl.removeAttribute('download');
    dl.setAttribute('aria-disabled', 'true');
    stateEl.className = 'state wait';
    stateEl.textContent = t('noRelease');
    $('meta').hidden = true;
    $('copy').hidden = true;
  }
}

function renderNumbers() {
  const measured = (state.release && state.release.measured) || {};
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

async function loadRelease() {
  try {
    const res = await fetch(RELEASE_URL, { cache: 'no-store' });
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
state.release = await loadRelease();
render();
