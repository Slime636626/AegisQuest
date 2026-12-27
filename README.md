# AegisQuest

**Shield for parents, adventure for kids.**

Cross-platform family digital safety and RPG motivation suite powered by **Firebase Auth & Cloud Firestore**, **Native Android (Jetpack Compose + DPC/VPN/Accessibility)**, **Native Desktop (`.NET 10` Avalonia for Linux & Windows)**, and the **Parent Web Command Center**.

## Live Links

- **Parent Web Command Center:** <https://aegisquest-1a37c.web.app>
- **Direct Release Downloads:** <https://github.com/Slime636626/AegisQuest/releases/latest>
  - Android APK: `AegisQuest-android.apk`
  - Windows x64: `AegisQuest-windows-x64.zip`
  - Linux x64: `AegisQuest-linux-x64.tar.gz`

## Quick Install

1. Download the installer/app for your device from [GitHub Releases](https://github.com/Slime636626/AegisQuest/releases/latest).
2. Install it on your phone or computer.
3. Sign in with your parent account and choose **Parent Device** or **Child Device**.

## Architecture

- **`apps/parent-app/`** — Parent Web Command Center (Vite + TypeScript, Nordic Carbon & Gold theme, SK/EN i18n), synced directly with Cloud Firestore and deployed to Firebase Hosting (`https://aegisquest-1a37c.web.app`).
- **`agents/android-dpc/`** — Native Android app (Kotlin, Jetpack Compose) combining:
  - Device Policy Controller (`DeviceAdminReceiver` / Device Owner)
  - Local VPN DNS/SNI filter (`AegisQuestVpnService`)
  - Real-time app guard (`AegisQuestAccessibilityService` + `UsageStatsTracker`)
  - Habitica-style RPG quests, habits/goals, hero cosmetics, and mini-game
- **`apps/desktop-native/`** — Native cross-platform desktop app (`.NET 10` + Avalonia) for **Linux x64** and **Windows x64**.
- **`agents/windows-service/`**, **`agents/linux-daemon/`**, **`agents/network-dns/`**, **`agents/apple-swift/`** — Platform enforcement daemons and DNS/MDM components.
- **`packages/protocol/` & `packages/shared-core/`** — Shared policy schemas, ES256 cryptographic signing, RPG math, and utilities.
- **`apps/backend/`** — Optional self-hosted Node.js/TypeScript backend adapter (PostgreSQL/local JSON storage, SSE realtime stream, GDPR retention jobs, OpenHolidays/Nager.Date calendar integration).

## Cloud & Security Model

- **100% Firebase Auth + Cloud Firestore** (`aegisquest-1a37c`, region `eur3`) for direct real-time sync between parent web, parent mobile, child mobile, and desktop clients.
- **Strict Role Separation:** Child devices never receive parent-only controls or parent notification banners for time requests.
- **Dual Currencies:** Children freely earn `cosmeticGems` from habits/goals and mini-games for hero cosmetics; `coins` for screen-time rewards are strictly parent-granted.
- **5-Minute Offline TOTP:** RFC 6238 HMAC-SHA1 (`300s` period, 6 digits) for offline parent approvals/unlocks.
- **GDPR Retention:** Built-in data export, right-to-be-forgotten deletion, and 30-day retention purge jobs.

## Local Development

```bash
# Install dependencies & build all TypeScript workspaces
npm install
npm run build
npm test

# Run acceptance tests (AC-01..AC-06)
npm run test:acceptance

# Build & deploy Parent Web Command Center to Firebase Hosting
npm run deploy:web
```

### Android (`agents/android-dpc`)

```bash
cd agents/android-dpc
ANDROID_HOME=/home/slime/Android/Sdk ./gradlew testDebugUnitTest assembleDebug assembleRelease --no-daemon
```

### Desktop (`apps/desktop-native`)

```bash
cd apps/desktop-native
dotnet test AegisQuest.Desktop.sln
dotnet publish src/AegisQuest.Desktop/AegisQuest.Desktop.csproj -c Release -r linux-x64 --self-contained false -o artifacts/linux-x64
dotnet publish src/AegisQuest.Desktop/AegisQuest.Desktop.csproj -c Release -r win-x64 --self-contained false -o artifacts/win-x64
```

## Secrets & Google Play App Signing Swap

Never commit secrets to Git. The following paths are explicitly ignored via `.gitignore`:

- `google-services.json`
- `.env.local` / `.env.*.local`
- `local.properties`
- `keystore.properties`
- `*.jks` / `*.keystore`
- `agents/android-dpc/keystore/`

For local releases, `agents/android-dpc/app/build.gradle.kts` reads signing credentials from `agents/android-dpc/keystore.properties` (with environment variable fallbacks: `AEGIS_KEYSTORE_PATH`, `AEGIS_KEYSTORE_PASSWORD`, `AEGIS_KEY_ALIAS`, `AEGIS_KEY_PASSWORD`).

To swap to your **Google Play App Signing Upload Key** later:

1. Place your upload keystore in `agents/android-dpc/keystore/` (gitignored).
2. Update `agents/android-dpc/keystore.properties` (or CI env vars) with the upload keystore path, alias, and passwords.
3. Run `./gradlew bundleRelease` to produce a signed `.aab` for Play Console.

## Repository

Source code: <https://github.com/Slime636626/AegisQuest>
