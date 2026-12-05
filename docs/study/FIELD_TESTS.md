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
| A | Ihsan | Motorola edge (2021) (berlna) | 12 (API 31) | ≈ 6 GB (5.49 GB reported) | 196 GB of 221 GB | not shown by dumpsys |
| B | (Xiaomi) | Xiaomi Mi Note 10 Lite (toco) | 12 (API 31) | not read | not read | not read |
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

## App tests (APK from the code session)

The APK has three icons. **Never run "LL BLE test" and "LL node check" at the same time on one phone:** they fight over the Bluetooth broadcaster. "LOSTLINK" is the empty UI shell for now. The group is forgotten if the app is killed (saving comes later).

| ID | App | Test | How | Pass means | Result |
|---|---|---|---|---|---|
| P0 | LL BLE test | Raw radio, A sees B | Start on 2 phones, 1 m apart | Each lists the other; **Ok** count rises; no ADV_FAIL | **PASS, 2026-12-05 ~05:48, both directions, phones close together.** Motorola (#5): 95 of 95 broadcast starts status 0. Xiaomi (#198): 16 of 16 status 0. Xiaomi heard #5 on 16 of 16 consecutive beacons (seq 44120 to 44135, no gaps), first one 0.2 s after scan start, hop 0, verdict Ok, RSSI −46 to −42 dBm. Motorola showed #198 at RSSI −50 dBm, verdict Ok (read off its screen). The broadcast address changes on every restart (random address), so there is no stable device address on air. Xiaomi needed "Install via USB" plus an on-screen confirm. **Not yet in airplane mode** |
| P1 | LL node check | Create and join (H1) | A: type a name, **Create**, read the spoken code. B: type the code, **Join**. Wait 1–5 s for the key | Both rosters show 2 members, status **OK** || **Partial, one phone, 2026-12-05 05:55–06:01 (Motorola).** Create works: spoken code "lota char das 08", key derived, foreground service running (`isForeground=true`). **Bluetooth off finding:** airplane mode had turned Bluetooth off, so every broadcast failed ("ADV_FAIL no advertiser", once a second) while the service kept running. **Broadcast recovery passes, listening recovery FAILS:** with Bluetooth switched back on the app resumed *broadcasting* by itself, no restart: 0.34 s (05:59:16.4 to 16.8) and again 0.8 s (06:00:25.2 to 26.0). **Airplane mode passes:** airplane on, Wi-Fi off, Android "Active default network: none", broadcasts status 0 every second. Join from a second phone: not done. **Correction 06:20:** Android's scanner list (evidence/2026-12-05_P3_bt_scanners_after.txt) shows no LOSTLINK scanner registered, only Google Play services. The service starts the scan once (`LostLinkService.kt:60`) and only if Bluetooth is already on, so after it started with Bluetooth off it **never listened** (see R3) **PASS (join by spoken code, 2 phones), 2026-12-05 07:38–07:43, build 7e5eade:** Motorola created ("gaon cheeni hathi 03"), Mi Note 10 Lite joined. First attempt refused with BAD_CODE: typed "goan" (typo), word list has "gaon" (R7). Before joining, the Xiaomi heard 287 frames and opened 0 (outsider can't read the group: LOCK 1/2 on real phones). After joining: opened 453 of 934 frames, Motorola heard 0.0 s ago, hop 0, RSSI −46 to −48 dBm. Xiaomi broadcasts 101/101 ok. Both rosters show the other as **OK** after ~4 min (read by tester); Motorola lists "ali". Xiaomi: airplane off but no active network, app bytes rx 0 / tx 0. Screenshots kept outside the repo |
| P2 | LL node check | Relay A to B to C | B in the middle. Move C away until it stops hearing A directly (T3 range tells you how far) | C shows A with **2 hops via B**; turn B off and A goes STALE on C | |
| P3 | LL node check | Separation alert, screen off | A and B in the group. Lock B. Walk A away more than the range, wait over 3 min (template "event") | B gets an **"Out of range"** notification while locked || **Broadcast part PASS, 2026-12-05, Motorola, one phone:** unplugged and locked from 06:05:06 to 06:15:23 (10 min 17 s), Android light idle from about 06:07. **608 of 608 broadcasts succeeded, longest gap 1.03 s, no gap over 2.5 s.** Battery coulomb counter 2,665 → 2,652 mAh in that window = about 76 mAh/h ≈ **1.8 %/h for the whole phone** (rough: 10 min, one phone, coulomb-counter resolution, and **without scanning running**, so the real figure will be higher). Evidence: `evidence/2026-12-05_P3_screenoff_motorola.log`. **Listening while locked: NOT tested** (R3). Alert after walking out: needs 2 phones |
| P4 | LL node check | SOS + roll call | A taps SOS, then Cancel. A taps Roll call | B gets an SOS notification, then the cancel; roll call shows each member's state | |
| P5 | LL node check | Position, outdoors | Outdoors, airplane mode, wait for a fix | Distance and compass shown; indoors it says **nofix**, never a made-up position | |
| P6 | both | Battery savers | Leave each phone locked 15 min | Note which brands stop broadcasting and after how long | |
| P7 | final | Demo rehearsal | Airplane mode, SIMs out | Android data usage for the app = 0 B; APK size; battery % per hour | |

---

## Requests to the code session (from field tests)

Open items found on real phones. The code session should read this section and mark each one done with its commit.

| # | Found | Request | Status |
|---|---|---|---|
| R1 | 2026-12-05 05:55, Motorola: airplane mode switched Bluetooth off. The node service kept running and failed every broadcast ("ADV_FAIL no advertiser", once a second) while looking alive | (a) A persistent banner and notification text: "Bluetooth is off — nobody can see you". (b) React to Bluetooth state changes right away instead of failing every tick. (c) Log one line per state change, not one per second. Recovery itself already works (0.3–0.8 s) | **Fixed in 271cd6f; verified 2026-12-05 07:26–07:28, Motorola, build 7e5eade:** during three Bluetooth toggles Ihsan saw the red banner on LL node check and the notification "Bluetooth is off — nobody can see you" (seen by the tester, not screenshotted). The log has one line per state change, not one per second |
| R2 | 2026-12-05: proof has to be visible live, not only in logs | **"Live proof" panel**, first on the LL node check screen, then in the W4 UI. Show: airplane mode + active network (ConnectivityManager); **bytes used by this app since start** (`TrafficStats.getUidRxBytes/getUidTxBytes(myUid)`); Bluetooth state + broadcasts sent / failed; per member "heard N s ago", seq, hop, via, RSSI; an event timeline (SOS → receipts with times); **Export trip log** (JSON of the sightings + events logs) for the site's trip-log viewer. Every value must come from Android or the logs, never typed or simulated | **Built in 271cd6f, network line fixed in e6969d4; verified 2026-12-05 07:19–07:43 on both phones:** every value read from the panel (airplane, network, rx/tx bytes, Bluetooth, scan, frames heard/opened, broadcasts) matched dumpsys connectivity / netstats / bluetooth_manager |
| R3 | 2026-12-05 06:20, Motorola: LOSTLINK broadcasts but **does not listen** after Bluetooth was off at service start or toggled. `LostLinkService` calls `air.startScan()` once at start (line 60, only if Bluetooth is on). When Bluetooth turns off, Android drops the scanner but `BleAir.scanning` is never reset, and nothing calls `startScan()` again. Advertising recovers only because `advertise()` runs every tick | Suggested (code session decides): (a) a `BroadcastReceiver` for `BluetoothAdapter.ACTION_STATE_CHANGED`: on OFF set `scanning = false` and `advertising = false`; on ON call `startScan()`; (b) a safety net in the tick: `if (air.isEnabled && !air.scanning) air.startScan()` (respecting the 5-starts-per-30-s limit). **Test:** start the service with Bluetooth off, turn it on, then check `dumpsys bluetooth_manager` lists pk.lostlink.app under GATT Scanner Map, and that a second phone's beacons appear. **Top priority with R1: a deaf phone never raises the separation alert** | **Fixed in 271cd6f; verified 2026-12-05 07:13 on the Motorola (one phone):** service started with Bluetooth off, logged "Bluetooth OFF at service start: waiting for it". Bluetooth switched on at 07:13:10.57, then "Bluetooth ON: listening again" and "scan started … start #1" 8 ms later. Android's GATT Scanner Map lists **pk.lostlink.app (Registered), LOW_LATENCY, ManufacturerId=65535 filter**. **Second toggle FAILS (R6):** see R6. Still to check: locked screen, a second phone heard after the toggle |
| R4 | 2026-12-05 06:51, reported by the UI session: the manifest has no CAMERA permission, so in-app QR scanning fails on phones | Add `android.permission.CAMERA` (runtime request at scan time, explained to the user). Until then, join by spoken code or invite link | **Fixed in 7e5eade (CAMERA declared, camera.any not required); not yet verified:** needs the real UI's QR scanner to open the camera |
| R5 | 2026-12-05 07:13, Motorola, build 271cd6f: the LIVE PROOF panel showed **"network none" while the phone was on validated Wi-Fi** (`dumpsys connectivity`: WIFI CONNECTED, IS_VALIDATED; airplane off). Cause: no `ACCESS_NETWORK_STATE` in the manifest, so `cm.activeNetwork` throws and `LiveProof.activeNetwork()` maps the exception to "none" | Add ACCESS_NETWORK_STATE. **Never map an error to a reassuring value**: show "unknown" or "error" (also for byte counters). Re-test: Wi-Fi on → panel says wifi; airplane on + Wi-Fi off → panel says none, and `dumpsys connectivity` agrees | **Fixed in e6969d4; verified 2026-12-05 07:19–07:22, Motorola.** The panel read matched Android every time: Wi-Fi off → "none" (dumpsys: no active network); Wi-Fi on → "wifi"; airplane ON + Wi-Fi off → airplane on, "none" (dumpsys: Active default network: none). **rx/tx 0 B**, and Android's netstats has **no record at all for the app's UID 10335**, i.e. zero network bytes since install. Same run: airplane mode switched Bluetooth off (07:20:46); Bluetooth back on at 07:20:57, then listening restarted (Scanner Map: pk.lostlink.app Registered, LOW_LATENCY, ongoing scan) and 183/183 broadcasts ok. That was the first toggle of this process, consistent with R6 |
| R6 | 2026-12-05 07:15, Motorola, build 271cd6f: **R3 works on the first Bluetooth toggle only.** On the second (off 07:15:06, on 07:15:17.9) the app logged `SCAN_FAIL code=1 (already started: still listening)` and `ADV_FAIL code=3 (ALREADY_STARTED)`. Android's GATT Scanner Map then listed pk.lostlink.app **not registered** (scans started/stopped 1/1, no ongoing scan), while the proof panel showed **"listening yes"**. The phone was deaf again and the panel said the opposite. Also seen: broadcasts started 170 < ok 176 | Treat ALREADY_STARTED as a failure: stop then start again, or clear the callback on Bluetooth off. Base "listening yes" on a confirmed registration or recent packets, not only on a flag. **Re-test:** toggle Bluetooth 3 times; after each, the Scanner Map lists pk.lostlink.app as Registered with an ongoing scan | **Fixed in 83e4371 (build 7e5eade); verified 2026-12-05 07:26–07:28, Motorola, airplane mode on, no active network.** Three Bluetooth toggles (off/on at 07:26:29/37.9, 07:27:15/18.9, 07:27:34/41.7). After each: "Bluetooth ON: starting the scan again", then "scan started … start #2/#3/#4" within 25 ms. **0 FAIL lines** (no ALREADY_STARTED). After the third toggle, Android's GATT Scanner Map lists **pk.lostlink.app (Registered), ongoing scan since 07:27:41**. Broadcasts resumed 0.08 s after Bluetooth on; 79/79 ok, 0 failed. A second phone being heard after toggles: not yet tested |
| R7 | 2026-12-05 07:39, join by spoken code: a one-letter typo ("goan" for "gaon") gave only `Refused(code=BAD_CODE)` | Suggest the closest list word ("Did you mean gaon?") and show which word is wrong; accept common spelling variants. Also: the per-member panel row shows the seq of the latest packet of any type (INFO always seq 1), which looks like the beacon number is stuck. Show the beacon seq | **Fixed in f512f8d; not yet verified on a phone** (needs build f512f8d or later; re-test by typing "goan cheeni hathi 03") |
| R8 | 2026-12-05 07:44–07:49, first walk-out run, build 7e5eade, Mi Note 10 Lite left behind. **Run invalid as a range test:** turning on airplane mode switched the Xiaomi's Bluetooth off at 07:44:41 and it was never turned back on (log has no "Bluetooth ON"; dumpsys state OFF at 07:49). The Xiaomi was deaf the whole time. What it did show: the "Bluetooth is off — nobody can see you" notification (07:44:41), and an **"Out of range" alert at 07:47:37, 2 min 56 s later**, consistent with the Event pack's 3-minute rule. **Two product faults:** (1) the alert blamed the other person ("Member #0 not heard for a while") when the real cause was this phone's own Bluetooth being off; (2) the alert shows "Member #0", not the name, and says "last known position kept" when no position was ever received | While own Bluetooth is off (or the scan is not running), don't raise Out-of-range for others; show "You are not listening — turn Bluetooth on" instead. Name the member in alerts. Say "no position received" when there is none. **Re-run** with Bluetooth confirmed ON on both phones after airplane mode | **Fixed in e375e24 (journey test "R8 deaf is not separation"); not yet verified on a phone.** Second walk-out run on 7e5eade, Xiaomi: Bluetooth back on 07:52:38, Out-of-range alert 07:58:39. Consistent with leaving around 07:55:40 plus 3 min, **but the Xiaomi's screen was on 07:30–08:07 (not locked)**, and leave/return times aren't recorded yet. Re-test on e375e24: Bluetooth off for more than 3 min gives no alert; walk out with the phone locked; the alert names the person |
| R9 | 2026-12-05 ~10:15, signed 0.1.1, Mi Note 10 Lite as leader (Night theme, airplane, 0 B), reported by Ihsan with a screenshot. (1) **Invite people** doesn't fit one screen: the sticky "Done → Map" bar covers "Read aloud"/"Invite", tab labels wrap, the "0 joined" box is oversized. (2) The **group name isn't shown** to the person joining. (3) The **code "LAAL · AATH · SARAK · 79" is ambiguous**: caps and dots leave people unsure whether to type spaces, dots or capitals. (4) Request: the names list on the map should be a **draggable bottom sheet** (swipe down to hide, up to show) | Sent to the UI session: bottom padding for the sticky bar, short tab labels, one-line counter; group name on Invite, join-confirm and the joiner's header; lowercase word chips + "spaces and capitals don't matter", any separator accepted; bottom sheet with snap points and a tap/button fallback. Verify in 0.1.2 on both phones | open |
| R10 | 2026-12-05 ~10:00–10:25, signed 0.1.1 (website download + Quick Share), 2–3 phones, **reported by Ihsan, no logs.** ✅ Joined at both ends. ✅ SOS worked. ✅ The 2- and 3-person groups all saw each other; Ihsan says the 3-phone range was good. ❌ **The separation alert did not fire.** ❓ The "middle man" (relay) didn't visibly extend range: the app doesn't show hops/via, so we can't tell. **The release build logs nothing useful** (0 LostLink info lines), so there's no evidence | For 0.1.2, asked the code session for an in-app **Field log** (status changes, alerts raised/suppressed with the reason, relay forwards) with export; for the People/Map rows to show "via name · 2 hops"; and to check the suspects: the deaf rule while locked, notification permission in the new first-run flow, background transitions, relay refreshing a member. **Re-test** the alert with the Field log, one phone locked, more than 4 min apart | open |
