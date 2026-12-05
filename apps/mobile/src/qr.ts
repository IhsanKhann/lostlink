/**
 * QR in and out, all on the device (no network): drawing with qrcode-generator, reading with the camera
 * through BarcodeDetector when the WebView has it, else jsQR on video frames.
 */
import qrcode from 'qrcode-generator';
import jsQR from 'jsqr';

/** Real QR for the invite URI (carries the full 128-bit key — show it only to people who should join). */
export function qrSvg(text: string): string {
  const q = qrcode(0, 'M');
  q.addData(text, 'Byte');
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg class="svgqr" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" role="img" aria-label="QR"><path d="${d}" fill="#000"/></svg>`;
}

let stream: MediaStream | null = null;
let timer = 0;

/** 'ok' scanning · 'denied' the person said no to the camera prompt · 'none' no camera / not available. */
export type ScanStart = 'ok' | 'denied' | 'none';
export async function startScan(video: HTMLVideoElement, found: (text: string) => void): Promise<ScanStart> {
  if (!navigator.mediaDevices?.getUserMedia) return 'none';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    const n = (e as { name?: string }).name;
    return n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : 'none';
  }
  video.srcObject = stream;
  await video.play().catch(() => undefined);
  const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect(v: CanvasImageSource): Promise<{ rawValue: string }[]> } }).BarcodeDetector;
  const det = Detector ? new Detector({ formats: ['qr_code'] }) : null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (!stream) return;
    const el = document.getElementById('scanv') as HTMLVideoElement | null ?? video;
    if (el.srcObject !== stream) { el.srcObject = stream; void el.play().catch(() => undefined); }
    try {
      if (det) {
        const r = await det.detect(el);
        if (r[0]?.rawValue.startsWith('lostlink://')) { found(r[0].rawValue); return; }
      } else if (ctx && el.videoWidth) {
        canvas.width = el.videoWidth; canvas.height = el.videoHeight;
        ctx.drawImage(el, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const r = jsQR(img.data, img.width, img.height);
        if (r?.data.startsWith('lostlink://')) { found(r.data); return; }
      }
    } catch { /* keep looking */ }
    timer = window.setTimeout(() => void tick(), 250);
  };
  void tick();
  return 'ok';
}

export function stopScan(): void {
  clearTimeout(timer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
