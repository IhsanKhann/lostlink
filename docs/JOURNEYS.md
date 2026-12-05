# Journeys, doors and tests — journey-driven development (POS discipline)

Rule (from `D:\pos-platform\docs\JOURNEYS.md`): **a journey is done when its integration test passes through the
public door.** Here the door the tests use is the **services API of `:core`** — the same calls the Capacitor plugin
makes (D1'). A journey test never reaches past it except to check final state.

Each journey test runs on **SimAir**: N simulated phones in one JVM, each with its own `:core` instance, a FakeClock,
a MemStore and a range graph (who can hear whom). SimAir is a **test adapter only** — it is never shown as live.
The same journeys are then smoke-tested by hand on real phones (BleAir).

## Golden paths

| # | Journey | Test asserts (through the services API) | Wave |
|---|---|---|---|
| J1 | **Create group** with a template | Group key random (128-bit), template stored, expiry = now + 24 h, creator is member 0 + leader | W1 |
| J2 | **Join by QR** | Payload round-trips; joiner derives the same keys; both appear in each other's roster | W1 |
| J3 | **Join by spoken code** | "aasman chai patang 47" + group name → same keys on both phones; wrong code → `BAD_CODE` | W1 |
| J4 | **See each other** (A ↔ B in range) | After 2 relay ticks: each roster has the other, `hops=0`, position decoded within 1e-7° | W1 / W2 on air |
| J5 | **Relay** (A – B – C, A and C out of range) | C's roster has A with `hops=1 via B` (UI shows "2 hops" counting the link to B); freshest seq wins; TTL stops at 5 | W1 / W3 on air |
| J6 | **Separation alert** | Move C out of everyone's range; after template minutes + 1 tick → `ALERT_OUT_OF_RANGE(C)` on A with last-known + via | W1 |
| J7 | **Paused is not lost** | C pauses → others show `PAUSED`, never an out-of-range alert | W1 |
| J8 | **SOS with receipts** | C raises SOS → reaches A via B before any queued beacon; A ACKs → C sees "A coming"; CANCEL stops it | W1 |
| J9 | **Roll call** | Leader starts; members answer; result = here / delivered-no-reply / not-reached matches the graph | W1 |
| J10 | **Template action** (Trip "We are leaving 15") | Event with param 15 reaches all; needs-reply action collects ACKs; Procession "Child missing" is urgent priority | W1 |
| J11 | **Leave and wipe** | After leave: key gone, rows for the group gone, beacons from that group dropped at LOCK 1 | W5 |
| J12 | **Auto-expiry** | Clock + 24 h → group expired, wiped, UI state `NO_GROUP` | W5 |
| J13 | **Tamper** | Flip one byte → MAC fails → dropped; replayed old seq → ignored by freshness | W1 |
| J14 | **Two groups, one room** | Groups G1 and G2 in one SimAir → zero cross-visibility | W1 |
| J15 | Estimated now (stretch) | Silent member with speed + heading → estimate labelled `ESTIMATED`, uncertainty grows | W7 |
| J16 | Internet bridge (stretch) | Packet via HttpUplink fake → appears with `via=INTERNET`; server store holds only ciphertext | W7 |
| J17 | SMS rung (stretch) | Sealed beacon → SMS text → back, byte-identical | W7 |

## Test layers

| Layer | Runs where | What |
|---|---|---|
| Domain unit tests | `gradlew :core:test` (JVM, seconds) | Codec, seal/open, tag clock, freshness, relay policy, separation rule, geo, spoken code |
| **Journey tests** | `gradlew :core:test` on SimAir | J1–J17 through the services API |
| Adapter contract tests | device (`connectedAndroidTest`) where cheap | Store transaction, Keystore wrap/unwrap |
| Device smoke | 3 phones, checklist below | J4, J5, J6, J8 on real radios |
| UI checks | Browser (prototype harness) + phone | Every screen renders in 3 languages × 3 themes; contrast pairs pass |

## Device smoke checklist (record results with time + phone models)

- [x] J4 A sees B, < 10 s — 2026-12-05 05:48, raw radio app, Motorola edge 2021 ↔ Mi Note 10 Lite, both ways, first packet 0.2 s after scan start, RSSI -42..-50 dBm (airplane mode not yet confirmed; repeat on the node-check app)
- [ ] J5 C sees A via B (distance or range limiter, say which)
- [ ] J6 alert after walking out
- [ ] J8 SOS + ACK across a hop
- [ ] App closed / screen off for 2 min → alerts still fire
