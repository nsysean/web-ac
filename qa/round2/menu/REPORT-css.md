# Round2 T9-A5 — ui.css polish / accessibility

Scope honoured: only `src/ui/ui.css` edited (+ this report), no git, no
layout/metric change on fine-pointer desktop. Input: ui.css (635 lines) +
`qa/reviewers/mobile-pages/REPORT.md` (remaining small targets: Credits
35×15, stars 13×17, back/swatches 40², tabs 36px). Contrast ratios computed
from the token hex values (WCAG relative luminance), not eyeballed.

## Changes (tokens in place + one appended section; +95 lines total)

### Focus-visible
- One ring for everything under `#ui-root`/`.ac-root`: 2px white outline,
  2px offset, red halo (`box-shadow:0 0 0 4px var(--ac-red)`). Reads on dark
  panels, on red selected/primary, and over the bright 3D scene. ID
  specificity outranks component sheets injected after ui.css, so menu /
  select / setup / replay buttons that previously had `outline:none` or no
  rule (e.g. `.acm-footer button`) now get a ring. Per-component
  `:focus-visible` backgrounds (btn red fill etc.) still apply underneath.
- Range inputs excluded from the full-width outline; thumb ring kept and
  the Firefox thumb ring added (was webkit-only).
- Mouse/touch `:focus` untouched. `forced-colors:active` → `Highlight`
  outline, selected/primary keep their fill.

### Scrollbars
- Was `.ac-scroll`-only (and Firefox thumb red vs webkit grey — inconsistent).
  Now every UI scroller: thin 8px square bar, `#7A8387` thumb on
  `rgba(255,255,255,.06)` track, red hover / brighter-red active, transparent
  corner, `scrollbar-width/color` for Firefox. `.ac-table-wrap` gains
  `overscroll-behavior:contain`.

### Reduced motion / transparency
- Existing `prefers-reduced-motion` block kept; added delay kills
  (`animation-delay`/`transition-delay:0`) — a delayed staggered fade-in
  otherwise sits at `opacity:0` — plus looping blink/pulse/error-toast
  animation off and no `:active` nudge.
- New `prefers-reduced-transparency`: panels/HUD go ~opaque.

### Contrast (AA small text = 4.5:1)
| Item | Before | After |
|---|---|---|
| `--ac-muted` on hover row `#3A4043` | `#9AA3A6` 4.09 | `#A7B0B3` 4.77 (6.13 on row, 7.36 on bg) |
| `--ac-faint` on bg / row | α.38 → 3.27 / 3.09 | α.55 → 5.30 / 4.80 |
| `.ac-label--red`, `.ac-accent` | `--ac-red2` 2.78 on row | new `--ac-red-text:#FF6B6B` 4.88 on row |
| `.ac-badge--purple` text | white 2.66 | `#1D0B38` 6.81 (matches green/amber/blue badge pattern) |
| selected-card sub on red | α.82 → 4.45 | α.92 → 5.41 |
| `--ac-hud-label` | `#9AA3AD` | `#AEB8BE` (translucent panel over bright sky) |
| `::placeholder` | UA default grey | `--ac-muted`, opacity 1 |

Already passing, left alone: text on row 12.1, white on red 6.26 (red2
4.88), HUD green/red/purple on near-black 11.6/5.0/6.4, green/amber badges.
Disabled opacity (.38–.42) left as-is — WCAG-exempt and raising it reads
as enabled.

### Touch targets — `(pointer:coarse)` only
- `.ac-btn`/`.ac-card`/segmented/select/text inputs/textarea: `min-height:44px`
  (btn was ~42, segmented ~34, select 32); `.ac-btn--sm` 40px (dense rows).
- Toggle wrap (the label hit area) 44px; bare checkbox/radio 20px.
- Slider hit height 22→44px, thumb 12→20px (webkit `margin-top` recomputed
  −8.5px for the 3px track).
- mobile-pages leftovers: `.acm-footer button` (Credits) ≥44×44,
  `.sel-star` 36×40, `.sel-back`/`.sel-swatch` 40→44²,
  `.sel-head-btn`/`.sel-group-tab` 36→44px tall (`!important`, injected sheet).
- `touch-action:manipulation` on buttons/links/labels/tabs (no double-tap
  zoom delay), tap-highlight transparent on root.

### Font stacks
- `--ac-font` gains Roboto/"Noto Sans" before Arial (Android/Linux);
  `--ac-font-cond` now leads with "Barlow Condensed" + "Segoe UI Condensed"
  (the stack hud.js already used); `--ac-font-mono` gains Roboto Mono /
  DejaVu Sans Mono. No webfonts added (clone rule: no external assets), so
  these only pick up locally installed faces.
- **Not fixable from ui.css (owners):** menu.js, select.js (Inter-first),
  results.js, settingsScreen.js, photoMode.js, replayUI.js, touchControls.js
  each declare their own root stack; apps.js/deltaBar.js their own condensed
  stack. Switching those roots to `var(--ac-font)` / `var(--ac-font-cond)`
  is the remaining consistency step — deliberately not force-overridden
  here, as metric changes could reflow their fixed layouts.

## Sanity
- Balanced-braces probe: 292 `{` / 292 `}`, parens 419/419, depth never
  negative, ends 0. File 635→730 lines. No CSS parser in repo
  (`node_modules` absent), so no full parse; appended block uses only
  standard properties/media features with graceful no-op fallback
  (`prefers-reduced-transparency`, `forced-colors`).
- Not browser-verified (no browser in this task): coarse-pointer sizes and
  the universal focus ring want one screenshot pass at 390×844 + a keyboard
  tab-through of menu/select/settings before merge.
