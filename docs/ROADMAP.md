# Roadmap — tiers, phases and waves (2026-12-05)

**Start here.** Two kinds of tiers: **connectivity tiers** (what the app uses at runtime) and **product tiers**
(what we ship over time). The hackathon build is split into **waves**; each wave ends with a milestone that is
proven by a journey test (`JOURNEYS.md`) and, where it touches radios, by real phones.

## 1. Connectivity tiers (runtime ladder — climb when you can, fall back safely)

| Tier | Condition | Transport | Status |
|---|---|---|---|
| **T0** | Nothing — airplane mode, no SIM | BLE advertise/scan + gossip relay + last-known + estimated-now | **hackathon core** |
| **T1** | SMS only (voice/SMS, no data) | Sealed beacon as ~32 chars in one SMS to the leader every N min + on SOS (opt-in; costs ~Re 1) | stretch |
| **T2** | Slow data (2G/EDGE) | Batch sealed beacons to `/relay/:groupTag` every 30 s | stretch |
| **T3** | Good internet | Same as T2, live; cache map tiles for later; encrypted backup | later |

Same 24-byte sealed packet on every rung (door D6). The server only ever sees ciphertext.

## 2. Product tiers

| Tier | Who | Adds |
|---|---|---|
| **V1 — Hackathon / family** | Families, small groups | T0 mesh, roster, map, separation alerts, SOS, roll call, 5 templates, QR + spoken join |
| **V2 — Organiser** | Tour operators, schools, procession organisers, NGOs | Organiser mode (40+ seats, headcount history, attendance export), T1–T3 ladder, geofence, estimated-now, demo/crowd mode, battery modes |
| **V3 — Platform** | Institutions, disaster response | Web organiser dashboard (syncs when online — POS outbox → /sync pattern, Node + Postgres with RLS by org), community relay (encrypted carry by any LOSTLINK phone), BLE 5 long range, iPhone app over BLE, licensing |

## 3. Hackathon waves (≈ 5.5 h left at the time of writing — adjust honestly)

| Wave | Goal | Milestone (proof) | Budget |
|---|---|---|---|
| **W0 Installer** | Toolchain on D: (JDK 21, Android SDK, platform-tools), scaffold, first debug APK on a phone | `scripts\doctor.ps1` green · empty app opens on phone | 0:45 |
| **W1 Core (pure)** | `:core` domain: codec, seal, tag clock, freshness, relay policy, separation rule, templates, spoken code; services + ports; **SimAir** | J1–J9 pass on SimAir in `gradlew :core:test` | 1:15 |
| **W2 Radios** | BleAir + GnssPositioner + foreground service + plugin events | **A sees B** on two phones (H1) | 0:45 |
| **W3 Relay on air** | RelayTick round-robin on the real advertiser | **C sees A via B** (H2) — else ship single-hop honestly | 0:30 |
| **W4 UI** | Port prototype v2 screens to `web/`, wire `api.ts` to the plugin | Roster, map, person, actions, alerts on a phone | 0:45 |
| **W5 Trust + polish** | Pause/leave/expiry, Keystore key, Sunlight theme, Urdu strings, demo mode | J11–J14 pass; contrast screen green | 0:20 |
| **W6 Ship** | Release APK, Vercel site, metrics, SUBMISSION.md with one logged run, video | H10, H11, Lean Machine table filled | 0:40 |
| W7 Stretch | T2 bridge → estimated-now → T1 SMS | J15–J17 | only if W3 done by ~3:30 |

**Cut order if late:** W7 → React/visual polish → map screen (keep roster) → rotating tag → spoken code (keep QR).
**Never cut:** relay (or honest single-hop), separation alert, SOS with receipts, consent, roll call.

## 4. Open forks

| # | Fork | Recommendation | Owner |
|---|---|---|---|
| F1 | UI: Capacitor + TS (port prototype) vs pure Kotlin Views | **Capacitor + TS** (D6) | decide now |
| F2 | Deployment counts as APK on Vercel? | Ask organisers (DEMO_SCRIPT C1) | at hour 0 |
| F3 | Spoken code word list: **128 Roman-Urdu words** (≈ 27.6 bits with 2 digits) — decided; a larger list is post-hackathon | Review the 128 for offensive or confusable words | W5 |
| F4 | Extended advertising when supported | Detect at runtime; legacy is the floor | W7 |
