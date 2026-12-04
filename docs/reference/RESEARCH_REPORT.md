# Build LOSTLINK narrow, honest, and provably offline

**Verdict: conditional GO.** Phone-only, internet-free, SIM-free group location over a Bluetooth mesh is not a new idea. Bitchat ships opt-in group GPS pins ("Crew Radar") over a 7-hop BLE mesh, and MoshGrid, Muster and 20.07 already combine live friend positions, meeting points, SOS and multi-hop relay with no extra hardware. Devpost has roughly ten near-identical disaster-mesh projects. A pitch that says "first app that does this" is false, and a judge can disprove it in a minute. What remains open is narrower, and it fits the Jugaad 2.0 rubric well: **a consent-only family "headcount" tool for Pakistan's scheduled mobile shutdowns**. Pakistan had 21 shutdowns in 2024 and was the world's costliest shutdown country that year. Every Muharram, voice and SMS go down along with data across dozens of districts. The tool would run on a budget Android phone without Google Play services, ship with **no INTERNET permission at all**, raise separation alerts unprompted, speak Urdu, and be demonstrated live across three phones in airplane mode. Constraint Fit carries 25% of the score and Functionality 20%, so this project wins on how well it is built and how visible its constraint is, not on novelty (15%). The plan below commits to one transport (connectionless BLE advertising), one screen (a list of people with arrows and distances), and a radio milestone at hour 4: phone C sees phone A "via B, 2 hops". If the team cannot bring three Android phones that can advertise over BLE, or will not write about 600–900 lines of Kotlin with AI help, the verdict flips to NO-GO.

## Pakistan's shutdown calendar is the strongest evidence, but several popular statistics are wrong

The need is real, recurring and well documented. Access Now counted **21 internet shutdowns in Pakistan in 2024**, its highest annual total, ranking it third worldwide behind Myanmar and India ([Express Tribune](https://tribune.com.pk/story/2531903/internet-shutdowns-hit-record-high-in-2024); [Access Now](https://www.accessnow.org/internet-shutdowns-2024/)). Top10VPN, using a different method, counted 18 intentional shutdowns and ranked Pakistan **first in the world by economic loss at about USD 1.62bn**, with 82.9 million users affected ([Dawn](https://dawn.com/news/1882972); [DRF](https://digitalrightsfoundation.pk/internet-shutdowns-cost-pakistan-us1-62-billion-report/)). Quote each count with its own source. Do not merge them. Hour totals also conflict between reports (9,735 hours versus a Dawn figure of 1,861), so leave hours out of the pitch.

Muharram is the best case for a phone-only tool. In 2024, ProPakistani listed suspensions in about 26 named Punjab districts, 84 designated suspension points in seven districts (28 in Rawalpindi), and partial shutdowns from 8am to 10pm. It warned that **calls and SMS may also be affected, not only data** ([ProPakistani](https://propakistani.pk/2024/07/15/here-is-how-punjab-will-suspend-mobile-services-during-ashura/)). The pattern repeated on 9 Muharram 2025 in Quetta, Sukkur, Dadu, Jacobabad and Kohat ([ARY](https://arynews.tv/mobile-phone-service-suspended-in-several-cities-on-9th-muharram)), and goes back at least to the "dozens of cities" of 2022 ([ProPakistani](https://propakistani.pk/2022/08/06/mobile-networks-to-shut-down-in-dozens-of-cities-on-muharram-holidays/)). On election day, 8 February 2024, mobile service was suspended nationwide ([Bloomberg](https://www.bloomberg.com/news/articles/2024-02-08/pakistan-stops-mobile-phone-services-nationwide-on-election-day)). When voice and SMS also go down, the SMS fallbacks that win most "low-connectivity" pitches stop working. Only direct phone-to-phone radio is left.

Balochistan adds duration. Mobile internet was cut in **all 36 districts from 6 August 2025** ([Global Voices](https://globalvoices.org/2025/08/18/the-politics-and-people-behind-balochistan-pakistans-internet-shutdowns/)). The Balochistan High Court ordered it restored after about 15 days ([Dawn](https://www.dawn.com/news/1932301/restoration-of-mobile-data-services-in-balochistan-underway-on-bhc-orders)), and it was reimposed around 30 August ([Daily Times](https://dailytimes.com.pk/1361709/mobile-internet-shut-down-again-across-balochistan/)). Sources disagree on the length of the first block (15 days, 16 days, "more than three weeks"), so say "about two weeks, then reimposed". Amnesty quotes a resident who "couldn't even tell my family I was safe" ([Amnesty](https://www.amnesty.org/en/latest/campaigns/2025/09/the-pakistani-government-shut-down-the-internet-i-couldnt-even-tell-my-family-i-was-safe/)). That sentence describes the "I'm OK" check-in exactly. Keep Balochistan as supporting evidence, not the lead demo: those were mostly data-only cuts, voice often kept working, and the stated reason was militant coordination. Leading with it invites a "you are helping people evade security measures" objection.

Disasters supply a second story. In the KP flash floods of **15 August 2025**, 150 mm of rain fell on Buner in one hour, and mobile and internet service failed when towers and power lines came down ([World Bank](https://www.worldbank.org/en/news/feature/2026/09/03/preparing-better-for-monsoons-lessons-from-the-2025-flash-floods-in-pakistan); [NPR](https://www.npr.org/2025/08/18/nx-s1-5505909/pakistan-defends-flood-response-hundreds-killed)). The World Bank surveyed 1,207 households in Buner, Shangla and Swat. **85% received no warning**, and 95.5% of the households that needed rescue said rescue never reached them. **Correction: the 85% figure comes from the 2025 KP floods, not from the 2022 floods.** No comparable warning figure for 2022 was found. Murree in January 2022, where 22–23 people died in stranded cars, shows coordination failing among officials and the public ([Arab News/Reuters](https://www.arabnews.pk/node/2009271)). The Swat River tragedy of June 2025 needs care. Rescue 1122 arrived about 30 minutes before the riverbed gave way ([Dawn](https://www.dawn.com/news/1921135/could-early-warnings-have-prevented-river-swat-tragedy)). The failure was in the rescue, not in family members losing track of each other. Do not claim LOSTLINK would have saved anyone there.

Drop one statistic entirely. The "about 40,000 missing Pakistani pilgrims in Iraq" cited by the Religious Affairs Minister in July 2025 refers **mostly to overstayers and people working illegally, not people lost in crowds** ([Middle East Eye](https://www.middleeasteye.net/news/pakistani-pilgrims-disappeared-iraq-minister)). Using it as a lost-in-the-crowd figure would be misleading, which is exactly the "mislead users on safety" disqualifier in the brief. The research also found **no Edhi, Rescue 1122 or Hajj Mission lost-child statistics** for Ashura, the Raiwind Ijtema or Urs gatherings. Separation in crowds is plausible, but the pitch has no number for it. Say so.

The device landscape favours Android-only. StatCounter puts Android at **about 92–93% of Pakistani mobile OS share** in mid-2026, with Infinix, Samsung and Vivo leading and Android 13 the most common version ([StatCounter](https://gs.statcounter.com/os-market-share/mobile/pakistan); [StatCounter vendor](https://gs.statcounter.com/vendor-market-share/mobile/pakistan)). GSMA's 2024-data report gives 81% mobile coverage, 68% smartphone ownership and 29% mobile internet use, but it mixes adult and total-population bases. Check the PDF before quoting those side by side ([GSMA](https://www.gsma.com/about-us/regions/asia-pacific/wp-content/uploads/2025/07/Unlocking-Pakistan-digital-future-FINAL.pdf)). The 2026 gender-gap data shows **smartphone ownership of 40% for women versus 57% for men**, and 28% of women internet users rely on borrowed phones ([Profit](https://profit.pakistantoday.com.pk/2026/06/20/pakistans-mobile-internet-gender-gap-falls-to-8percent-but-phone-ownership-divide-remains-high)). This is a real design limit: in many families, the people most likely to get separated (children, older women) carry no smartphone. Say this openly rather than pretend every member is covered.

## GPS finds you; Bluetooth tells your group

The most common misconception to clear up in the pitch is that GPS "shares" location. GNSS is a **receive-only satellite broadcast**. It works with no SIM and no internet, but the phone has no uplink, so a position has to travel to other people over a separate phone-to-phone radio. Without A-GPS assistance (airplane mode, no SIM), a cold-start first fix takes roughly **30 seconds to several minutes** outdoors ([Ignion](https://ignion.io/blog/time-to-first-fix-ttff/); [Wikipedia TTFF](https://en.wikipedia.org/wiki/Time_to_first_fix)). A-GPS normally cuts this to seconds by downloading orbit data over the cellular network ([Swift Navigation](https://www.swiftnav.com/glossary/what-is-time-to-first-fix)). No measured airplane-mode TTFF for smartphones was found. Accuracy of about 3–5 m in open sky on L1-only budget chips is background knowledge, not a verified figure. Two design rules follow. Ask users to open the app and get a fix *before* the shutdown or procession, so ephemeris data is warm. And show every position's **accuracy and age**, never a bare dot.

The radio choice comes down to one question: which radio is on every cheap Pakistani Android, works without pairing dialogs, and keeps running in the background? The comparison below draws on Android documentation where marked; the rest is engineering inference.

| Option | Works fully offline | Multi-hop | Payload | Availability on low-end PK phones | Fatal weakness for LOSTLINK |
|---|---|---|---|---|---|
| **BLE legacy advertising + scan** | Yes | App-level relay (Bitchat style) | **31 B per packet** ([README](https://unpkg.com/munim-bluetooth-peripheral@0.4.4/README.md)) | Near-universal scan. Advertising missing on some chips: check `getBluetoothLeAdvertiser() != null` ([WebBluetoothCG](https://github.com/WebBluetoothCG/ble-test-peripheral-android/issues/67)) | Tiny payload; 5 scan starts per 30 s throttle ([Punch Through](https://punchthrough.com/android-ble-scan-errors/)); OEM battery killers |
| BLE extended advertising / Coded PHY | Yes | App-level | Up to ~1,650 B chained ([AOSP](https://source.android.com/docs/core/connect/bluetooth/ble_advertising)) | API 26+, **share of budget phones supporting it is unknown** | Can't be the baseline. Coded PHY's 527 m–1.3 km range figures come from dedicated radios, not phones ([Nordic](https://blog.nordicsemi.com/getconnected/tested-by-nordic-bluetooth-long-range); [Rutronik](https://www.rutronik.com/fileadmin/Rutronik/Downloads/printmedia/products/06_wireless/bluetooth5.pdf)) |
| Wi-Fi Aware (NAN) | Yes, "without any other type of connectivity" ([Android](https://developer.android.com/develop/connectivity/wifi/wifi-aware)) | No (app-level only) | ~255 B discovery messages | **No official device list exists**; likely absent on many budget MediaTek/Unisoc builds (inference) | Needs Wi-Fi + Location on; can't coexist with Wi-Fi Direct on some devices |
| Wi-Fi Direct | Yes | No | Large | Broad; ~16–20 Mbit/s measured on Galaxy A10s ([arXiv](https://arxiv.org/abs/2604.07889)) | Group-owner star topology plus a system invite dialog (background knowledge); bad for silent beaconing |
| Google Nearby Connections | "Fully-offline" ([Google](https://developers.google.com/nearby/connections/overview)) | **None documented** | 32 KB bytes payload | Needs Google Play services; fails on Huawei phones without GMS | Mycel reports 3+ device clusters "can be unstable", 2–5 s handshakes, needs watchdogs ([Mycel](https://ethene.github.io/mycel-docs/how-it-works/nearby-stack)) |
| Wi-Fi RTT / UWB | Yes | No | Ranging only | RTT needs vendor HAL ([AOSP](https://source.android.com/docs/core/connect/wifi-rtt)); UWB only on flagships such as S25+/Ultra and Pixel Pro ([Wikipedia](https://en.wikipedia.org/wiki/List_of_UWB-enabled_mobile_devices)) | Irrelevant to the target phones |
| Web/PWA (Web Bluetooth) | — | — | — | — | **Cannot advertise**; browser is GATT client only ([BLEFYI](https://blefyi.com/guide/web-bluetooth/)) |

The decision follows from the table. **Connectionless BLE advertising is the only transport that is universal, needs no pairing, and runs inside a `location|connectedDevice` foreground service** ([Android FGS types](https://developer.android.com/develop/background-work/services/fgs/service-types)). Nearby Connections looks attractive because it is the fastest way to a two-phone demo. But it has no relay, it adds a Play services dependency that undercuts the cheap-phone claim, and a demo stuck on "connecting…" loses Functionality points. Wi-Fi Aware and extended advertising belong behind a runtime capability probe as optional upgrades. Logging which phones support them would itself be a small contribution, because no such data exists for Pakistani-market models.

Pay for honesty about range. Phone-to-phone BLE range is not verified by any phone-specific study in the research. Sources give 10 m (Briar), 10–30 m and 30–50 m (Mycel's own tables disagree), and Google's "~100 m" for Nearby ([Nearby strategies](https://developers.google.com/nearby/connections/strategies)). In a dense crowd, bodies absorb 2.4 GHz strongly. Give the pitch a range of "tens of metres per hop, measured X m on our phones" and fill X in on hack day.

## At least six apps and ten hackathon projects already do the core idea

The competitor research leaves no room for an originality claim on the concept itself.

| Product | Live group positions | Meet point | SOS | Multi-hop / store-and-forward | Notable gap |
|---|---|---|---|---|---|
| **Bitchat** ([repo](https://github.com/permissionlesstech/bitchat)) | Opt-in encrypted "Crew Radar" GPS pins, RAM-only with TTL | Not stated | Not stated | 7 hops + courier store-and-forward | Chat-first; Crew Radar on Android unconfirmed; rotating peer IDs listed as future work ([whitepaper](https://raw.githubusercontent.com/permissionlesstech/bitchat/main/WHITEPAPER.md)) |
| **MoshGrid** ([repo](https://github.com/gagangulyani/moshgrid)) | Compass by direction + distance | Yes, relayed | Hold-3-s Help with location, resent until delivered | Yes | No separation alert; Android only; 0 stars |
| **Muster** ([repo](https://github.com/aditipolkam/muster)) | Yes, on offline maps | Leader-only | Not mentioned | Yes, via Offline Protocol SDK (AGPL + commercial, includes internet relay) | No SOS or separation alert; 2 stars |
| **20.07** ([repo](https://github.com/karmaNeggs/20.07)) | Radar by bearing/distance; hop-count fallback | Not stated | Priority distance-vector SOS | Yes, including non-member relays; no Play services | Passive "last seen" list only; author admits no crowd-scale test, OEM kills, no forward secrecy |
| Offlink / OSHI ([Play](https://play.google.com/store/apps/details?id=com.offlink&hl=en_US); [site](https://oshi-messenger.com/oshi-for-hiking)) | Per search snippets | ? | ? | OSHI: up to 5 hops (snippet) | **Unverified**: listings could not be fetched |

The bigger names don't compete directly. Briar and Bridgefy are chat-first, and Bridgefy's security record is poor ("Breaking Bridgefy, again", 2022) ([Kaspersky](https://www.kaspersky.com/blog/mesh-messengers/54192/)). FireChat (shut down 2018) and Serval are dead ([RSF](https://resources.rsf.org/need-to-communicate-while-offline-try-a-mesh-messaging-app/)). Google Find Hub "requires cell service or internet connection", and its friend location sharing requires internet ([android.com](https://android.com/learn-find-hub/)). In these products "offline finding" means the lost device is offline, not the people looking for it. Apple satellite SOS is **not available in Pakistan** ([MacRumors](https://www.macrumors.com/2026/07/23/emergency-sos-via-satellite-two-more-countries/)). LoRa hardware such as Meshtastic would be banned by the brief's "no custom hardware" rule anyway.

Hackathon prior art is dense. One Devpost search returned Anchor Mesh, Meshnet, CrisisNet, SUAR, HOPP, Mercury, SquadSync, tin cans, an unhoused-communication mesh, and Safe House, all offline BLE mesh projects with SOS and/or location ([Anchor Mesh](https://devpost.com/software/anchor-mesh); [SUAR](https://devpost.com/software/suar); [SquadSync](https://devpost.com/software/squadsync); [Meshnet](https://devpost.com/software/meshnet)). Whether any of them won was not checked. Assume at least one judge has seen this pitch before.

Real-world demand appears in download spikes, not in sustained use. Nepal logged about **48,781 Bitchat installs on 8 September 2025** during its social-media ban ([Cointelegraph](https://cointelegraph.com/news/48000-nepalis-install-jack-dorseys-bitcoin-amid-protests)). Bridgefy passed one million downloads in Myanmar after the 2021 coup ([Express Tribune](https://tribune.com.pk/story/2282459/entertainment)). One analyst flags a "retention bottleneck in mesh messaging" ([Sacra](https://sacra.com/chat/h/a826744b-f8fe-4259-99bf-b971ff17dff4/)). **No evidence was found of Pakistanis using any mesh app during shutdowns.** That leaves a gap, not proven demand. Ahead of its November 2024 protest, PTI asked for Starlink rather than mesh apps ([Geo](https://www.geo.tv/amp/576020-nov-24-protest-pti-urges-elon-musk-to-provide-starlink-in-case-of-internet-shutdowns)). India moved in 2026 to take down Bitchat, Briar and Bridgefy ([Rest of World](https://restofworld.org/2026/india-github-geoblock-jack-dorsey-bitchat/)), a regional regulatory warning. PTA's 2020 statement that registration is required for "any mode of communication in which communication becomes hidden or encrypted" ([Dawn](https://www.dawn.com/news/1563843)) is a grey-area risk for anything pitched as encrypted anti-censorship chat.

### The positioning line to use on stage

Name the competitors before the judges do: *"Bitchat, MoshGrid, Muster and 20.07 proved that phones can relay positions over Bluetooth. LOSTLINK is not another mesh messenger. It's a consent-only family headcount for the shutdowns Pakistan announces every Muharram. It cannot touch the internet, because it has no internet permission. It runs on a Rs 15,000 Infinix without Google services, and it tells you who has dropped out of range before you notice they're gone."*

Every clause in that line has to be true of the build, and each one is narrower than "first offline mesh":

| Claim | Who already has it | How LOSTLINK differs (honestly) |
|---|---|---|
| **No INTERNET permission in the manifest** | Bitchat routes via Nostr; Muster's SDK includes internet relay; 20.07 has an optional Nostr bridge (off by default) | Anyone can verify it in the manifest, and it backs the privacy claim. It is a design choice, not an invention |
| **Proactive separation alert + headcount ("11/12 here; Ali out of range 4 min, last 220 m NE via Sara")** | 20.07 has a passive last-seen list; MoshGrid has none | The strongest real feature gap found. A small feature, but it is the user's actual moment of need |
| **Urdu UI, large text, compass-first (no map required)** | None found | Localisation is not innovation, but it is constraint fit for older or low-literacy users |
| **Connectionless advertising, no GATT, rotating group tag** | Bitchat uses GATT connections and lists rotating IDs as future work | Simpler and more resistant to tracking, but weaker crypto (see the security section) |
| **Runs without Google Play services** | 20.07 also does | Parity, not differentiation. Say "like 20.07" if asked |
| **Measured numbers on a low-end phone** | No competitor publishes field metrics | The cheapest way to stand out, and it feeds the Lean Machine award directly |

Things to avoid saying: "first", "world's only", "saves lives", "replaces 1122", "anti-censorship", and any range figure you did not measure.

## Architecture: one 24-byte beacon, gossiped by everyone

The design follows the Jugaad brief's "do one thing well" rule. Each phone keeps a table holding the **freshest beacon per member** and rebroadcasts it. This is a bounded form of epidemic routing ([Vahdat & Becker](https://cseweb.ucsd.edu/~vahdat/papers/epidemic.pdf)). Plain epidemic routing becomes "prohibitively expensive" because duplicates multiply. Here the state is capped at one record per member, so a 40-person group's full table is about 1 KB. Spray-and-wait ([Spyropoulos et al.](https://dblp.uni-trier.de/rec/conf/sigcomm/SpyropoulosPR05.html)) solves unicast delivery, which this problem doesn't need. The parameters come from Bitchat's production whitepaper: TTL 7 (capped at 5 in dense graphs), a 1,000-entry LRU dedup set with 5-minute expiry, 10–220 ms relay jitter, and a peer counted as reachable for 60 s after last contact ([Bitchat whitepaper](https://raw.githubusercontent.com/permissionlesstech/bitchat/main/WHITEPAPER.md)). **Borrow the parameters, not the code.** Bitchat's license is shown inconsistently as public domain and GPL-3.0, and the brief disqualifies plagiarism. Credit it as inspiration.

**Offline positioning.** The phone reads GNSS through framework `LocationManager`, not Fused Location, to avoid any Play services dependency. Distance and bearing come from `Location.distanceBetween()`. The arrow angle is the bearing minus the device heading from the rotation-vector sensor. When the magnetometer is missing or uncalibrated, fall back to text ("240 m North-East"). A manual "I'm at the sabeel near gate 3" pin covers phones that never get a fix indoors. No map tiles are needed. A MapLibre PMTiles extract ([MapLibre](https://maplibre.org/flutter-maplibre-gl/advanced/pmtiles/)) is a stretch goal that adds tens of MB, which works against Lean Machine.

**Beacon format (legacy 31 B advertisement, about 24 B usable after the manufacturer-data header).** The layout below fits in 23 B. It is a design inference, not a sourced spec:

| Field | Bytes | Notes |
|---|---|---|
| version/type | 1 | beacon, SOS, meet-here, cancel, roster |
| groupTag | 2 | `HMAC(K_tag, floor(t/10 min))`; rotates every 10 min, so outsiders cannot link it over time |
| memberIdx | 1 | encrypted; assigned at QR join |
| seq | 2 | monotonic per origin, persisted; freshness = last-writer-wins |
| lat, lon | 4 + 4 | int32 × 1e-7° |
| accuracy | 1 | log-scaled metres |
| fix age | 2 | minutes, relative (relays add holding time); avoids needing synced clocks |
| battery + flags | 1 | battery 0–15, SOS, paused, meet |
| hop | 1 | outside the MAC so relays can increment it |
| MAC | 4 | truncated HMAC |

**Mesh relay.** In practice each phone has a single advertising slot (Bitchat had to add single-slot support for some phones ([PR #1097](https://github.com/permissionlesstech/bitchat-android/pull/1097))). So each phone round-robins its advertisement about once a second: its own beacon first, then the stalest-but-relayable members with hop < MAX, with SOS always first. With 40 members, a full cycle takes 40 seconds per relay, so the scheme works well at family scale (3–12) and degrades at tour-group scale. State that limit. Run the scanner continuously with a ScanFilter on the manufacturer ID inside the foreground service. Do not start and stop scans in a loop, because Android silently blocks more than 5 scan starts per 30 s ([Punch Through](https://punchthrough.com/android-ble-scan-errors/)).

**Store-and-forward comes free with this design.** A phone that walks away still holds everyone's last-known beacons and re-advertises them when it meets the group again. SOS and meet-here are **events** rather than state. They get their own `(origin, eventSeq)` ID, priority relay, a 60-minute lifetime, a 256-entry seen-set, and an explicit cancel event so a stale SOS does not circulate forever. Each entry in the UI reads like this: *"Ali — 240 m NE — fix 3 min ago — via Sara (2 hops)."* It turns grey after 10 minutes and red "last known" after 30.

**Separation alert (the one novel-ish feature).** On each member's phone, raise an alert when a member's freshest beacon is older than N minutes (configurable, default 3), or when distance exceeds a radius the group leader sets. The leader view shows a headcount such as "11/12". A member who pressed Pause shows as "paused by user", not "lost". The paused flag is broadcast once, so the group doesn't panic.

## Consent is the architecture, not a settings page

The brief's "Respect the Data" rules are blunt: collect only what is needed, never store sensitive data in plaintext, never hardcode credentials, **"Never let one user see another user's data… 'It's just a demo' is not an acceptable answer"** [Softcom '27 Jugaad 2.0 brief, p.4]. A location app is exactly what judges will probe on this. The consent model therefore has to be part of the build itself:

Joining requires **physical presence and an explicit action**. The host's phone generates a random 16-byte group key on the device and shows it as a QR code (`lostlink://join?v=1&g=…&n=…&i=…`). A person joins only by scanning it themselves. There is no remote invite, no "add member" by phone number, and no way to enroll a phone silently. Visibility is **symmetric**: you can see only people who can also see you, and the member list on every phone is identical. Sharing is always visible. Android requires a persistent foreground-service notification, which doubles as the consent indicator. A large "Sharing ON / PAUSED" toggle and a "Leave group" button (which wipes the key) are on the main screen. Group sessions **expire by default after 24 hours**, and the encrypted trip log is deleted with them. There is no hidden mode, no remote-activation command, and no feature for tracking non-members, tags, or phones that did not join. Without the INTERNET permission, location physically cannot leave the radio neighbourhood.

On the crypto side, HKDF derives `K_enc`, `K_mac` and `K_tag` from the group key. The body is encrypted with AES-CTR using a derived IV, followed by a 4-byte truncated HMAC, all through the JDK's `javax.crypto` with no extra dependency. The key and the trip log sit under an Android Keystore-wrapped key. Apps cannot read hardware MAC addresses on Android 10+ ([Android 10 privacy](https://developer.android.com/about/versions/10/privacy/changes)), and BLE pairing data is visible to all apps ([Android BLE](https://developer.android.com/develop/connectivity/bluetooth/ble/ble-overview)). That is why the app carries its own identity layer instead.

**State the honest threat model in the document.** The QR code works like a house key: whoever holds it can track the group, so share it only face to face. A 32-bit MAC filters casual forgeries, but a determined attacker can brute-force it. There is no forward secrecy, and removing a member means creating a new group. It is a group-key MAC, so it proves group membership, not which individual sent a beacon. Phones with extended advertising can carry full AES-GCM tags and should. Whether every OEM Bluetooth stack randomises the advertiser address for non-connectable advertising was **not verified**. Frame encryption in the pitch as *protecting families from strangers*, never as evading the state. That framing addresses the PTA "encrypted communication" grey zone and India's 2026 crackdown on mesh apps.

### What accessory tracking cannot do

A request that will come up is "track my child's AirTag-style tag" or "track grandma who has no phone". The honest answer is that the brief bans custom hardware [brief p.4]. Commercial tags rely on crowd networks (Find My, Find Hub, SmartThings Find), and the owner can only see their location over the internet ([Google Find Hub](https://support.google.com/android/answer/14796936?hl=EN-GB)). Their broadcasts use rotating, encrypted identifiers that a third-party app cannot resolve without the owner's keys. Apple and Samsung behaviour is background knowledge, not verified this session. At most, a group phone that hears a known tag could attach *its own* GPS fix and an RSSI-based "near me" hint, which gives proximity, not position. Even that is the same capability a stalker would want, so it contradicts the consent design. **Leave tags out of scope.** For family members without smartphones, the honest answer is "hand them an old Android phone with the app installed". The 28% borrowed-phone figure among women internet users points to this pattern. Name the coverage gap on the limits slide.

## Kotlin wins the framework choice, even for a React developer

The deciding requirement is **BLE advertising with custom manufacturer data, plus raw scan-record access, inside a foreground service**. The options for a TypeScript-strong builder are thin:

| Option | Advertise + raw scan | APK / dependencies (Lean Machine) | 13-hour risk |
|---|---|---|---|
| **Kotlin native, Views, no Compose** | Direct framework APIs | Smallest; target 1–3 MB, then measure | Medium: new language, but small surface (~600–900 lines) and AI-assisted |
| Capacitor + React UI + hand-written local Kotlin plugin (~150 lines) | You write it anyway; `@capacitor-community/bluetooth-le` is central-only ([npm](https://www.npmjs.com/package/@capacitor-community/bluetooth-le)); Capawesome peripheral is paid ([Capawesome](https://capawesome.io/docs/blog/announcing-the-capacitor-bluetooth-low-energy-plugin/)) | WebView + JS bundle, larger | Medium-high: two worlds plus bridge bugs |
| React Native / Expo | Early or small libraries (`react-native-ble-advertiser` is "very early" ([npm](https://www.npmjs.com/package/react-native-ble-advertiser))) | Large runtime | High: Gradle, new-architecture and library maturity issues |
| Flutter | `nearby_connections` is Android-only, ~21 months stale ([pub.dev](https://pub.dev/packages/nearby_connections)) | Large engine | High: Dart plus native anyway |
| PWA | Impossible: no advertising | — | Disqualifying |

Every hard part (advertiser, scanner, LocationManager, SensorManager, foreground service, Keystore) is a native Android API in every framework, so a wrapper adds bridge bugs and megabytes and saves almost nothing. **Build the app in Kotlin with plain Views.** Put the team's React/TypeScript strength into the mandatory deployment: a Vercel landing page that serves the signed APK with a SHA-256 checksum, a QR code to download it, a three-step sideload guide, the privacy and limits text, and, if there is time, a client-side viewer that decrypts an exported trip log with WebCrypto and never uploads it. The deployment rule reads "web server, cloud platform, or mobile store" [brief p.5]. An APK sitting only on GitHub Releases arguably doesn't meet it, and a Play Store listing can't happen in 13 hours. **Confirm with the organisers at hour 0** that a hosted APK counts. Capacitor is the fallback only if nobody on the team will touch Kotlin. Even then, the radio and crypto live in one local Kotlin plugin.

## The 13-hour plan stakes everything on a hour-4 radio milestone

Bring **at least three physical Android phones** (ideally five) that have already passed the `getBluetoothLeAdvertiser() != null` check, plus one old Android 8–10 phone with 2–3 GB RAM as the Lean Machine "lowest-spec device". The time estimates below are judgment, not sourced, and assume AI-assisted Kotlin.

| Hour | Work | Exit check |
|---|---|---|
| 0:00–0:30 | Answer the brief's four questions (user = a family of five at an Ashura procession during the announced 8am–10pm shutdown; moment = a child or grandparent drifts away; success = arrow, distance and "I'm OK" within 2 minutes). Ask organisers about APK deployment. Empty Kotlin project, permission screen. | App installs on 3 phones |
| 0:30–2:00 | Legacy non-connectable advertiser with manufacturer data; continuous filtered scanner; hard-coded bytes. | B shows raw bytes from A and C |
| 2:00–3:30 | Beacon codec, LocationManager GPS, member table with last-writer-wins; list screen (name, arrow, distance, age, hops). | Live single-hop positions on 3 phones |
| 3:30–4:30 | Round-robin relay, hop increment, MAX_HOP, seq dedup; test with `ADVERTISE_TX_POWER_ULTRA_LOW` and physical separation. | **C shows A "via B, 2 hops" or the project is cut down to single-hop** |
| 4:30–6:00 | QR join (on-device key, deep link), HKDF, AES-CTR + truncated HMAC, rotating groupTag. | A non-member phone sees only noise |
| 6:00–7:00 | SOS and Meet-here events, full-screen alert + vibration, cancel; 1-byte preset messages ("I'm OK", "Wait for me"). | SOS from A alarms on C via B |
| 7:00–8:00 | Foreground service, Pause/Leave, 24 h expiry, encrypted log, battery % in beacon, Active/Saver modes, compass heading. | Runs 5 minutes with the screen off |
| 8:00–9:00 | **Separation alert + headcount**, Urdu `values-ur`, large text, grey/red ageing. | Alert fires when B walks out of range |
| 9:00–10:00 | Permission edge cases (Android 8/10/12/14), Bluetooth-off handling, low-end phone test; **measure Lean Machine numbers**. | Numbers recorded |
| 10:00 | **Feature freeze** | — |
| 10:00–11:00 | Vercel landing page + APK + GitHub Release + checksum (React/TS). | URL works from a phone |
| 11:00–12:15 | Record a 5–10 min video; write the technical brief (user, constraint, protocol table, threat model, metrics, limits, credits). | Video uploaded |
| 12:15–13:00 | Buffer; README; credit Bitchat parameters as inspiration; submit. | Submitted |

The cut order, if behind schedule: compass heading, then Urdu, then battery modes, then the web viewer. The separation alert stays, because it is the differentiator. If multi-hop does not work by hour 5, ship an honest single-hop version and say "relay designed, not demonstrated". Do not fake it.

### Demo script (video and live)

The demo opens with the problem in about 45 seconds. One slide shows the 2024 Ashura suspension list and the line "calls and SMS may also be affected". The presenter says: "Every Muharram, Pakistan announces that phones will go dark in dozens of districts. Families still walk in crowds of thousands."

The constraint is then made visible, about 30 seconds. On camera: remove the SIM cards, turn on airplane mode, turn Bluetooth back on, and show that the manifest contains no INTERNET permission.

Join comes next, about 45 seconds. The "mother" phone shows a QR code. The "son" and "grandfather" phones scan it, and the presenter says: "No account, no server. The key never leaves these three phones."

The relay follows, about 90 seconds. Phones A and C are placed at opposite ends of the hall with B in the middle, all at ultra-low transmit power. C's screen shows "A — 18 m NE — via B, 2 hops". If the room is too small, switch on the clearly labelled "ignore direct from A" debug toggle and say so on stage. A hidden simulation must never be presented as live.

Store-and-forward and the separation alert take about 90 seconds. B walks away. On C, A's entry turns grey ("last seen 1 min ago via B"), the separation alert fires, and the headcount drops to 2/3. B walks back and everything refreshes.

SOS takes about 45 seconds. A presses SOS. C, reached through B, gets a full-screen alert with vibration. A cancels it, and the cancel event propagates.

Consent takes about 30 seconds. A presses Pause, and the others see "paused by user", not "lost". A non-member phone running a BLE scanner shows only rotating noise.

Limits and metrics close the demo in about 60 seconds. The presenter says: "Not an emergency service. Range is about X m per hop, measured. It doesn't cover family members without smartphones. Android only." Then show the Lean Machine table and name Bitchat, MoshGrid, Muster and 20.07, explaining what LOSTLINK does differently.

Keep a real recording of an earlier successful run as backup, labelled as a recording, and a spare phone pre-joined to the group. Warm up GPS outdoors before the demo, because indoor fixes often fail.

### Lean Machine numbers to measure, not estimate

| Metric | How to measure | Target (to verify) |
|---|---|---|
| APK size | `app-release.apk` with R8 + resource shrinking; APK Analyzer | ~1–3 MB (estimate) |
| Memory | `adb shell dumpsys meminfo <pkg>` PSS during an active mesh | Report as measured |
| Dependencies | Gradle dependency list | AndroidX core + optional zxing-core (~0.5 MB) only; no Play services |
| Internet bytes | Manifest has no INTERNET permission; Settings → Data usage shows 0 B | **0 B, provable** |
| Radio airtime | 31 B × 1 beacon/s ≈ 2.7 MB/day of air, zero cost to the user | Calculated, then confirmed by log |
| Battery | % per hour in Active vs Saver on the cheapest phone | No published baseline exists; measure |
| Lowest-spec device | Model, Android version, RAM | Android 8–10, 2–3 GB phone |
| Per-hop latency / delivery | Timestamps in debug log across A→B→C | No competitor publishes this; it would be original data |

### Top risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| A cheap phone can't advertise, or has only one advertising slot | Medium | Probe at startup; listener-only mode still shows everyone; pre-check the demo phones |
| OEM battery killers (Xiaomi, Oppo, Vivo, Infinix/Tecno) kill the service | High in real use; low in the demo | Foreground service, continuous scan, battery-optimisation whitelist prompt; disclose it the way 20.07 does |
| No GPS fix indoors on demo day | High | Pre-warm outdoors, show fix accuracy and age, manual pin |
| Multi-hop not visible in a small room | Medium | Ultra-low TX power, separate rooms, disclosed debug toggle |
| Android permission maze across 8/10/12/14 | High | One permission screen built at hour 0:30, tested on every OS version available |
| Judges dismiss it as "another Bitchat" | **High** | Name the competitors first; lead with the separation alert, zero-internet manifest and measured numbers |
| Deployment rule judged unmet | Low-medium | Vercel-hosted APK, confirmed with organisers at hour 0 |
| Pitch overclaims safety (disqualifier) | Medium | Limits slide; no "saves lives"; no pilgrim or Swat misuse |
| 24-byte crypto too weak under questioning | Medium | Explain the 32-bit MAC trade-off openly; full GCM on extended-advertising phones |

## Conclusion

The decision turns on the rubric, not on originality. With novelty worth only 15%, a familiar idea "executed in a distinctly clever way" [brief p.5] can still win if the constraint is visible to the point of absurdity: SIMs out, airplane mode on, no INTERNET permission in the manifest, a Rs 15,000 phone, and a relay that judges can see working through a person standing in the middle of the room. LOSTLINK's real contribution is not the mesh, which Bitchat commoditised, but the turn from *chat* to *headcount*. The question a separated family actually asks is "who is missing, and which way are they?", and only one competitor answers it even passively. Measured per-hop latency, delivery and battery data from budget Android phones would be something none of the six competitors has published.

**GO**, under three conditions: three or more advertising-capable Android phones in hand at hour 0, willingness to write the radio core in Kotlin, and discipline to cut down to single-hop rather than fake a relay if the hour-4 milestone slips. **NO-GO** if the team has fewer than three suitable Android phones, plans to target iPhones or a PWA, or wants to pitch the project as anti-censorship messaging. That framing collides with PTA's encrypted-communication language and the regional crackdown, and it invites the comparison with Bitchat that LOSTLINK loses.
