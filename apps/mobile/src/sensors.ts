/**
 * Phone heading for the arrows (prototype: "arrow = bearing − phone heading"). Read from the WebView's
 * absolute device orientation; when there is none, the heading stays null and the arrows are north-up (said on screen).
 */
import { ui } from './ui/core.ts';

export function startHeading(changed: () => void): void {
  let last = 0;
  const h = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
    const deg = e.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? (360 - e.alpha) % 360 : null);
    if (deg === null || deg === undefined) return;
    const prev = ui.heading;
    ui.heading = Math.round(deg);
    const now = Date.now();
    if ((prev === null || Math.abs(prev - ui.heading) >= 4) && now - last > 200) { last = now; changed(); }
  };
  window.addEventListener('deviceorientationabsolute', h as EventListener);
}
