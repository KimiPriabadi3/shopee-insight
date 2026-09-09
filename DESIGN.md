# Design

Visual world for Shopee Insight. Mode: **Operate**. The surface is a console an operator returns to weekly, not a page they read once, so familiarity, density, and consistency outrank expression. Brand lives in the accent, the numerals, and the details around the edges.

## The world

**Operator console.** A cool neutral field with one warm accent. Structure comes from hairlines and space, not from stacked cards; a card exists only where a real panel floats above the field. Numbers are the loudest thing on the screen. Nothing decorative competes with them.

Anti-references: the marketing dashboard (giant KPI tiles with sparklines that mean nothing), the glassmorphic analytics template, gradient-filled charts.

## Color

Cool grey field, warm orange accent. The accent is reserved for primary action, current selection, and the brand mark. It never fills a chart series, a card background, or an inactive state.

### Light

| Token | Value | Use |
|---|---|---|
| `--bg` | `#f4f5f7` | Page field |
| `--surface` | `#ffffff` | Panels, table |
| `--surface-2` | `#fafbfc` | Table header, inset rows |
| `--line` | `#e3e6ea` | Hairlines, borders |
| `--line-strong` | `#cfd4db` | Focused input border |
| `--text` | `#14161a` | Primary text |
| `--text-2` | `#5b626e` | Labels, secondary |
| `--text-3` | `#8b93a0` | Placeholder, captions |

### Dark

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0e1013` | Page field |
| `--surface` | `#16191e` | Panels, table |
| `--surface-2` | `#1b1f26` | Table header, inset rows |
| `--line` | `#262b33` | Hairlines, borders |
| `--line-strong` | `#39404b` | Focused input border |
| `--text` | `#eceef2` | Primary text |
| `--text-2` | `#a3aab6` | Labels, secondary |
| `--text-3` | `#767e8b` | Placeholder, captions |

### Accent and semantics

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#ee4d2d` | `#ff6a45` | Primary action, selection, brand mark |
| `--accent-press` | `#d43d1f` | `#ef5c37` | Active state |
| `--accent-soft` | `#fff1ed` | `#2a1a15` | Selected row, accent chip ground |
| `--pos` | `#0f8f5f` | `#3ecf8e` | Growth, net revenue |
| `--neg` | `#d0342c` | `#ff6f6a` | Cancellation, decline |
| `--warn` | `#a86a12` | `#e0a33c` | Fee, caution |
| `--info` | `#2b62d9` | `#6f9bff` | Forecast series, informational |

Dark accents are lifted, not the light values reused, so AA holds on the dark field. Chart categories use a separate five-step neutral-to-accent ramp so a chart never reads as seven competing brand colours.

## Typography

One family: **Plus Jakarta Sans**, 500/600/700/800. It carries headings, labels, buttons, and data. **JetBrains Mono** appears in exactly one place, the process log, because that is actual log output.

Fixed rem scale, ratio ~1.15. No fluid clamp sizing.

| Step | Size / line | Use |
|---|---|---|
| `--t-display` | 2rem / 1.15, 800, -0.03em | KPI figures |
| `--t-h1` | 1.25rem / 1.3, 700, -0.02em | Panel titles |
| `--t-h2` | 1rem / 1.35, 700, -0.015em | Section headings |
| `--t-body` | 0.875rem / 1.55, 500 | Body, table cells |
| `--t-sm` | 0.8125rem / 1.5, 500 | Secondary, captions |
| `--t-xs` | 0.6875rem / 1.4, 700, 0.06em, uppercase | Column headers and field labels only |

All figures use `font-variant-numeric: tabular-nums`. Currency columns are right-aligned. Prose blocks cap at 68ch; tables run as wide as they need.

The uppercase tracked style at `--t-xs` is a functional label for form fields and table headers. It is never used as a kicker above a heading.

## Shape and depth

One radius system, applied everywhere:

- Panels and charts: `14px`
- Controls (button, input, select, tab): `10px`
- Chips, badges, pills: `999px`
- Table cells: `0`

Shadows always carry an offset and a soft blur, tinted with the field hue, never a zero-offset halo:

- `--sh-1`: `0 1px 2px rgba(16,20,28,.06), 0 1px 1px rgba(16,20,28,.04)` for resting panels
- `--sh-2`: `0 8px 24px -6px rgba(16,20,28,.14), 0 2px 6px -2px rgba(16,20,28,.08)` for things that genuinely float: top bar on scroll, toast, dropdown

Dark theme deepens both to `rgba(0,0,0,.5)` territory. Elevation is reserved for floating things; a resting panel gets a hairline, not a shadow stack.

## Layout

App shell, not a page:

- Top bar, 60px, sticky, hairline bottom, gains `--sh-2` once the page scrolls.
- Workspace below it: a 320px control rail (upload, fees, rules) and the results area. The rail is sticky on `≥1080px` and stacks above the results below it.
- Content max width `1560px`, gutter `24px` desktop and `16px` mobile.
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 56. More space above a heading than below it.
- Tables scroll inside their own `overflow-x: auto` container. The page body never scrolls sideways.

## Motion

Crisp and short. Motion reports state; it never performs.

- `--ease`: `cubic-bezier(0.23, 1, 0.32, 1)` for enter and exit.
- `--ease-move`: `cubic-bezier(0.77, 0, 0.175, 1)` for something travelling across the screen.
- Durations: press feedback 120ms, hover and colour 140ms, tab indicator and panel swap 200ms, toast 220ms in / 160ms out.
- Every pressable element takes `transform: scale(0.97)` on `:active`.
- The tab indicator slides on `transform`; panels cross-fade with a 4px rise.
- KPI figures count up once, 600ms, only when a dataset loads. That is a state change, not decoration.
- Hover effects sit behind `@media (hover: hover) and (pointer: fine)`.
- Under `prefers-reduced-motion: reduce`, movement and count-up are removed; opacity and colour transitions stay.
- No page-load choreography. The tool opens into the task.

## Components

Every interactive element ships default, hover, focus-visible, active, disabled. Data regions additionally ship empty, loading (skeleton rows shaped like the real table, never a centred spinner), and error.

- **Button:** primary (accent fill, white label), quiet (hairline, surface fill), ghost (text only). One shape, one height per size across the whole app.
- **Input:** label above at `--t-xs`, hairline border, border goes `--line-strong` on focus plus a 3px accent-tinted ring. Never placeholder-as-label.
- **Table:** sticky header on `--surface-2`, hairline row separators only, `--accent-soft` on the selected row, subtle hover tint. Sortable headers show direction with a caret that has a real inactive state.
- **Chip:** status expressed as word plus colour, never colour alone.
- **Toast:** bottom-right, enters and exits in the same direction so a dismissal reads as a reversal.

## Browser surfaces

Themed, not left at browser defaults: `::selection`, `caret-color`, scrollbars (both WebKit and `scrollbar-color`), the `:focus-visible` ring, and `accent-color` on native controls. Icons are a single stroke family at 1.75px, drawn on a 24px grid; no emoji stands in for an icon.

## Refused

- Nested cards, and cards used as generic containers where a hairline would do.
- Gradient text, decorative glass, coloured left borders, hard offset shadows.
- Sparklines or progress rings standing in for content.
- The accent colour on inactive states, chart fills, or as page decoration.
- Kickers and eyebrows above headings; section numbering.
- Em dashes in interface copy.
