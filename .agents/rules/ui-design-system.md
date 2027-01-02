# AegisQuest Master UI/UX Design Rulebook

> **"Shield for Parents, Adventure for Kids." / „Štít pre rodičov, dobrodružstvo pre deti."**
>
> **Mandatory** across **Parent Web (`apps/parent-app`)**, **Android Jetpack Compose (`agents/android-dpc`)**, and **Desktop Avalonia (`apps/desktop-native`)**.
>
> Synthesizes **4 authoritative design rulebooks** into one calm, high-craft system so AegisQuest never looks scattered ("rozlietané"), border-heavy, or visually loud:
> 1. **Refactoring UI** (Adam Wathan & Steve Schoger) — weight/contrast hierarchy, constrained spacing, no border soup, strict button hierarchy, layered shadows.
> 2. **Apple Human Interface Guidelines (HIG 2025/2026)** — deference & clarity, translucent frosted glass chrome, Inset Grouped Lists, 4-tier label hierarchy, base vs elevated surfaces.
> 3. **Linear / Vercel Geist / Stripe Dashboard Craft** — 4-level tonal surface ladder, single Gold accent discipline, tight display tracking, tabular numerals, glowing status dots, tinted active nav pills, `120ms` micro-interactions.
> 4. **Material Design 3 (M3) Canonical Layout & Surface Containers** — `surfaceContainerLowest..Highest` mapping for Compose/Avalonia, M3 type scale, strict `8dp` grid, `HorizontalDivider` inset rows, one prominent action per screen.

---

## 1. Visual Philosophy & The 4 Rulebooks

### 1.1 Refactoring UI Principles
- **Hierarchy via Weight & Contrast, Not Just Size:** Differentiate primary, secondary, and tertiary info using font weight (`600` / `500` / `400`) and our **4-tier ink ladder** before increasing font size.
- **Generous Constrained Whitespace:** Start with too much whitespace and tighten deliberately. Every gap uses the `8px` spatial scale — never arbitrary magic pixel values.
- **Kill Card-Inside-Card Border Soup:** **NEVER** nest a bordered card inside another bordered card. Inside a `.card`, group related rows with **Inset Grouped Lists** using subtle `1px` internal hairlines (`border-bottom: 1px solid var(--border)`). Use a tonal fill (`--bg-subtle`), not an extra box outline, when subtle grouping is needed.
- **Strict 3-Tier Button Hierarchy:** Maximum **1 solid primary Gold CTA** per screen/section. Row actions use calm secondary or ghost buttons; destructive list actions use muted danger ghost buttons.
- **Layered Diffuse Shadows & Optical Alignment:** Never use a single harsh black drop-shadow. Pair a tight contact shadow with a broad soft ambient shadow (light mode) or crisp inner top-rim highlight (dark mode). Align icons and text optically rather than relying blindly on bounding boxes.

### 1.2 Apple HIG (2025/2026)
- **Deference & Clarity:** Content comes first; chrome recedes quietly into the background.
- **Translucent Frosted Glass Chrome:**
  - Sticky topbar: `backdrop-filter: blur(14px)` over a translucent canvas tint (`rgba(17, 17, 16, 0.78)` dark / `rgba(245, 244, 240, 0.80)` light) + `1px` bottom hairline.
  - Modal backdrops: `backdrop-filter: blur(8px)` over a soft neutral scrim.
- **Inset Grouped Lists:** Rounded outer container with flush rows separated by inset `1px` hairline dividers (no divider on the last row).
- **4-Tier Semantic Label Hierarchy:** Primary (`--text-primary`), Secondary (`--text-secondary`), Tertiary/Muted (`--text-muted`), Quaternary/Faint (`--text-faint`).
- **Base vs Elevated Surfaces:** Native Dark / Light / System parity with consistent semantic role mapping and minimum **`44px`** (Web/Desktop) / **`48dp`** (Android) touch targets.

### 1.3 Linear / Vercel Geist / Stripe Dashboard Craft
- **Single Gold Accent Discipline:** Gold (`#EAB308` / `#FACC15` dark, `#CA8A04` / `#A16207` light) is reserved strictly for the primary CTA, active nav indicator, coin rewards, and focus rings — never sprayed across decorative headings or unrelated boxes.
- **Tight Display Tracking & Tabular Numerals:** `-0.028em` letter-spacing on page headlines and KPI numerals; `font-weight: 500/600` (avoid clunky `800/900` everywhere); `font-variant-numeric: tabular-nums` on every timer, KPI, currency balance, limit, and pairing code; monospace (`ui-monospace`) for codes and metadata.
- **Glowing Status Dots:** `8px` semantic indicator dots paired with soft tinted status pills (subtle translucent fill + subtle glow on live/online states).
- **Calm Sidebar Navigation:** Active item uses a **tinted pill** (`rgba(234, 179, 8, 0.13)`) + crisp gold icon/text + **`3px` left accent indicator** — **NO** loud solid yellow brick.
- **Crisp Micro-Interactions:** `120ms cubic-bezier(0.2, 0, 0, 1)` on hover, press, focus, and state transitions. Always honor `prefers-reduced-motion: reduce`.

### 1.4 Material Design 3 (M3) Canonical Layout & Surface Containers
- Map M3 `surfaceContainerLowest..Highest` directly to AegisQuest's 4-level tonal ladder (Section 2).
- M3 type scale (`Display`, `Headline`, `Title`, `Body`, `Label`) with tight negative tracking on `Display` / `Headline`.
- Strict `8dp` spatial rhythm, `HorizontalDivider` inset list rows (`paddingStart` aligned with text start), and **one prominent action per screen**.

---

## 2. 4-Level Tonal Surface Ladder & Semantic Tokens

> **HARD PROHIBITION:** Legacy dark navy colors (`#0F172A`, `#1E1B4B`) and hardcoded leaked light hexes (`#F4F4F0`, `#EAEAE3`, `#FECACA`) are **strictly forbidden** in component rules across all platforms. Always reference semantic tokens.

### 2.1 Dark Mode — Nordic Carbon & Gold (Default / Child Space)

| Level / Role | CSS Token | Hex / Value | M3 Role (Compose / Avalonia) |
| :--- | :--- | :--- | :--- |
| **L0 — Canvas** | `--bg-canvas` | `#111110` | `surfaceContainerLowest` |
| **Ambient Glow** | `--bg-ambient` | `radial-gradient(ellipse 80% 40% at 50% -10%, rgba(234, 179, 8, 0.055), transparent 70%)` | Top window backdrop overlay |
| **L1 — Sidebar** | `--bg-sidebar` | `#161614` | `surfaceContainerLow` |
| **L2 — Surface (Cards)** | `--bg-surface` | `#1C1C1A` | `surfaceContainer` |
| **L2 Hairline & Rim** | `--border` / `--card-rim` | `rgba(255, 255, 255, 0.075)` / `inset 0 1px 0 rgba(255, 255, 255, 0.04)` | `outlineVariant` |
| **L3 — Subtle (Inset / Hover / Tracks)** | `--bg-subtle` | `#242421` | `surfaceContainerHigh` |
| **L4 — Elevated (Active / Secondary Btn)** | `--bg-elevated` | `#2B2B27` | `surfaceContainerHighest` |
| **Ink 1 — Primary** | `--text-primary` | `#F5F5F0` | `onSurface` |
| **Ink 2 — Secondary** | `--text-secondary` | `#B8B8B0` | `onSurfaceVariant` |
| **Ink 3 — Muted (Tertiary)** | `--text-muted` | `#86867E` | `outline` |
| **Ink 4 — Faint (Quaternary)** | `--text-faint` | `#5C5C55` | Disabled / decorative |
| **Gold Primary / Bright** | `--gold` / `--gold-bright` | `#EAB308` / `#FACC15` | `primary` |
| **Gold Soft Nav Pill** | `--gold-soft` | `rgba(234, 179, 8, 0.13)` | `primaryContainer` |
| **On Gold** | `--on-gold` | `#141413` | `onPrimary` |

### 2.2 Light Mode — Nordic Warm Paper & Gold (Parent Light Option)

| Level / Role | CSS Token | Hex / Value | M3 Role (Compose / Avalonia) |
| :--- | :--- | :--- | :--- |
| **L0 — Canvas** | `--bg-canvas` | `#F5F4F0` | `surfaceContainerLowest` |
| **L1 — Sidebar** | `--bg-sidebar` | `#EFECE6` | `surfaceContainerLow` |
| **L2 — Surface (Cards)** | `--bg-surface` | `#FFFFFF` | `surfaceContainer` |
| **L2 Hairline & Shadow** | `--border` / `--shadow-card` | `rgba(20, 20, 19, 0.08)` / `0 1px 2px rgba(20,20,19,0.04), 0 8px 24px -4px rgba(20,20,19,0.06)` | `outlineVariant` |
| **L3 — Subtle (Inset / Hover / Tracks)** | `--bg-subtle` | `#F2F0EA` | `surfaceContainerHigh` |
| **L4 — Elevated (Active / Secondary Btn)** | `--bg-elevated` | `#E9E6DE` | `surfaceContainerHighest` |
| **Ink 1 — Primary** | `--text-primary` | `#141413` | `onSurface` |
| **Ink 2 — Secondary** | `--text-secondary` | `#42413C` | `onSurfaceVariant` |
| **Ink 3 — Muted (Tertiary)** | `--text-muted` | `#6E6D66` | `outline` |
| **Ink 4 — Faint (Quaternary)** | `--text-faint` | `#9B9990` | Disabled / decorative |
| **Gold Primary / Strong** | `--gold` / `--gold-strong` | `#CA8A04` / `#A16207` | `primary` |
| **Gold Soft Nav Pill** | `--gold-soft` | `rgba(202, 138, 4, 0.12)` | `primaryContainer` |
| **On Gold** | `--on-gold` | `#141413` (on `#EAB308` CTA fill) | `onPrimary` |

---

## 3. Strict 3-Tier Button Hierarchy

| Tier | Class / Role | Visual Spec | Usage Cap |
| :--- | :--- | :--- | :--- |
| **Tier 1 — Primary** | `.btn-primary` | Solid Gold (`#EAB308`) fill, `--on-gold` (`#141413`) ink, `font-weight: 600` | **Max 1 per screen/section** (e.g., Save, Create Quest, Approve) |
| **Tier 2 — Secondary** | `.btn-secondary` | `--bg-elevated` / `--bg-surface` fill, `1px solid var(--border-strong)`, `--text-primary` ink | Row confirmations, Cancel, Retake Photo, Filters |
| **Tier 3 — Ghost / Danger Ghost** | `.btn-ghost` / `.btn-danger-ghost` | Transparent fill; muted text (`--text-secondary` or muted danger red), soft tint on hover only | Inline row actions, Delete/Remove inside grouped lists (avoid screaming solid red buttons in lists) |

---

## 4. 8px Spatial Rhythm

All padding, margins, gaps, and component spacing MUST derive from the `8px` spatial scale. Arbitrary magic pixel values are forbidden.

| Token | Value | Primary Usage |
| :--- | :--- | :--- |
| `--space-1` | `4px` | Icon-to-label micro gaps, tight badge padding |
| `--space-2` | `8px` | Control group gaps, inline chips, pill spacing |
| `--space-3` | `12px` | Dense list row gaps, label-to-input spacing |
| `--space-4` | `16px` | Standard Bento Grid gap, card section spacing |
| `--space-5` | `20px` | Card vertical padding |
| `--space-6` | `24px` | Card horizontal padding, major section spacing |
| `--space-8` | `32px` | Page-level breathing room, empty-state padding |

---

## 5. 12-Column Responsive Bento Grid (Web)

- Root page canvas: `max-width: var(--max-content)` (`1240px`), centered horizontally with consistent outer gutter.
- `.bento-grid`:
  - `display: grid;`
  - `grid-template-columns: repeat(12, minmax(0, 1fr));`
  - `gap: var(--space-4);` (`16px`)
  - `align-items: stretch;`
- Standard column spans: `.span-12`, `.span-8`, `.span-6`, `.span-4`, `.span-3`.
- Deterministic responsive breakpoints:
  - **`<= 1080px` (tablet):** 6-column grid (`.span-12` / `.span-8` → `span 6`; `.span-6` / `.span-4` / `.span-3` → `span 3`).
  - **`<= 720px` (mobile):** 1-column vertical stack (all spans → `1 / -1`).
- Every top-level tab view MUST use `.bento-grid` so all sections align to identical outer edges and vertical column rails.

---

## 6. Standardized Card Anatomy

Every `.card` MUST follow one authoritative surface contract (NO nested bordered cards inside `.card`!):

- **Border radius:** `18px`
- **Padding:** `20px 24px` (`var(--space-5) var(--space-6)`)
- **Surface:** `background: var(--bg-surface); border: 1px solid var(--border);` + `--card-rim` (dark) or `--shadow-card` (light).
- **Grid cell height:** `height: 100%` inside `.bento-grid` with `display: flex; flex-direction: column; gap: 14px;`
- **Three predictable zones:**
  1. `.card-head` — Title (plus optional `.card-subtitle` / `.eyebrow`) on the left, right-aligned action or status pill (`.card-head-meta`).
  2. `.card-body` — Primary content with `flex: 1` so sibling cards stay balanced.
  3. `.card-foot` — Bottom-aligned actions with `margin-top: auto` for uniform horizontal alignment across grid rows.

---

## 7. Fixed-Rail Dense Rows (No Scattering)

Controls MUST snap to predictable vertical column rails regardless of label length:

- **`.kpi-grid`** — 4 equal-height `.kpi-card` metric tiles with `font-variant-numeric: tabular-nums` and `-0.028em` display tracking.
- **`.app-row-grid`** — Fixed CSS grid columns: `app identity & category | slider + live badge | confirm + toggle/status`.
- **`.cat-row-grid`** — Fixed CSS grid columns: `category name & count | slider + badge | confirm`.
- **`.setting-row`** — Inset grouped list row: left-aligned label + subtitle, right-aligned control, `min-height: 52px`, single `1px` bottom hairline divider (none on last row).
- **`.form-grid` / `.form-grid-3`** — Structured, labelled `.field` inputs (never loose unaligned inputs).
- **`.tile-grid-2` / `.tile-grid-3` / `.tile-grid-4`** — Equal-height tiles for routines, shop items, children, devices, and web preset toggles.

---

## 8. Zero Inline Layout Sprawl

- Inline `style="..."` attributes are **forbidden** for layout, spacing, typography, or colors in `apps/parent-app/src/app.ts` (keep count **`<= 15`**).
- Inline `style="..."` is permitted **ONLY** for runtime-computed data values (e.g., `width:${pct}%` on progress bar fills, dynamic color tint variables, or map container height).
- All structural and visual styling MUST live in semantic classes inside `apps/parent-app/src/styles/theme.css`.

---

## 9. Accessibility, Typography & Ergonomics

- **Type Scale:** Display/KPI (`28–32px`, `weight: 600`, `letter-spacing: -0.028em`), Headline (`20–24px`, `weight: 600`, `letter-spacing: -0.02em`), Title (`15–17px`, `weight: 600`), Body (`14–15px`, `weight: 400`, `line-height: 1.5`), Label/Meta (`12–13px`, `weight: 500`).
- **Touch targets:** Minimum **`44px`** (Web/Desktop) / **`48dp`** (Android) height/width for all interactive buttons, toggles, and chips.
- **Tabular numbers:** `font-variant-numeric: tabular-nums` on all countdown timers, counters, limits, percentages, and currency balances.
- **Focus visibility:** Clear `:focus-visible` gold focus ring on every interactive control.
- **Micro-interactions & Reduced Motion:** Default transition `120ms cubic-bezier(0.2, 0, 0, 1)`; always respect `@media (prefers-reduced-motion: reduce)`.
- **3-Click Rule:** Core parent actions (block/allow app, adjust limit, approve request, toggle routine) MUST be reachable in `<= 3` clicks.
- **Sliders + Confirm:** Prefer visual sliders paired with an explicit confirm button over raw numeric text inputs for time limits.
- **Kid-Friendly Language (Child UI):** Zero technical jargon (`IPC`, `ES256`, `Nonce`, `Policy Version`, `Geofence`, `Device ID`, `SSID`, `DNS`, `SNI`, `DoH`, `QUIC`, `VPN`, `android-webview`, `Offline náhľad`, `Agent nedostupný`).

---

## 10. Anti-Slop Craft Checklist (Video-Distilled: `@cratosgpt` — `DhfsTZdRsSS`)

> Source: `https://www.instagram.com/reel/DhfsTZdRsSS/` (`[Observed]` high-res PNG frames + `[Spoken]`, 34.67s). All **17 rules** mapped directly to AegisQuest:

1. **Drop purple** (`00:03`): Zero purple/indigo gradients; stick to Nordic Carbon & Gold / Warm Paper & Gold (zero `#0F172A` / `#1E1B4B`).
2. **Big headlines** (`00:05`): Strong scale contrast between display/page titles and body text.
3. **Fewer weights** (`00:07`, `[Observed]` `frame_01_00-08.png`): Limit to max 2–3 deliberate weights (`400`, `500/600`, `700`) per view.
4. **More space** (`00:08`): Generous breathing room inside and between sections.
5. **Align left** (`00:10`): Default left alignment for headlines, body, labels, and tables — avoid centering everything.
6. **Real imagery** (`00:11`): Authentic visuals over generic stock/AI slop (AegisQuest: cohesive 16-bit Nordic pixel-art sprites + real Google Maps + real child proof photos).
7. **One main CTA** (`00:13`): Max 1 visually dominant primary Gold button per screen/section.
8. **Fewer cards** (`00:15`, `[Observed]` `frame_02_00-16.png`): Stop wrapping every item in a bordered card; use whitespace and hairline-divided rows (`.inset-group`).
9. **Even spacing** (`00:16`): Strictly follow the `8px` spatial rhythm (`4/8/12/16/20/24/32px`).
10. **Fewer borders** (`00:18`): Prefer surface contrast and single hairlines over heavy 4-sided boxes.
11. **Soft shadows** (`00:20`): Soft, layered diffuse shadows — never harsh black drop-shadows.
12. **Sample colors** (`00:22`): Harmonize accent colors from the brand/hero palette rather than introducing random hues.
13. **Sharper corners** (`00:24`, `[Observed]` `frame_03_00-24.png`): Avoid over-rounding every container; reserve pills strictly for small badges/toggles and keep architectural `10–14px` radii on buttons/inputs/cards.
14. **Matching icons** (`00:25`): One cohesive icon set with uniform stroke weight and optical sizing.
15. **Vary layouts** (`00:27`): Break visual monotony across sections using asymmetric Bento spans (`span-8`/`span-4`, `span-6`/`span-6`, inset lists, KPI strips) instead of repeating identical card grids.
16. **Add texture** (`00:29`): Subtle surface grain/ambient radial lift instead of flat lifeless fills.
17. **No sparkles** (`00:30`, `[Observed]` `frame_04_00-31.png`): Zero generic AI sparkle (`✨`) icons anywhere in the UI chrome.

---

## 11. Production Web Readiness Checklist (Video-Distilled: `@roman_ykvlv` — `DhLfyfqBQUw`)

> Source: `https://www.instagram.com/reel/DhLfyfqBQUw/` (`[Observed]` `frame_01_00-02.png`, 7.87s — 19 numbered items printed on screen).

### UX & States (Core App & Web)
- [x] **(2)** CTA above the fold
- [x] **(9)** Alt text on every image
- [x] **(10)** Mobile breakpoints (`<= 1080px` tablet, `<= 720px` mobile)
- [x] **(11)** Sticky mobile CTA (where applicable)
- [x] **(12)** Loading states
- [x] **(13)** Form error states
- [x] **(14)** Thank-you / confirmation states

### Public Web, SEO & Metadata
- [x] **(1)** Custom 404 page
- [x] **(3)** Meta title per page
- [x] **(4)** Meta description per page
- [x] **(5)** Open Graph image
- [x] **(6)** Favicon set
- [x] **(7)** `robots.txt`
- [x] **(8)** `sitemap.xml`

### Trust, Legal & Ops
- [x] **(15)** Privacy policy page
- [x] **(16)** Terms page
- [x] **(17)** Cookie banner (if tracking cookies used)
- [x] **(18)** Analytics installed (privacy-respecting / consent-aware)
- [x] **(19)** Real contact address

---

## 12. 20 Principles of UX & Animation (Video-Distilled: `@charles.unemployed` — `DfphRvFBx54`)

> Source: `https://www.instagram.com/reel/DfphRvFBx54/` (`[Observed]` high-res frames `frame_02_00-12.png`, `frame_04_00-26.png` + `[Spoken]`, 31.62s). Motion clarifies state and hierarchy — it never slows down frequent actions.

### 12 Animation Mechanics (1–12)
1. **Snappy durations (`< 300ms`):** Micro-interactions run `100–180ms`; modals/sheets/expands run `180–240ms`. Never exceed `300ms` for routine controls.
2. **Never linear for spatial motion:** Use ease-out (`cubic-bezier(0.2, 0, 0, 1)`) for entrances, spring (`cubic-bezier(0.34, 1.56, 0.64, 1)`) for tactile press bounce-back, and ease-in-out for toggles/indicators.
3. **GPU-composited properties only:** Animate `transform` and `opacity` — never animate `width`, `height`, `top`, `left`, or `box-shadow` in hot loops.
4. **Interruptible motion:** Prefer CSS transitions and spring physics over locked keyframes so rapid clicks reverse smoothly mid-flight.
5. **Exaggerated error feedback:** Use a crisp horizontal shake (`@keyframes aq-shake`, `280ms`) on `.field-error` / `[aria-invalid="true"]` (and `Animatable` shake on Compose).
6. **Spatial continuity:** Directional slides (`8px` horizontal) show relationship between adjacent segmented sub-tabs.
7. **Exit faster than enter:** Dismiss modals/toasts crisply without lingering.
8. **Stagger with restraint:** Keep list staggers tiny or omit them inside high-frequency dashboards.
9. **Scale + opacity entrances:** Modals and popovers enter cleanly from `scale(0.98)` + `opacity: 0` → `1` (`<= 220ms`).
10. **Tactile press response:** Interactive buttons/chips compress subtly on press (`scale(0.97)`) and spring back cleanly.
11. **Honor reduced motion:** Wrap all non-essential motion in `@media (prefers-reduced-motion: reduce)` (Web) or platform animation scale (Android/Desktop).
12. **Purpose over decoration:** Zero gratuitous bouncing, looping pulses, or distracting AI sparkle motion.

### 8 Core UX Laws (13–20)
13. **Fitts's Law:** Keep primary targets large, predictable, and close to the user's pointer/thumb flow.
14. **Minimum hit areas (`>= 44×44px` / `48dp`):** Compact icons (`16–24px`) MUST expand hit targets via padding or `::after { inset: -8px; }` (e.g., `.sidebar-child-add`, `.sidebar-child-edit`, `.chip-remove`).
15. **Hick's Law:** Limit simultaneous choices per card/row; prefer progressive disclosure and max 1 primary CTA.
16. **Miller's Law (chunking):** Group raw digits and codes visually (e.g., `731 865` for 6-digit pairing/TOTP codes, grouped KPI metrics).
17. **Doherty Threshold (`< 400ms`):** Show instant visual feedback (`< 100ms` active state, skeleton shimmer, or optimistic UI) on every action.
18. **Postel's Law (forgiving inputs):** Accept messy input (`HTTPS://www.Example.com/path`, extra spaces, uppercase emails) and normalize cleanly (`normalizeDomainInput`) instead of scolding users.
19. **Jakob's Law:** Match familiar platform conventions (sticky left sidebar, segmented pills, standard cancel/confirm modal order).
20. **Frequency of Use Law:** High-frequency actions (sidebar tab switch, keyboard nav, repeated row clicks) stay **instant or `<= 80ms`**; reserve richer transitions for infrequent moments (modal open, undo, error).

---

## 13. 13 High-Craft Micro-Interactions (Video-Distilled: `@niki.aroca` — `DhbYXXMIKDS`)

> Source: `https://www.instagram.com/reel/DhbYXXMIKDS/` (`[Observed]` `frame_03_00-23.png`, `frame_04_00-54.png` + `[Spoken]`, 56.5s).

| # | Micro-Interaction | Web (`apps/parent-app`) | Android (`Jetpack Compose`) | Desktop (`Avalonia UI`) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Tactile Button Press** | `:active { transform: scale(0.97) }`, `150ms` spring | `Modifier.aegisPressScale()` (`0.97f`, `DampingRatioMediumBouncy`) | `Button:pressed` `scale(0.97)` (`120ms`) |
| 2 | **Sliding Tab Indicator** | `.seg-indicator` `translateX` (`180ms` ease-out) | `AnimatedContent` / sliding indicator offset | `BrushTransition` / active highlight |
| 3 | **Animated Number Counter** | `220ms` ease-out roll on `.kpi-value` (never live 1s timers!) | `animateIntAsState` on Coins/Gems/XP | Crisp bound value update (`tabular-nums`) |
| 4 | **Mouse Spotlight Glow** | Delegated `--spot-x`/`--spot-y` radial gold glow (`@media (hover: hover) and (pointer: fine)`) | N/A (touch) | Subtle gold `BorderBrush` hover transition |
| 5 | **Exaggerated Error Shake** | `@keyframes aq-shake` (`280ms`) on `.field-error` / `[aria-invalid="true"]` | Horizontal `Animatable` shake (`280ms`) | Highlighted inline validation text |
| 6 | **Interruptible Modal Entrance** | `scale(0.98→1)` + `opacity` (`< 220ms`) | `AnimatedVisibility` scale + fade (`< 220ms`) | Subtle opacity/margin transition |
| 7 | **Directional View Slide** | `8px` horizontal slide on segmented sub-tabs | `slideInHorizontally` (`< 220ms`) | Smooth view swap |
| 8 | **Expanding Card / Disclosure** | Smooth opacity/transform reveal on toggle | `animateContentSize(spring())` | Instant/soft panel reveal |
| 9 | **Animated Undo (5s Toast)** | `Zmazané · Späť` toast restoring exact snapshot + Firestore | Snackbar undo for list deletions | Non-blocking undo toast/status |
| 10 | **Instant Focus Ring Morph** | Crisp `:focus-visible` gold outline (`120ms`) | Material focus indicator | Keyboard focus highlight |
| 11 | **Hover Tint & Lift Restraint** | Subtle `--bg-subtle` fill shift (`120ms`, no jumpy lifts) | Ripple indication on row click | `BrushTransition` (`140ms`) |
| 12 | **Toggle / Switch Spring** | Smooth thumb slide + track tint (`150ms`) | M3 `Switch` spring thumb | Fluent `ToggleSwitch` transition |
| 13 | **Optimistic Confirm Feedback** | Instant button/pill state swap + `.confirm-banner` | Immediate chip/snackbar confirmation | Inline status confirmation |

**Guardrails:** Zero hover/spotlight leaks onto touch (`@media (hover: hover) and (pointer: fine)`); full `@media (prefers-reduced-motion: reduce)` disable on Web and OS animation scale respect on Android/Desktop; zero sparkles (`✨`) anywhere in UI chrome.

---

## 14. UX Craft, Forms & Resilience Rules

> Synthesized from reels `DhLgVZEyEfT`, `DhV7StXx1Sh`, `DgqecrwSBbH`, `Df7ehKURrLy`, and `DgQVFa-RMeZ` + web craft standards.

1. **Validate on Blur ("Reward Early, Punish Late"):** Never scold users while they are still typing. Validate fields on `blur`; once `.field-error` is shown, clear it immediately on `input` as soon as the value becomes valid.
2. **Disable on Submit:** Disable primary submit buttons (`disabled` / `enabled = !isSubmitting` / `IsSubmitting`) while async mutations are in flight to prevent duplicate writes.
3. **`<form>` Enter-to-Submit:** Wrap every auth, add/edit child, domain, co-parent, and message input bar in a native `<form>` (or `IsDefault="True"` on Desktop) so pressing `Enter` submits cleanly.
4. **Pause Toasts on Hover:** Hovering over a `.toast` (`mouseenter` / `mouseleave`) pauses its auto-dismiss timer and resumes cleanly on leave.
5. **Fast-Exit Modals (`Esc` / Backdrop / `×`):** Every modal closes on `Escape`, backdrop click, or a `>= 44×44px` close button, with exit faster than enter (`120ms` exit `<` `180ms` enter).
6. **`scroll-margin-top`:** Apply `scroll-margin-top: 84px;` to `.card`, `h1, h2, h3`, and `section[id]` so anchored scrolls never hide beneath the sticky frosted topbar.
7. **Explicit `aspect-ratio` on Images:** Reserve media geometry upfront (e.g., `aspect-ratio: 4 / 3` on proof thumbnails, `1 / 1` on pixel-art hero frames) to eliminate Cumulative Layout Shift (CLS).
8. **Error State with Retry Button:** Never dead-end users on a sync/network error. Render a clear `.error-retry-banner` with a **`Skúsiť znova` / `Retry`** action.
9. **Human Relative Dates:** Format recent timestamps warmly in SK/EN (`"Práve teraz"`, `"Pred X min"`, `"Pred X h"`, `"Včera"` / `"Just now"`, `"Yesterday"`) — never raw second counts like `"Pred 94451s"`.
10. **Von Restorff 1-Emphasis Budget:** Give at most **one** element per view/section strong visual emphasis (primary Gold CTA or highlighted status); everything else stays calm.
11. **Peak-End Rule:** Make key completion moments (onboarding finished, quest approved, reward claimed) crisp and reassuring (`.confirm-banner`, clean status feedback).
12. **Origin Awareness:** Animate sheets, menus, and popovers outward from the control that triggered them (`transform-origin`), never spawning randomly from the opposite corner.
13. **5 Spacing Rules:** Keep at most **3 distinct spacing sizes per screen**, all snapped strictly to the `8px` scale, with tighter gaps inside groups than between groups (Gestalt proximity), consistent alignment rails, and generous outer breathing room.
14. **Keyboard-Safe Buttons & Forms:** Ensure Android forms apply `imePadding()`, Desktop supports `IsDefault` + Tab order, and Web keeps visible `:focus-visible` gold outlines unobstructed by sticky chrome.

---

## 15. GDPR Privacy UX & OWASP Mass Assignment Security Rules

> Synthesized from reels `DfM3OQqlE8V` and `Df0iNHRoAkP` + EDPB guidelines & OWASP API3:2023.

### 15.1 GDPR Privacy UX (EDPB Compliant)
- **Equal-Prominence Reject / Accept (First Layer):** Cookie consent banners MUST give **Reject (`Iba nevyhnutné`)** and **Accept (`Prijať všetko`)** equal size, contrast, and visual weight (both `.btn-secondary` — zero `.btn-primary` dark-pattern bias).
- **Zero Pre-Ticked Boxes:** Non-essential analytics/tracking MUST default to OFF until explicitly accepted.
- **Timestamped Consent Log:** Persist structured consent decisions (`{ decision, timestampIso, policyVersion, categories: { essential: true, analytics } }`) and provide a **Reset Cookie Consent** control inside *Nastavenia*.
- **GDPR Art. 8 Parental Consent:** Collecting child data requires verified parent/guardian authorization under the family account.
- **Transparency & Breach Readiness (`privacy.html`):** Clearly disclose subprocessors (Google Cloud / Firebase `eur3`, GitHub Releases), retention window (`12 months` auto-purge / instant parent erasure), EU Standard Contractual Clauses (SCCs), and the **72-hour breach notification** process (`support@aegisquest.app`).

### 15.2 OWASP API3:2023 Mass Assignment Prevention
- **Explicit DTO Allowlisting:** NEVER spread raw `req.body` directly into database/Firestore state on any `POST`, `PUT`, or `PATCH` endpoint.
- **Server-Side Role & Tenant Assignment:** Always derive `role`, `isAdmin`, `plan`, `ownerUid`, and `familyId` strictly on the server from verified auth claims — never trust client-supplied values for privileged fields.
- **Privilege-Escalation Regression Tests:** Maintain automated backend tests injecting `{ role: 'admin', isAdmin: true, plan: 'enterprise', ownerUid: 'attacker-uid' }` into create/update payloads and asserting zero elevation.

---

## 16. Familiar Native & Action-First Patterns (`v1.0.10`)

> Cross-platform UX contracts grounded in **Jakob's Law** and the approved action-first redesign across **Parent Web (`apps/parent-app`)**, **Android Jetpack Compose (`agents/android-dpc`)**, and **Desktop Avalonia (`apps/desktop-native`)**.

### 16.1 Action-First Overview (`Prehľad`)
- **Top Pending-Approvals Queue (`Čaká na schválenie`):** Surface time requests, quest photo proofs, and child habit valuations at the very top with 1-click **Approve / Deny** actions. When empty, render a calm 1-line **„Všetko vybavené"** state (never a loud empty box).
- **Live Circular / Arc Screen-Time Ring:** Prominent `tabular-nums` remaining-time readout with semantic color-coded progress arc (safe green / warning amber / danger red) — **NO trailing stop dot** on the arc end.
- **1-Click Quick Actions:** Paired immediately beside the ring: **`+15 min`**, **`+30 min`**, and **`Pauza / Obnoviť`**.
- **Compact KPI Strip Below:** Equal-height metric tiles sit below the primary action area so parents act first and inspect metrics second.

### 16.2 Zero Nested Card Soup (`Inset Grouped` Settings & Lists)
- **Web (`apps/parent-app`):** Eliminate nested `.card.card-subtle` inside `.card`. Use `.inset-group` with hairline-divided `.inset-row` entries (no bottom border on the last row).
- **Desktop (`apps/desktop-native`):** Eliminate nested elevated `<Border>` boxes inside `Border.card`. Use `.inset-group` / `.inset-row` container patterns with subtle `1px` internal separators.
- **Android (`agents/android-dpc`):** Group related rows inside `InsetGroupedSection` separated by `HorizontalDivider` aligned with text start.

### 16.3 Searchable App Limits + Detail Sheet (`Limity`)
- **Top Controls:** Search input + category filter chips (**`Všetky`**, **`Hry`**, **`Sociálne`**, **`Video`**, **`Vzdelávanie`**, **`Zablokované`**).
- **Calm App List:** Hairline-divided app rows displaying app identity, compact usage progress bar, and inline **Allow / Block** toggle.
- **Detail Sheet / Modal:** Clicking any row opens a Detail Sheet / Modal containing the visual **Time Limit Slider + Confirm** button, **Category selector**, and one-click **„Nastaviť pre všetky deti naraz"**.

### 16.4 24h Routine Day Timeline (`Rutiny`)
- Horizontal **`00:00–24:00`** timeline bar rendering active routine windows + a clear **current-time marker**.
- Placed cleanly above the 3-click quick routine templates and expandable routine editor.

### 16.5 Unified Child Adventure Hub (Android + Desktop)
- **Matching 4-Tab Structure:** **`Hrdina`**, **`Appky`**, **`Úlohy`**, **`Obchod`**.
- **Hero Screen Layout:** Prominent circular/arc screen-time gauge + compact Hero / Streak header + expandable voluntary self-goal.
- **Calm Action Discipline:** Strictly **max 1 primary Gold CTA per tab**; **zero technical jargon** in all child copy (`SK` / `EN`).

### 16.6 Quick Command Palette (`Ctrl/Cmd+K`)
- Available on **Web** and **Desktop** via `Ctrl+K` / `Cmd+K` (and trigger button in top chrome).
- Supports instant keyboard jump to any **child**, **tab**, **app**, **routine**, or **quick action** (with `Escape` to close and clear active-item highlight).

### 16.7 Preserved Invariants (`v1.0.10`)
- **Dual Theme Tokens:** Nordic Carbon & Gold (Dark) + Warm Paper & Gold (Light).
- **Hard Visual Bans:** ZERO `#0F172A` / `#1E1B4B`, ZERO `✨` sparkles, zero blocked-page preview card, inline `style="` `<= 15` in `apps/parent-app/src/app.ts`.
- **Navigation & Shell:** 1-word parent nav tabs, sidebar child switcher, scannable enrollment QR code on **`Zariadenia`**, continuous global cursor spotlight (`@media (hover: hover) and (pointer: fine)`).
- **Web Anti-Flash & Polish:** No dark-mode flash on first paint, `>= 44×44px` (`48dp` Android) hit areas, `aspect-ratio` reserved on media, and full `prefers-reduced-motion` respect.
