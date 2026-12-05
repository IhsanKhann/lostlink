# CLAUDE.md

Working rules for agents in `C:\Users\7480\Desktop\Giki_Hackathon\lostlink`: LOSTLINK, a consent-only group headcount
and finder that works with no internet and no SIM. Created 2026-12-05 for Softcom '27 (ACM GIKI), Jugaad 2.0 track.
Discipline borrowed from `D:\pos-platform` (layers, doors, journey tests); nothing here depends on that repo.

## Source documents

| Document | Role |
|---|---|
| `docs/ROADMAP.md` | **Start here.** Connectivity tiers, product tiers, hackathon waves W0–W7, cut order, open forks |
| `docs/BRIEF.md` | Every decision so far + the evidence (need, competitors, range, commercial) |
| `docs/ARCHITECTURE.md` | Target layers, doors D1–D6, wire format, three isolation locks, repo layout |
| `docs/JOURNEYS.md` | Golden paths J1–J17 and the test that proves each. **A journey is done when its test passes through the door** |
| `docs/GOALS.md` | Golden rules, hackathon targets H1–H11, Lean Machine metrics, quality bar |
| `docs/DEMO_SCRIPT.md` | Live stage script, audience participation, fallbacks, video, clearance questions |
| `docs/reference/prototype_v2.html` | Clickable UI — the v1 screen scope. Deep links: `#map&theme=dark&lang=ur&tpl=rescue` |
| `docs/reference/RESEARCH_REPORT.md` | Sourced research (competitors, Pakistan evidence, radios) |

## Golden rules

See `docs/GOALS.md §1`. Short form: offline default · consent · never fake · no "sent" without evidence · urgent first ·
one packet everywhere · always encrypted · light · family-safety not messenger · never replaces 1122.

## Engineering rules

- **Layers point down only.** `:core` is plain Kotlin/JVM: no `android.*`, no Capacitor. Adapters live in `:app`.
- **Logs, not mutable state.** `sightings` and `events` are append-only; `roster` is a rebuildable projection.
- **One use case = one store transaction = one log entry.**
- **Coordinates as int32 × 1e-7°** on the wire and in storage. Never floats on the wire.
- **IDs:** member index + per-origin `seq`; events `(origin, eventSeq)`. Never timestamps as IDs.
- **Templates are data** (`Templates.kt`), not branches in code.
- **No hard-coded UI text** — ur / en / roman-ur catalogues; RTL via logical CSS properties; digits in `.num`.
- **Secrets:** group key generated on device, wrapped by Android Keystore; nothing hard-coded; no plaintext key on disk.
- **SimAir is a test adapter.** Never present simulated positions as live in the UI, the demo or the video.

## Stack

- Core: Kotlin (JVM module `:core`), kotlinx-coroutines; JUnit 5 for domain + journey tests.
- Android: Capacitor 9.1 app, `:app` module with BleAir, GnssPositioner, foreground service, Keystore, SQLite.
- UI: TypeScript (Vite) in the Capacitor WebView, ported from prototype v2; POS design tokens.
- Site: static Vercel page (APK + SHA-256 + guide + trip-log viewer).
- Toolchain lives on **D:** (`D:\lostlink-toolchain`) — C: is nearly full. Load it with `. .\scripts\env.ps1`.

## Commands

| Command | What it does |
|---|---|
| `powershell -ExecutionPolicy Bypass -File scripts\setup-toolchain.ps1` | W0: install JDK 21 + Android SDK into `D:\lostlink-toolchain` (no admin, no global env changes) |
| `. .\scripts\env.ps1` | Put JAVA_HOME, ANDROID_HOME, platform-tools on PATH for this shell |
| `powershell -File scripts\doctor.ps1` | Check toolchain + connected phones |
| `cd apps\mobile\android; .\gradlew :core:test` | Domain + journey tests on SimAir |
| `cd apps\mobile; npm run build; npx cap sync android` | Build the web UI into the app |
| `cd apps\mobile\android; .\gradlew :app:installDebug` | Install on every phone connected by USB |
| `adb logcat -s LostLink` | Read the app's log |
