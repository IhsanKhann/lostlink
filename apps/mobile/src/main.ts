/**
 * LOSTLINK UI (L1) — prototype v2 ported onto the real core.
 * On a phone: the Kotlin plugin "LostLink" (door D1'). In a desktop browser: the demo adapter, labelled DEMO on every screen.
 */
import { Capacitor } from '@capacitor/core';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/components.css';
import './styles/app.css';
import { useBridge } from './api.ts';
import { nativeBridge } from './bridge/native.ts';
import { setLayers, setSimulated, wire } from './ui/core.ts';
import './ui/setup.ts';
import './ui/find.ts';
import './ui/act.ts';
import { overlayLayer, wireHold } from './ui/alerts.ts';
import { modalLayer, setDemo } from './ui/more.ts';
import './ui/flow.ts';
import { boot } from './ui/boot.ts';
import { wireNative } from './ui/flow.ts';
import { t } from './i18n.ts';

async function start(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    useBridge(nativeBridge());
  } else if (__DEMO__) {
    const { demoBridge } = await import('./bridge/demo.ts');   // dev server / labelled design preview only; compiled out of the APK
    const d = demoBridge();
    useBridge(d); setDemo(d); setSimulated(true);
  } else {
    // A release build opened in a desktop browser: there is no radio here and no simulated data to show instead.
    document.getElementById('app')!.innerHTML = `<div class="body" style="display:grid;place-items:center;text-align:center"><div><div class="h1">LOSTLINK</div><p>${t('needsPhone')}</p></div></div>`;
    return;
  }
  setLayers(overlayLayer, modalLayer);
  wire();
  wireHold();
  await boot();
  if (Capacitor.isNativePlatform()) await wireNative();   // Android back button, lostlink:// links
}

void start();
