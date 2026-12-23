# AegisQuest Native Design System — Nordic Carbon & Gold

> **"Shield for Parents, Adventure for Kids." / „Štít pre rodičov, dobrodružstvo pre deti."**
>
> Single source of truth for **all non-Apple surfaces**:
> - **Android** (`agents/android-dpc`) — Jetpack Compose + Material 3
> - **Windows / Linux Desktop** (`apps/desktop-native`) — .NET 10 + Avalonia UI 11 (FluentTheme)
> - **Parent Web Guard** (`apps/parent-app`) — TypeScript + Responsive Web
>
> **Canonical Brand Source:** [`packages/shared-core/src/brand/tokens.ts`](../../packages/shared-core/src/brand/tokens.ts)

---

## 0. Hard Visual & Language Rules

1. **Zero Dark Navy:** NEVER use `#0F172A`, `#1E1B4B`, `#111827`, or generic blue-slate dark backgrounds anywhere. Dark mode uses **matte Nordic Carbon** (`#141413` / `#20201E`).
2. **Dual-Surface Identity:**
   - **Parent Guard** defaults to **Light Porcelain** (`#F9F9F8` canvas, `#FFFFFF` cards, `#18181B` ink, `#CA8A04` gold accent).
   - **Child RPG Space** defaults to **Dark Matte Carbon** (`#141413` canvas, `#20201E` cards, `#F9F9F8` ink, `#EAB308` gold accent).
3. **Zero Emoji as Structural Icons:** Use vector icons only (Material Symbols Rounded / Lucide). Consistent `24dp` / `20px` size and `1.75px` stroke within a visual layer.
4. **Zero Mock / Example Families:** First launch ALWAYS shows a clean empty-state onboarding screen. Never ship fake child names, sample scores, or auto-seeded demo families.
5. **Mandatory Photo Proof UX:** When `requiresPhotoProof == true`, the **Submit Quest** button MUST stay visually disabled until a real camera/gallery image is attached and previewed.

---

## 1. Shared Design Tokens

### 1.1 Color Palette (`NORDIC_CARBON_GOLD`)

| Token | Hex | Role | Compose | Avalonia (`x:Key`) | CSS Custom Property |
| --- | --- | --- | --- | --- | --- |
| `canvasLight` | `#F9F9F8` | Parent app background | `CanvasLight` | `AqCanvasLight` | `--aq-canvas-light` |
| `surfaceLight` | `#FFFFFF` | Parent card / sheet | `SurfaceLight` | `AqSurfaceLight` | `--aq-surface-light` |
| `inkPrimary` | `#18181B` | Parent primary text | `InkPrimary` | `AqInkPrimary` | `--aq-ink-primary` |
| `inkMuted` | `#52525B` | Parent secondary text | `InkMuted` | `AqInkMuted` | `--aq-ink-muted` |
| `borderLight` | `#E4E4E7` | Parent hairline divider | `BorderLight` | `AqBorderLight` | `--aq-border-light` |
| `carbonCanvas` | `#141413` | Child app background | `CarbonCanvas` | `AqCarbonCanvas` | `--aq-carbon-canvas` |
| `carbonSurface` | `#20201E` | Child card / tile | `CarbonSurface` | `AqCarbonSurface` | `--aq-carbon-surface` |
| `carbonElevated` | `#2A2A27` | Child modal / pressed | `CarbonElevated` | `AqCarbonElevated` | `--aq-carbon-elevated` |
| `carbonBorder` | `#32322E` | Child hairline border | `CarbonBorder` | `AqCarbonBorder` | `--aq-carbon-border` |
| `carbonInk` | `#F9F9F8` | Child primary text | `CarbonInk` | `AqCarbonInk` | `--aq-carbon-ink` |
| `carbonInkMuted` | `#A1A1AA` | Child secondary text | `CarbonInkMuted` | `AqCarbonInkMuted` | `--aq-carbon-ink-muted` |
| `gold` | `#EAB308` | Primary brand CTA / coins | `Gold` | `AqGold` | `--aq-gold` |
| `goldBright` | `#FACC15` | Active glow / reward highlight | `GoldBright` | `AqGoldBright` | `--aq-gold-bright` |
| `goldDark` | `#CA8A04` | Parent accent / School zone | `GoldDark` | `AqGoldDark` | `--aq-gold-dark` |
| `questPurple` | `#C084FC` | XP / Quest progress | `QuestPurple` | `AqQuestPurple` | `--aq-quest-purple` |
| `streakOrange` | `#F97316` | Daily streak badge | `StreakOrange` | `AqStreakOrange` | `--aq-streak-orange` |
| `safeGreen` | `#15803D` | Parent Safe / Home zone | `SafeGreen` | `AqSafeGreen` | `--aq-safe-green` |
| `onlineGreen` | `#22C55E` | Child Online / Shield active | `OnlineGreen` | `AqOnlineGreen` | `--aq-online-green` |
| `warningAmber` | `#CA8A04` | Pending approval / low time | `WarningAmber` | `AqWarningAmber` | `--aq-warning-amber` |
| `dangerRed` | `#DC2626` | Blocked / Restricted zone / error | `DangerRed` | `AqDangerRed` | `--aq-danger-red` |

#### Verified WCAG Contrast Notes

| Pair | Ratio | Rule |
| --- | --- | --- |
| `inkPrimary` on `canvasLight` / `surfaceLight` | `16.82:1` / `17.72:1` | Safe for all text (AAA) |
| `inkMuted` on `surfaceLight` | `7.73:1` | Safe for body/secondary text (AAA) |
| `safeGreen` / `dangerRed` on `surfaceLight` | `5.02:1` / `4.83:1` | Safe for body text & badges (AA) |
| `goldDark` on `surfaceLight` | **`2.94:1`** | Use for **borders, icons, or filled pills with `#18181B` ink** — NOT small body text on white |
| `carbonInk` on `carbonCanvas` / `carbonSurface` | `17.50:1` / `15.49:1` | Safe for all text (AAA) |
| `carbonInkMuted` on `carbonSurface` | `6.37:1` | Safe for body/secondary text (AA+) |
| `gold` / `goldBright` on `carbonSurface` | `8.51:1` / `10.66:1` | Safe for headings, coins, icons (AAA) |
| `carbonCanvas` (`#141413`) on `gold` button | `9.61:1` | Primary CTA text — crisp & accessible (AAA) |
| `questPurple` / `streakOrange` / `onlineGreen` on `carbonSurface` | `6.18:1` / `5.82:1` / `7.16:1` | Safe for XP, streak, and status text (AA+) |
| `dangerRed` on `carbonSurface` | **`3.38:1`** | Use for **borders/icons** or **filled `#DC2626` chip with `#FFFFFF` text** (`4.83:1`) — NOT small red body text on carbon |

### 1.2 Typography

Use crisp system geometric/humanist sans (`Inter` / platform default sans on Web, `Roboto` / `sans-serif` on Compose, `Inter` / `Segoe UI` / system sans on Avalonia). Enable **`tabular-nums` (`tnum`)** on every timer, coin balance, XP counter, and pairing code.

| Role | Size | Weight | Line Height | Usage |
| --- | --- | --- | --- | --- |
| `display` | `32sp` / `32px` | `700` | `1.15` | Child remaining time countdown, 6-digit pairing code |
| `titleLarge` | `24sp` / `24px` | `700` | `1.2` | Screen headers, Onboarding greeting |
| `titleMedium` | `18sp` / `18px` | `600` | `1.3` | Card titles, Modal headers, Section titles |
| `body` | `15–16sp` / `16px` | `400` | `1.5` | Descriptions, quest instructions, form inputs |
| `label` | `14sp` / `14px` | `600` | `1.2` | Buttons, chips, nav tabs, field labels |
| `caption` | `12sp` / `12px` | `500` | `1.35` | Timestamps, helper text (minimum allowed font size) |

### 1.3 Spacing, Radius & Elevation (4dp / 4px Grid)

- **Spacing tokens:** `xs = 4`, `sm = 8`, `md = 12`, `lg = 16`, `xl = 24`, `2xl = 32`, `3xl = 48`.
- **Screen gutters:** Mobile `16dp`, Tablet/Desktop `24–32px`, max reading measure `680px` for forms & onboarding, `1200px` for Parent Control Room grid.
- **Border radius:** Buttons & inputs `12dp`, Cards `16dp`, Modals & bottom sheets `24dp`, Status chips & avatars `999dp` (pill).
- **Elevation:** Prefer **1dp hairline borders** (`borderLight` / `carbonBorder`) over heavy drop shadows. Use subtle tonal step-ups (`carbonSurface` → `carbonElevated`) in Dark mode and `2dp` soft shadow only on floating action buttons / modals in Light mode.
- **Minimum touch target:** **48×48dp** on Android, **44×44px** on Desktop/Web (expand hit area around small icon buttons).
- **Motion:** Standard transitions `180–240ms` ease-out; press feedback `80–120ms`; honor OS `reduced-motion` / animator duration scale.

---

## 2. Core Component Specs

### 2.1 Buttons

| Variant | Light (Parent Guard) | Dark (Child Space) | Min Height | Notes |
| --- | --- | --- | --- | --- |
| **Primary** | Fill `#EAB308`, text `#18181B`, radius `12` | Fill `#EAB308`, text `#141413`, radius `12` | `48dp` | One primary CTA per screen/card |
| **Secondary** | Fill `#FFFFFF`, border `1dp #E4E4E7`, text `#18181B` | Fill `#2A2A27`, border `1dp #32322E`, text `#F9F9F8` | `48dp` | Cancel, Retake Photo, Choose from Gallery |
| **Destructive** | Fill `#DC2626`, text `#FFFFFF` | Fill `#DC2626`, text `#FFFFFF` | `48dp` | Delete Child, Delete Zone, GDPR Delete (require confirm dialog) |
| **Disabled** | `opacity: 0.45`, no ripple/click | `opacity: 0.45`, no ripple/click | `48dp` | Always pair with helper caption (e.g., *„Najprv pridaj fotku..."*) |

### 2.2 Cards

- **Parent Card:** `#FFFFFF` fill, `1dp #E4E4E7` border, `16dp` radius, `16dp` internal padding.
- **Child Quest / App Tile:** `#20201E` fill, `1dp #32322E` border, `16dp` radius, `16dp` padding; gold `1.5dp #EAB308` border only when selected or ready to claim.
- **Empty State Card:** Dashed `1.5dp` neutral border (`#E4E4E7` / `#32322E`), centered vector icon (`40dp`), concise headline, 1-line explanation, and single primary CTA button.

### 2.3 Status Chips (Color + Icon + Label — never color alone)

| State | Light Fill / Text | Dark Fill / Text | Icon |
| --- | --- | --- | --- |
| **Online / Safe / Approved** | `#DCFCE7` / `#15803D` | `#143322` / `#22C55E` | CheckCircle / ShieldCheck |
| **Pending / School / Low Time** | `#FEF9C3` / `#18181B` (dot `#CA8A04`) | `#2E260C` / `#FACC15` | Clock |
| **Blocked / Error / Restricted** | `#FEE2E2` / `#DC2626` | `#DC2626` / `#FFFFFF` | Ban / AlertTriangle |
| **XP / Quest Reward** | `#F3E8FF` / `#18181B` (dot `#C084FC`) | `#2B1D3B` / `#C084FC` | Sparkles |
| **Streak** | `#FFEDD5` / `#18181B` (dot `#F97316`) | `#351F0E` / `#F97316` | Flame |

---

## 3. Kid-Friendly Copy Dictionary (`SK` + `EN`)

### 3.1 Strictly Banned Terms in Child UI

NEVER render any of the following strings (case-insensitive) in **any** Child screen, banner, toast, or button on Android, Desktop, or Web:

> `IPC` · `android-webview` · `Policy Version` · `Nonce` · `ES256` · `Geofence` · `Agent nedostupný` · `Device ID` · `Offline náhľad` · `SSID` · `DNS` · `SNI` · `DoH` · `QUIC` · `VPN`

### 3.2 Warm Kid-Friendly Copy (`SK` / `EN`)

| Key | Slovak (`SK`) | English (`EN`) | Replaces / Notes |
| --- | --- | --- | --- |
| `child.greeting` | Ahoj! | Hi there! | Warm welcome header |
| `child.time_today` | Tvoj čas dnes | Your time today | Replaces timer / lease labels |
| `child.time_left` | Zostáva ti {min} min | {min} min left | Tabular numerals |
| `child.time_paused` | Teraz je čas na prestávku | Break time right now | Replaces locked/policy state |
| `child.my_apps` | Moje appky | My apps | Replaces allowed package list |
| `child.quests` | Úlohy | Quests | Daily missions & tasks |
| `child.rewards` | Odmeny | Rewards | Reward shop & coins |
| `child.coins` | Zlaťáky | Coins | Gold currency (`#EAB308`) |
| `child.streak` | Séria: {days} dní | Streak: {days} days | Fire badge (`#F97316`) |
| `child.photo_take` | Odfotiť splnenú úlohu | Take a photo | Opens camera (`TakePicture`) |
| `child.photo_pick` | Vybrať fotku | Choose a photo | Opens gallery picker |
| `child.photo_retake` | Odfotiť znova | Retake photo | Shown beside preview |
| `child.photo_required_hint` | Pridaj fotku, potom môžeš odoslať | Add a photo first to send this quest | Shown while Submit is disabled |
| `child.quest_submit` | Odoslať úlohu | Send quest | Disabled until photo attached |
| `child.quest_sent` | Super! Rodič sa na to pozrie | Nice! Your parent will check it | Pending approval state |
| `child.ask_parent` | Opýtať sa rodiča | Ask parent | Extra time / unlock request |
| `child.ask_sent` | Správa odoslaná rodičovi | Sent to your parent | Warm confirmation |
| `child.parent_zone` | Rodičovská zóna | Parent zone | PIN-gated exit to Parent UI |
| `child.sync_waiting` | Počkáme na internet | Waiting for internet | Replaces `Offline náhľad` / `Agent nedostupný` |
| `child.safe_place` | Si v bezpečí doma | You are safe at home | Replaces `Geofence` / `SSID` |
| `child.school_time` | Si v škole | You are at school | Replaces `Geofence` status |
| `child.device_pair_title` | Pripoj toto zariadenie | Connect this device | 6-digit pairing screen |
| `child.device_pair_hint` | Opýtaj sa rodiča na 6-miestny kód | Ask your parent for the 6-digit code | Numeric keypad, `tabular-nums` |

---

## 4. Screen Architecture & Empty-State Onboarding

### 4.1 Onboarding Flow (Zero Fake Data)

```text
[Welcome / Role Choice]
   ├── "Som rodič" / "I'm a parent"
   │      └── Parent Login / Register (Firebase Auth: Email/Password + Google)
   │             └── Create Family (empty state: family name)
   │                    └── Add First Child (name, avatar, daily minutes)
   │                           └── Generate 6-digit Pair Code ──► Parent Control Room
   └── "Toto je detský mobil / počítač" / "This is a child device"
          └── Enter 6-digit Pair Code ──► Child RPG Space
```

### 4.2 Parent Control Room (Light Porcelain `#F9F9F8`)

Bottom nav (≤5 primary destinations on mobile) / Left sidebar rail on Desktop & Web:

1. **Home (Prehľad):** Active children cards (empty state → *Add Child*), pending photo approvals badge, live remaining time, quick Pause/Resume button.
2. **Time & Pools (Čas a limity):** Daily total budget, app category pools (Games, Video, Learning), bedtime & school-time schedule blocks.
3. **Apps & Web Rules (Appky a web):** Allow/Block toggles per app, web category shields, per-child custom domain rules.
4. **Quests & Reward Shop (Úlohy a odmeny):** Create quest (`title`, `coins`, `xp`, **`requiresPhotoProof` toggle**), manage shop rewards (extra minutes, real-life perks).
5. **Approvals (Schválenia):** Queue of submitted quests with **real full-screen photo viewer**, Approve / Request Retry (with warm note) actions, plus Ask-Parent time requests.
6. **Map & Safe Zones (Mapa a zóny):** Interactive **Google Maps Geofence Zone Editor** (`50m–2000m` radius circle, Home `#15803D` / School `#CA8A04` / Restricted `#DC2626`, draggable marker, address search, live child pin).
7. **Devices & Shield Wizard (Zariadenia a štít):** 6-digit pairing code generator, device online status, guided permission/protection setup wizard (`--ez open_wizard true` on Android).
8. **Settings (Nastavenia):** Co-Parents invite/roles, Tamper Log (read-only audit), GDPR Data Export (JSON) & Family Delete (typed confirmation).

### 4.3 Child RPG Space (Dark Matte Carbon `#141413`)

Simple, joyful 4-tab bottom nav (+ top-right PIN-gated **Rodičovská zóna** icon):

1. **Dnes / Today (`Tvoj čas dnes`):** Large tabular countdown ring (`#EAB308` gold fill, turns `#F97316` below 15 min), coin balance, XP bar (`#C084FC`), daily streak badge, quick **Opýtať sa rodiča** button.
2. **Moje appky / My Apps:** Grid of allowed apps/games only (clean vector fallback icons, remaining category minutes chip).
3. **Úlohy / Quests:** Active quest cards with coin/XP chips. Opening a quest shows:
   - Camera button (**Odfotiť splnenú úlohu**) + Gallery fallback (**Vybrať fotku**)
   - Live decoded thumbnail preview + **Odfotiť znova** / Remove
   - **Odoslať úlohu** — **DISABLED** until photo is attached when `requiresPhotoProof == true`, with inline hint *„Pridaj fotku, potom môžeš odoslať"*.
4. **Odmeny / Rewards:** Reward Shop cards with coin price; locked cards show exact coins needed (`120` left).
5. **Rodičovská zóna / Parent Zone:** Accessible from header shield icon → 4–6 digit Parent PIN dialog → unlocks Parent Control Room or Setup Wizard.

---

## 5. Platform Implementation Notes

### Android (Jetpack Compose + Material 3) — `@android-native-ui`
- Map `NORDIC_CARBON_GOLD` into `AegisTheme(darkTheme = isChildMode)`.
- Keep `LazyColumn` / `LazyVerticalGrid` items with primitive `key` and explicit `contentType`.
- Use `remember { derivedStateOf { ... } }` or lambda providers (`Modifier.graphicsLayer { }`, `Modifier.offset { }`) for countdown ring animations so state reads stay in Layout/Draw phase.
- Never add `@Immutable` / `@Stable` to models containing `List`/`Set`/`Map` feeding lazy layouts (rely on Strong Skipping Mode).
- Camera/gallery proof: `ActivityResultContracts.TakePicture` (`FileProvider`) + `ActivityResultContracts.PickVisualMedia`, decode scaled `ImageBitmap` off the main thread (`Dispatchers.IO`).
- Integrate `GeofenceMapScreen(zones, childLocation, onAddZone, onDeleteZone, hasMapsKey)` from `maps-geofence-worker`.

### Desktop (Avalonia UI 11 + CommunityToolkit.Mvvm) — `@desktop-native-ui`
- Define all `Aq*` `SolidColorBrush` tokens in `Styles/Tokens.axaml` and bind via `{DynamicResource}` / `{StaticResource}`.
- Use `StorageProvider.OpenFilePickerAsync` (`FilePickerFileTypes.ImageAll`) for mandatory quest photo proof with real `Bitmap` preview.
- Keep zero banned technical strings in Child ViewModel copy (add unit test asserting the banned list).
- Start in empty Onboarding state (zero hardcoded demo family).

### Parent Web Guard (`apps/parent-app`)
- Mirror tokens in CSS `:root` variables matching `tokens.ts`.
- Keep all forms with explicit `<label>`, `aria-invalid`, inline error text, and `focus-visible` outlines (`#EAB308`).
- Ensure Google Maps Geofence editor (`GoogleGeofenceMap.ts`) gracefully falls back to explicit lat/lng/radius controls if `gm_authFailure` occurs.

---

## 6. Pre-Delivery Accessibility & Polish Checklist

- [ ] Zero `#0F172A` / `#1E1B4B` anywhere in source files.
- [ ] Zero banned technical words in Child UI (`SK` or `EN`).
- [ ] Zero mock/example families shown on fresh start.
- [ ] Primary/secondary body text contrast ≥ `4.5:1` on both Light and Dark surfaces.
- [ ] Touch targets ≥ `48dp` (Android) / `44px` (Desktop & Web).
- [ ] All quest submissions with `requiresPhotoProof == true` disable Submit until a real photo is attached and previewed.
- [ ] All timers, coin balances, XP counts, and 6-digit pairing codes use `tabular-nums`.
- [ ] Status indicators pair color with icon + text (never color alone).
- [ ] Safe areas / window insets respected on phone, tablet, and desktop.
