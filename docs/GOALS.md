# Goals and targets (2026-12-05)

Every target has a way to prove it. A target without a measurement is not met.

## 1. Golden rules (never cut)

1. Offline is the default — core works in airplane mode with no SIM. Internet is a bonus rung.
2. Consent — in-person join; everyone sees everyone; pause + leave always on screen; auto-expiry.
3. Never fake — every position shows its age and route; estimates say "estimated"; no simulated dots shown as live.
4. No "sent ✓" without evidence — receipts for SOS, ring, roll call.
5. Urgent first — SOS relayed before anything else.
6. One tiny packet on every rung — one codec.
7. Always encrypted — relays and servers see ciphertext only.
8. Light — no map tiles, no analytics SDKs; honest battery numbers.
9. A family-safety tool — not a messenger, not anti-censorship.
10. Never claims to replace 1122.

## 2. Hackathon targets (must be true at submission)

| # | Target | Proof |
|---|---|---|
| H1 | Phone A shows phone B within 10 s of both opening the app, airplane mode | Stopwatch on video |
| H2 | **C shows A "via B, 2 hops"** when A and C are out of direct range | Live demo + log |
| H3 | Separation alert fires ≤ template minutes + 15 s after last beacon | Journey test J6 + live |
| H4 | SOS reaches every phone in range ≤ 5 s per hop, with ACK back | Journey test J8 + live |
| H5 | Join by QR and by spoken code, offline | Journey tests J2, J3 |
| H6 | Two groups in one room never see each other | Journey test J14 |
| H7 | Pause shows "paused", leave wipes data, group expires at 24 h | J11, J12 |
| H8 | Roll call shows here / delivered-no-reply / not reached | J9 |
| H9 | Urdu, English, Roman Urdu; Day / Night / Sunlight; contrast pairs pass | Design-system screen |
| H10 | Deployed: Vercel page serving the APK + SHA-256 | URL |
| H11 | Video shows it working under the constraint (airplane mode, no SIM); a non-team user joins without help (our choice) | Video |

## 3. Lean Machine metrics (measure, then report)

| Metric | Target | How |
|---|---|---|
| APK size | ≤ 8 MB (stretch ≤ 5 MB) | `ls -l app-release.apk` |
| Runtime deps | Capacitor core only; no Play Services, no analytics | Gradle dependency list |
| Network bytes in T0 | 0 | Android data usage screen, airplane mode |
| Battery | ≤ 8 % per hour, screen off, sharing on | Battery stats over 1 h |
| Per-hop latency | ≤ 3 s median | Log timestamps |
| Lowest device tested | Android 8+, 2 GB RAM | Name the model |
| Range per hop | Measured indoor + outdoor | Range test screen |

## 4. Quality bar (POS discipline)

- A journey is **done** when its test passes through the App API door on SimAir (JVM), then is smoke-tested on phones.
- Domain has 100 % branch tests for codec, seal/open, freshness, relay policy, separation rule, spoken code.
- No `android.*` import in `:core`; no logic in the plugin class; no SQL outside the store adapter.
- No hard-coded UI text; no hard-coded keys; no plaintext group key on disk (Keystore-wrapped).

## 5. Product goals after the hackathon (tiers)

See `ROADMAP.md`. In short: V1 family app → V2 organiser mode + ladder (SMS, internet bridge) → V3 platform
(organiser dashboard, NGO deployments, community relay, iPhone via BLE).
