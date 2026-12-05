# LOSTLINK: layer checklist (what is done, what is left, how to prove it)

Updated 2026-12-05 06:10. Status comes from the code in `apps/mobile/android`, the test results (`:core:test` 43/43) and `FIELD_TESTS.md`.

**Legend:** ✅ done and proven · 🟡 built, not proven on phones (or partly) · ⬜ not built · **Owner:** CODE = code session, YOU = Ihsan with the phone-test session, ME = study/site session.

**How a box gets ticked:** a test passes (`gradlew :core:test`), or a phone run is written in `FIELD_TESTS.md` with time + phone model. Never tick from memory.

---

## L4 Domain: pure Kotlin, no Android (`core/src/main/kotlin/.../domain/`)

| # | Item | State | How to test | Proof to show |
|---|---|---|---|---|
| D1 | 24-byte packet, 9 packet types, payload views (`Packet.kt`) | ✅ | `CodecTest` (6) | Test report |
| D2 | Seal/open: tag → MAC → decrypt (`Sealer`) | ✅ | `SealingTest` (8): tamper, wrong key, wrong window | Test report + real phones opened each other's packets (P0) |
| D3 | Rotating group tag, accepts ±1 window (`TagClock`) | ✅ | `SealingTest` | Test report |
| D4 | Keys from secret (HKDF), spoken code → key (PBKDF2 120k) | ✅ | `SealingTest`, `SpokenCodeTest` (5) | Test report |
| D5 | Geometry: distance, bearing, compass words (`Geo.kt`) | ✅ | `GeoTest` (5) | Test report |
| D6 | Templates as data: Trip, Event, School, Rescue, Convoy | ✅ | Used by journeys | `Templates.kt` |
| D7 | Freshness: newer seq wins, 16-bit wraparound | ✅ | `FreshnessTest` (2) | Test report |
| D8 | Append-only logs + roster rebuilt from them (`Logs.kt`) | 🟡 | Add a **replay test**: rebuild the roster from the logs after a random session, then compare | Test report (missing) |
| D9 | No fake data: no-fix marker, accuracy 0 = unknown | ✅ in code | Codec test + phone indoors shows "nofix" | Test + screenshot |
| D10 | No randomness or clock inside the domain (injected) | ✅ | Code review: `Random` and `clock` are passed in | CHECKPOINT note |
| D11 | Disclosed limits: 32-bit MAC, IV-reuse odds, hop/relayer unauthenticated, 12-byte names | ✅ documented | — | ARCHITECTURE §4, SYSTEM_STUDY D-14/15 |

## L3 Services: `LostLinkNode` (the door the tests and the app both use)

| # | Item | State | How to test (simulated) | How to prove on phones |
|---|---|---|---|---|
| S1 | Create group (QR random key, or spoken-code key) | ✅ sim · 🟡 real | J1–J3 | P1: Create shows a code ✅ ("lota char das 08") |
| S2 | Join by code / QR | ✅ sim · ⬜ real | J2, J3 | P1: second phone types the code, both list 2 members |
| S3 | Heard packet → logs → roster (OK / STALE / LOST / PAUSED) | ✅ sim · ⬜ real | J4 | P1 roster on both phones |
| S4 | Relay scheduler: urgent first, own beacon, round-robin, TTL 5 | ✅ sim · ⬜ real | J5, J5b | **P2: C shows A "2 hops via B"; switch B off and A goes STALE on C** |
| S5 | Separation alert (template minutes), once per change | ✅ sim · ⬜ real | J6 | **P3: walk out, locked phone buzzes "Out of range"** |
| S6 | Far-from-group alert (template radius) | ✅ sim · ⬜ real | journey test | Outdoors, walk past 150 m |
| S7 | SOS raise / cancel, auto-receipt | ✅ sim · ⬜ real | J8 | P4: SOS reaches B, receipt shows on A |
| S8 | Roll call: here / got it, no reply / not reached | ✅ sim · ⬜ real | J9 | P4: one phone answers, one doesn't, one is off |
| S9 | Pause (others see "paused") | ✅ sim · ⬜ real | J11 | Tap pause, check other phone |
| S10 | Leave wipes keys + logs; 24 h expiry | 🟡 in memory only | J12 | Needs Keystore + database (A5, A6) |
| S11 | Two groups in one room never mix | ✅ sim · ⬜ real | J14 | Two groups on 4 phones, or 2 phones in different groups: each shows 0 of the other |
| S12 | Member-number clash → re-pick | 🟡 known gap: the old number shows LOST | journey test | Fix: tell others the old number left |

## D3 Ports + L6 Adapters: Android (`app/src/main/java/.../`)

| # | Item | State | How to test | Proof |
|---|---|---|---|---|
| A1 | BleAir: broadcast 24 bytes, non-connectable, filtered scan | ✅ | LL BLE test, logcat `onAdvertisingSetStarted status=0` | **P0 PASS**: 2 phones, both ways, 0 failures |
| A2 | Bluetooth off → warning, and react to state changes (**R1**) | ⬜ **CODE, top priority** | Turn Bluetooth off with the app open | Banner + notification "nobody can see you" on screen |
| A3 | Update the broadcast in place (`setAdvertisingData`) instead of stop+start every second | ⬜ CODE (debt) | Logcat shows no stop/start per tick | Fewer radio restarts; compare battery |
| A4 | GnssPositioner: framework GPS, no Play services | 🟡 | Outdoors in airplane mode | **T4: time to first fix + accuracy** |
| A5 | AndroidKeyVault: group key wrapped by Keystore | ⬜ CODE (W5) | Kill the app, reopen: group still there, no plaintext key on disk | Debug view of files before/after Leave |
| A6 | SqliteStore: sightings + events saved | ⬜ CODE (W5) | Kill the app, reopen: roster rebuilt | Replay test (D8) + phone restart |
| A7 | Heading: rotation-vector compass, declination | ⬜ CODE | Arrow points at the other phone outdoors | Screenshot / video |
| A8 | Foreground service, 1 s tick, alert notifications | ✅ running | `dumpsys activity services` shows `isForeground=true` | P1 ✅ |
| A9 | Survives screen off + battery saver | 🟡 **broadcast PASS** (10 min 17 s, 608/608); listening not tested | Unplug, lock, 10 min, replug | P3 log in `evidence/` |
| A11 | **Listening restarts after Bluetooth off/on, or when the service started with Bluetooth off (R3)** | ⬜ **CODE, top priority: bug found 06:20** | Start with Bluetooth off, turn on; `dumpsys bluetooth_manager` lists pk.lostlink.app as a scanner | Second phone's beacons appear after the toggle |
| A10 | Permissions flow (Nearby devices, Location, Notifications, by Android version) | 🟡 test screen only | Fresh install on Android 12, 13, 14 | Screenshots of each prompt |

## D1 Door + L1 UI: TypeScript screens

| # | Item | State | How to test | Proof |
|---|---|---|---|---|
| U1 | Capacitor plugin "LostLink" (calls in, state events out) | 🟡 registered, untested from JS | Call `createGroup` from the WebView console | Roster updates in the UI |
| U2 | `api.ts`: the only door the screens use | ⬜ CODE (W4) | Type check: screens import only `api.ts` | Code review |
| U3 | Screens ported from prototype v2: roster, person, actions, alert, SOS | ⬜ CODE (W4) | Click through on a phone | Video |
| U4 | Map screen | ⬜ (first to cut) | — | — |
| U5 | Urdu / English / Roman Urdu, RTL; Day / Night / Sunlight (H9) | ⬜ CODE (W5) | Switch language and theme | Screenshots; Urdu checked by a native speaker |
| U6 | No hard-coded text, no fake data in the UI | ⬜ | Search the UI for literal strings | Code review |

## Ship (W6) and demo

| # | Item | State | How to test | Proof |
|---|---|---|---|---|
| W1 | Release APK, signed, size measured | ⬜ CODE | `assembleRelease`, then `publish-apk.ps1` | Size + SHA-256 in `release.json` |
| W2 | Website live on Vercel with APK + checksum (H10) | 🟡 built | Open the URL on a phone, download, check the checksum | URL **(ask Ihsan before deploying)** |
| W3 | Lean Machine numbers: APK size, RAM, data used, lowest phone, battery %/h | ⬜ YOU + ME | P7 rehearsal | Table in SUBMISSION.md, every number from FIELD_TESTS |
| W4 | Video under the constraint: airplane mode, SIMs out (H11) | ⬜ YOU | Record the demo script | Video file |
| W5 | SUBMISSION.md with user, constraint and one logged run | ⬜ ME | — | File |
| W6 | Defence rehearsal: answer §6 of DEFENCE.md out loud | ⬜ YOU | Someone asks, you answer < 30 s | — |

---

## Field tests still to run (YOU), in order

| Order | Test | Needs | Proves | Layer |
|---|---|---|---|---|
| 1 | P3/A9 screen-off 10 min | Motorola (running) | Background broadcasting survives Motorola's battery saver | A8–A9 |
| 2 | T4 GPS in airplane mode, outdoors + indoors | 1 phone | Time to first fix, accuracy, "nofix" indoors | A4, D9 |
| 3 | P1 join by code | **2 phones** | Real create + join + roster | S1–S3 |
| 4 | H1 in airplane mode on both | 2 phones | The constraint claim, on camera | A1 |
| 5 | T3 range in metres (open / people between / pocket) | 2 phones | Our own per-hop number for slides and the demo layout | A1 |
| 6 | P3 separation alert, walk out, locked | 2 phones | The heart of the product | S5, A9 |
| 7 | P4 SOS + roll call | 2–3 phones | Receipts and three honest states | S7–S8 |
| 8 | P2 relay C via B | **3 phones** | Multi-hop is real (H2) | S4 |
| 9 | S11 two groups in one room | 3–4 phones | Isolation (H6) | S11 |
| 10 | P7 rehearsal | all phones | 0 B data, battery %/h, APK size | W3–W4 |
