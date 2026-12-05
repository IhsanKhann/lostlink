# Architecture — target (2026-12-05)

Same discipline as `D:\pos-platform\docs\ARCHITECTURE.md`: layers depend downward only, a pure core with no I/O,
append-only logs with rebuildable projections, one door per layer, isolation enforced by code and proven by tests.

## 1. System context

```
 HACKATHON (T0, no server in the loop)                         LATER (T1–T3)
 ┌──────────┐  BLE  ┌──────────┐  BLE  ┌──────────┐
 │ Phone A  │◄────►│ Phone B  │◄────►│ Phone C  │      any phone with a rung:
 │ LOSTLINK │       │ (relay)  │       │ (leader) │      T1 SMS → leader number
 └──────────┘       └──────────┘       └────┬─────┘      T2/T3 → /relay (Vercel fn + KV,
       same 24-byte encrypted packet on every rung        ciphertext only, TTL 30 min)
                                            │ export (encrypted file)
                                            ▼
 ┌─────────────────────────────────────────────────────┐
 │ Vercel (TS): landing · APK + SHA-256 · install guide │
 │ · privacy & limits · trip-log viewer (WebCrypto,     │
 │ decrypts on the device, never uploads)               │
 └─────────────────────────────────────────────────────┘
```

## 2. Device layers

```
 LOSTLINK · DEVICE · LAYERED
 ============================================================================
 L1 UI (TypeScript, Capacitor WebView)  apps/mobile/web
    screens ported from prototype v2 · POS tokens (Day/Night/Sunlight)
    i18n ur / en / roman-ur · RTL via logical properties · .num digits
 ------------------------------------------------------------------- D1 App API
 L2 APP API (TS)  packages/contracts + apps/mobile/web/api.ts
    api.group.create/join/leave · api.share.pause/resume · api.action.send/ack
    api.rollcall.start/answer · api.sos.raise/cancel · api.roster.watch
    inputs/outputs = typed contracts; refusals = Result{code}
 ------------------------------------------------------------------- D1' bridge
    Capacitor plugin "LostLink" (Kotlin)  — calls in, events out (roster, alert, event)
 ------------------------------------------------------------------- 
 L3 SERVICES (Kotlin)  core/services      ← the journey tests enter HERE (same API as D1)
    CreateGroup · JoinGroup · LeaveGroup · Pause · RelayTick · OnBeaconHeard ·
    DetectSeparation · RaiseSos · SendAction · AckEvent · StartRollcall · ExpireGroup
    one use case = one store transaction = one log entry
 ------------------------------------------------------------------- D2 pure calls
 L4 DOMAIN (pure Kotlin, no android.*)  core/domain
    BeaconCodec · EventCodec · GroupKeys(HKDF) · Seal(AES-CTR + HMAC-32) · TagClock ·
    Freshness(last-writer-wins by seq) · RelayPolicy(TTL, SOS first, round-robin) ·
    SeparationRule(template) · Geo(bearing, distance, estimate) · Templates(data) · SpokenCode
 ------------------------------------------------------------------- D3 ports
 L5 PORTS  Air{advertise(bytes), heard: Flow<Heard>} · Positioner · Heading · Clock ·
           KeyVault · Store · Alerter · Uplink (T1–T3, later)
 ------------------------------------------------------------------- D4 adapters
 L6 ADAPTERS (android)  BleAir · GnssPositioner(LocationManager) · RotationHeading ·
           AndroidKeyVault(Keystore) · SqliteStore · NotificationAlerter · SmsUplink · HttpUplink
           TEST ONLY: SimAir (N simulated phones with a range graph), FakeClock, MemStore
 ------------------------------------------------------------------- D5 storage
 SQLite   sightings (APPEND-ONLY: every beacon heard: origin, seq, lat, lon, hop, via, rx_at)
          events    (APPEND-ONLY: SOS/MEET/ACTION/ACK/ROLLCALL/CANCEL with (origin, eventSeq))
          roster    (PROJECTION: freshest per member — rebuildable from sightings)
          group     (key wrapped by Keystore, template, expiry)
 ============================================================================
 KERNEL: ids · clock · errors · logger · GroupContext
```

**Why the core is Kotlin, not TypeScript:** the WebView stops when the screen is off. Relay, separation alerts and SOS
must keep working in a pocket, so they live in a foreground service (`connectedDevice|location`).
The UI is only a view of the roster projection.

## 3. Doors (POS JOURNEYS.md style)

| Door | Between | Shape | Gate |
|---|---|---|---|
| D1 | UI → App API | `api.<area>.<action>(input) → Result` | UI imports only contracts + api |
| D1' | App API → Kotlin | Capacitor plugin calls; events `roster`, `alert`, `event` | one plugin class, no logic in it |
| D2 | Services → Domain | pure functions | domain has no `android.*` import (Gradle module `:core` is plain JVM) |
| D3 | Services → Ports | interfaces | services never touch `android.*` |
| D4 | Ports → Adapters | `:app` implements `:core` ports | adapter contract tests |
| D5 | Store → SQLite | one transaction per use case | power-cut test (kill during write) |
| D6 | Device → Uplink (T1–T3) | the same sealed beacon bytes | codec round-trip tests |

**The same journey suite runs on SimAir (JVM, CI, seconds) and on BleAir (3 real phones, manual smoke).**

## 4. Wire format (legacy advertisement, manufacturer data, 24 bytes)

Code: `core/domain/Packet.kt` (`Sealer`, `Payloads`, `TagClock`). One sealed packet = **24 bytes**. On air it is one
Manufacturer Specific Data element: len(1) + type(1) + company ID(2) + 24 = **28 of the 31 legacy bytes**. The advert is
non-connectable, so Android adds no Flags element (3 B). That leaves 3 bytes spare. No device name, no TX power field.
Company ID 0xFFFF (Bluetooth SIG test ID) until an assigned one exists.

| Bytes | Field | Clear / secret | Notes |
|---|---|---|---|
| [0] | version (4 bit) \| type (4 bit) | clear, under MAC | BEACON 1, NAME 2, INFO 3, SOS 4, ACTION 5, ACK 6, ROLLCALL 7, CANCEL 8, RING 9 |
| [1–2] | groupTag | clear, under MAC | HMAC(K_tag, floor(t / 10 min))[0..2]; receiver accepts ±1 window. **LOCK 1** |
| [3–17] | body, 15 B | AES-128-CTR | origin idx (1) · seq (2) · payload (12) |
| [18] | hop | clear, **outside MAC** | relays increment; TTL 5 |
| [19] | relayer idx | clear, **outside MAC** | who sent this copy → "via Sara". A liar can only mislabel "via" |
| [20–23] | MAC-32 | | HMAC(K_mac, header \| tag \| body)[0..4]. **LOCK 2** |

Synthetic IV: `iv = HMAC(K_iv, mac | header | tag)[0..16]` (no counter state to persist). Keys K_enc, K_mac, K_tag, K_iv
come from the 16-byte group secret by HKDF-SHA256.

Payloads (12 B), by type:

| Type | Payload | Notes |
|---|---|---|
| BEACON | lat (4) · lon (4) · accuracy (1) · fixAge min (2) · battery 0–15 \| flags (1) | int32 × 1e-7° (never floats). No fix → lat = lon = INT_MIN (never a made-up point). Accuracy byte 0 = unknown. Flags: PAUSED, SOS |
| NAME | UTF-8, ≤ 12 B | cut on a character boundary — Urdu names keep about 6 letters (D-15, disclosed) |
| INFO | template (1) · expires epoch-min (4) · leader idx (1) | leader only; how code-joiners learn the template |
| SOS / ACTION / ROLLCALL / RING / CANCEL | point lat (4) · lon (4) · action id (1) · param (2) · target (1) | point accuracy is **unknown** on receipt (no room to carry it — D-16). CANCEL: param = cancelled eventSeq |
| ACK | event origin (1) · event seq (2) · answer (1) | 0 delivered (automatic), 1 here, 2 coming |

IDs: beacons use a per-origin `seq` (liveness = arrival of a **new** seq, 16-bit wrap-aware); events use
`(origin, eventSeq)` for dedup. Relays keep the newest seq per (type, origin), and forward events for 60 min.

**Disclosed limits (limits slide):**
- MAC-32: a forgery needs about 2³² tries on air; acceptable for a family group, not for adversarial use.
- IV from a 4-byte MAC (D-14): the chance of an IV collision grows with traffic. It is about 1 % per day for 12 members
  at one beacon every 10 s, and much higher for 40 members at 5 s. A collision leaks the XOR of two bodies (positions),
  not the key. Fix after the hackathon: use the spare 3 bytes for a longer MAC/IV.
- Spoken code: 3 of 128 words + 2 digits (00–99) = 128³ × 100 ≈ 2.1 × 10⁸ ≈ **27.6 bits**, stretched by PBKDF2 (120k)
  and salted by the group name. Someone who records one packet can brute-force it offline in hours on a GPU. QR
  join (full 128-bit secret) is the default. Spoken join is opt-in, for announcements.
- Member index is random 1–254. A clash is detected (a direct beacon or a NAME with my index) and the phone re-picks.

## 5. Isolation — three locks (POS §12.3, groups instead of tenants)

```
 packet in the air
   ▼ LOCK 1 RADIO   groupTag ≠ mine → dropped before parsing
   ▼ LOCK 2 CRYPTO  HMAC fails → dropped; body is ciphertext to outsiders
   ▼ LOCK 3 STORE   repos built with GroupContext; every row scoped by group_id; leave = wipe key + rows
 GATES: two groups in one SimAir → zero cross-visibility · tampered packet rejected ·
        paused member shown "paused", never "lost"
```

## 6. UI technology decision (D6)

| Option | For | Against |
|---|---|---|
| **Capacitor + TS web UI (chosen)** | Owner's stack; POS tokens and prototype v2 port almost 1:1; same contracts style as POS; INTERNET permission is needed anyway for the T2/T3 bridge | WebView + bridge adds MBs and one more door |
| Pure Kotlin Views | Smallest APK, fewest moving parts | Re-draw 27 screens by hand; loses POS design system |
| React in Capacitor | POS final form | Porting template strings to JSX costs hours today — do it after the hackathon |

## 7. Repository layout

```
lostlink/
  CLAUDE.md                      working rules (start here)
  docs/  BRIEF · ARCHITECTURE · GOALS · ROADMAP · JOURNEYS · DEMO_SCRIPT · reference/
  scripts/ setup-toolchain.ps1 · env.ps1 · doctor.ps1
  apps/mobile/                   Capacitor app
    web/                         TS UI (ported prototype) + api.ts (D1)
    android/
      core/                      :core — PURE Kotlin/JVM: domain + services + ports (+ SimAir tests)
      app/                       :app  — adapters, foreground service, Capacitor plugin
  apps/site/                     Vercel landing + APK download + trip-log viewer
  packages/contracts/            TS types for D1 (mirrors Kotlin DTOs)
```
