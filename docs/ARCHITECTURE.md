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
       same 23-byte encrypted beacon on every rung        ciphertext only, TTL 30 min)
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

## 4. Wire format (legacy advertisement, manufacturer data, 23 bytes)

| Field | B | Notes |
|---|---|---|
| ver/type | 1 | BEACON, SOS, MEET, ACTION, ACK, ROLLCALL, CANCEL, RING |
| groupTag | 2 | HMAC(K_tag, floor(t / 10 min)) — rotates; outsiders can't link over time |
| memberIdx | 1 | encrypted |
| seq | 2 | monotonic per origin, persisted |
| lat, lon | 4+4 | int32 × 1e-7° (never floats on the wire — POS "integer paisa" rule) |
| accuracy | 1 | log-scaled metres |
| fixAge | 2 | minutes, relays add holding time |
| batt+flags | 1 | battery 0–15, SOS, PAUSED, MEET |
| hop | 1 | outside the MAC so relays can increment |
| MAC | 4 | truncated HMAC (disclosed weakness) |

Events (SOS/ACTION/ACK/ROLLCALL) reuse the layout: lat/lon carry the point, fixAge carries the parameter
(minutes / count), `(origin, eventSeq)` dedups. Extended advertising (where supported) carries full 16-byte tags.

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
