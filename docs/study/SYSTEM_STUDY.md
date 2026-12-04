# LOSTLINK: system study

First written 2026-12-05. **Updated 2026-12-05 against the decided architecture (`docs/ARCHITECTURE.md`, Capacitor 9.1 + TypeScript UI over a Kotlin core) and the first real code in `apps/mobile/android/core`.** Read it with `DEFENCE.md` (judge questions and answers) in this folder.

**Inputs read:**
- `docs/` in this repo: BRIEF, ARCHITECTURE, GOALS, ROADMAP, JOURNEYS, DEMO_SCRIPT, `reference/RESEARCH_REPORT.md`, `reference/prototype_v2.html`
- the earlier research notes (`../research_notes/LOSTLINK offline group network/`) and the three briefs (`../themes/`)
- `D:\pos-platform\CLAUDE.md`, `docs/ARCHITECTURE.md` §3 and §12, `docs/JOURNEYS.md`
- code: `apps/mobile/android/core/src/main/kotlin/pk/lostlink/core/domain/{Packet,Crypto,Geo}.kt`, `Wave0Test.kt`, `apps/mobile/android/app/src/main/AndroidManifest.xml`

**State of the build (when this was written):**
- **Real, in `:core`:** the 24-byte packet layout (`Packet`, `Payloads`), sealing and opening (`Sealer`), the rotating group tag (`TagClock`), key derivation (`GroupKeys`, `Crypto.hkdf`), the spoken-code KDF (`Crypto.secretFromCode`), and geometry (`Geo`, `Fix`).
- **Tests:** only a build smoke test (`Wave0Test`) exists so far.
- **Everything else below is the plan from `docs/ARCHITECTURE.md`**, marked *(planned)*: services, ports, relay, separation, the store, the radios and the UI.

**Evidence tags used throughout:**

| Tag | Meaning |
|---|---|
| **[V]** | Verified: backed by a cited source in the research notes or a quoted brief line |
| **[I]** | Inference or engineering judgement |
| **[U]** | Unverified: plausible, but nobody has checked it |
| **[M]** | Must be measured on our phones; no number exists yet |
| **[C]** | Computed here (arithmetic, reproducible) |
| **[code]** | Read directly in the repo's source |

---

## 0. Architecture: the POS rules mapped onto LOSTLINK

The POS platform rules (`D:\pos-platform`) are: one-way layers, a pure domain with no I/O, append-only logs with rebuildable projections, one door per layer, and isolation proven by tests. They carry over almost one-to-one. The **tenant** becomes the **group**, and the **sale** becomes the **accepted beacon**.

```
 L1 UI         TypeScript in the Capacitor WebView (apps/mobile/src), ported from prototype v2
   D1  api.ts       api.group.* · api.share.* · api.action.* · api.rollcall.* · api.sos.* · api.roster.watch
   D1' plugin       one Capacitor plugin class "LostLink" (Kotlin), no logic in it: calls in, events out
 L3 SERVICES   Kotlin :core/services (planned): CreateGroup, JoinGroup, OnBeaconHeard, RelayTick,
               DetectSeparation, RaiseSos, AckEvent, StartRollcall, ExpireGroup ...  ← journey tests enter here
   D2  pure calls
 L4 DOMAIN     Kotlin :core/domain, plain JVM, no android.*:
               Packet + Payloads [code] · Sealer + TagClock [code] · GroupKeys + Crypto [code] · Geo [code]
               Freshness · RelayPolicy · SeparationRule · Templates · SpokenCode (planned)
   D3  ports    Air · Positioner · Heading · Clock · KeyVault · Store · Alerter · Uplink
 L6 ADAPTERS   :app (android): BleAir · GnssPositioner · RotationHeading · AndroidKeyVault · SqliteStore ·
               NotificationAlerter, all inside a foreground service    TEST ONLY: SimAir · FakeClock · MemStore
 STORAGE       sightings (append-only) · events (append-only) · roster (projection, rebuildable) · group
```

**Why the core is Kotlin even though the UI is TypeScript:** the WebView is paused when the screen is off (B-10). Relay, separation alerts and SOS must keep running in a pocket, so they live in the foreground service. The UI only draws the roster projection. **Be able to say this sentence from memory; judges will ask.**

**Gates.** Each gate is a test or a build rule, never a reviewer:

| POS rule | LOSTLINK gate | Status |
|---|---|---|
| The domain imports nothing | `:core` is a plain `org.jetbrains.kotlin.jvm` Gradle module, so it **cannot** compile against `android.*` or Capacitor | **real** [code: `core/build.gradle`] |
| No clock or randomness inside the domain | A test fails if `System.currentTimeMillis`, `SecureRandom()` or `SystemClock` appear outside `Clock`/`Rng` ports | planned. **Note:** `GroupKeys.random()` creates a `SecureRandom()` default argument inside the domain [code], so it should take an injected `Rng` |
| One door per layer | The UI imports only `api.ts` + contracts; the plugin class contains no logic | planned |
| Append-only logs + rebuildable projections | `ReplayTest`: fold(sightings + events) == live roster after a random session (POS `golden-days.test.ts` analogue) | planned |
| Tenant isolation, three locks | **Group isolation:** LOCK 1 radio (`TagClock.accepts`, real), LOCK 2 crypto (`Sealer.open` MAC check, real), LOCK 3 store (rows scoped by group, planned). Journey **J14**: two groups in one SimAir see nothing of each other | locks 1 and 2 **real**; J14 planned |
| No network on the critical path | T0 must work in airplane mode (journeys + demo). **The manifest currently declares INTERNET** (Capacitor template default) [code], so "the app cannot touch the internet" is **not** a claim we can make. See D-17 | decided (D14 in BRIEF) |

---

## A. How the system works: one beacon, end to end

**Scenario:** Ali (phone A) and Sara (phone B) are near each other. Ammi (phone C) is out of A's range but in B's. We trace **A's position reaching C's screen through B**.

### A.1 Trace

**[code]** = exists now; *(planned)* = named in `docs/ARCHITECTURE.md` but not written yet. "B-n" points to the matching debug-table row in section B.

| # | Step | What happens | Where | Layer | Breaks here → |
|---|---|---|---|---|---|
| 1 | **GPS fix** | `GnssPositioner` reads framework `LocationManager.GPS_PROVIDER`, not Fused, so there is no Play-services dependency. The fix becomes a `Fix(latE7, lonE7, accuracyM)`: integers, never floats on the wire | `GnssPositioner` *(planned)* → `Fix` **[code: Geo.kt]** | L6 → L4 | B-4, B-9 |
| 2 | **Own state** | A service bumps A's `seq` (0..65535, per origin) and records the fix | services *(planned)* | L3 | B-8, D-5 |
| 3 | **Encode** | The 12-byte BEACON payload: lat (4), lon (4), log-scaled accuracy (1), fix age **in minutes** (2), battery 0–15 + flags PAUSED/SOS (1). Body = origin (1) + seq (2) + payload (12) = 15 B | `Payloads.beacon()` **[code: Packet.kt]** | L4 | D-2 |
| 4 | **Seal** | `GroupKeys` derives kEnc, kMac, kTag and kIv from the 16-byte group secret with HKDF-SHA256. `Sealer.seal`: `tag = HMAC(kTag, epoch10min)[0..2]`; `mac = HMAC(kMac, header‖tag‖body)[0..4]`; **synthetic IV** = `HMAC(kIv, mac‖header‖tag)[0..16]`; body → AES-CTR. Output: `header(1) tag(2) ct(15) hop(1) relayer(1) mac(4)` = **24 bytes**. Fits a legacy advertisement: 4 B manufacturer header + 24 = 28 of 31 B, **3 bytes spare**, because Android adds the 3-byte flags field only to connectable broadcasts and ours is non-connectable [code-session finding; confirm on phones, FIELD_TESTS T2] | `Sealer.seal()`, `TagClock.tag()`, `GroupKeys`, `Crypto` **[code]** | L4 | D-14 (IV reuse odds), B-8 |
| 5 | **Schedule** | `RelayTick` chooses what goes in the single advertising slot next: SOS/urgent events first, then the phone's own beacon, then relayable members round-robin (TTL 5) | `RelayTick`, `RelayPolicy` *(planned)* | L3/L4 | B-6, D-6, D-7 |
| 6 | **Advertise** | `BleAir` puts the 24 bytes in manufacturer data: non-connectable, no device name, legacy 31 B PDU. API 26+: swap data with `AdvertisingSet.setAdvertisingData()`, no stop/start | `BleAir` *(planned)* | L6 | **B-1** |
| 7 | **Scanned by B** | One long-lived scan with a `ScanFilter` on our company ID, inside the foreground service. Never started and stopped in a loop | `BleAir` → `OnBeaconHeard` *(planned)* | L6 → L3 | **B-2**, B-3, B-10 |
| 8 | **Open + verify** | `Sealer.open`: wrong length or version → `Malformed`; tag not in epoch {−1, 0, +1} → `NotOurGroup` (**LOCK 1**); derive the IV from the clear MAC, decrypt, recompute the MAC, constant-time compare → `BadMac` (**LOCK 2**); else `Ok(Packet)` | `Sealer.open()`, `TagClock.accepts()`, `Crypto.constantTimeEquals()` **[code]** | L4 | B-8 |
| 9 | **Store in sightings** | If (origin, seq) is newer than the roster's, or the same seq with a lower hop: append a row to `sightings` (origin, seq, lat, lon, hop, via, rx_at). Duplicates are counted, not stored | `OnBeaconHeard` → `Store` → `SqliteStore` *(planned)* | L3 → L6 | B-6, D-13 |
| 10 | **Roster projection** | `roster` = freshest row per member, rebuildable from `sightings`. Headcount and separation come from it | `Freshness`, `SeparationRule` *(planned)* | L4 | D-2, D-6 |
| 11 | **Relay** | B advertises A's packet **unchanged** except hop+1 (hop sits outside the MAC, so B does not need to re-seal). That makes relaying cheap and means B never needs to decrypt to forward | `Packet.withHop()` **[code]**; `RelayTick` *(planned)* | L4 → L6 | B-6, D-8 |
| 12 | **C receives** | Steps 7–10 on C: A appears with hop = 1 via B. The UI counts the link to B, so it shows "2 hops" (JOURNEYS J5) | same | L6 → L4 | B-2, B-3 |
| 13 | **UI** | The plugin emits a `roster` event; `api.roster.watch` updates the screen. Distance/bearing from `Geo.distanceM` / `Geo.bearingDeg` (haversine) **[code]**; arrow = bearing − heading. Text: *"Ali — 240 m NE — fix 3 min ago — via Sara (2 hops)"* | plugin → `api.ts` → screens *(planned)*; `Geo` **[code]** | L1 | B-5, B-10 |
| 14 | **Separation alert** | If A is silent past the template's minutes and is not paused → `ALERT_OUT_OF_RANGE(A)` with last-known position and via. Raised **by Kotlin** as a notification, so it fires with the screen off | `DetectSeparation`, `NotificationAlerter` *(planned)* | L3 → L6 | D-2, D-6, D-9 |

Timing [C, design-level]: one advertisement slot per second per phone. If a phone holds N members, each member's entry goes out about every N seconds. Worst-case staleness after h hops is roughly **N × h seconds**:

| Members N | 1 hop | 3 hops | 5 hops |
|---|---|---|---|
| 5 | 5 s | 15 s | 25 s |
| 12 | 12 s | 36 s | 60 s |
| 40 | 40 s | 120 s | **200 s** |

At 40 members and 5 hops, 200 s exceeds the report's default 3-minute alert. **Normal relay delay alone would trigger false alarms** (D-6). This model ignores scan misses, so real numbers are worse [M].

### A.2 Design defects found while tracing

The first list (D-1 to D-13) was written before any code existed. **Status checked against the code on 2026-12-05:**

| ID | Short name | Status now |
|---|---|---|
| D-1 | IV circularity | **Fixed in code.** `Sealer` uses a synthetic IV derived from the clear MAC, so receivers decrypt without knowing the member. New trade-off: D-14 |
| D-2 | One age field for liveness and fix age | **Still open.** `Payloads.beacon` carries only `fixAgeMin` (minutes) [code]. Separation must use *when the newest seq was heard*, not fix age |
| D-3 | 1-byte member index collisions | **Open, not yet decided.** `origin` is 1 byte [code]; how it is assigned for spoken-code joins isn't written |
| D-4 | groupTag depends on the wall clock | **Half fixed.** `TagClock.accepts` checks epochs −1, 0, +1 [code]. GNSS time correction is not written |
| D-5 | seq wrap, nonce reuse after reinstall | **Changed.** Wrap handling is still to write (Freshness). The synthetic IV removes the "same seq reused" CTR problem, because the IV now depends on the whole plaintext |
| D-6 | Alert threshold vs relay delay | Open (SeparationRule not written) |
| D-7 | Zombie beacons | Open (RelayPolicy not written) |
| D-8 | hop outside the MAC | **By design** [code comment]. Disclose it |
| D-9 | Android 14 full-screen intent | Open |
| D-10 | "Symmetric visibility" wording | Open. BRIEF D8 still says "symmetric visibility" |
| D-11 | Key rotation for spoken code | Open (not in the plan; keep it out) |
| D-12 | Framework choice | **Decided: Capacitor 9.1 + TS UI, Kotlin core** (BRIEF D6). B-10 now always applies |
| D-13 | Log volume | Open (Store not written) |

**New findings from reading the code (2026-12-05):**

| ID | Finding | Why it matters | Suggested fix (not applied; for the code owner to decide) |
|---|---|---|---|
| **D-14** | **IV reuse odds.** The synthetic IV is derived from a **4-byte** MAC plus header and tag, so there are only 2³² possible IVs per packet type per 10-min window. If two *different* plaintexts get the same MAC, they share a CTR keystream and XOR-ing the two ciphertexts leaks the XOR of the plaintexts [code] [C] | [C] Chance of at least one reuse in 24 h: 5 members @10 s → 0.2%; **12 @10 s → 0.9%; 12 @5 s → 3.4%**; 40 @10 s → 9.2%; **40 @5 s → 32%** | The receiver must rebuild the IV from bytes it can see in clear, and the only clear unique value is the 4-byte MAC. So the odds can only drop by **sending more clear bytes**: a longer MAC (e.g. 8 B) on the extended-advertising path, which also strengthens authentication. For the hackathon (families of ≤ 12, legacy 24-byte packets): **keep the format and disclose it** as "a small chance per day that two packets in one group leak information about each other". **Don't change the wire format mid-hackathon** |
| **D-15** | **NAME packet holds 12 bytes of UTF-8.** Urdu letters take 2 bytes each, so an Urdu name is cut to **6 letters** [code] [C] | "عبدالرحمان" gets truncated | Show names from the joiner's typed text locally; send a short name; or spread a name over two NAME packets |
| **D-16** | **Event points get a made-up accuracy.** `readEvent` builds `Fix(lat, lon, 10)`, i.e. "±10 m", for every SOS/MEET point [code] | Violates golden rule 3, "never fake". An SOS point from a ±80 m fix would display as ±10 m | Carry the accuracy byte in the event payload (there is room if `target` or `param` shrinks), or show "accuracy unknown" |
| **D-17** | **INTERNET permission is in the manifest** (Capacitor template) [code] | The report's pitch line "it cannot touch the internet, because it has no internet permission" is **false** for this build | Use the wording from BRIEF D14: "works with zero internet; uses it only if you switch it on", and **prove** zero use: airplane mode on camera + 0 B in Android's data-usage screen. Optional later: a T0-only build flavour with `tools:node="remove"` on INTERNET [U: whether the Capacitor WebView still loads local assets without it] |
| **D-18** | **`GroupKeys.random()` creates `SecureRandom()` inside the domain** [code] | Breaks the "no randomness inside the domain" rule (POS kernel style), and makes tests non-deterministic | Inject an `Rng` port; keep `SecureRandom` in the adapter |
| **D-19** | **PBKDF2 at 120,000 iterations** [code]; the prototype notes said 200,000 | Not a bug, but quote the number that's in the code. Time it on the cheapest phone [M] | — |

The original rows follow for reference.

| ID | Defect | Why it matters | Proposed fix |
|---|---|---|---|
| **D-1** | **IV circularity.** The report sets `IV = HMAC(K_tag, memberIdx‖seq)`, but memberIdx and seq are *inside* the encrypted body. A receiver can't compute the IV until it has decrypted the body. | Decrypt fails, or the receiver must try every member (40 trial decryptions per frame on a cheap CPU) | Put a 2-byte **nonce/seq in clear** (it is not secret) and derive `IV = HMAC(K_tag, epoch‖clearNonce)`. Keep memberIdx encrypted. Same byte budget |
| **D-2** | **One "fix age" field does two jobs.** Separation needs *"when did this phone last emit"* (liveness). The UI needs *"how old is the GPS position"*. Indoors, a phone with no fix is alive but has an old fix. | Without the split: false "lost" alerts indoors, or no alert for a dead phone whose last beacon keeps being relayed | Two fields: `beaconAge` (time since the origin sealed it; relays add holding time measured with `elapsedRealtime`) and `fixAge` (time since the GPS fix, log-scaled, 1 B). Liveness = `rxTime − beaconAge` of the newest seq |
| **D-3** | **memberIdx collisions.** The prototype says "assigned by the joiner (hash of name+random)". Spoken-code joins have no host present to assign an index. | [C] With 1-byte random indices, P(any collision) = **10.5% at 8 members, 23.0% at 12, 96.0% at 40**. A collision merges two people into one roster row | QR join: the host assigns the index (the report's design). Word-code join: the joiner picks a random index, and the roster detects a clash (same idx, different name hash in roster frames), so one side re-picks. Or widen to 2 B (P ≈ 0.1% at 12) [C] |
| **D-4** | **groupTag uses the wall clock.** `epoch = floor(t/10 min)`. Phones with no SIM and no network time can drift, or have a wrong manual time. | A phone more than about 10 min off decodes **nothing** and looks broken (B-8) | Accept epochs {−1, 0, +1}. When a frame verifies at a non-zero offset, record it and use the median offset. Correct with GNSS UTC from `Location.getTime()` once a fix exists |
| **D-5** | **seq handling.** A 2-byte seq wraps after 65,536 increments: [C] **18.2 h at 1 increment/s** (shorter than the 24 h group life) or 7.6 days at 1 per 10 s. And if the app is reinstalled with the same memberIdx and seq restarts, **AES-CTR nonces repeat** and plaintexts leak by XOR. | Wrap: the newest beacon looks older than a stale one. Nonce reuse: confidentiality loss | Use serial-number comparison (RFC 1982 style) and cap seq increments at 1 per 5 s. Add a random **session byte** chosen at join into the nonce |
| **D-6** | **Alert threshold vs relay delay** (table above) | False alerts at tour-group scale; families (≤12) are fine | Threshold = max(preset, k × N × expectedHops). Show "slow mesh" instead of "lost" when the threshold is set by relay delay |
| **D-7** | **Zombie beacons.** Last-known entries are re-advertised indefinitely. | A member who left, or whose phone died, keeps circulating; the roster never settles | Stop relaying entries with `beaconAge > maxRelayAge` (e.g. 30 min). Still *display* them locally as "last known" |
| **D-8** | **hop sits outside the MAC.** | A buggy relay or an attacker can lower hop, so a relayed beacon shows as "direct". Only cosmetic, but it undermines the "via B, 2 hops" proof | Accept it for the hackathon and say so. Also show `lastHeardDirect`, which is measured locally and can't be spoofed by hop. On extended advertising, MAC the hop and re-MAC per relay |
| **D-9** | **SOS full-screen alert.** Android 14 restricts `USE_FULL_SCREEN_INTENT` to calling and alarm apps by default. [U: background knowledge, not fetched] | The SOS "full screen" may silently become a heads-up notification | Check `NotificationManager.canUseFullScreenIntent()` on 14+, then fall back to a heads-up notification + vibration + sound. Test on a 14 phone |
| **D-10** | **"Visibility is symmetric" is not true as designed.** A paused member still *receives* others' positions. A listener-only phone (can't advertise) sees everyone, but nobody sees it. | Judges probing privacy will find this asymmetry. The claim must be true [V: brief p.2 "Honest design"] | Either: Pause also stops *showing* others, and listener-only phones show a banner "others can't see you". Or reword the claim to: "everyone who can see you is listed on your screen" |
| **D-11** | **"Close joining → rotate to QR-only key"** (prototype) has no secure way to distribute the new key. | Anyone who joined by spoken code would receive the rotated key too, unless the rotation is redistributed in person | Cut it for the hackathon. Present the spoken code as the *weaker, announced* mode on the limits slide (≈27.6 bits with the 128-word list in code [C]; see section B) |
| **D-12** | **Framework choice conflicts** (see O-1). The report says Kotlin + Views. The prototype notes say "React renders; Kotlin foreground service owns the roster … through the plugin". | If React/Capacitor: the WebView is paused in the background (B-10), the APK is larger, and Capacitor's Android template ships an INTERNET permission [U]. Removing it may break the local asset loader [U] | Decide at hour 0. Either way **all mesh, alert and log logic lives in Kotlin inside the foreground service**. The UI only renders snapshots |
| **D-13** | **Log volume.** If every *received* frame is logged: about 5 frames/s × 86,400 s ≈ 430k rows/day [C, assumes ~5 audible neighbours]. | Slow writes and a large encrypted file on a 2 GB phone | Log only roster-changing events (new seq, or lower hop). Batch fsync every 5 s and accept losing up to 5 s of sightings on a hard kill. Say so: the brief's "at least not lose data" [V p.3] applies to user actions (SOS, meet, join), which **are** fsynced immediately |

---

## B. Where it can break: debug table

**Conventions:**
- Our own log tag is **`LostLink`** (the tag in CLAUDE.md), with one structured line per event: `LostLink  RX origin=3 seq=812 hop=2 via=1 rssi=-78 age=4s verdict=accepted`.
- Base filter: `adb logcat -v epoch -s LostLink:V BluetoothLeScanner:V BluetoothLeAdvertiser:V`.
- Framework log tags vary by OEM and version [U]. If the filtered view is empty, fall back to `adb logcat | grep -iE "scan|advert|LostLink"`.
- **nRF Connect for Mobile** (Nordic, free) on a *second* phone is the ground truth for "what is actually on the air". Its Scanner tab shows raw manufacturer data and RSSI. Its Advertiser tab can emit a test frame.

| # | Symptom | Likely cause | How to confirm | Fix |
|---|---|---|---|---|
| **B-1** | **Phone can't advertise.** Others never see it; its own roster fills normally | (a) `getBluetoothLeAdvertiser()` returns null: the chip or stack has no peripheral role [V: WebBluetoothCG #67]. (b) `onStartFailure` with `ADVERTISE_FAILED_DATA_TOO_LARGE` (device name included, or >31 B). (c) `ADVERTISE_FAILED_TOO_MANY_ADVERTISERS`: another app holds the slot (Quick Share, Find Hub) [I]. (d) `FEATURE_UNSUPPORTED`. (e) BLUETOOTH_ADVERTISE denied (API 31+) | Log the error code from `AdvertiseCallback.onStartFailure` as `LostLink ADV_FAIL code=…`. On another phone, open nRF Connect → Scanner and filter by our company ID; the frame is either there or not. On the problem phone, try nRF Connect → Advertiser: if that fails too, it's hardware or the stack, not us. **Do not** trust `isMultipleAdvertisementSupported()==false` alone [V] | Probe at startup and show "This phone can listen but can't broadcast". Run listener-only mode (and disclose it; see D-10). Use `setIncludeDeviceName(false)` and `setIncludeTxPowerLevel(false)`. Keep the payload ≤ 24 B after headers. Pre-screen demo phones at hour 0 |
| **B-2** | **Scan throttling.** Scan results stop for about 30 s after the scanner is restarted repeatedly; works again later | More than 5 `startScan` calls in 30 s are silently ignored (Android 7+) [V: Punch Through, community]. Also, scans longer than about 30 min are downgraded to opportunistic [V, community] | Log every `startScan`/`stopScan` with a monotonic timestamp. Grep logcat for "scanning too frequently" [U: exact message varies]. Unit test: a `ScanGovernor` refuses a 6th start within 30 s | One long-lived filtered scan. Restart it deliberately every 25 min, through the governor. Never restart in a loop on errors: back off 30 s. Saver mode must keep ≤ 4 starts per 30 s (e.g. 4 s on / 16 s off = 1.5 starts per 30 s [C]) |
| **B-3** | **OEM battery killers.** Works for minutes, then the phone goes silent with the screen off, especially on Infinix/Tecno (XOS/HiOS), Xiaomi (MIUI/HyperOS), Oppo/Vivo | The vendor's task manager kills or freezes the foreground service despite Android rules [I, background knowledge; dontkillmyapp.com not fetched]. 20.07's author reports the same problem [V: competitor notes] | `adb shell dumpsys activity services <pkg>`: is MeshService still running? `adb shell dumpsys deviceidle` shows Doze state. `adb shell am get-standby-bucket <pkg>`. Simulate Doze with `adb shell dumpsys deviceidle force-idle`. A 30-minute screen-off soak per model: count `LostLink TX` lines per minute | Use a foreground service typed `location|connectedDevice` [V]. Prompt for `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`. Provide a per-OEM "allow autostart / no restrictions" guide screen (deep links vary by vendor) [U]. Disclose it as a known limit, as 20.07 does. **For the demo, keep the app in the foreground** |
| **B-4** | **No GPS fix indoors.** Roster shows people but "no position", or fixes are hundreds of metres off | GNSS is receive-only and weak indoors. In airplane mode with no A-GPS, a cold start takes ~30 s to several minutes even outdoors [V: TTFF sources; no airplane-mode smartphone measurement exists] | `adb shell dumpsys location` (last fix, provider). Log `GnssStatus.Callback` satellite count and C/N0. Cross-check with a "GPS Test" app on the same phone | Warm up outdoors before the demo [V: report]. Show `accuracy` and `fixAge` on every row. Offer a manual "I'm at gate 3" pin. Inside about 20 m, GPS error exceeds the distance, so switch to RSSI hot/cold [I: prototype] |
| **B-5** | **Wrong compass heading.** Arrow points the wrong way or spins; differs between phones standing side by side | (a) No magnetometer, or no gyro for `TYPE_ROTATION_VECTOR` on budget phones [U]. (b) Uncalibrated (`SENSOR_STATUS_UNRELIABLE`). (c) Display rotation not remapped. (d) Magnetic vs true north: `bearingTo` is true north, the magnetometer gives magnetic north; correct with `GeomagneticField.getDeclination()`. (e) Steel, cars or other phones nearby | `adb shell dumpsys sensorservice` lists sensors present. Log the accuracy callbacks. Test standing 2 m from a metal structure vs in the open. Compare against a known landmark bearing | Fall back to `TYPE_GEOMAGNETIC_ROTATION_VECTOR` or accelerometer + magnetometer. Show "calibrate: move in a figure 8" when unreliable. Apply declination. When walking faster than 1 m/s, use GPS course (`Location.getBearing()`). Without a compass, show text ("240 m North-East") [V: report] |
| **B-6** | **Duplicate or looping relays.** A sees itself "via B". Hop counts climb (2→3→4) for the same person. A row flaps between "direct" and "via" | (a) Not ignoring frames whose origin = self. (b) The same seq heard at a higher hop overwrites a lower hop. (c) Re-advertising at hop ≥ MAX_HOP. (d) Zombie entries (D-7) | `LostLink RX … verdict=` counts per verdict (accepted / dup / older / selforigin / ttl). Look for `selforigin` > 0 with no drops. **JVM property test** (`RelaySimTest`, proposed): random topologies of 3–40 nodes; assert hop ≤ MAX_HOP, no node lists itself, every reachable member converges within N×h slots, and unreachable members stop being relayed after `maxRelayAge` | Drop self-origin. For equal seq keep the minimum hop. Don't schedule entries with hop ≥ MAX_HOP or age > maxRelayAge. Keep `lastHeardDirect` separate from `via` |
| **B-7** | **Stale SOS.** An SOS that was cancelled pops up again when a phone that was away rejoins | The returning phone still carries the SOS, but missed the CANCEL, or the cancel tombstone expired before the carried SOS did | Log the event lifecycle: `LostLink EVT sos origin=… eseq=… state=raised|cancelled|expired`. Reproduce: A raises SOS, B walks away, A cancels, the tombstone expires, B returns. Unit test this sequence in `:domain` | The tombstone lifetime must be ≥ SOS lifetime + maximum carry time. Use *relative* event age (like D-2), not the wall clock. Drop any SOS older than 60 min regardless. CANCEL gets the same priority as SOS |
| **B-8** | **Clock drift.** One phone sees nobody, and nobody sees it, but nRF Connect shows it advertising | groupTag epoch mismatch (D-4): its wall clock is more than about 10 min off. A secondary effect: ages accumulate rounding error per hop if counted in whole minutes | `adb shell date` on each phone, compared with the laptop. `LostLink` verify failures with `reason=tag`. Unit test: frames sealed at epoch ±1 verify, at ±2 they don't | Accept ±1 epoch, track the offset, and correct with GNSS time. Count ages in seconds (or 4 s units), never minutes. Relays add holding time from `elapsedRealtime` (monotonic), never wall time |
| **B-9** | **Permissions denied or wrong (Android 12/13/14).** Scans return nothing; the service won't start; positions are km off | **8–11:** scanning needs ACCESS_FINE_LOCATION *and* the Location toggle on [V for the permission; U that the toggle is needed on all builds]. **12 (API 31):** BLUETOOTH_SCAN / ADVERTISE / CONNECT, shown as "Nearby devices" [V]; the user can pick **Approximate** location, which ruins positions [I]. **13 (API 33):** POST_NOTIFICATIONS denied, so alerts are invisible [I]. **14 (API 34):** missing FGS type or `FOREGROUND_SERVICE_LOCATION` / `_CONNECTED_DEVICE` crashes `startForeground`; a location FGS can't start from the background [V: FGS docs] | `adb shell dumpsys package <pkg> \| grep -A40 "runtime permissions"`. `adb shell pm revoke <pkg> android.permission.BLUETOOTH_SCAN` to reproduce. Logcat for `SecurityException` and `ForegroundServiceTypeException`. Check `ACCESS_FINE_LOCATION` granted vs only `COARSE` | One permission screen that branches on `SDK_INT`. Detect coarse-only and re-ask with an explanation. Start the FGS only from a foreground Activity. Declare BLUETOOTH/BLUETOOTH_ADMIN with `maxSdkVersion=30` [V]. Do **not** use `neverForLocation` (it filters some beacons [V]) |
| **B-10** | **WebView / JS paused in background.** **Always applies:** the UI is Capacitor + TS (BRIEF D6). Alerts don't fire with the screen off; the UI shows stale data after unlock | Chromium throttles or suspends JS timers in a backgrounded WebView [I, well known; not fetched] | Screen off for 5 min, then check: did `LostLink ALERT` lines appear (Kotlin) even though the UI did nothing? `chrome://inspect` for WebView console timing | No logic in JS. The FGS raises alerts. On resume, the UI pulls a full snapshot through D1 instead of replaying missed pushes |

Two extra checks worth one line each:
- **Bluetooth turned off by the user, or by airplane mode on some OEMs:** listen for `ACTION_STATE_CHANGED` and show a red banner.
- **Spoken word-code brute force:** [C] 3 words from the **128-word list in `Join.kt`** plus 2 digits (00–99) = 128³ × 100 = **209.7 million codes ≈ 27.6 bits** (the docs' 1,024-word plan would give ≈ 1.0 × 10¹¹ ≈ 36.6 bits), each guess costing PBKDF2 at 120k iterations. An attacker who records beacons can try codes offline; the cost in days depends on their hardware [U: no benchmark run]. The 24 h group expiry bounds the exposure. Also time PBKDF2-120k on the cheapest phone [M]: if it takes more than ~3 s, the join screen needs a spinner.

---

## C. Make it better: ranked by (rubric impact ÷ hours)

"Rubric impact" is my 0–10 judgement of the weighted gain against the Jugaad rubric: Constraint Fit 25%, Functionality 20%, Innovation 15%, Impact 15%, Technical Merit 15%, Demo Clarity 10% [V: brief p.5, "weights are a proposal"]. Hours are judgement for AI-assisted Kotlin [I]. **Both columns are estimates, not data.**

### C.1 Hackathon day

| Rank | Item | Criteria it moves | Impact | Hours | Ratio |
|---|---|---|---|---|---|
| 1 | **Fix D-1 to D-5 in the beacon spec before the first line of code** (clear nonce, beaconAge vs fixAge, host-assigned idx, ±1 epoch, session byte) | Functionality, Tech Merit | 7 | 0.5 | **14** |
| 2 | **Constraint-proof kit on camera:** SIM tray out, airplane mode, `apkanalyzer manifest permissions app-release.apk` on screen showing no INTERNET, Settings data usage at 0 B | Constraint Fit (25%), Demo | 8 | 0.75 | **10.7** |
| 3 | **Capability probe screen**: advertiser non-null, extended advertising, Coded PHY, magnetometer, permissions, battery-optimisation status. Saved to a shareable text | Functionality (pre-screens demo phones), Lean Machine data, Tech Merit | 6 | 0.75 | 8 |
| 4 | **Liveness-based separation alert + headcount, with relay-aware threshold** (D-2, D-6) | Innovation (the one real gap [V: competitor notes]), Impact | 8 | 1.0 | 8 |
| 5 | **`LostLink` structured log + host-timestamped capture** (`adb logcat -v epoch` from all phones on one laptop) → per-hop latency and delivery ratio | Tech Merit, Lean Machine, "measured not guessed" [V p.3] | 6 | 0.75 | 8 |
| 6 | **Lean Machine measurement script** (APK size, PSS, dependency list, netstats bytes, battery %/h) | Lean Machine award, Tech Merit | 5 | 0.5 | 10 |
| 7 | **JVM tests for `:domain`** (codec round-trip, Roster fold, RelaySimTest, Separation, ReplayTest, GroupIsolationTest) | Tech Merit, Functionality (catches relay bugs without phones) | 7 | 2.0 | 3.5 |
| 8 | **Range-test mode** (already in the prototype). Fills in the "X m per hop" claim | Constraint Fit, honesty | 5 | 1.0 | 5 |
| 9 | **Approximate-location and POST_NOTIFICATIONS detection** (B-9) | Functionality | 4 | 0.25 | 16* |
| 10 | Compass with declination and fallbacks (B-5) | Demo | 4 | 1.0 | 4 |
| 11 | Urdu strings (`values-ur`) | Impact, Constraint Fit (users) | 4 | 0.75 | 5.3 |
| 12 | Spoken word-code join | Impact (announcements) | 4 | 1.5 | 2.7 |
| 13 | SOS full-screen with Android 14 fallback (D-9) | Demo, Functionality | 4 | 0.5 | 8 |

\* High ratio, but only worth it after #1–#5 exist.

**Recommended build order:**
1. #1 and #2 first. They cost almost nothing and decide Constraint Fit.
2. Then the report's hour-4 radio milestone. The report's plan is unchanged.
3. Then #4, #3, #5 and #6.
4. Write #7 alongside, without waiting.
5. #12 is the first thing to cut if behind, before Urdu.

### C.2 After the hackathon

| Item | Why it waits |
|---|---|
| Extended advertising: several members per packet, full AES-GCM tag, MAC over hop | Budget-phone support unknown [V gap]; needs the probe data from C.1 #3 first |
| Coded PHY long range | Same; phone-to-phone range unknown [U] |
| Proper rekey / member removal / forward secrecy | Real crypto design work; the report already discloses its absence |
| Guardian device: one phone carries several members (children, elders without smartphones) | Addresses the 40% vs 57% smartphone-ownership gap for women vs men [V: report, Profit 2026] |
| Crowd-scale field test (20+ phones, a real procession or event, with consent) | No competitor has published this [V]; it is the strongest future evidence |
| Optional internet bridge | **Breaks the "no INTERNET permission" claim** [V: prototype notes]; ship it as a separate build flavour if ever |
| Wi-Fi Aware upgrade path | Availability on budget phones unknown [V gap] |
| iOS | Background advertising restrictions [U] |
| F-Droid / Play listing | Play onboarding time not verified [V gap] |
| Legal review (PTA, PECA) | See E-5 |

---

## D. Verify every claim

Every claim in the pitch line and demo script (report, "positioning line" and "Demo script"), with a test that proves it on the day. **Fill in the right-hand columns with measured values only.**

### D.1 How to prove each claim

| # | Claim (as pitched) | Proof method | Pass condition |
|---|---|---|---|
| 1 | "Works with no internet and no SIM" | On camera: eject the SIM tray, turn on airplane mode, turn Bluetooth and Location back on, run the full A→B→C demo | Demo completes; status bar shows the airplane icon throughout |
| 2 | ~~"It cannot touch the internet: no INTERNET permission"~~ **Dropped (D-17): the Capacitor manifest declares INTERNET.** Replacement claim: "uses zero internet in T0" | Android Settings → data usage for LOSTLINK after a 30-min airplane-mode session, plus `adb shell dumpsys netstats detail` filtered by the app UID. Be ready to say *why* the permission is there: the Capacitor WebView template, and the planned opt-in internet bridge (BRIEF D14) | 0 B, mobile and Wi-Fi |
| 3 | "0 bytes of data" | Settings → Network → Data usage → LOSTLINK after a 30-min session; `adb shell dumpsys netstats detail` filtered by the app UID | 0 B mobile and 0 B Wi-Fi |
| 4 | "Range about X m per hop, measured" | Protocol: two phones at chest height. Walk apart in 5 m steps; record the distance where 3 consecutive beacons are missed, then where they reacquire. 5 trials in each of 3 settings: open outdoor, indoor corridor, **through a crowd of ≥10 people** (or the most people you can gather). At both MEDIUM and HIGH TX power | Report median, min and max. Pitch the **min-of-medians** |
| 5 | "Multi-hop: C sees A via B, 2 hops" | Lay out A–B–C at ULTRA_LOW power. Show C's `LostLink` log has **zero** frames with origin=A, hop=1 during the window (C can't hear A directly), while the roster shows A via B. Disclose the "ignore direct" toggle if used | C has no direct frames from A; the A entry updates on C |
| 6 | Per-hop latency (original data no competitor publishes [V]) | All phones on USB to one laptop: `adb -s <id> logcat -v epoch -s LostLink` per phone. Match A's `TX seq=n` against C's `RX origin=A seq=n` | Report the latency distribution (median, p90) |
| 7 | Delivery ratio | Seq gaps at the receiver over 10 min | % of A's seqs seen at C |
| 8 | "Runs on a Rs 15,000 Infinix" | Name the exact model, Android version and RAM. **The price needs a receipt or a dated retailer listing**; otherwise say "a budget Infinix" | Demo or soak passes on that phone |
| 9 | "Without Google services" | `./gradlew :app:dependencies` shows no `com.google.android.gms`. Optional: run on a phone with Play services disabled (`adb shell pm disable-user com.google.android.gms`; re-enable after; **personal phones: ask first**) | No GMS dependency; still works |
| 10 | Lean Machine: APK size / RAM / dependencies / lowest device [V: brief p.6] | APK Analyzer; `adb shell dumpsys meminfo <pkg>` (PSS, 3 readings during an active mesh); dependency list; oldest phone's spec | Numbers recorded |
| 11 | Battery | Full charge, then 60 min active mesh with the screen off, on the cheapest phone; % drop. Repeat in Saver mode | %/h recorded per mode |
| 12 | "Tells you who dropped out before you notice" | B walks out of range; time from B's last frame at C to the alert on C | Seconds recorded; no false alerts in a 10-min static run |
| 13 | "SOS reaches C via B" | A holds SOS; time until C alerts; then A cancels; time until C clears | Both times recorded |
| 14 | "Works with the screen off" | 30-min screen-off soak per model, counting `LostLink TX`/`RX` per minute | No gap > 60 s |
| 15 | "A non-member phone sees only noise" | nRF Connect on an outsider phone: manufacturer data changes every frame, groupTag changes every 10 min, nothing readable. The LOSTLINK app on a non-member phone shows an empty roster | As described |
| 16 | "Never stored in plaintext" [V: brief p.4] | Debug build: `adb shell run-as <pkg> ls -R files` and `xxd` the log; grep for a known member name | Name not found; file looks random |
| 17 | "Leave deletes the data / 24 h expiry" | `run-as` listing before and after Leave; set the expiry to 2 min in a debug build and watch it run | Key gone; log unreadable or deleted |
| 18 | "Nobody can be added remotely" | Code review: the only join paths are the QR deep link and the typed code, both on the joiner's phone | No other path exists |
| 19 | "Everyone who sees you is on your list" (corrected wording; see D-10) | Pause on A and a listener-only phone; check what every screen shows | Matches the wording used on stage |
| 20 | "Urdu UI, large text" | Screenshots in `ur` with RTL layout | Every screen translated |

### D.2 Results table (fill in on the day)

| # | Claim | Measured value | Device(s): model / Android / RAM | Conditions (place, TX power, people) | Trials | Evidence (video timestamp / log file) | Pass? |
|---|---|---|---|---|---|---|---|
| 1 | No internet, no SIM | | | | | | |
| 2 | Internet bytes used in T0 (B) | | | | | | |
| 3 | Data used (B) | | | | | | |
| 4a | Range, open outdoor (m) | | | | | | |
| 4b | Range, indoor (m) | | | | | | |
| 4c | Range, through crowd (m) | | | | | | |
| 5 | C sees A via B (yes/no, direct frames = 0?) | | | | | | |
| 6 | Per-hop latency, median / p90 (s) | | | | | | |
| 7 | Delivery ratio (%) | | | | | | |
| 8 | Lowest-spec phone runs it | | | | | | |
| 9 | GMS dependencies (count) | | | | | | |
| 10a | APK size (MB) | | | | | | |
| 10b | RAM PSS (MB) | | | | | | |
| 10c | Dependencies (list) | | | | | | |
| 11a | Battery, Active (%/h) | | | | | | |
| 11b | Battery, Saver (%/h) | | | | | | |
| 12 | Separation alert latency (s) / false alerts | | | | | | |
| 13 | SOS delivery / cancel time (s) | | | | | | |
| 14 | Screen-off soak: longest gap (s) | | | | | | |
| 15 | Outsider sees noise | | | | | | |
| 16 | Log not plaintext | | | | | | |
| 17 | Leave / expiry wipes | | | | | | |
| 18 | No remote add path | | | | | | |
| 19 | Visibility wording holds | | | | | | |
| 20 | Urdu UI complete | | | | | | |
| — | PBKDF2-200k time on cheapest phone (s) | | | | | | |
| — | GPS cold TTFF in airplane mode, outdoors (s) | | | | | | |

---

## E. Open research questions

**Provenance:** the top-three results below (E-1, E-3, E-4) come from three research agents run on 2026-12-05. **The agents read the sources; I have not re-opened them myself.** Each entry says whether the agent read the primary page or only saw a search snippet. Re-check any number before it goes on a slide.

| # | Question | Why it matters | How to research | Sources to use | Status |
|---|---|---|---|---|---|
| E-1 | Real phone-to-phone BLE range in crowds | Every range claim, the alert threshold, the demo layout | Literature (contact-tracing measurements, body-shadowing papers) **plus our own range test (D.1 #4)** | arXiv / PLoS ONE contact-tracing papers, *Sensors* body-shadowing papers | **Researched now, see E-1 below.** Still needs our own measurement |
| E-2 | Extended advertising / Coded PHY on budget phones (Infinix, Tecno, Itel, Redmi A, Samsung A0x) | Decides whether the post-hackathon range upgrade is real | No public survey exists [V gap]. Run the capability probe (C.1 #3) on every phone we can borrow; ask classmates to run a debug APK; record model, Android version and the three `isLe*Supported()` booleans | Our own probe data; nRF Connect "Device information" shows the same flags | **Not researched online**: it can only be answered by testing devices. Collect it at the event |
| E-3 | Does Bitchat Android ship Crew Radar? | Our positioning line names Bitchat; a wrong claim is easy for a judge to catch | GitHub tree, code search, releases, issues | `permissionlesstech/bitchat` and `bitchat-android` repos | **Researched now, see E-3 below** |
| E-4 | Ashura lost-child / separation statistics (Edhi, Rescue 1122, police) | The Impact (15%) story | Press search in English and Urdu, Rescue 1122 post-event reports, PSCA, Hajj Mission | Dawn, Express Tribune, APP, PID, Rescue 1122 | **Researched now, see E-4 below** |
| E-5 | PTA / PECA rules for encrypted peer-to-peer apps | Legal risk of the "encrypted" framing (PTA 2020 statement [V: report]) | Read the primary texts, not news: PTA's 2020 statement on encrypted communication, the Pakistan Telecommunication (Re-organization) Act 1996, PECA 2016 + 2025 amendment ss.16 and 24, PTA type-approval rules for SRD/Bluetooth. **Ideally ask a lawyer or the Digital Rights Foundation** | pta.gov.pk, na.gov.pk (Acts), DRF (digitalrightsfoundation.pk), Bytes for All | **Not done.** Ranked 4th because news searches can't settle a legal question; a primary-text read (≈2 h) or an expert is needed. Until then: frame encryption as "privacy from strangers", never "anti-censorship" [V: report] |
| E-6 | Android 14 full-screen-intent limits; WebView background throttling; the Capacitor INTERNET default | Affects D-9 and D-12 | Read developer.android.com behaviour-changes pages for 14; inspect a fresh Capacitor Android template | Android docs, Capacitor repo | Not done; 30 min of reading. **Only needed if the React path is chosen (O-1)** |
| E-7 | Airplane-mode GPS time to first fix on budget phones | Demo timing; the "warm up first" instruction | Measure it (D.2 last row) | Our phones | No published number [V gap] |

### E-1. Phone-to-phone BLE range in crowds

| Finding | Source | Date | Read by agent? |
|---|---|---|---|
| BLE beacons "cannot be decoded at distances beyond about 10 metres". This is the authors' rough guideline, not a measured maximum. Noise floor about −90 dBm, with ±5 dB fluctuation even in line of sight. Pixel 2 / Galaxy A10 / Huawei P10, Android 9, legacy advertising | Leith & Farrell, "Coronavirus Contact Tracing: Evaluating the Potential of Using Bluetooth Received Signal Strength for Proximity Detection", https://arxiv.org/abs/2006.06822 | May 2020 | Yes (full text) |
| Same paper: turning a body around at 1 m costs **~20 dB**. Walking one behind the other: −92 to −95 dB at 1–2 m, i.e. **near the noise floor at 1–2 m**. Phones in trouser pockets at a table: −80 to −90 dB under 1 m | same | May 2020 | Yes |
| Swapping the people holding the phones changed attenuation by ±10 dB. Inside a metal bus, attenuation did not reliably grow with distance | Leith & Farrell, commuter bus study, https://arxiv.org/abs/2006.08543 (PLoS ONE 2021) | Jun 2020 | Snippet only |
| 80 participants in a 396 m² auditorium: pairs detected **81% sparse vs 65% crowded**. At a real event, only 24% of proximity events within 2 m were detected. Android advertisers were seen >80% of the time | Hsiao et al., "An Empirical Evaluation of Bluetooth-based Decentralized Contact Tracing in Crowds", https://arxiv.org/abs/2011.04322 | Nov 2020 | Yes |
| One body in the path: **+10 dB** median path loss. Two people close together: ~+15 dB. People nearby but not in the path: ~1 dB. Measured with **dedicated sensor nodes, not phones** | Januszkiewicz, *Sensors* 18(10):3412, https://doi.org/10.3390/s18103412 | Oct 2018 | Yes |
| "Single-hop communication range between smartphones is 70 meters at most in a clear space"; LE Coded about 200 m. **Vendor interview, method not described** | Bluetooth SIG blog, https://www.bluetooth.com/blog/how-bluetooth-technology-enables-reliable-long-range-solutions/ | Jan 2021 | Yes |
| Not found: any peer-reviewed measurement of *maximum* legacy phone-to-phone range; any BLE measurement in a crowd of hundreds or thousands. Google's "~100 m" for Nearby is still unsourced | — | — | — |

**Consequences for LOSTLINK** [I]:
- **Pitch wording:** "about 10–20 m per hop in a dense crowd, up to a few tens of metres in the open; measured X m on our phones." **Never say 100 m.**
- **Design:** more relays matter more than per-hop range. Phones carried in pockets or behind the owner's body are the worst case, so the demo instructions should say "hold the phone, or keep it in a chest pocket".
- **Tests:** the D.1 #4 crowd trial is now the most important measurement in the project.
- **Battery:** the 29.6%/h drain in Hsiao et al. was for *their* contact-tracing app in large groups. It is not our number, but it is a warning to measure D.1 #11.

### E-3. Bitchat Android and Crew Radar: **No, as of 2026-12-05**

| Finding | Source | Date |
|---|---|---|
| iOS README: "Offline Crew Mode: Opt-in per-group encrypted GPS pins (Crew Radar), check-ins (Safe, Moving, Meetup, SOS) … stored in RAM only with automatic TTL expiry" | `permissionlesstech/bitchat` README line 33, commit `cd78bd54` | 2026-12-03 |
| iOS privacy assessment: Crew pins are sent "over BLE mesh **and Nostr**" with a default TTL of 30 min. **So Crew Radar is not internet-free by design** | `docs/privacy-assessment.md` line 82, commit `d6f5f186` | 2026-12-04 |
| Android main (`4126d2b5`): no file name contains "crew" or "radar". Code search for "crew" returns 0; "radar" hits only two Wear OS icons. Android location features are geohash channels **over Nostr (internet)** | `bitchat-android` tree and code search | 2026-12-04 |
| Releases v2.0.1 to v2.2.0 (latest 2026-10-28) don't mention Crew, Radar or private groups. The prerequisite "private groups" port is still open (issue #751; PRs #769 and #935 open; #1109 closed without merging) | GitHub releases / issues | to 2026-12-04 |
| An outside contributor's PR #845 "off-grid mesh radar and verified peer location sharing" is open and unmerged | PR #845 | opened 2026-07-31 |
| Licences: iOS = Unlicense / public domain. Android = **GPL-3.0** (LICENSE.md), even though its README says public domain | GitHub API + LICENSE files | 2026-12 |

All read by the agent through the GitHub API. Unverified: the Play Store / F-Droid builds, and the non-main branches.

**Consequences for LOSTLINK:**
- **The report's positioning line needs a fix.** It says Bitchat "proved that phones can relay positions over Bluetooth". The accurate version: "Bitchat's iOS app has opt-in group GPS pins sent over the mesh and the Nostr internet relays; its Android app has no mesh location sharing at all (Dec 2026)." That *helps* LOSTLINK's no-internet, Android-first claim, but say it precisely, with the date.
- **Do not reuse Bitchat Android code:** it is GPL-3.0, and the brief's originality rule applies [V p.5]. Borrowing parameters with credit is fine.

### E-4. Ashura and crowd separation statistics

| Finding | Source | Date | Read by agent? |
|---|---|---|---|
| **No published lost-person count found** for Muharram/Ashura processions, the Raiwind Ijtema, Data Darbar Urs or Sehwan Urs. Searched in English and Urdu across PSCA, police, Rescue 1122, Edhi and Chhipa | — | — | — |
| Rescue 1122 Punjab, Muharram 2026: 54,247 mourners treated (52,731 first aid for self-flagellation injuries, 1,516 taken to hospital); 67,610 emergencies in the first 10 days. **No lost-person category** | Express Tribune, https://tribune.com.pk/story/2615346 | 28 Jun 2026 | Yes |
| Rawalpindi Ashura 2025: 111 mourners given first aid across 133 processions. No lost-person figure | Dawn, https://www.dawn.com/news/1922472 | 6 Jul 2025 | Yes |
| **Comparison case:** Rawalpindi police reunited **40 children** separated from parents at Ayub National Park over Eid ul-Fitr 2022, with "over 100,000" visitors | Dawn, https://dawn.com/news/1688355 | 7 May 2022 | Yes |
| **Comparison case:** **116 children** "who had gone missing" over Eid holidays were reunited by a police camp at Sea View, Karachi | Express Tribune, https://tribune.com.pk/story/2462500 | 14 Apr 2024 | Yes |
| Hajj 2024: 61 pilgrims "who lost their way" found in Madinah and 17 in Makkah. These look like **running totals at that date**, not season totals | PID PR No. 244, https://pid.gov.pk/site/press_detail/25429 | 25 May 2024 | Yes |
| Crowd size of the main Ashura processions: **no police or press estimate found**. Don't use the "3,500–4,000" figure: it is for one majlis (gathering), not a procession | Dawn 6 Jul 2025 | 2025 | Yes |
| Do **not** use: the Iraq "missing zaireen" (40,000–50,000) figures, which count overstayers. The PSCA "Mera Pyara" cumulative totals (51k/60k/70k) disagree across sources and aren't per event | various | — | Snippets |

**Suggested pitch wording** (only after re-checking the two Dawn/Tribune pages yourself): *"No agency publishes lost-person figures for Muharram processions. For scale: at one Rawalpindi park over Eid 2022, police reunited 40 separated children among 100,000+ visitors (Dawn, May 2022); at Karachi's Sea View over Eid 2024, police reunited 116 (Express Tribune, Apr 2024)."* These are Eid crowds, not Ashura, so say so on the slide.

---

## F. Open decisions (the owner's call)

| ID | Decision | Recommendation | Why |
|---|---|---|---|
| **O-1** | UI framework | **DECIDED by the owner: Capacitor 9.1 + TypeScript UI over a Kotlin core** (BRIEF D6). My earlier recommendation was Kotlin Views; it is superseded. Consequences to own in the defence: B-10 (WebView paused, so all logic stays in Kotlin), a larger APK than pure Kotlin [M], and D-17 (INTERNET permission) | — |
| O-2 | Spoken word-code join in v1? | **Decided: in** (BRIEF D7; cut-order position 5 in ROADMAP). It is the audience-participation step in DEMO_SCRIPT | Needs the D-3 index-clash handling, and a word-list decision: the code has 128 words (≈27.6 bits), the docs say 1,024 (≈36.6 bits) |
| O-3 | Fix "symmetric visibility" by behaviour or by wording (D-10)? | **Wording** for the hackathon | Zero build time and stays true |
| O-4 | Ask organisers at hour 0 | Hosted APK = deployment? Is Bluetooth a "standard device feature"? | From `themes/COMPARISON.md` §8 |
