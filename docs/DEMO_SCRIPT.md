# Demo script — live stage + video

Status: decided 2026-12-05. Track: **Softcom '27 · Jugaad 2.0**. Slot length: assume 5–7 min live, 5–10 min video.
Story: **"10 Muharram. The networks are off. Your family is in the crowd."**

Rule: **every claim on stage must be demonstrated, not stated.** Never show simulated dots as live. If something fails,
say so and switch to the fallback — never fake it.

---

## 0. Clearance (ask the organisers at hour 0 — write the answers here)

| # | Question | Answer |
|---|---|---|
| C1 | Does "APK hosted on a web page (Vercel) + GitHub Releases" count as deployment? | |
| C2 | May judges / audience install our APK on their own phones during the slot? | |
| C3 | May one judge (or a volunteer) walk out of the hall during the slot? | |
| C4 | Is there venue Wi-Fi for the APK download QR? | |
| C5 | Can we connect a laptop to the projector and mirror a phone (scrcpy over USB)? | |

If C2 = no → hand out **our own 3–5 pre-installed phones** to judges. That always works.

---

## 1. Kit checklist

- [ ] 3+ Android phones (own) with the release APK installed, charged > 80 %, battery saver whitelisted
- [ ] One phone = "Leader" (mirrored on the projector with `scrcpy`, USB cable)
- [ ] One phone = "Relay" (a teammate in the doorway)
- [ ] One phone = "Far" (a teammate or judge who walks out)
- [ ] Laptop: scrcpy, the APK file, the slides, the recorded fallback video
- [ ] Slide 1: download QR (Vercel) + spoken group code in huge letters
- [ ] GPS warmed up outdoors before the slot (first fix offline can take 30 s – several min)
- [ ] Demo mode ON (hop limit 3, fast relay cycle) when > 15 phones join

---

## 2. Live script (timed)

| t | Step | What the room does | What it proves | Say |
|---|---|---|---|---|
| 0:00 | **Hook** | — | Real problem | "Pakistan had 21 shutdowns in 2024, the costliest in the world. Every Muharram, calls and SMS go down too. 85 % of households in the 2025 KP floods got no warning. When the network dies, families lose each other." |
| 0:40 | **Airplane mode** | Everyone turns on airplane mode, then Bluetooth back on. Leader phone on projector shows ✈ | Constraint is visible | "No SIM, no data, no Wi-Fi. Keep Bluetooth and Location on." |
| 1:00 | **Get the app** (if allowed) | Scan slide QR on venue Wi-Fi **or** receive the APK by Quick Share from a team phone | Install works online *and* offline | "The app spreads phone-to-phone — no internet needed even to install." |
| 1:40 | **Join** | Leader reads "AASMAN · CHAI · PATANG · 47". People type it. Projector headcount climbs | Offline join by spoken code | "Same code on a loudspeaker works in a procession." |
| 2:30 | **Headcount** ✋ | Leader taps Headcount → every phone buzzes → people tap "I am here" → counter fills live | The differentiator | "Who is here, who got it, who we can't reach — three honest states." |
| 3:15 | **Separation** | Judge walks out of the hall. ~1 min later the projector shows "Judge — out of range — last seen 40 m E — 1 min ago" + arrow | Proactive alert (competitors lack it) | "It told us before we noticed." |
| 3:45 | **Relay** | Teammate stands in the doorway → judge reappears "via Bilal · 2 hops" | Real multi-hop | "Every phone is a relay. Range = hops × distance." |
| 4:15 | **SOS** 🆘 | Judge (outside) holds SOS 2 s → **every phone in the room buzzes**; leader taps "I'm going ✓" → judge's phone shows "Ahmed is coming" | Urgent first + receipts | "No 'sent' without proof." |
| 4:45 | **Template action** | Leader sends "We are leaving — 5 min" → countdown on every phone | Journeys, not chat | "Trips, processions, schools, rescue, convoys — each has its own buttons." |
| 5:15 | **Ladder** (only if built) | One phone turns mobile data on → teammate in another building appears "via internet" | Uses any connectivity | "24 bytes — works on 2G, or one SMS." |
| 5:45 | **Trust** | Show: Pause → "paused by user" (not lost). Leave → data wiped. Group auto-expires | Consent by design | "Nobody can add you. Everyone sees everyone. No hidden watchers." |
| 6:15 | **Numbers + close** | Slide: APK size, battery/hour, per-hop delay, range measured today, lowest phone tested | Lean Machine | "Measured today on a Rs 15,000 phone." |

## 3. Things never to say

"first", "world's only", "saves lives", "replaces 1122", "anti-censorship", any range we did not measure today,
"works on iPhone".

## 4. Name the competitors before the judges do

"Bitchat (its iOS app shares crew pins over Bluetooth mesh and Nostr; its Android app has no crew map as of 2026-12-04), MoshGrid, Muster and 20.07 proved phones can relay positions over Bluetooth. LOSTLINK is not another mesh
messenger: it is a consent-only family **headcount** for the shutdowns Pakistan announces every Muharram — it tells you
who dropped out of range before you notice, in Urdu, on a budget phone."

## 5. Fallbacks

| Failure | Fallback (say it out loud) |
|---|---|
| Hall too small to lose range | "Range limiter" switch in Demo mode lowers TX power / ignores direct packets from the far phone — announce it |
| Audience phones can't install | Hand out our pre-installed phones |
| Relay flaky | Show single-hop + the recorded real multi-hop run (labelled "recorded earlier today") |
| Radios fail completely | Play the recorded video of a real run, labelled as a recording. Never simulated dots |
| > 30 phones slow the mesh | Demo mode: hop limit 3, only leader re-broadcasts roll-call answers |

## 6. Video (5–10 min, required)

1. 0:00 Problem (30 s, the numbers above, cited on screen)
2. 0:30 Airplane mode + SIM tray out on camera
3. 1:00 **Someone who is not on the team** (an elder family member or a student volunteer) installs via Quick Share and
   joins by code without help. The Jugaad brief requires "showing it working under its constraint" (airplane mode, no
   SIM, on camera); an outside user is our choice because it makes the constraint believable, not a stated requirement
4. 3:00 Walk test outdoors: relay A → B → C, separation alert, SOS with receipts
5. 5:30 Template actions: trip "We are leaving", procession "Child missing" (role play)
6. 7:00 Metrics on screen + architecture slide + limits slide (no iPhone, range per hop, spoken-code security)
7. 8:30 Close

## 7. One logged run (for the document)

Export the encrypted trip log after the walk test → decrypt on the viewer → paste the event list (joins, beacons heard
direct/relayed with hop counts, separation alert, SOS + ACKs) into `docs/SUBMISSION.md`.
