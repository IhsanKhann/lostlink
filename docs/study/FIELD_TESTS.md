# LOSTLINK: field tests on real phones

Owner: Ihsan (tester). Started 2026-12-05. **Only real measurements go in this file.** Every number used on a slide, in the video or in the defence must come from a row here. Write "not done" rather than guess.

**Apps to install on every phone (Play Store, free):**
- **nRF Connect for Mobile** (Nordic Semiconductor)
- **GPS Test** (any well-rated one; write down which)

---

## T1. Phone inventory

**Why:** tells us the lowest phone (a Lean Machine number), and which Android permission rules apply (12+ needs "Nearby devices"; 14 limits full-screen alerts).
**Where to look:** Settings → About phone, and Settings → Storage.

| Label | Owner | Brand + model | Android version | RAM | Free storage | Bluetooth version (if shown) |
|---|---|---|---|---|---|---|
| A | | | | | | |
| B | | | | | | |
| C | | | | | | |
| D | | | | | | |

## T2. Can each phone broadcast a 24-byte packet?

**Why:** a phone that can't broadcast can only listen, so its owner is invisible to the group. Expected for a **non-connectable** broadcast: 4-byte manufacturer header + data ≤ 31, so **24 works, 27 works, 28 fails**. If connectable is accidentally on, Android adds 3 bytes of flags and 25 already fails. If 24 fails on any phone, the packet design must change **before more code is written**.

**Advertiser settings in nRF Connect** (Advertiser tab → +):
- Legacy advertising, **not connectable**
- Device name **off**; TX power level **off**
- Add record → Manufacturer data → company ID `0xFFFF` (reserved for testing) → data: 24 bytes, e.g. `000102030405060708090A0B0C0D0E0F1011121314151617`

**Check:** on another phone, Scanner tab → filter or scroll for the device → it shows manufacturer data `0xFFFF`.

27-byte data: `000102030405060708090A0B0C0D0E0F101112131415161718191A`; 28-byte: add `1B`.

| Phone | 24 B: started? | Seen by which phone? | 27 B: started? | 28 B: started? | Error text, if any |
|---|---|---|---|---|---|
| A | | | | | |
| B | | | | | |
| C | | | | | |

## T3. Range per hop

**Why:** replaces the published "10–20 m in crowds" with our own number. It also sets how far apart A, B and C stand in the relay demo.

**How:** A advertises (T2 settings, 24 bytes). B scans in nRF Connect. Walk away in 5 m steps (count normal paces: about 0.75 m each, or use the GPS distance). At each step wait 10 s and note the RSSI. "Lost" = not seen for 10 s.

| Run | Setting | RSSI at 1 m | 5 m | 10 m | 15 m | 20 m | 30 m | Lost at (m) |
|---|---|---|---|---|---|---|---|---|
| 1 | Open ground, both phones in hand | | | | | | | |
| 2 | 2–3 people standing between | | | | | | | |
| 3 | A in a trouser pocket | | | | | | | |
| 4 | Indoors, through one wall | | | | | | | |

Place: ______ Time: ______ Phones A/B: ______

## T4. GPS in airplane mode

**Why:** distance and arrow need a fix. With no SIM and no internet there is no network assistance, so the first fix is slow. This tells us how long to warm phones up before the demo, and whether the venue works.

**How:** airplane mode on, Location on. Open GPS Test, start a stopwatch, and stop it when it says "3D fix". Then note the accuracy after 1 minute.

| Phone | Place (outdoor / indoor) | Time to first fix (s) | Accuracy after 1 min (m) | Satellites used |
|---|---|---|---|---|
| | | | | |

## T5. Offline app sharing

**Why:** this is how someone outside the team gets the app at the demo.

**How:** airplane mode, then turn Bluetooth back on (and Wi-Fi if Quick Share needs it). Send any file of 5–10 MB with Quick Share.

| From → To | Worked? | Time (s) | Needed Wi-Fi on? | Notes |
|---|---|---|---|---|
| | | | | |

---

## Later phases (need the test APK from the code session)

| ID | Test | Pass means |
|---|---|---|
| P1 | A sees B in the LOSTLINK test app | B lists A's origin with an RSSI, verdict Ok |
| P2 | Relay: C out of A's range (from T3), B in the middle | C shows A with hop 1, via B; **turn B off and A disappears from C** |
| P3 | Screen off 10 min, phone in pocket | Packets still sent and received (logcat `LostLink` lines) |
| P4 | Each brand's battery saver | Note which phones stop after how long |
| P5 | Demo rehearsal: airplane mode, SIMs out | Android data usage for LOSTLINK = 0 B; APK size; battery % per hour |
