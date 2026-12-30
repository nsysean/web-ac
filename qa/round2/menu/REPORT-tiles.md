# T9-A1 — Home/start tiles + Drive strip + GO

Scope honoured: only `src/ui/menu.js` (home/start sections) edited, plus this
report. No git. Reference: `recon/ui/main-menu-deep.md` §3.2/§3.4,
`recon/ui/audit-main-menu.md` #2/#5, `qa/reviewers/main-menu/REPORT.md`
remaining gaps 1–2.

## Start screen (AC 2×2, deep §3.2)
- First paint is now the start grid: 2×2 tiles 316×164px, 6px gutters,
  square corners, centred, top `356px × stage-scale` (whole-grid scale via
  existing `--acm-scale`, never reflow), hover/focus `brightness(1.15)`.
- Corner labels 13px white over dark gradient: **Main Menu** TL,
  **Career** TR, **Special Events** BL, **Custom Championships** BR.
- Original WEB-AC badge 180×110px centred on the cross gutter
  (`pointer-events:none`, so tile corners under it stay clickable via the
  surrounding tile area). Tile art is original CSS gradients + line-icon
  watermarks — no AC photography/logo.
- Home layout + footer hidden until a tile is chosen (AC start has no
  rail/footer). Main Menu → home in its existing home-idle state (no popped
  rail cell, no left title). Career / Custom Championships → Drive strip
  preselected Championship; Special Events → Drive strip preselected
  Special Events (dedicated sections don't exist; strip note says so).
- Keyboard: arrows move in the 2×2 (←/→ ±1, ↑/↓ ±2, wrapping), Enter/Space
  on a focused tile activates it, Enter with no tile focused = Main Menu.
  Document menu keys are guarded while start/drive are open (previously
  Enter at boot would have activated Drive behind the tiles).

## Drive strip (deep §3.4)
- Drive row and Drive rail cell now open a Drive section instead of jumping
  straight to a race (row sub changed to "Choose a session type"). Rail
  stays, wheel cell pops, "Drive" title left of rail; centre/right columns
  hide. Panel: stage x90, w726.
- Red gradient band (50px) fading into a chequered pattern at the right
  end; selected-mode name pill top-left; **GO circle Ø74px**, solid red,
  2px white ring, overlapping the band at right, hover brighten + scale.
  (Deviation: "GO" text inside — recon says no text label; kept for
  identifiability, aria-label `GO — <mode>`.)
- Mode strip: 10 circular icon buttons Ø40px across the panel (AC spacing
  ≈90px doesn't fit 10 modes in the 816px stage; space-between ≈73px
  pitch), label under each, selected = red-filled circle + white label,
  hover/focus preview-selects. Radiogroup semantics (`role=radio`,
  `aria-checked`). ←/→ cycle, Enter = GO, Esc / ‹ Back / Home rail cell
  returns home.
- Setup card under the strip: mode name, honest note (below), and live
  assists/camera/last-session from `settingsSummary` (same source as the
  home card; no invented values).

## Mode wiring (defensive; canonical engine modes only)
Engine/select accept only `practice|timetrial|race|quali`
(`game.showSelect`, `select.js` MODES). GO first tries a future
`game.openDriveMode(acModeId)` hook (handled unless it returns `false` or
throws), else `navigateMode(canonical)` with existing fallbacks, and emits
`ui:click {item:'drive:<id>', mode}` / `ui:screen {screen:'drive'}`.

| Strip mode | Opens | Note shown to player |
|---|---|---|
| Practice | practice | Free running |
| Hotlap | timetrial | Hotlap vs clock, ghost |
| Time Attack | timetrial | "Runs as Hotlap for now — no time-attack traffic yet" |
| Drift | practice | "Free practice — drift scoring not built yet" |
| Drag | practice | "Free practice — no drag strip / launch timing yet" |
| Quick Race | race | Grid start vs AI (default selection) |
| Race Weekend | quali | Qualifying, then race |
| Championship | quali | "Opens a race weekend — standings not built yet" |
| Online | — | **Unavailable**: dimmed, "(unavailable)" label, `aria-disabled`, GO disabled, note "WEB-AC has no multiplayer servers yet" |
| Special Events | race | "Opens a quick race — curated events not built yet" |

No mode is faked: fallbacks are labelled in the UI before GO is pressed.

## Verification
- `node --check src/ui/menu.js` — OK.
- Browser harness: **not run** — RAM gate: ~580–700MiB available of 8GiB
  under concurrent load at build time (one-shot rule: only if RAM allows).
  Layout/behaviour are source-verified only; needs a harness shot pass
  (start grid, home after Main Menu, Drive strip, Online disabled state)
  when RAM frees up. Watch items for that pass: tile label/badge overlap,
  chequer fade under GO, strip label wrapping ("Race Weekend",
  "Special Events", "Online (unavailable)"), start-grid bottom at 720p
  (356×0.941 + 334×0.941 ≈ 649px, fits).
- Behavioural change other agents should know: boot now lands on start
  tiles — scripts clicking mode labels at boot must click **Main Menu**
  first (or Career/Special/Championships for the strip); Drive row no
  longer starts a race directly, GO does.
