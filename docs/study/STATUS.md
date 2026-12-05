# LOSTLINK: where everything stands (2026-12-05, 08:45)

One page that gathers every session's work against the target. **Rule:** a line is ✅ only when it was seen on a real phone and written in `FIELD_TESTS.md`, or passes in `gradlew :core:test`. Simulation never ticks a "real phones" line.

## The target (what you asked for)

- **Problem:** a family in a crowd with **no internet and no SIM signal** finds out within minutes, without anyone checking, that someone has drifted away. They see where and how long ago that person was last heard, and can raise an SOS that the others confirm.
- **Packs (templates as data):** Trip, Event/procession, School, Rescue, Convoy. Each has its own minutes, radius and actions. **Hero for the video: Event** (lost after 3 min).
- **Must feel real:** no demo data in the app. Every number comes from the phone, live, and can be checked against Android's own records.
- **Deliverables (brief §8):**
  1. Word document: team, track, user, constraint, technical details
  2. Video, 5–10 min, working under the constraint
  3. Public GitHub repo
  4. Deployed page with the APK
- **Score drivers:**
  - Constraint Fit 25: prove offline
  - Functionality 20: end to end on phones
  - Innovation 15
  - Impact 15
  - Technical Merit 15
  - Demo 10

## What is done

| Area | State | Proof |
|---|---|---|
| Radio: broadcast + listen, 24-byte encrypted packet | ✅ real phones | P0, R3, R6 |
| Works in airplane mode, **0 network bytes** (Android's own counter) | ✅ real phones | R5 |
| Broadcasting locked and unplugged, 10 min (608/608) | ✅ 1 phone | P3 |
| Bluetooth off → red banner + "nobody can see you" | ✅ real phones | R1 |
| Listening survives repeated Bluetooth toggles | ✅ real phones | R6 |
| Live proof panel matches Android every time | ✅ real phones | R2 |
| **Join by spoken code, 2 phones, both OK** | ✅ real phones | P1 |
| Privacy: outsider heard 287 packets, opened 0 | ✅ real phones | P1 |
| Out-of-range alert fires ~3 min after silence | 🟡 timing seen twice; never on a **locked** phone with a **valid** run | R8 |
| Core logic: relay, SOS + receipt, roll call, pause, leave, two groups apart, far-from-group | ✅ simulated (`:core:test`) | journey tests |
| Fixes R4 camera, R7 "did you mean", R8 "deaf is not separation", names in alerts | 🟡 in code, not yet on a phone | commits in FIELD_TESTS |
| **Real screens** (Start/Join, Home "N of M here", Find, SOS, Roll call, proof strip, Urdu/English, Day/Night/Sunlight, monochrome) | 🟡 committed (`d3ed88a`, `6f021d8`), APK built (`lostlink-1aec265-debug.apk`, SHA-256 `ef79723a…ab2eb`), **not yet on a phone** | — |
| No demo data in the APK | 🟡 checked in the bundle: only labels and a `simulated:false` bridge, no demo people or coordinates | bundle scan |
| Public repo, private email removed from history | ✅ | github.com/IhsanKhann/lostlink |
| Website (download page) | 🟡 built, **not deployed** | `apps/site` |

## What is not done (honest gaps)

| Gap | Impact | Plan |
|---|---|---|
| Real screens never run on a phone | Functionality + Demo | **Next, step 1** |
| Locked walk-out alert never cleanly proven | The heart of the product | Step 2 |
| SOS → receipt and roll call never on phones | Functionality | Step 3 |
| **Range never measured** (all tests at 1–2 m) | Can't quote any range | Measure during the walk-out (step 2) |
| Relay (multi-hop) never on phones | Long-distance story | Needs a 3rd phone; otherwise show it labelled as simulation |
| GPS position never tested outdoors | "Where were they last" | Step 2, outdoors |
| App killed → forgets the group | Robustness | Code session's next commit (shelf wiring) |
| Release APK, GitHub Release, Vercel deploy | Deliverable 4 | Step 5, after the phones pass |
| LICENSE file | Public repo | Ihsan to choose (MIT suggested) |
| Word document, video | Deliverables 1–2 | Steps 6–7 |
| Lowest-phone test, battery %/h, RAM | Lean Machine award | Only 6 GB phones so far |

## Plan to the video (target: record between 10:00 and 12:00)

| # | When | What | Proves |
|---|---|---|---|
| 1 | now, 20 min | Install real-UI APK on both phones; join by code; check every screen value against Android | H1, H5, real-time UI |
| 2 | 30 min | Event pack. Waiting phone's Bluetooth off for 3+ min: **no alert**. Then locked walk-out outdoors; pace the distance where it goes STALE; alert names the person; walk back → OK | H3, R8, first range number, GPS |
| 3 | 15 min | SOS hold → red screen on the other phone → "I'm going" → receipt; roll call | H4, H8 |
| 4 | 10 min | Themes + Urdu screenshots; fix list to the sessions | H9 |
| 5 | 20 min | Release APK → GitHub Release + download page on Vercel | H10, deliverable 4 |
| 6 | 10:00–12:00 | Record the video (shot list in DONE_PLAN), phone screen + camera | H11, deliverable 2 |
| 7 | after | Word document from DONE_PLAN + this page | deliverable 1 |

**Video honesty line:** say on camera what is real (everything in the ✅ rows) and what is simulated (relay, unless a 3rd phone turns up).
