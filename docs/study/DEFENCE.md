# LOSTLINK: defence guide (study this before the judges)

Written 2026-12-05. Companion to `SYSTEM_STUDY.md` (how it works, how it breaks, how to prove it).

**How to use this file:**
1. Memorise §1 word for word.
2. Read §2 to know where the project is weak.
3. Learn the numbers in §3 **with their sources**.
4. Practise §4 out loud: someone reads the question, you answer in under 30 seconds.
5. Use §5 for the concepts.
6. Do the self-test in §6.

**Rule for every answer:** claim → proof you can show → limit. A judge trusts a team that names its own limits.

---

## 1. Say it from memory

**One line:** *LOSTLINK is a consent-only family headcount and finder for Android that works with no internet and no SIM.*

**30 seconds:**
> Every Muharram, Pakistan switches off mobile networks in dozens of districts, sometimes calls and SMS too, while families walk in crowds of thousands. LOSTLINK lets phones pass each other's GPS positions over Bluetooth, phone to phone, up to 5 hops. It tells you who has dropped out of range before you notice, with their last known place and which phone saw them last. You join only in person, by QR or a spoken code. Everyone in the group sees everyone. We'll show it working in airplane mode with the SIMs out.

**How it works, in 2 minutes. Five sentences, each one a layer:**
1. **GPS finds you; Bluetooth tells your group.** GPS only receives, so it can't share anything. We broadcast our position in a 24-byte Bluetooth advertisement that every nearby group phone hears without pairing.
2. **Every phone is a relay.** Each phone keeps the freshest packet per member and re-broadcasts it, SOS first, until 5 hops.
3. **Encrypted with a key that never leaves the group.** The QR holds a 16-byte key made on the phone. Outsiders see a 2-byte tag that changes every 10 minutes and 22 bytes of noise.
4. **The phone raises the alarm, not the user.** If a member goes silent past the template's minutes and didn't press pause, every phone alerts. It runs in a Kotlin foreground service, so it works with the screen off.
5. **Built like a bank ledger.** What we hear goes into append-only logs; the roster on screen is a projection rebuilt from them. Each layer talks to the next through one door, and journey tests prove each feature on simulated phones before we touch real radios.

**Name the competitors before they do (from DEMO_SCRIPT §4):**
> Bitchat's iOS app shares crew pins over Bluetooth mesh and the Nostr internet relays; its Android app has no crew map as of 4 Dec 2026. MoshGrid, Muster and 20.07 also relay positions over Bluetooth. LOSTLINK isn't another mesh messenger: it's a consent-only headcount that tells you who dropped out before you notice, in Urdu, on a budget phone.

---

## 1b. What we have proven so far (updated 2026-12-05 06:10)

**Say only what is in this table, and say which column it is in.** "Simulated" means SimAir journey tests on the PC; "real" means our own phones. Raw log evidence is in `FIELD_TESTS.md`.

| Claim | Simulated (43/43 tests pass) | Real phones |
|---|---|---|
| Encrypted 24-byte packet is accepted only by the group | ✅ sealing + J14 two groups | ✅ Motorola edge 2021 and Mi Note 10 Lite open each other's packets, verdict Ok |
| A sees B | ✅ J4 | ✅ both directions, first packet 0.2 s after scanning starts, 16 of 16 beacons in a row |
| Works in airplane mode, no network | ✅ (no network in tests) | ✅ one phone: broadcasts every second with airplane on, Wi-Fi off, Android "no active network". **Two phones in airplane mode: not yet** |
| Recovers if Bluetooth is switched off and on | — | 🟡 **broadcasting** resumes by itself in 0.3–0.8 s; **listening does not resume (bug R3, being fixed)** |
| Runs in the background, screen locked | — | ✅ **broadcasting**: unplugged and locked 10 min 17 s, 608 of 608 broadcasts, longest gap 1.03 s. Listening while locked: not yet tested |
| C sees A via B (2 hops) | ✅ J5, J5b TTL | ⬜ needs 3 phones |
| Separation alert | ✅ J6 | ⬜ |
| SOS with receipts, roll call | ✅ J8, J9 | ⬜ |
| Join by spoken code | ✅ J3 | 🟡 create works on a phone ("lota char das 08"); join from a second phone not tried |
| Never fakes a position | ✅ no-fix marker, "accuracy unknown" | 🟡 indoors shows "nofix" (to confirm on screen) |
| Real UI, saved data, Urdu in the app | ⬜ not built | ⬜ |

**Known weakness found on real phones:** turning on airplane mode switched Bluetooth off. LOSTLINK kept running but nobody could see the user, and the test screen gave no clear warning. A fix is requested (FIELD_TESTS R1). Say it before a judge finds it.

---

## 2. Final evaluation against the Jugaad 2.0 brief (2026-12-05)

Rubric quoted from the brief, p.5: Constraint Fit 25%, Functionality 20%, Innovation 15%, Impact/Potential 15%, Technical Merit 15%, Demo Clarity 10%. *"Weights are a proposal and may be adjusted by the organizers before the event."* The scores are **my judgement of the current plan**, not a prediction.

| Criterion (weight) | Score now | Why | What moves it up |
|---|---|---|---|
| **Constraint Fit (25%)** | **8** | "Works offline" is the first constraint the brief lists (p.2), and QR codes are a listed channel. The test *"Does it still work when the conditions get tough?"* (p.2) is exactly the airplane-mode demo. **Loss:** we can no longer say "no INTERNET permission" (Capacitor manifest, SYSTEM_STUDY D-17) | Airplane mode + SIM tray out **on camera**; 0 B in data usage; relay through a person in a doorway. The brief punishes *"A project where the 'constraint' is claimed but never demonstrated"* (p.3) |
| **Functionality (20%)** | **6–7** (was 5–6) | *"A broken prototype cannot score well"* (p.5). Up since this morning: the core and services are built, 43/43 tests pass, and A sees B works on two real phones. **Still the biggest risk:** there is no product UI yet (W4), nothing is saved (W5), and relay, alert and SOS are proven only in simulation | Prove C-via-B and the alert on real phones, then a minimal UI (roster + alert + SOS). Cut the map before the roster |
| **Innovation (15%)** | **6** | The mesh is not new (Bitchat, MoshGrid, Muster, 20.07, about 10 Devpost projects). New-ish: the **proactive separation alert + roll call with 3 honest states** (here / got it, no reply / not reached) and templates | Lead with the alert and roll call, never with "mesh" |
| **Impact / Potential (15%)** | **6–7** | Muharram shutdowns are documented every year (ProPakistani 2024; ARY 2025). **Weak:** no published lost-person count for processions; the closest are Eid comparisons. Women own fewer smartphones (40% vs 57%, GSMA 2026), so not every family member is covered | Use the Eid comparisons, labelled as Eid. Name the coverage gap yourself. Organiser mode is the paid path, but it's unvalidated: say so |
| **Technical Merit (15%)** | **7–8** (tests now exist) | Layers, doors, append-only logs, journey tests on SimAir, three isolation locks. Crypto is reasonable for 24 bytes, with disclosed limits (32-bit MAC, hop outside the MAC, IV-reuse odds D-14) | Show `gradlew :core:test` green with J4–J8 and J14. One architecture slide. Answer the crypto questions in §4 calmly |
| **Demo Clarity (10%)** | **7** | Very visual: walk out, phones buzz | **Don't** depend on judges installing a sideloaded APK during the slot (permission prompts and "unknown apps" take minutes). Hand out your own pre-installed phones; keep a real recorded run as backup, labelled as a recording |
| **Lean Machine award** | **less likely than before** | *"Build close to the metal … What counts is the numbers"* (p.6). A Capacitor WebView app is not close to the metal, and GOALS sets an APK target of ≤ 8 MB | Still report the four numbers the brief asks for (footprint, dependencies, network use, lowest device). Honest numbers can't hurt; missing numbers can |
| **Indicative weighted total** | **≈ 7.0 / 10** (was 6.8) | Most of the downside still sits in Functionality | Every hour spent making A–B–C work reliably is worth more than any new screen |

**Brief rules to obey to the letter:**
- **Deployment (p.5):** "Deploy your solution on a web server, cloud platform, or mobile store". The Vercel page in `apps/site` serves the APK + SHA-256. Ask organisers (DEMO_SCRIPT C1).
- **Video (p.5):** "showing it working under its constraint". An outside user joining is *our* addition, not a brief rule.
- **Document (p.5):** "including the user and the constraint you designed around".
- **Respect the Data (p.4):** "Collect only what the core function needs · Never store sensitive data in plaintext · Never hardcode API keys or credentials · Never let one user see another user's data". *"Judges may ask about this. 'It's just a demo' is not an acceptable answer."*
- **AI (p.4):** we use none. Say so: "a lightweight non-AI solution is often the smarter answer" is the brief's own line.
- **Originality (p.5):** credit Bitchat's *parameters* as inspiration. Copy no code: Bitchat Android is GPL-3.0.

---

## 3. Numbers to know, with sources

Say the source when you say the number. **If it isn't on this list, don't say it.**

| Number | What it is | Source (date) | Don't say |
|---|---|---|---|
| **21** | Internet shutdowns in Pakistan in 2024, its record | Access Now via Express Tribune (Feb 2025) | Don't merge with Top10VPN's count of 18 |
| **USD 1.62 bn** | Pakistan's 2024 shutdown cost, #1 in the world | Top10VPN via Dawn / DRF (Jan 2025) | Leave out hour totals: sources conflict |
| **~26 districts, 84 points** | Ashura 2024 suspensions in Punjab; "calls and SMS may also be affected" | ProPakistani (15 Jul 2024) | "26" is our own count of named districts |
| **85% / 95.5%** | KP 2025 floods: households with no warning / needing rescue that never got it (1,207 households) | World Bank (3 Sep 2026) | **Not** 2022 floods |
| **40 children / 100,000+ visitors** | Reunited by Rawalpindi police at one park, Eid ul-Fitr 2022 | Dawn (7 May 2022) | It's Eid, not Muharram |
| **116 children** | Reunited by police at Sea View, Karachi, Eid 2024 | Express Tribune (14 Apr 2024) | Eid, not Muharram |
| **none published** | Lost-person counts for Muharram processions | research run 2026-12-05 | Never invent one |
| **~92%** | Android share in Pakistan | StatCounter (mid-2026) | — |
| **40% vs 57%** | Smartphone ownership, women vs men | GSMA via Profit (Jun 2026) | — |
| **~10 m** | Leith & Farrell's rough guideline for decodable BLE between phones | arXiv 2006.06822 (May 2020) | Not a measured maximum |
| **~10 dB** | Extra path loss from one human body in the path, 2.4 GHz | Januszkiewicz, *Sensors* 2018 (sensor nodes, not phones) | — |
| **81% → 65%** | Phone pairs detected, sparse vs crowded room (80 people) | Hsiao et al., arXiv 2011.04322 (Nov 2020) | — |
| **"10–20 m per hop in a crowd"** | Our planning range | BRIEF §6 + the above | **Never "100 m"**; replace with our measured number on the day |
| **24 bytes** | One sealed packet: 1 header + 2 tag + 15 encrypted body + 1 hop + 1 relayer + 4 MAC. Uses 28 of the 31 bytes in a non-connectable advertisement (3 spare) | `Packet.kt` [code] | — |
| **5 hops** | Relay limit (TTL) | BRIEF D3 | — |
| **10 min** | Group-tag rotation | `TagClock.EPOCH_MS` [code] | — |
| **24 h** | Group auto-expiry | GOALS H7 | — |
| **≈27.6 bits** | Spoken code: 3 words from the 128-word list + 2 digits (00–99) = 209.7 million codes. (If the team switches to 1,024 words: ≈36.6 bits) | computed from `Join.kt` | Not as strong as the QR's 128 bits; an attacker who records a packet can try codes offline. Say so |
| **120,000** | PBKDF2 iterations for the spoken code | `Crypto.kt` [code] | Not 200,000 |
| **0.2 s** | First packet heard after scanning started, phones close together | FIELD_TESTS P0, 2026-12-05 05:48 [measured] | Not a range figure |
| **0.3–0.8 s** | Time to resume broadcasting after Bluetooth is switched back on | FIELD_TESTS P1 [measured, one phone] | — |
| **−42 to −50 dBm** | Signal strength between two phones held close together | FIELD_TESTS P0 [measured] | It is not a distance. The metres test (T3) is not done |
| **10 min 17 s, 608/608** | Locked and unplugged, broadcasts kept going, longest gap 1.03 s | FIELD_TESTS P3 [measured, one phone] | Not "all phones"; listening not included |
| **≈ 1.8 %/h** | Whole-phone battery while locked and broadcasting, from the coulomb counter over 10 min | FIELD_TESTS P3 [rough, one phone] | **Not the final battery number**: scanning wasn't running. Measure 1 h with scanning |
| **4.8 MB** | Size of the **debug** test APK | build output [measured] | Not the release size; measure the release APK for Lean Machine |
| **32-bit** | MAC length (filters casual forgeries; a determined attacker can brute-force) | `Packet.kt` [code] | Don't call it "military-grade" |

---

## 4. Judge questions and answers

### Constraint and honesty

**Q1. Does it really work with no internet?**
Yes, in the default mode. Phones talk over Bluetooth advertising, and GPS needs no network. *Proof so far:* on 5 December a Motorola edge 2021 broadcast our packet every second in airplane mode with Wi-Fi off and Android reporting no active network. *Still to show:* two phones in airplane mode on camera, and 0 B in Android's data-usage screen. *Limit:* the first install needs the internet once, or a phone-to-phone Quick Share.

**Q2. Then why does the app have the INTERNET permission?**
Capacitor's Android template declares it for the WebView, and we plan an *opt-in* internet bridge for when someone does have signal (BRIEF D14). The core never uses it: that's why we show 0 B in airplane mode instead of asking you to trust a manifest. *Don't say:* "it has no internet permission".

**Q3. How far does it reach?**
Per hop, about 10–20 m in a dense crowd, more in the open. Bodies absorb 2.4 GHz, about 10 dB each. Today we measured **[X] m** on **[phone]** *(not measured yet: say "we measure it on the day" until FIELD_TESTS T3 has a number)*. Total reach is hops × hop range, up to 5 hops, when phones are spread out. *Don't say:* 100 m.

**Q4. What if there are only two of you and you walk apart?**
Then there's no relay, so you get the separation alert and the last known position, age and direction. When anyone from the group comes back into range, their phone carries the latest packets with it (store-and-forward).

**Q5. GPS in airplane mode?**
GPS receives satellite signals and needs no SIM. Without network assistance the first fix can take from 30 seconds to several minutes, and it's poor indoors. So the instruction is "open the app outdoors before the crowd", and every position shows its accuracy and age.

### How it works

**Q6. Why Bluetooth advertising and not Wi-Fi Direct or Google Nearby?**
Advertising needs no pairing or connections: one phone talks to everyone in range. Nearby has no multi-hop, needs Google Play services, and is reported unstable at 3+ phones. Wi-Fi Direct needs a system invite dialog. Wi-Fi Aware is missing on many budget phones.

**Q7. How does relaying not loop forever?**
Each phone keeps only the **freshest packet per member** (by sequence number). It re-broadcasts each packet with hop+1 and stops at hop 5. An old or duplicate packet is ignored. Memory is bounded at one record per member, about 1 KB for 40 people.

**Q8. What happens with 40 people?**
Each phone has one advertising slot, cycling about once a second, so a 40-person table takes about 40 s per hop to cycle. Five hops can mean about 200 s of delay, longer than a 3-minute alert. So we scale the alert threshold with group size, and say families (≤ 12) are the design point. *Proof:* SYSTEM_STUDY A.1 timing table.

**Q9. Why is the core Kotlin if the UI is TypeScript?**
Android pauses the WebView when the screen is off. Relay, alerts and SOS must work in a pocket, so they run in a Kotlin foreground service. The UI is only a view.

**Q10. How do you test radio software without radios?**
SimAir: N simulated phones in one JVM (43 tests, all passing, 16 of them whole journeys) with a "who can hear whom" graph, a fake clock and an in-memory store. Each journey (create, join, relay, separation, SOS, two groups in one room) is a test through the same API the app calls. Then we smoke-test the same journeys on real phones. SimAir is **never** shown as live.

### Privacy and safety (judges *will* ask; the brief says so)

**Q11. Isn't this a tracking app? Couldn't a stalker use it?**
Joining requires physical presence: scan the QR or hear the code. There is no remote invite and no way to add a phone silently. Everyone in the group is listed on every phone, a notification shows while sharing, and pause and leave are on the main screen. The group deletes itself after 24 hours. We don't track tags or phones that didn't join.

**Q12. Can people outside the group see where we are?**
They see a 2-byte tag that changes every 10 minutes and 22 bytes they can't decrypt (the hop and relayer bytes are readable, but say nothing about who or where). Keys come from a random 16-byte secret made on the phone and never sent anywhere. Our three locks: tag filter → MAC check → group-scoped storage, and a test proves two groups in one room see nothing of each other (J14).

**Q13. How strong is the crypto?**
AES-CTR for secrecy, HMAC-SHA256 truncated to 4 bytes for authenticity, HKDF to split keys: all from the JDK, no extra library. Honest limits:
- A 32-bit MAC can be brute-forced by a determined attacker.
- The hop count isn't authenticated.
- There's no forward secrecy; removing someone means a new group.
- Because the IV comes from the short MAC, there's a small chance per day (under 1% for a family of 12 at one update per 10 s) that two packets leak information about each other.

The 24-byte advertisement is the reason for all of these. Phones with extended advertising can carry full-length tags (after the hackathon).

**Q14. The spoken code can be overheard.**
Yes, that's the point of an announcement: anyone who hears it can join, and **everyone sees them in the list**. It's about 27.6 bits, so we recommend the QR (128 bits) for families. The code is for a procession loudspeaker.

**Q15. Where is data stored, and for how long?**
On the phone only: sightings and events, scoped to the group. The group key is wrapped by the Android Keystore, never plaintext on disk. Leaving wipes the key and the rows; 24 h expiry wipes everything. *Proof:* a debug build showing the files before and after Leave.

**Q16. Does your SOS replace 1122?**
No, and the app says so on the SOS screen: "Only your group sees this. Call 1122 / 15 if you have signal." The brief disqualifies anything that "could mislead users on health, money or safety" (p.3).

**Q17. Is this legal in Pakistan? PTA talks about registering encrypted communication.**
It uses licence-exempt Bluetooth on ordinary type-approved phones, and it's a family-safety tool, not a messenger or anti-censorship tool. We haven't had a legal review; that's on our list (SYSTEM_STUDY E-5). *Don't say:* "it bypasses shutdowns".

### Competition and originality

**Q18. Bitchat already does this.**
Bitchat is a chat app. Its iOS crew pins also go over the Nostr internet relays, and its Android app had no crew map as of 4 December 2026. MoshGrid, Muster and 20.07 relay positions too. Our gap is the **proactive separation alert + roll call**, Urdu, budget Android without Play services, and measured numbers. We used Bitchat's published *parameters* (TTL, jitter) as inspiration and copied no code.

**Q19. What's new, then?**
The question a separated family asks is "who is missing and which way?", not "send a message". Our phones raise that alarm unasked, and roll call gives three honest states: here / got it but no reply / not reached.

### Impact

**Q20. How many children get lost at Muharram processions?**
No agency publishes that number; we looked (Rescue 1122, police, Edhi, PSCA). For scale: at one Rawalpindi park over Eid 2022, police reunited 40 separated children among 100,000+ visitors (Dawn). We won't invent a Muharram figure.

**Q21. What about people with no smartphone: children, many women?**
That's a real gap: 40% of women own a smartphone versus 57% of men (GSMA 2026). Our answer today: an old Android phone with the app, carried by the child. Later: a guardian phone that carries several members.

**Q22. Would anyone pay?**
Families use it free. The paid idea is an organiser mode for tour operators, schools and procession organisers. **Unvalidated: no paying customer yet.**

### Lean Machine and engineering

**Q23. How big is it, and what does it depend on?**
APK **[X] MB**, memory **[Y] MB**, no Google Play services, no analytics, zero network bytes in T0, lowest phone **[model]**. All measured today. *Honest addition:* the Capacitor WebView costs megabytes compared with a pure-Kotlin build.

**Q24. Battery?**
**[X] % per hour** on **[phone]**, screen off, sharing on, measured. We don't quote other people's numbers.

**Q25. What breaks it on real phones?**
- Some cheap phones can't advertise (listen-only mode).
- Android throttles scan restarts to 5 per 30 s (so we keep one long scan).
- Vendor battery killers on Infinix, Tecno and Xiaomi (we ask users to whitelist the app, and disclose it).
- No GPS indoors.
- Clocks more than 10 minutes off (we accept ±1 tag window).

The full table is SYSTEM_STUDY §B.

### From the field tests

**Q26. What happens if someone switches Bluetooth off?**
They become invisible: the app keeps running but can't broadcast. We found this on our own phone, because airplane mode turned Bluetooth off. Today, when Bluetooth comes back, broadcasting resumes by itself within a second (measured: 0.3–0.8 s), but our test found that listening did not restart, so the phone could be seen but couldn't hear. We found it in our own field test and it's being fixed (R3), along with the warning screen. The fix is a permanent "Bluetooth is off — nobody can see you" banner and notification.

**Q27. Is what you showed real or simulated?**
Point at §1b. A sees B, the encryption, airplane-mode broadcasting and Bluetooth recovery are real, on a Motorola edge 2021 and a Xiaomi Mi Note 10 Lite. Relay, alerts, SOS and roll call pass in simulation, and we're testing them on phones next. We never show simulated positions as live.

**Q28. Can someone track a phone by its Bluetooth address?**
On our test phones the broadcast address changed every time the advertisement restarted (seen in the log), so there's no fixed address to follow. Inside, the content is encrypted and the group tag changes every 10 minutes. *Limit:* we've seen this on two phones, not on every model.

---

## 5. Concepts you must be able to explain

| Term | One-line meaning | Where it shows up |
|---|---|---|
| **BLE advertising** | A phone repeatedly broadcasts up to 31 bytes; anyone scanning hears it, no connection or pairing | The whole transport |
| **Scan / ScanFilter** | Listening for advertisements; the filter (our company ID) lets Android deliver them with the screen off | B-2, B-3 |
| **RSSI / dB** | Received signal strength. Each 10 dB lost is 10× less power, and a body costs about 10 dB | Range answers |
| **Hop / TTL** | One relay step / the maximum number of steps (5) | Relay |
| **Epidemic (gossip) routing** | Everyone re-broadcasts what they have; we bound it to the freshest packet per member | Q7 |
| **Last-writer-wins by seq** | A higher sequence number from the same origin replaces the old one | Freshness |
| **Append-only log / projection** | Never edit history; the screen state is computed from it and can be rebuilt | Architecture |
| **HMAC** | A keyed hash: proves the sender knows the key and that the bytes weren't changed | MAC, tag, IV |
| **HKDF** | Turns one secret into several independent keys (enc, mac, tag, iv) | `GroupKeys` |
| **AES-CTR** | Encryption that XORs data with a keystream; **never reuse an IV** with the same key | Body encryption, D-14 |
| **Synthetic IV (SIV-style)** | The IV is computed from the message's own MAC, so no counter is needed and a lost seq can't cause reuse | `Sealer` |
| **PBKDF2** | Deliberately slow hashing that turns a short code into a key, making guessing expensive | Spoken code |
| **Foreground service** | An Android background task with a visible notification that the system keeps alive | Alerts with the screen off |
| **Doze / OEM killers** | Android and vendor power savers that pause or kill apps | B-3 |
| **TTFF / A-GPS** | Time to first fix / network assistance that speeds it up (missing in airplane mode) | Q5 |
| **Door (D1…)** | The single allowed way one layer calls the next | Architecture |
| **SimAir** | Test-only simulated radio for journey tests | Q10 |

---

## 6. Self-test (answer out loud; the answers are above)

1. Why can't GPS share your position by itself?
2. What are the 6 parts of the 24-byte packet and their sizes?
3. Which two of the three isolation locks exist in code today, and in which functions?
4. Why does the core run in Kotlin when the UI is TypeScript?
5. What do you say when a judge points at the INTERNET permission?
6. What per-hop range do you claim, and where does the number come from?
7. Why might a 40-person group get false alerts, and what's the fix?
8. Give three honest crypto limits in one breath.
9. What is the one statistic you must never invent?
10. What does the brief say about "It's just a demo"? Which page?
11. What exactly must the video show, according to the Jugaad brief?
12. Name four competitors and the one thing you do that they don't.
13. What happens to data when someone taps Leave?
14. How do you prove multi-hop is real and not phone C hearing A directly?
15. What will you show if the radios fail completely on stage?
