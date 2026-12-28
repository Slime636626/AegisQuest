# AegisQuest UI Design System & Grid Rules

These rules are **mandatory** across **Parent Web (`apps/parent-app`)**, **Android Jetpack Compose (`agents/android-dpc`)**, and **Desktop Avalonia (`apps/desktop-native`)**.

---

## 1. 8px Spatial Rhythm

All padding, margins, gaps, and component spacing MUST derive from the 8px spatial scale. Arbitrary magic pixel values are forbidden.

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

## 2. 12-Column Responsive Bento Grid (Web)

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

## 3. Standardized Card Anatomy

Every `.card` MUST follow one authoritative surface contract:

- **Border radius:** `18px`
- **Padding:** `20px 24px` (`var(--space-5) var(--space-6)`)
- **Border:** `1px solid var(--border)`
- **Grid cell height:** `height: 100%` inside `.bento-grid` with `display: flex; flex-direction: column; gap: 14px;`
- **Three predictable zones:**
  1. `.card-head` — Title (plus optional `.card-subtitle` / `.eyebrow`) on the left, right-aligned action or status pill (`.card-head-meta`).
  2. `.card-body` — Primary content with `flex: 1` so sibling cards stay balanced.
  3. `.card-foot` — Bottom-aligned actions with `margin-top: auto` for uniform horizontal alignment across grid rows.

---

## 4. Fixed-Rail Dense Rows (No Scattering)

Controls MUST snap to predictable vertical column rails regardless of label length:

- **`.kpi-grid`** — 4 equal-height `.kpi-card` metric tiles with `font-variant-numeric: tabular-nums`.
- **`.app-row-grid`** — Fixed CSS grid columns: `app identity & category | slider + live badge | confirm + toggle/status`.
- **`.cat-row-grid`** — Fixed CSS grid columns: `category name & count | slider + badge | confirm`.
- **`.setting-row`** — Left-aligned label + subtitle, right-aligned control, `min-height: 52px`, subtle hairline divider.
- **`.form-grid` / `.form-grid-3`** — Structured, labelled `.field` inputs (never loose unaligned inputs).
- **`.tile-grid-2` / `.tile-grid-3` / `.tile-grid-4`** — Equal-height cards for routines, shop items, children, devices, and web preset toggles.

---

## 5. Zero Inline Layout Sprawl

- Inline `style="..."` attributes are **forbidden** for layout, spacing, typography, or colors in `apps/parent-app/src/app.ts`.
- Inline `style="..."` is permitted **ONLY** for runtime-computed data values (e.g., `width:${pct}%` on progress bar fills, dynamic color tint variables, or map container height).
- All structural and visual styling MUST live in semantic classes inside `apps/parent-app/src/styles/theme.css`.

---

## 6. Nordic Carbon & Gold (Dark) + Warm Paper & Gold (Light) Tokens

- All backgrounds, surfaces, borders, text, alerts, and previews MUST reference semantic CSS custom properties (`--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--border`, `--border-strong`, `--text-primary`, `--gold`, `--on-gold`, `--danger-border`, etc.).
- Hardcoded light surface/border hexes (e.g., `#F4F4F0`, `#EAEAE3`, `#FECACA`) are **forbidden** inside component rules.
- Legacy dark navy colors (`#0F172A`, `#1E1B4B`) are **strictly forbidden** across all platforms.
- Both Automatic System theme and explicit Dark/Light overrides MUST render cleanly with accessible contrast.

---

## 7. Accessibility & Ergonomics

- **Touch targets:** Minimum `44px` height/width for all interactive buttons, toggles, and chips.
- **Tabular numbers:** `font-variant-numeric: tabular-nums` on all countdown timers, counters, limits, percentages, and currency balances.
- **Focus visibility:** Clear `:focus-visible` gold focus ring on every interactive control.
- **Reduced motion:** Respect `@media (prefers-reduced-motion: reduce)` for transitions and animations.
- **3-Click Rule:** Core parent actions (block/allow app, adjust limit, approve request, toggle routine) MUST be reachable in `<= 3` clicks.
- **Sliders + Confirm:** Prefer visual sliders paired with an explicit confirm button over raw numeric text inputs for time limits.
