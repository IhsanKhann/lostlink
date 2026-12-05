# LOSTLINK

**Find your people when the network is off.** A family headcount that works with no internet and no SIM, phone to phone over Bluetooth.

**Download (Android 8+):** https://lostlink-pk.vercel.app · direct: https://lostlink-pk.vercel.app/download ·
[GitHub Release](https://github.com/IhsanKhann/lostlink/releases) (same file, same SHA-256)

Softcom '27 Hackathon (ACM GIKI) · Track: **Jugaad 2.0**

---

## The problem

Pakistan switches mobile networks off on purpose: on 9th and 10th Muharram, during protests and elections. Floods
and power cuts take them down without warning. That is exactly when families are in the biggest crowds of the year. When
the network dies, a child who drifts ten metres away in a procession is gone: no call, no SMS, no WhatsApp.

## Who it is for

A mother walking the 10th Muharram procession with her two children and her father, each carrying an ordinary Android
phone, while the mobile network is switched off. Also: school trips, tour groups, rescue volunteers and convoys, the
same need in different crowds.

**The constraint we designed around:** no internet, no SIM signal, no account, on a budget Android phone.

**The single moment it is useful:** the moment someone is no longer next to you, *before you have noticed*.

**Success after two minutes:** the group is joined by a spoken code, and everyone sees everyone as *Online*.

## What it does

| | |
|---|---|
| **Join without internet** | One person creates a group and reads out four words and two digits (or shows a QR). Nobody can add you; you join in person. |
| **Who is here** | Every phone shows who is near, when each person was last heard, and where (distance and direction, with GPS accuracy and age). |
| **Separation alert** | If someone is not heard for the group's time window, every phone buzzes with their name and last known place. If *your own* Bluetooth is off, it does not blame them. |
| **SOS with receipts** | Hold SOS for 2 s; every phone in range is alerted, and you see who received it and who is coming. |
| **Roll call** | One tap: here / got it but no reply / not reached. |
| **Relay** | Every phone repeats the group's packets, so range is hops × Bluetooth range (proven in the simulated-radio tests; field test with 3+ phones in progress). |
| **Consent** | Pause sharing at any time (others see "Paused", not "Lost"); leaving deletes the group from the phone; groups expire after 24 h. |

Urdu, English and Roman Urdu. Day, Night and high-contrast Sunlight themes. Large touch targets.

## How it works (the Jugaad)

- **Bluetooth Low Energy advertising**, the same radio that makes earbuds pair, carries one 24-byte encrypted packet per
  person per second. No pairing, no connection, no Wi-Fi, no internet, no server.
- **Encrypted:** a key derived from the group's secret. Phones outside the group, including relays, see only noise; two
  groups in one room never see each other.
- **GPS works without internet**, so positions are real when outdoors. Indoors the app says "no position" instead of
  inventing one.
- **Spreads without internet:** after one phone downloads it, the APK goes phone to phone by Quick Share.
- **Honest by design:** a live proof strip shows airplane mode, the network state and the bytes this app has used,
  read from Android itself.

## Measured

| | |
|---|---|
| APK size (release) | **1.75 MB** |
| Internet data used in a group session | **0 bytes** (Android per-app counter, shown live in the app) |
| Runtime dependencies | Capacitor core + androidx; no Google Play Services, no analytics, no map tiles |
| Tested on | Motorola and Xiaomi Mi Note 10 Lite (Android), 2–3 phones |

## What it does NOT do

- Android only (no iPhone yet).
- Range is Bluetooth range per hop (tens of metres in a crowd, less through walls); more phones in between extend it.
- It does not call 1122 or 15, and it is not a replacement for emergency services.
- The spoken code is short so it can be shouted; anyone who hears it can join. Use the QR for private groups.
- GPS is inaccurate indoors and needs a few minutes for its first fix offline.

## Try it

1. Install on two or more Android phones (scan the QR on the website, or Quick Share the app).
2. Turn on Bluetooth and Location. Airplane mode is fine; switch Bluetooth back on after it.
3. Phone 1: **Create group**, then read the code aloud. Other phones: **Join** and type it.
4. Walk apart, hold **SOS**, start a **roll call**.

## Repository

```
apps/mobile/android/core   Kotlin domain + services, journey tests on a simulated radio (gradlew :core:test)
apps/mobile/android/app    Android adapters: BLE radio, GPS, foreground service, Keystore-sealed saved groups
apps/mobile/src            The app UI (TypeScript, Vite, Capacitor WebView), three languages
apps/site                  The download website (static, Vercel)
packages/contracts         Types shared by the UI and the native plugin
docs/                      Architecture, journeys, goals, field tests
```

Build: `cd apps/mobile && npm ci && npm run build && npx cap sync android`, then
`cd android && ./gradlew :core:test :app:assembleDebug`.

## Privacy

No account, no sign-up, no server, no analytics. Group keys are sealed by the Android Keystore and never stored in
plaintext. Only members of your group are ever listed. Leaving a group deletes it from the phone.

Fonts: Inter and Noto Nastaliq Urdu (SIL Open Font License; licences in `apps/mobile/src/fonts`).
