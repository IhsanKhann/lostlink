# Brief — everything decided so far (2026-12-05)

The owner's decisions and the evidence behind them, in one place. Full research with sources:
`docs/reference/RESEARCH_REPORT.md`. Clickable UI: `docs/reference/prototype_v2.html`.

## 1. Product in one line

**LOSTLINK — a consent-only group headcount and finder that works with no internet and no SIM.** Phones share GPS
positions over a Bluetooth mesh, raise separation alerts unasked, and run journey templates (trip, procession, school,
rescue, convoy). When any connectivity exists (SMS, 2G, internet) it climbs a ladder to use it.

## 2. Track and rubric

Softcom '27 (ACM GIKI), **Jugaad 2.0**. Constraint Fit 25 · Functionality 20 · Innovation 15 · Impact 15 · Technical
Merit 15 · Demo 10 · Lean Machine award (footprint, deps, network use, lowest-spec device — "what counts is the numbers").
Brief rules: software only, no custom hardware; deploy on web server / cloud / store; collect only what's needed; never
plaintext sensitive data; never hardcode keys; never let one user see another's data; nothing misleading on safety.

## 3. Need (Pakistan, dated)

- 21 shutdowns in 2024, Pakistan's record; costliest country (≈ USD 1.62 bn, Top10VPN). Access Now and Top10VPN count
  differently — quote separately.
- Ashura 2024: ~26 Punjab districts, 84 suspension points; voice/SMS can go down too.
- 2025 KP floods (World Bank, 1,207 households): 85 % no warning; 95.5 % of those needing rescue got none.
  **Not a 2022 figure.**
- Buner 15 Aug 2025: 228 dead, 134 missing, towers down. Murree Jan 2022: 22–23 dead.
- Do **not** use: Iraq "40,000 missing pilgrims" (mostly overstayers); Swat 2025 (rescue failure, not separation).
- Lead story: **families in Muharram processions.** Supporting: floods, northern tourism, convoys, school trips.
  Do not lead with protests / Balochistan (security framing; India moved against mesh apps in 2026).

## 4. Competitors and positioning

Core idea exists: Bitchat (BLE mesh, 7 hops; crew pins on iOS over BLE mesh + Nostr, none on Android as of 2026-12-04), MoshGrid, Muster, 20.07, ~10 Devpost projects.
Our gap: **proactive separation alert + headcount/roll call**, Urdu/large text/Sunlight mode, budget Android without
Play Services, journey templates, measured numbers. Claims to avoid: see `DEMO_SCRIPT.md §3`.

## 5. Decisions

| # | Decision | Status |
|---|---|---|
| D1 | Track: Jugaad 2.0 (Apna/Agentic plan set aside) | decided |
| D2 | Android only; no iPhone in v1 | decided |
| D3 | Transport T0: connectionless BLE advertising of one 24-byte encrypted packet + gossip relay (TTL 5, freshest-per-member, SOS first) | decided |
| D4 | Not Google Nearby Connections as core (no multi-hop, Play Services, unstable ≥ 3 peers) | decided |
| D5 | **Kotlin core** (radio, GPS, relay, crypto, alerts, storage) in a foreground service — runs with app closed | decided |
| D6 | **UI: Capacitor + TypeScript web layer, ported from prototype v2** (POS stack and design tokens); React when screens stabilise | recommended — see `ARCHITECTURE.md §6` |
| D7 | Join: QR (128-bit key, default) **and** opt-in spoken code (3 of 128 words + 2 digits ≈ 27.6 bits, PBKDF2 salted by group name) for announcements | decided |
| D8 | Consent: in-person join, symmetric visibility, pause, leave-and-wipe, 24 h auto-expiry, no hidden mode | golden rule |
| D9 | Templates as data: Trip, Procession/Event, School, Emergency/Rescue, Convoy — each with its own actions | decided |
| D10 | Connectivity ladder T0 BLE → T1 SMS → T2 slow data → T3 internet; same packet on every rung | decided; T1–T3 stretch |
| D11 | "Estimated now" (dead reckoning) for silent members, always labelled | should |
| D12 | Design: POS tokens (Day/Night) + new Sunlight theme; contrast ≥ 7:1 body, ≥ 4.5:1 all | decided |
| D13 | Install: APK from Vercel page (online once) + Quick Share phone-to-phone (offline) | decided |
| D14 | Internet bridge implies INTERNET permission — claim becomes "works with zero internet; uses it only if switched on" | accepted |
| D15 | Toolchain on D: (C: has 8 GB free); command-line SDK, no Android Studio required | decided 2026-12-05 |

## 6. Range (plan; measure on the day)

Per hop: **~10–20 m in dense crowds** (one human body costs ~10 dB — Januszkiewicz 2018; Leith & Farrell 2020 report ~10 m
decodable range), ~10–30 m indoors, ~30–100 m open outdoors line-of-sight; BLE 5 Coded PHY more on some phones.
Coverage ≈ hops × hop range. 500 m+: chain of phones, Coded PHY where supported, any connectivity rung, estimated-now.
Not possible: single-hop 500 m on ordinary BLE; tracking passive objects; LoRa (hardware — banned).

## 7. Commercial path

Free for families. Paid **Organiser mode** (40-seat headcount, attendance/trip log export, geofence alerts) for tour
operators, schools/universities, procession organisers and scouts, flood NGOs (Edhi, Alkhidmat), field teams.
Per trip or per seat; NGO licences later. Unvalidated — no paying customer yet.

## 8. Audience participation

See `DEMO_SCRIPT.md`: room goes airplane mode → joins by spoken code → live headcount → judge walks out →
relay through doorway → SOS buzzes every phone → template countdown.
