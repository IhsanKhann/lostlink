// Field tests R5/R6: a failed read, or a scan Android never confirmed, must never look like proof.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProofDto } from '../../../packages/contracts/index.ts';
import { hearing } from '../src/ui/proof.ts';

const base: ProofDto = { sinceMs: 0, airplaneMode: true, activeNetwork: 'none', uidRxBytes: 0, uidTxBytes: 0, bluetoothOn: true,
  listening: true, framesHeard: 0, framesOpened: 0, lastPacketAtMs: null, scanStartedAtMs: 1_000_000, lastFrameAtMs: null };
const now = 1_100_000;

test('listening=true but no frame since scan start is NOT hearing (deaf phone, R6)', () => {
  assert.equal(hearing(base, now).state, 'nothing');
  assert.equal(hearing({ ...base, lastFrameAtMs: 999_000 }, now).state, 'nothing', 'frame from before this scan');
});
test('scan never started', () => assert.equal(hearing({ ...base, scanStartedAtMs: null }, now).state, 'notStarted'));
test('recent frame = hearing; old frame = quiet', () => {
  assert.deepEqual(hearing({ ...base, lastFrameAtMs: now - 4000 }, now), { state: 'hearing', secs: 4 });
  assert.equal(hearing({ ...base, lastFrameAtMs: now - 45_000 }, now).state, 'quiet');
});

test('scanStartedAtMs stays set after the scan stops: listening=false is "not running", never "nothing heard"', () => {
  assert.equal(hearing({ ...base, listening: false }, now).state, 'notRunning');
  assert.equal(hearing({ ...base, listening: false, lastFrameAtMs: now - 1000 }, now).state, 'notRunning');
});
test('Bluetooth off wins over everything (R1)', () => {
  assert.equal(hearing({ ...base, bluetoothOn: false }, now).state, 'btOff');
  assert.equal(hearing({ ...base, bluetoothOn: false, listening: false, lastFrameAtMs: now }, now).state, 'btOff');
});
