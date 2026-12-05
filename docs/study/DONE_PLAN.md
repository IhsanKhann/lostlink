# LOSTLINK V1: definition of done, gate by gate

Written 2026-12-05 06:35. **Nothing counts as done until its gate's proof is recorded in `FIELD_TESTS.md` (real phones) or passes in `gradlew :core:test` (simulation).** Simulation alone never closes a gate that says "real phones".

## The problem V1 must solve (one sentence)

A family walking in a crowd with **no mobile network** finds out **within minutes, without anyone checking**, that one of them has drifted out of range, sees **where and how long ago** they were last heard, and can raise an **SOS that the others confirm they received**.

The brief's four questions (§4), which every gate serves:

| Question | V1 answer |
|---|---|
| Who exactly is the user? | *(team to fill: one named person, e.g. a mother walking the 10th Muharram procession in Rawalpindi with two children and her father)* |
| What constraint? | No internet, no SIM signal (shutdown); an ordinary Android phone |
| The single moment it's useful | The moment someone is no longer next to you, before you've noticed |
| Success after two minutes of use | The group is joined by spoken code or QR, and everyone sees everyone as **OK** |

---

## Gate 1: Radio both ways (L6 adapters)

| # | Must be true | Proof | State |
|---|---|---|---|
| 1.1 | A hears B **and** B hears A, Ok verdicts | FIELD_TESTS P0 | ✅ raw radio app, 2 phones |
| 1.2 | Still true after Bluetooth off/on, and when the service starts with Bluetooth off (**R3**) | Toggle Bluetooth, the other phone reappears; `dumpsys bluetooth_manager` lists pk.lostlink.app as a scanner | ❌ **bug** |
| 1.3 | Both phones locked and unplugged for 10 min keep **broadcasting and hearing** | Both logs: broadcasts every second, HEARD lines every few seconds | 🟡 broadcasting only, 1 phone |
| 1.4 | Bluetooth off is visible to the user (**R1**) | Screen recording | ❌ |

## Gate 2: The problem solved on air (L3 services + L4 domain, real phones)

| # | Must be true | Proof | State |
|---|---|---|---|
| 2.1 | Create a group; another phone joins by the **spoken code**, offline | Both rosters list 2 members, OK | 🟡 create only |
| 2.2 | Walk out of range: on the other (locked) phone, OK → STALE → LOST, and an **"Out of range" alert** within template minutes + 15 s (H3) | Log times + video of the buzz | ⬜ |
| 2.3 | Walk back: OK again, alert cleared | Log + video | ⬜ |
| 2.4 | **SOS** reaches the other phone, and a **receipt** comes back (H4) | Both logs + video | ⬜ |
| 2.5 | **Roll call** shows here / got it, no reply / not reached | Video | ⬜ |
| 2.6 | Pause shows "paused" to others, and pausing doesn't raise an alert | Video | ⬜ |
| 2.7 | Position: outdoors shows distance + direction with accuracy and age; indoors says "no fix", never a made-up point | Screenshots | ⬜ |
| 2.8 | All of 2.1–2.7 in **airplane mode, SIM out** | Video with the airplane icon | ⬜ |

## Gate 3: Relay (H2)

| # | Must be true | Proof | State |
|---|---|---|---|
| 3.1 | C shows A "2 hops via B" when A and C can't hear each other; B off → A goes STALE on C | 3 phones (or the range limiter, stated) + log | ⬜ sim only |
| 3.x | **If no third phone:** V1 ships as **single-hop, said honestly**, with relay shown as simulation, labelled | — | fallback |

## Gate 4: Trust (W5)

| # | Must be true | Proof | State |
|---|---|---|---|
| 4.1 | Group key wrapped by the Android Keystore, never plaintext on disk | Code + file listing | ⬜ |
| 4.2 | Kill the app, reopen: the group and roster come back (saved logs) | Phone test | ⬜ |
| 4.3 | Leave wipes the key and logs; the group expires at 24 h | J12 + phone file listing | 🟡 sim, memory only |
| 4.4 | Two groups in one room never see each other (H6) | J14 + phones in 2 groups | 🟡 sim |

## Gate 5: The real UI (L1 + D1), following the theme

| # | Must be true | Proof | State |
|---|---|---|---|
| 5.1 | Screens use **only `api.ts`**, with real data from the core and no placeholder people | Code review: no hard-coded members | ⬜ (`api.ts` started) |
| 5.2 | Five screens: **Start/Join**, **Roster** (home), **Alert**, **SOS**, **Roll call**, plus the **live proof strip** (R2) | Click through on a phone in airplane mode | ⬜ |
| 5.3 | Theme guidelines met: see the UI/UX rules below | Checklist ticked on the cheapest phone | ⬜ |
| 5.4 | Urdu + English (Roman Urdu if time); Day / Night / Sunlight | Screenshots; Urdu checked by a native speaker | ⬜ |

## Gate 6: Measured (Lean Machine, §9.1)

| # | Number | How | State |
|---|---|---|---|
| 6.1 | Release APK size, memory use | `assembleRelease`; `dumpsys meminfo pk.lostlink.app` | ⬜ (debug 4.8 MB) |
| 6.2 | Dependencies | Gradle + npm lists | ⬜ |
| 6.3 | Network bytes in T0 = 0 | Android per-app counter + data-usage screenshot | ⬜ |
| 6.4 | Lowest phone it ran on | Name the model | ⬜ (only 6 GB phones so far) |
| 6.5 | Range per hop (3 settings × 3 runs), battery %/h over 1 h | FIELD_TESTS T3, P6 | ⬜ (rough 1.8 %/h, broadcast only) |

## Gate 7: Ship (the four deliverables), only after gates 1, 2 and 5

Word document · video · GitHub repo · deployed site with the release APK + SHA-256.

---

## UI/UX rules taken from the Jugaad brief (and our golden rules)

| Brief says | Rule for every screen |
|---|---|
| "families share one phone, lose signal, buy data a few rupees at a time" (§1) | Works fully offline; no account, no sign-up, no login. Nothing on screen waits on a network |
| "runs smoothly on a low-end phone" (§2) | No heavy animation or maps on the critical path. Large text (≥ 17 px; Urdu ≥ 19 px), touch targets ≥ 48 px, high contrast, Sunlight theme for outdoors |
| "channels people already use … QR codes, voice" (§2) | Join by QR **or** by saying three words + two digits out loud |
| "single moment … useful" and "success after two minutes" (§4) | Home screen answers one question: **is everyone here?** A big count ("4 of 5 nearby") and who is missing, first |
| "a dashboard that displays data but helps nobody act" (Not Jugaad) | Every alert has an action: **last-known place + direction**, **ring their phone**, **raise SOS** |
| "Honest design: clear about what it does and does not do" (§3.1) | Every person shows **how long ago they were heard** and position accuracy. "No fix" is said plainly. Bluetooth off is a red banner. Simulated data is never shown in the app |
| "anything that could mislead users on health, money or safety" (Not Jugaad) | SOS screen says: "Only your group sees this. Call 1122 / 15 if you have signal" |
| "Never let one user see another user's data" (§7.4) | Only group members are ever listed; nothing about strangers' phones is shown or stored |
| "Constraint … claimed but never demonstrated" (Not Jugaad) | The **live proof strip** on the home screen: ✈ airplane on · network none · **0 B used** · Bluetooth on · last packet heard N s ago. All values from Android |

## How the demo explains it (only after the gates close)

Follow the brief's own order: **user → constraint → the moment → two-minute success → proof under the constraint → limits**.
1. The named user and the problem (30 s)
2. Phones into airplane mode, SIM out, on camera; the proof strip shows 0 B (30 s)
3. Join by spoken code in under 2 minutes (1 min)
4. Walk one person out; the locked phone buzzes with last place + direction (1–2 min)
5. SOS → receipt; roll call (1 min)
6. Relay (live, or labelled recording/simulation) (1 min)
7. What is real vs simulated, the numbers, honest limits (1 min)
