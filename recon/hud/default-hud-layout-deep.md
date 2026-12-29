# WEB-AC Recon R2 (Wave 2) — Default HUD layout deep: stock AC + ACC, app bar, virtual mirror, pedals/inputs

Reference only, `recon/` only. No ripped assets/fonts to ship; layout facts + original schematics.
**Measurement basis:** all `%` = % of 1920×1080 frame, format `x,y,w,h` (top-left origin), px in
parentheses. Hex/font/opacity are **visual estimates from cited screenshots** unless marked
*documented* (config/key). Neither game publishes design tokens; AC apps are movable so its
"default" is a starting desktop, not a fixed grid — that distinction is the core finding.
Images: `../images/hud/hud-layout-deep-*` (9). Sources: `sources-default-hud-layout-deep.json`.

## 0. The two paradigms in one line

| | Stock AC (2014) | Stock ACC |
|---|---|---|
| Model | Floating app windows, drag anywhere (even other screens), pin top-right, resize by edge handles; layout auto-saved on clean exit, per-car in CM description | Fixed anchored widgets; **cannot drag individually**; only global scale, safezone margins, per-widget on/off |
| Entry point | Right-edge hover **app bar** (icons) | Options → HUD page toggles; F2 cycles HUD pages incl. blank |
| Default read | Essentials/Gears bottom area + virtual mirror top-centre + F9 bottom strip (race) | Timing TL, session+mirror TC, ratings TR, realtime/MFD BL, tyres+fuel+gear/speed+pedals BR |
| Customisation depth | Position/size per app, 4 virtual desktops (Ctrl+U), pin/lock | `overallHUDScale`, safezones, widget visibility, mirror size/offset (config) |
| Sources | https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/ ; https://www.content-manager.org/assetto-corsa-apps | https://solox.gg/acc-hud-explained/ ; https://steamcommunity.com/app/805550/discussions/0/1738888024496511155/ |

Original schematics (drawn from tables below, not screenshots):
`hud-layout-deep-ac-default-map.jpg`, `hud-layout-deep-acc-default-map.jpg`.

---

## 1. Stock AC — element by element

### 1.1 App bar (the defining AC element) — `hud-layout-deep-ac-appbar.jpg`
Crop shows: dark strip flush to right edge, circular white line-icons, red chevron header,
hover tooltip extending left with red right-edge bar, selected/hover icon filled red.

| Property | Value @1920×1080 |
|---|---|
| Reveal | Mouse to right edge/corner in-car; vertical popout taskbar (documented: GTPlanet/Dedoimedo/Steam) |
| Bar geometry | `x 96.7, y 0, w 3.3, h 100` (63px wide, full height); hidden state w≈0 (edge sliver only) |
| Bar fill | `#3A3F44`–`#454B52`, opacity ≈0.92; 1px left divider `#E10600` at ≈0.5 alpha (visible in crop) |
| Header chevron | `w 3.3, h 3.5` (63×38px), fill `#D9040B`, white chevron glyph ≈20px; scrolls icon list |
| Icon cell | 56px pitch (5.2% H); icon disc Ø≈48px (2.5% W), ring 3px `#FFFFFF`, glyph white line-art on transparent/dark |
| Icon states | Idle: white glyph; hover/selected: disc fill `#D9040B`, glyph stays white (speedo icon in crop); active app: icon remains highlighted |
| Tooltip | Left of bar, `h 5.2` (56px), width auto ≈180–340px (9–18% W) by label; fill `#5A6068` ≈0.95, text 20–22px white `#FFFFFF` left-padded 16px, **6px red bar `#E10600` on right edge** abutting bar |
| Behaviour | Click icon = toggle app window; click app's top-left AC logo / × = close; drag header = move; edge handles = resize; pin icon (top-right of app, red square in crops) = lock position |
| Scroll | Icon column scrolls when apps exceed height; chevrons top (and bottom) |

Stock app list (documented, launcher "apps list"): Basic info/Essentials, Chat, Tyres, Real time,
Help (`?`), Lap time, Pit stop presets, Friends leaderboard, Camera onboard customisation,
Time of day, **Input monitor/Pedals**, Time performance (Performance Delta), **Gear/rpm (Gears)**,
Track map, Rankings, G-meter — plus dev apps behind `ENABLE_DEV_APPS=1` in
`system/cfg/assetto_corsa.ini`. https://wonderingames.com/product/assetto-corsa/ ;
https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/

### 1.2 Default desktop (fresh profile, desktop 1) — positions
AC remembers user layout; values below = factory/common starting placement + screenshot
measurement. Treat as WEB-AC spawn positions, then let user drag.

| Element | x,y,w,h % (px) | Font @1080p | Colours / opacity |
|---|---|---|---|
| Virtual mirror (F11) | `38,0.8,24,10.5` (730,9,461,113); centre x=50% | — (render) | Opaque render, thin dark frame `#111111`, slight trapezoid/rounded bottom corners in ACC; AC plain rect |
| Essentials (speed/gear/rpm/lap/ABS/TC) | `76,76,20,21` (1459,821,384,227) bottom-right default-ish; many place top-centre over mirror | Gear 90–120px bold; speed 44px; labels 16–18px | Panel `rgba(20,24,28,.78)` `#14181CC7`, white `#FFFFFF`, muted `#B8BEC4`, red accent `#E10600` |
| Gears app (alt to Essentials) | `84,70,13,27` (1613,756,250,292) portrait | Gear glyph ≈130px (12% H); speed `0` ≈44px; `kmh` 20px | Panel slate `#46525E` ≈0.9 in crop (older skin) / dark translucent modern; RPM arc track `#2A2E33`, fill white→red, turbo arc red |
| Tyres app | `1,74,15,24` (19,799,288,259) bottom-left | Temps 20px, psi 18px | 2×2 tyre blocks blue `#2456C8` cold / green `#1DB954` / yellow-red hot; panel black 0.65 |
| Pedals / Input monitor | `63,82,12,16` (1210,886,230,173) left of Essentials, or beside tyres | Header 22px; no numerals | See §3.1 |
| Performance Delta (opt-in, recommended) | `39,16,22,15` (749,173,422,162) top-centre below mirror | Delta 40px bold; estimated lap 28px; labels 22px | No panel (transparent); bar track white outline, fill green `#00E676` gaining / red `#FF1744` losing; sector ticks grey `#8A8F94`, purple `#B388FF` best sector — `hud-layout-deep-ac-delta.jpg` |
| Real time / Rankings | `1,2,18,30` top-left (movable) | Rows 20px, header 16px | Zebra `rgba(10,14,20,.55–.8)`, orange gaps |
| Track map | `1,34,14,24` left-mid | — | White outline 3px, player dot red/white, opponents white dots, panel black 0.45 |
| F9 bottom leaderboard strip | `0,93.5,100,6.5` (0,1010,1920,70) full-width bottom | Names 22px, gaps 20px | `rgba(0,0,0,.72)` band; player cell highlighted; cycles: gap-to-leader / gap-to-nearest / alternative / off (documented) |
| Tab leaderboard (hold) | `30,18,40,60` centre overlay | Rows 24px | Dark panel 0.85, columns driver/team/laps/best |
| Damage displayer (Ctrl+Q/J) | `44,72,12,22` bottom-centre pop-in | — | Car silhouette, zones yellow→orange→red |
| Chat (MP) | `1,58,26,18` left | 18px | Black 0.5, fades after seconds |
| Help app | wherever dropped, ≈`30,20,40,50` | 20px mono-ish list | Lists F-keys; opened from `?` icon |
| Centre messages (penalty, PB, pit) | `35,38,30,18` centre | Title 28px caps, value 44px | Black panel 0.88, red `#C8000A` check/confirm chip, green delta `#22C55E` |
| Ideal line / labels | world-space, not HUD | Driver name plates ≈18px above cars | Ctrl+I line, Ctrl+L names |

App window chrome (all stock apps, from Gears/Pedals crops): header row h≈40px (3.7% H),
AC logo top-left ≈34px, title 22px white centred-left, **pin button 40×40px red `#D9040B`
square, white pin glyph, top-right**; body panel square corners (radius 0–4px), no border or
1px `rgba(255,255,255,.18)`. Pinned = header/pin fade, window click-through-ish locked.

### 1.3 AC scaling / persistence (documented)
- Per-app: drag = position, edge/corner handles = scale (content scales proportionally,
  fonts included); no global HUD scale slider in vanilla.
- **Ctrl+U cycles virtual desktops** (multiple saved layouts, e.g. race / setup / replay apps
  on different desktops); Ctrl+H hides/shows all apps on current desktop.
- Layout saved on normal session exit; CM notes per-car storage (arrange once per car/class).
- Triple screen: apps may live on side screens; mirror centred on centre screen.

---

## 2. Stock ACC — element by element

Measured from annotated full-HUD diagram `hud-layout-deep-acc-full-diagram.jpg`
(1024×576 source, scaled to 1920×1080 %) + cluster crop `hud-layout-deep-acc-cluster-pedals.jpg`.
Safezone default (documented `hud.json`): `safezoneLeft 20, Top 15, Right 20, Bottom 15`
(px at reference res ≈1.0% W / 1.4% H inset) — widgets anchor inside it;
`overallHUDScale` default ≈1.0 multiplies every widget from its anchor corner.

| # | Element | x,y,w,h % (px) | Font @1080p | Colours / opacity |
|---|---|---|---|---|
| 1 | Lap timing TL (pos chip, current, delta, BEST/LAST/PRED, lap count) | `1.0,2.5,19,16` (19,27,365,173) | Current lap 44px bold; delta 26px; labels 15px caps; pos chip 34×34px | Slanted (parallelogram, skew ≈−18°) black chips `rgba(0,0,0,.72)`; white text; delta green `#00E676`/red `#FF1744`; pos chip white bg black text (P1 gold in standings contexts) |
| 2+4 | Virtual mirror TC + session bar overlapping its bottom edge | Mirror `33,0,34,12.5` (634,0,653,135); session pill `40,0,20,4.6` (768,0,384,50) | Session `24:23 \| QUALIFYING \| 3:00 PM` 26px bold, dividers green `#00C853` | Mirror opaque render, bottom corners angled/notched; session pill black 0.85, bottom edge pointed centre |
| 3 | Warning box (pit limiter etc.) | `43.5,15,13,15` (835,162,250,162) centre, below mirror | `WARNING` 20px caps; `50 KM/H` 40px bold; sub 18px | Header strip red `#E10600` white text; body `rgba(0,0,0,.85)`; only appears on trigger |
| 5 | Ratings TR (CP/RC/SA/PC/CC/CN/TR) | `93.5,3,5.5,17` (1795,32,106,184), 7 rows | 18px bold, label left value right | Each row slanted black chip 0.72, white text; can be rating-sensitive auto-hide |
| 6–9 | Car cluster BR (tyres+brakes, fuel, gear/speed/rpm, pedal/electronics strip, server stats) | Whole `60,68,39,31` (1152,734,749,335); tyres sub `66,74,12,24`; fuel `79,80,7,16`; gear glyph centre ≈`88,82` | Gear 110–130px (10–12% H); speed 48px; unit 20px; rpm numeric 24px; fuel 20px; psi 20px; strip rows 20px | Feathered dark backing `rgba(0,0,0,.35–.55)` no hard box; gear/speed white `#FFFFFF`; tyre blocks green `#00D93B` in-window / blue cold / yellow-red hot, brake discs blue→green→red; compound `DRY 1` white 20px; strip rows slanted black 0.65, **MAP cell yellow `#FFD400` black text**; TC/ABS/BB white |
| 10 | Realtime standings BL (overall, ahead/behind rows) | `1,88,23,11` (19,950,442,119) collapsed form; expands upward with rows | Rows 22px; header 15px caps | Slanted black chips 0.72; white pos chip; class colour stripe; player row highlighted |
| 11 | Radar / proximity L-mid | `1,33,11,17` (19,356,211,184) | — | Translucent arc/track-edge lines white 0.5, player wedge centre, opponent blobs red/white by proximity; no panel |
| — | MFD BL (Insert cycles: pit strategy / standings / realtime / electronics; arrows edit) | `1,58,24,40` (19,626,461,432) when open, anchored bottom-left above realtime | Title 24px caps; rows 22px; values bold | Panel `rgba(8,10,12,.88)`, selected row white/red highlight, tab strip top; closed = invisible (default) |
| — | Standings tower (toggle) | `82,18,17,52` right side below ratings | Rows 20px | Slanted zebra black 0.65 |
| — | Track map (toggle) | `84,52,14,24` right-mid (or TL variant by page) | — | White outline, class-coloured dots |
| — | Weather widget (toggle) | `1,20,16,14` under timing | 20px | Black chips 0.72, icons + temps |
| — | Race info / flags / penalties | `38,14,24,8` under mirror (banner) | 28px caps | Flag colour full-bleed chip (yellow/blue/white/black), penalty red/white |
| — | Communication panel (race director msgs) | `30,82,40,14` bottom-centre stack, max 4 visible (documented defaults) | 22px | Black 0.8 chips, priority colours |
| — | Chat popup (MP) | `1,64,28,20` left, fades (default fadeout 7s, max 30 msgs documented) | 18px | Black 0.55 |
| — | FPS / server stats (toggle, off default) | Adjacent left of tyres `61,86,5,12` | 16px mono | Green/yellow/red latency dots (visible in diagram item 9) |
| — | Pit-stop / formation / start overlays | Centre `35,30,30,35` modal-ish | 32–56px | Black 0.88, red/white/green state colours; start lights centre-top |

Widget visibility keys (documented `hud.json` field names = the real widget inventory):
`basicCarInfoVisible, electronicsVisible, tyreTemps01Visible, laptimeInfo01Visible,
leaderboardVisible, raceStandingVisible, raceRealtimeStandingVisible, hotlapStandingVisible,
trackMapVisible, radarVisible, proximityIndicatorsVisible, virtualMirrorVisible,
ratingWidgetVisible, sessionInfoVisible, timeLeftWidgetVisible, raceNotificationsVisible,
communicationPanelVisible, serverStatsVisible, fPSVisible, wrongWayVisible,
raceDirectorInvestigationVisible`, plus `useMPH, showDriverNamePlates, chat*`.
Values 0/1 (some pages use higher enums). https://steamcommunity.com/app/805550/discussions/0/1642038749313944448/

### 2.1 ACC scaling / layout options (documented)
- Options → HUD: per-widget on/off; **race HUD widget scale** added v1.0.7 ("resize the
  elements of the race HUD overall") = `overallHUDScale` (≈0.75–1.25 usable; VR users report
  0.75 with safezones 200). Scaling grows widgets from screen corners inward — centre stays clear.
- Safezones L/R/T/B in `Documents/Assetto Corsa Competizione/Config/hud.json` shift anchor
  rectangle; triple-screen trick = safezoneLeft/Right ≈1400 to pull HUD onto centre monitor
  (documented community values 1400/1400, or 1450/1975 @7760×1440).
- No per-widget drag (common complaint, triples especially) — overlays (SimHub/Race Element)
  are the documented workaround. WEB-AC should not copy this limitation; copy the anchors.
- VR: Ctrl+←/→ move HUD forward/back, Ctrl+Shift+↑/↓ scale (vrSettings.json, tracker- vs
  face-locked layer).

---

## 3. Pedal / input indicators — deep

### 3.1 AC Pedals app (`hud-layout-deep-ac-pedals-app.jpg`)
- Order left→right (documented): **clutch, brake, throttle, FFB**. Vertical bars filling
  bottom→top inside white-outlined tracks on dark panel.
- Geometry @ default size: window ≈230×173px (`12×16%`); header 40px; plot area inset 14px;
  4 tracks each ≈34px wide (1.8% W), gap ≈12px, height ≈105px (9.7% H).
- Colours (estimate from crop + convention): clutch blue `#2B4BD8` outline/fill, brake red
  `#E10600`, throttle green `#00C853`, FFB grey/white `#D8DCE0` turning **red when clipping**
  (documented: set gain so FFB bar doesn't turn red most of the time).
- No numerals, no steering trace in stock app (steering = separate dev/input apps; community
  pedals apps add wheel glyph + handbrake). Fill is instantaneous, no smoothing/history trace.
- Input monitor (dev/basic variant): horizontal axis bars + numeric % for steer/throttle/
  brake/clutch — setup tool, not race HUD.

### 3.2 ACC pedal strip (inside BR cluster, `hud-layout-deep-acc-cluster-pedals.jpg`)
Not vertical bars — **3 slanted horizontal rows** under gear/speed, each row = pedal fill +
electronics cell sharing the row:

```
[Throttle ████████░░░░] [TC: 6/12]
[Brake    ██░░░░░░░░░░] [ABS: 6/12  BB: 58.0%]
[CL       ░░░░░░░░░░░░] [MAP: 1/12 (yellow)  FF]
```
- Strip geometry: `x 80.5, y 91, w 18.5, h 8` (1546,983,355,86); row h ≈26px (2.4% H), gap 3px,
  skew −18°, fill `rgba(0,0,0,.68)`.
- Pedal fill sweeps left→right behind label: throttle green-tinted, brake red-tinted,
  clutch (`CL`) grey/blue-tinted, at ≈0.55 alpha over black so white 20px label stays readable;
  empty portion stays black. (Tint estimate; some builds show near-white fill — keep tint subtle.)
- Right cells: `TC: n/12`, `ABS: n/12`, `BB: nn.n %`, `MAP: n/12` yellow `#FFD400` black bold,
  `FF` (force feedback/clip indicator) + lights/wipers/ignition icons at strip ends.
- ABS/TC intervention: corresponding cell flashes/highlights while active (peripheral cue);
  values update on adjustment with brief emphasis.
- No steering indicator, no clutch % numeral, no history trace in stock ACC either.

### 3.3 What to build (synthesis)
Ship both: ACC strip as default (compact, always with gear), AC vertical 4-bar app as movable
option incl. FFB-clip red state — FFB bar is uniquely AC and genuinely useful for gain setup.
Add optional steering arc/trace only as extra toggle (community convention, not stock).

---

## 4. Virtual mirror — deep

| Property | AC | ACC |
|---|---|---|
| Toggle | **F11** in-game (F11 in menu = fullscreen/windowed — documented clash) | HUD option `virtualMirrorVisible`; F2 page cycle can hide it with HUD |
| Position | Top-centre, flush-ish to top edge, centre x=50% | Top-centre, session pill overlaps bottom-centre edge |
| Size @1080p | ≈461×113px (`24×10.5%`), aspect ≈4.1:1. CSP adaptive-mirror proxy formula (documented config): height `0.1185×screenH`=128px, width `4×height`=512px (26.7% W), centreY `85+h/2` — close to stock feel | ≈653×135px (`34×12.5%`), aspect ≈4.8:1, wider than AC |
| Frame | Thin black border, square corners | Black frame, angled lower corners, centre notch for session pill |
| FOV | `assetto_corsa.ini [MIRRORS] FOV=` default 10 post-v1.1 (pre-1.1 ≈38); community sweet spot 20–30 (higher = wider in this param) | `cameraSettings.json mirrorFOV`; v1.7 added `hud.json virtualMirrorSize` + `virtualMirrorVerticalOffset` |
| Render cost note | Separate rear render; mirror quality/distance/frame-rate-limit options in ACC video settings | Same; virtual mirror recommended ON single-screen, optional triples/VR |
| Behaviour | Independent of Ctrl+H (apps) and F9 (strip) — three separate hide systems; hiding "the HUD" fully needs all three | Part of HUD pages (F2 blank page hides it) |

Sources: https://www.assettocorsa.net/forum/index.php?threads/new-virtual-mirror-adjustment.21916/ ;
https://www.overtake.gg/threads/assetto-corsa-competizione-v1-7-and-british-pack-dlc-now-available.198064/ ;
https://github.com/ac-custom-shaders-patch/acc-extension-config/blob/master/config/smart_mirror.ini

---

## 5. Toggle keys — complete HUD-relevant map

### AC (documented, Kunos FAQ #18 + Steam guide)
| Key | Action |
|---|---|
| Mouse → right edge | Reveal app bar |
| **Ctrl+H** | Show/hide all apps (current desktop) |
| **Ctrl+U** | Cycle virtual desktops (app layouts) |
| **F9** | Cycle bottom leaderboard: leader gap → nearest rival → alternative → off (race only) |
| **F11** | Virtual mirror on/off (menu: fullscreen toggle) |
| Tab (hold) | Centre leaderboard table |
| Ctrl+L / Ctrl+I / Ctrl+Q / Ctrl+J | Driver labels / ideal line / damage displayer enable / show damage briefly |
| Ctrl+G / Ctrl+T / Ctrl+A | Auto-shifter / TC level / ABS level (state shown in Essentials) |
| F1 / F2 / F3 / F5 / F6 | Cycle car cams / random / track / pivot / onboard cams (HUD persists across cams) |
| F8 / F12 | In-game screenshot / Steam screenshot (hide HUD first: Ctrl+H+F9+F11) |
| Home | Console |
| Alt+Enter | Fullscreen/windowed |

### ACC (documented)
| Key | Action |
|---|---|
| **F2** | Cycle HUD pages incl. help page and **blank (all hidden)** |
| **Insert** | Cycle MFD pages (pit/standings/realtime/electronics/off); arrows navigate/edit |
| F1 / 1 / 2 / 3 / F3 / F6 / F7 | Cycle cam / cockpit / bonnet / chase / TV / onboard / freecam |
| Shift+D / Ctrl+D | Dash display page up/down (in-car display, not HUD) |
| Ctrl+←/→, Ctrl+Shift+↑/↓ | VR HUD distance / scale |
| Enter | Chat |

Sources: https://www.assettocorsa.net/forum/index.php?faq/assetto-corsa-keyboard-shortcuts.18/ ;
https://steamcommunity.com/app/805550/discussions/0/2646361245003585459/ ;
https://solox.gg/assetto-corsa-keyboard-controls/

## 6. Typography / colour system (consolidated estimates)
- AC: humanist sans, regular weight labels, bold numerals; panel `rgba(16,20,24,.78)`,
  header slate, accent red `#D9040B/#E10600`, text `#FFFFFF`, muted `#AEB6BD`, semantic
  green `#00C853/#00E676`, amber `#FFB300`, blue `#2979FF`, purple `#B388FF`. Square corners.
- ACC: condensed bold numerals, caps micro-labels letter-spaced; slanted chips
  `rgba(0,0,0,.65–.85)` skew −18°, feathered cluster backing, MAP yellow `#FFD400`,
  delta/tyre semantics as above. No text stroke; legibility from chip/backing + shadow.
- Both: tabular numerals everywhere; gear is largest glyph on screen (AC ≈12% H in Gears app,
  ACC ≈11% H); centre 40%×40% kept clear except transient warnings/menus.

## Failed / dropped (recorded, moved on)
- Dedoimedo teaser + BMW record images: no HUD visible — downloaded, not kept.
- OverTake FAQ `driving.jpg`: banner crop, no HUD — not kept.
- No other download failures this topic.

## Replicate in WEB-AC:
Default = ACC anchored layout (instantly correct, no setup) + AC app-bar mode as the
customisation layer. Exact CSS positions (% of viewport, scale via `--hud-scale`):

```css
:root{--hud-scale:1;--safe-x:1.04vw;--safe-y:1.39vh; /* 20/15px @1920x1080 */
 --chip:rgba(0,0,0,.72);--red:#e10600;--green:#00e676;--yellow:#ffd400}
.hud{position:absolute;inset:0;pointer-events:none;font-family:"Barlow Condensed",system-ui,sans-serif;
 font-variant-numeric:tabular-nums;color:#fff;transform-origin:center}
/* ACC anchors */
.hud .timing{position:absolute;left:var(--safe-x);top:2.5vh;width:19vw;height:16vh}
.hud .mirror{position:absolute;left:33vw;top:0;width:34vw;height:12.5vh;background:#000;
 clip-path:polygon(0 0,100% 0,98% 100%,54% 100%,50% 88%,46% 100%,2% 100%)}
.hud .session{position:absolute;left:40vw;top:0;width:20vw;height:4.6vh;background:rgba(0,0,0,.85);
 font-size:2.4vh;font-weight:700;text-align:center}
.hud .ratings{position:absolute;right:var(--safe-x);top:3vh;width:5.5vw}
.hud .radar{position:absolute;left:var(--safe-x);top:33vh;width:11vw;height:17vh}
.hud .realtime{position:absolute;left:var(--safe-x);bottom:var(--safe-y);width:23vw}
.hud .mfd{position:absolute;left:var(--safe-x);bottom:12vh;width:24vw;height:40vh;background:rgba(8,10,12,.88)}
.hud .cluster{position:absolute;right:var(--safe-x);bottom:var(--safe-y);width:39vw;height:31vh;
 background:radial-gradient(120% 120% at 75% 65%,rgba(0,0,0,.5),transparent 70%)}
.hud .gear{position:absolute;right:7vw;bottom:9vh;font-size:11vh;font-weight:700;line-height:.9}
.hud .speed{position:absolute;right:1.5vw;bottom:11vh;font-size:4.5vh;font-weight:700;text-align:right}
.hud .pedal-strip{position:absolute;right:0;bottom:0;width:18.5vw;transform:skewX(-18deg)}
.hud .pedal-strip>div{height:2.4vh;margin-top:3px;background:var(--chip);font-size:1.9vh;
 display:flex;justify-content:space-between;padding:0 .7vw;position:relative;overflow:hidden}
.hud .pedal-fill{position:absolute;inset:0;transform-origin:left;opacity:.55}
.hud .fill-throttle{background:#00c853}.hud .fill-brake{background:#e10600}.hud .fill-clutch{background:#5b7fff}
.hud .map-cell{background:var(--yellow);color:#000;font-weight:700}
.hud .warning{position:absolute;left:43.5vw;top:15vh;width:13vw;background:rgba(0,0,0,.85);text-align:center}
.hud .warning header{background:var(--red);font-size:1.9vh;letter-spacing:.1em}
/* AC app bar + movable apps */
.appbar{position:absolute;right:0;top:0;width:3.3vw;height:100vh;background:rgba(58,63,68,.94);
 transform:translateX(100%);transition:transform .18s ease-out;pointer-events:auto}
body.mouse-right .appbar,.appbar:hover{transform:none}
.appbar .chev{height:3.5vh;background:#d9040b;color:#fff;text-align:center}
.appbar .icon{width:2.5vw;height:2.5vw;margin:.7vh auto;border:3px solid #fff;border-radius:50%;
 display:grid;place-items:center;color:#fff;cursor:pointer}
.appbar .icon:hover,.appbar .icon.active{background:#d9040b}
.appbar .tip{position:absolute;right:3.3vw;height:5.2vh;background:rgba(90,96,104,.96);
 border-right:6px solid var(--red);padding:0 16px;font-size:2vh;display:flex;align-items:center;white-space:nowrap}
.app{position:absolute;background:rgba(16,20,24,.78);color:#fff;pointer-events:auto;resize:both;overflow:hidden}
.app header{height:3.7vh;display:flex;justify-content:space-between;align-items:center;padding:0 8px;cursor:move}
.app .pin{width:3.7vh;height:3.7vh;background:#d9040b;color:#fff;border:0}
.app.pinned header{opacity:0}.app.pinned:hover header{opacity:1}
/* AC spawn positions */
.app.essentials{left:76vw;top:76vh;width:20vw;height:21vh}
.app.tyres{left:1vw;top:74vh;width:15vw;height:24vh}
.app.pedals{left:63vw;top:82vh;width:12vw;height:16vh}
.app.delta{left:39vw;top:16vh;width:22vw;height:15vh;background:transparent}
.f9-strip{position:absolute;left:0;bottom:0;width:100vw;height:6.5vh;background:rgba(0,0,0,.72)}
.ac-mirror{position:absolute;left:38vw;top:.8vh;width:24vw;height:10.5vh;background:#000}
```
```js
// Keys (exact stock semantics): AC mode Ctrl+H apps, Ctrl+U desktop 1-4, F9 strip cycle
// [leader,nearest,alt,off], F11 mirror (preventDefault fullscreen), Tab hold table;
// ACC mode F2 HUD pages [full,race,minimal,help,blank], Insert MFD cycle.
// Scale: ACC overallHUDScale multiplies widget size from anchor corner (transform-origin
// per anchor); AC apps scale by window resize, font-size in cqw of app width.
// Pedals: AC bars clutch#2b4bd8/brake#e10600/throttle#00c853/ffb#d8dce0->red on clip,
// bottom-up; ACC strip fills scaleX=pedal, tint alpha .55 behind label.
// Persist: AC app {x,y,w,h,pinned,desktop} per car in localStorage; ACC {scale,safezone,
// widgetVisibility,mirrorSize,mirrorOffset,useMPH} as one hud.json-shaped object.
```
Acceptance: fresh load = ACC anchors within ±1% of table; app bar reveals only on right-edge
hover, tooltip red edge abuts bar; F9/F11/Ctrl+H are independent (all three needed for clean
screenshot); mirror centre x=50% both modes; pedal fills readable in peripheral vision,
FFB clip turns red; centre 40%×40% clear in steady state.
