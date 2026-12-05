import type { ProofDto } from '../../../../packages/contracts/index.ts';

/** Only a frame proves the radio hears.
 * R6: the only proof the radio hears is a frame. "listening" is just "scan requested". */
export type Hearing = 'btOff' | 'notRunning' | 'notStarted' | 'nothing' | 'quiet' | 'hearing';
/** Order matters: Bluetooth off wins (R1), then a stopped scan; scanStartedAtMs is NOT cleared when the scan stops. */
export function hearing(p: ProofDto, now = Date.now()): { state: Hearing; secs: number } {
  if (p.bluetoothOn === false) return { state: 'btOff', secs: 0 };
  if (!p.listening) return { state: 'notRunning', secs: 0 };
  if (p.scanStartedAtMs === null) return { state: 'notStarted', secs: 0 };
  const lf = p.lastFrameAtMs === undefined ? p.lastPacketAtMs : p.lastFrameAtMs;   // older core: fall back to last packet
  if (lf === null || (p.scanStartedAtMs !== undefined && lf < p.scanStartedAtMs)) return { state: 'nothing', secs: 0 };
  const secs = Math.max(0, Math.round((now - lf) / 1000));
  return { state: secs <= 30 ? 'hearing' : 'quiet', secs };
}
