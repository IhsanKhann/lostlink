# Checkpoint — 2026-12-05 (session hand-off)

Read this first in a new session, then `CLAUDE.md` → `docs/ROADMAP.md` → `docs/JOURNEYS.md`.

## Where we are (updated 05:15)

| Wave | State |
|---|---|
| Docs | Done. ARCHITECTURE §4 now documents the 24-byte packet + payloads + disclosed limits; spoken code = 128 words ≈ 27.6 bits everywhere |
| W0 | **Done.** `gradlew :core:test :app:assembleDebug` green. Still to do: install on a phone |
| W1 Core | **Done on SimAir.** `services/LostLinkNode.kt` (the door), `domain/Logs.kt` (append-only logs + pure projections), SimAir in `core/src/test/.../sim/`. **`:core:test` = 43/43 green**: 26 domain unit (codec, sealing, spoken code, geo, freshness) + 16 journey (J1–J14 incl. J5b TTL, far-from-group) + Wave0 |
| W2 Radios | **Code done, not yet on phones.** `:app`: `air/BleAir.kt`, `air/GnssPositioner.kt`, `node/NodeHost.kt` (one core thread), `node/LostLinkService.kt` (FGS connectedDevice\|location, 1 s tick, alert notifications), `node/LostLinkPlugin.kt` (Capacitor "LostLink", registered in MainActivity). Two field-test launchers: **"LL BLE test"** (raw radio: origin/seq/hop/RSSI/verdicts, relay toggle, RSSI range limiter) and **"LL node check"** (real node + service; Create shows a spoken code, other phone types it + Join; group name fixed "fieldtest"). **H1 "A sees B" PASSED 05:48 on the raw radio app** (LL BLE test): Motorola edge 2021 (Android 12) ↔ Xiaomi Mi Note 10 Lite (Android 12), both directions, hop 0, every packet opened (same derived key), RSSI -42..-50 dBm at close range, 16/16 consecutive beacons, 0 advertising failures. Next: same check on "LL node check" (real node + service), then C-via-B |
| W3–W7 | Not started. W4 = port prototype v2 to `apps/mobile/src` against the plugin's `state` event |

Other session `giki-hackathon-c3` owns `apps/site/`, `docs/study/` (incl. FIELD_TESTS.md), `scripts/publish-apk.ps1`; it runs
the phone tests with Ihsan and sends results. Commits: author Ihsan, **no Claude trailer**, `git commit -F <file> -- <paths>`.

## Changes this session (beyond the design below)

- Domain takes an injected `java.util.Random` (no SecureRandom inside the domain). Spoken code digits 00–99.
- No-fix marker (lat = lon = INT_MIN) — a phone without GNSS never sends a made-up point. Accuracy byte 0 = unknown;
  event points carry unknown accuracy (D-16).
- `createGroup(spokenJoin = false)` = random 128-bit key, QR only. `spokenJoin = true` derives the secret from the code
  (≈27.6 bits). A spoken code can't reproduce a random key.
- Scheduler (tick): class 0 urgent events not sent in 2 ticks (SOS while active, others for 2 min) · 1 own beacon if
  ≥3 ticks · 2 other boosted events not sent in 4 ticks · 3 round-robin of everything else (own beacon/NAME/INFO, others'
  state heard in the last 10 min with hop < 5, live events ≤ 60 min). The CHECKPOINT draft's fixed class 3/4 order would have
  starved relaying.
- Member index clash → re-pick (`Alert.IndexChanged`). Known gap: the old index then goes LOST on others' phones.
- Advert: non-connectable → no Flags AD → 28 of 31 bytes used, company ID 0xFFFF (SIG test ID).
- Known gaps: no persistence yet (W5: Keystore + SQLite; a killed process forgets the group); alert notification text is
  English placeholder (catalogues in W5); advertising restarts each tick (stop+start).

## Decisions made this session (beyond BRIEF.md)

- **Packet is 24 bytes, not 23:** `[0] ver|type [1-2] groupTag [3-17] AES-CTR body (origin, seq, 12-byte payload) [18] hop [19] relayer [20-23] MAC-32`. Relayer byte enables "via Sara". ARCHITECTURE §4 updated.
- Synthetic IV: `mac = HMAC(kMac, header|tag|body)[0..4]`, `iv = HMAC(kIv, mac|header|tag)[0..16]`.
- Packet types: BEACON, NAME, INFO (leader: template, expiry, leader idx), SOS, ACTION, ACK, ROLLCALL, CANCEL, RING.
- Spoken code = 3 of 128 words + 2 digits (00–99) ≈ 27.6 bits (docs updated).
- UI decision (fork F1): **Capacitor + TypeScript web layer ported from prototype v2**; Kotlin core in a foreground service. W0 build uses prototype v2 as `apps/mobile/index.html`.
- Crowd range per hop ~10–20 m (corrected); Jugaad video must show "working under its constraint".

## Design for `LostLinkNode` (next to write — services layer, the journey-test door)

```
class LostLinkNode(clock: () -> Long, fix: () -> Fix?, battery: () -> Int, rng: Random)
  createGroup(name, template, myName) -> {qr, spokenCode}     // creator idx 0, leader, expiry +24h
  joinByQr(uri, myName) / joinByCode(code, groupName, myName)  // idx random 1..254; template learnt from INFO
  tick(): ByteArray?          // next advertisement; round-robin by (class, lastSentTick)
                              // class 0 urgent events (not sent in last 2 ticks), 1 own beacon if ≥3 ticks ago,
                              // 2 other live events, 3 own beacon, 4 NAME/INFO/others' state with hop < TTL(5)
  onHeard(bytes): Outcome     // LOCK1 tag, LOCK2 MAC; state packets: keep newest seq per (type, origin)
                              // (16-bit wrap: newer if (a-b)&0xFFFF in 1..32767); events dedup by (origin,eventSeq),
                              // lifetime 60 min; auto-ACK answer=0 (delivered) for NEEDS_REPLY/URGENT events
  roster(): MemberView        // status OK ≤60 s since NEW seq, STALE ≤ template.separationMin, LOST after, PAUSED flag;
                              // links = hop+1, via = relayer name; distance/bearing from my fix
  alerts(): out-of-range transitions (once), SOS in, far-from-group (radiusM)
  raiseSos/cancelSos, sendAction(actionId, param, point), ack(origin, eventSeq, answer 1=here/2=coming),
  startRollcall() -> view: HERE (ack 1) / DELIVERED (ack 0) / NOT_REACHED
  pause(bool) -> beacon FLAG_PAUSED; leave() wipes keys + logs; tick after expiry -> leave
  logs: sightings (append-only) + events (append-only); roster is a projection, rebuildable (test it)
```

SimAir (test only): N nodes + adjacency graph; each step every node `tick()`s, bytes delivered to neighbours'
`onHeard`. Journey tests J1–J10, J13, J14 go in `core/src/test/kotlin/pk/lostlink/core/journeys/`.

## Commands

```powershell
. .\scripts\env.ps1                                   # from lostlink\
powershell -File scripts\doctor.ps1
cd apps\mobile\android; .\gradlew.bat :core:test --console=plain
.\gradlew.bat :app:assembleDebug                      # APK: app\build\outputs\apk\debug\
cd ..; npm run build; npx cap sync android            # after web changes
```

## Machine gotchas

- C: has ~8 GB free; everything heavy goes on D: (`GRADLE_USER_HOME=D:\lostlink-toolchain\gradle-home` via env.ps1). 8 GB RAM: `org.gradle.jvmargs=-Xmx1536m`.
- Never name a global JS function `top` (clashes with `window.top` — blanked prototype v2 once).
- When editing PS scripts from Python, beware `\a` and `\` escapes (use raw strings).
- Headless Chrome screenshot check of the prototype: `chrome.exe --headless=new --screenshot=... "file:///...#screen&theme=dark"`.
