# R1 WEB-AC — Car select + showroom DEEP (measurement-grade, reference only)

> Deepens `car-select-showroom.md`. Reference only: no ripped assets/logos/fonts/verbatim copy for shipping; replicate layout/behaviour with original art/text. New images `../images/ui/car-select-deep-01..08.jpg` (8, ≤1000w, JPEG q80, 52–84KB; `sources-car-select-showroom-deep.json`). Prior measured frames reused: CM picker/content 1000×722, vanilla brand-select 600×338 (low-res, ±2% uncertainty).
> **Measurement convention:** % = % of frame width (x/w) or height (y/h). px@1920×1080 = %×19.2 (x/w) or %×10.8 (y/h), i.e. frame assumed to fill screen. CM is a windowed app, so % is the invariant; px@1920 is the full-screen clone target. Font px given @1000w frame → @1920w (×1.92). Colours PIL-sampled (dominant + point samples) from prior frames.

## 1. Contrast at a glance (labelled)

| | **Vanilla AC (2014)** | **Content Manager** | **ACC (2019, 1.2+)** |
|---|---|---|---|
| Entry | Main Menu ▸ Drive ▸ Select Car ▸ Select Brand (https://www.overtake.gg/threads/moving-cars-on-the-brands-screen.158169/) | Quick Drive car-card garage icon → modal picker; or Content ▸ cars browser | Single/Multi Player ▸ Car Selection (breadcrumb in-frame) |
| Primary organising unit | Brand badge grid first, then car panel | Grouped text list (brand/pack) + instant hero | Team/livery entry; car is hero, list is secondary/filtered |
| Hero | Static preview in panel; 3D only in separate Showroom scene | Static black-void preview render (regenerable via Custom Showroom) | Live 3D studio turntable = selection = showroom |
| Chrome colour | Dark blue-grey backdrop, saturated **red** rail/accents | Near-black `#252525`, blue selection, green go | Dark grey studio, white caps, red accent |
| Density | Low, big empty backdrop, panel centred | Very high, edge-to-edge, 3 columns | Very low, car dominates, bottom bar only |
| Livery | Colour/skin selector button → skin list → Showroom (https://steamcommunity.com/sharedfiles/filedetails/?id=1272335985) | Swatch strip/grid of skin icons, 1-click swap | FILTER/CUSTOMIZE +ADD/EDIT; full in-game livery editor |
| Specs shown | Panel spec string (metadata fields §6) | Specs + power graph + rating + usage stats + best laps | Team/driver/nationality/category; **no bhp/torque panel** |
| Frontend tech | C# launcher core, HTML frontend (https://Wikipedia.co.uk/wiki/Assetto_Corsa) | Desktop app, instant indexed search/filter by name/class/tag/brand/country (https://www.content-manager.org/) | UE4 full-screen |

## 2. CM modal car picker — exact geometry (1000×722 frame)

| Element | x % (px@1920) | y % (px@1080) | w % | h % | Notes |
|---|---|---|---|---|---|
| Window bg | 0 | 0 | 100 | 100 | `#252525` dominant (PIL) |
| Brand badge | 2.8 (54) | 3.5 (38) | 2.2 | 4.4 | square-ish, yellow badge in shot |
| Car name `Ferrari 250 GTO` | 6.0 (115) | 3.8 (41) | ~20 | 4.5 | light 300, ~24px@1000 → 46px@1920, `#E8E8E6` |
| Bookmark/favourite ribbon | 63.5 (1219) | 4.0 (43) | 1.0 | 2.8 | point-sample `#DD5911` orange-red |
| Livery strip (2 rows) | 2.5 (48) | 10.0 (108) | 63.0 | 7.6 | row1: 19 swatches; row2: 5 in shot |
| — each swatch | — | — | 3.3 (63px) | 4.6 (50px) | ~33×33px@1000 frame, gap ~0.2%w (4px); number-plate mini-icons |
| Hero preview | 2.5 (48) | 18.2 (197) | 64.0 | 42.0 | pure `#000000`; car front-3/4, nose right, occupies ~62% of hero w, wheels ~72% down hero |
| — setup icon button (BL) | 3.5 (67) | 52.5 (567) | 4.6 Ø | 6.4 Ø | circular outline, white glyph, transparent fill |
| — showroom icon button (BR) | 60.5 (1162) | 52.5 (567) | 4.6 Ø | 6.4 Ø | same |
| Tag chips row | 2.5 (48) | 61.2 (661) | 42 | 3.4 | 7 chips: `#Vintage Supercars` `rwd` `manual` `street` `supercar` `vintage` `italy`; chip h ~24px@722→36px@1080, radius ~3px, pad-x 8px@1000 |
| Info band | 2.5 (48) | 65.5 (707) | 64.0 | 32.0 | 3 sub-columns (below) |
| — label:value col A | 2.8 | 66.5 | 20 | 12 | Brand/Class/Parent/Specs + Country/Year/Author |
| — description para | 2.8 | 78.0 | 16.5 | 19 | 11px@1000→21px@1920, lh ~1.45, ~9 lines |
| — power/torque graph | 19.5 (374) | 77.0 (832) | 22.0 | 20.0 | axes §6 |
| — rating/stats col | 44.5 (854) | 66.5 | 22 | 26 | stars + 5 stat rows + best laps |
| Right rail | 68.5 (1315) | 3.0 | 29.5 | 94 | divider gap 2%w from main col |
| — filter category words | 68.5 | 3.5 | 29.5 | 6.5 | 2 wrapped rows, 11px caps@1000→21px@1920, `#6E6E6A`-ish, letter-spacing ~0.04em |
| — group heading `FERRARI PACK` | 68.5 | 10.2 | 20 | 3.2 | bold caps ~14px@1000→27px@1920, white |
| — `Filter:` field | 68.5 | 13.8 | 29.5 | 3.4 | label + text input + ▾ at right edge; bg slightly darker than window |
| — car list rows | 68.5 | 17.5 ↓ | 29.5 | 2.9/row | 7 rows visible in shot; row ~21px@722→31px@1080; text 12–13px@1000 |
| — selected row | 68.5 | 17.5 | 29.5 | 2.9 | full-bleed bar point-sample `#3A8CBC`, white text, trailing `•••••` rating dots + bookmark glyph |
| — owned dot | 97.3 | per row | 0.5 Ø | — | tiny green dot far right of unselected rows |
| OK / Cancel | 84.5 / 91.5 | 94.0 (1015) | 6.5 each (125px) | 3.6 (39px) | flat dark buttons, centred 12px text, gap 0.5%w |

Exact labels in frame: `BRANDS COUNTRIES CATEGORIES DLCS / TAGS RATINGS & FAVOURITES ALL`, `FERRARI PACK`, `Filter:`, `Rating:`, `Setups on TSM:`, `Total driven:`, `Speed achieved:`, `Steer lock:`, `Best laps:`, `OK`, `Cancel`. List entries: `Ferrari 250 GTO`, `Ferrari 312/67`, `Ferrari 330 P4`, `Ferrari 812 Superfast`, `Ferrari F2004`, `Ferrari GTO`, `Ferrari SF70H`.

## 3. CM Content ▸ cars browser — exact geometry (1000×722)

| Element | x % | y % | w % | h % | Notes |
|---|---|---|---|---|---|
| Top micro-nav | 42–82 centred | 1.2 | 40 | 2.6 | `DRIVE LAP TIMES RESULTS MEDIA CONTENT SERVER SETTINGS ABOUT`, 10–11px caps@1000, grey; window min/max/close at 90/93.5/97% x |
| Section tabs | 3.5 (back-arrow 1.0) | 5.5 | 55 | 5.0 | `cars` white/active, `tracks showrooms miscellaneous mods tools` grey; ~26px light@1000→50px@1920 |
| Active filter chips row | 4.0 | 10.5 | 40 | 2.8 | `ALL` + chips with `×` (e.g. age, brand chips in shot) + search magnifier; 11px |
| Left car list | 0.8 | 14.0 | 20.7 | 80 | rows 2.9%h; variants indented ~1.4%w under parent; year suffix `'86 '15`; selected row blue bar `#3A8CBC` + dots; green owned dots at x≈21% |
| — count footer | 0.8 | 95.5 | 8 | 2.6 | `173 cars` in shot, muted 11px; small icons right of it |
| Centre header | 22.5 | 13.8 | 30 | 3.6 | badge 2.2%w + bold name ~15px@1000 (smaller than modal); bookmark at x≈97.5% |
| Hero preview | 22.5 (432) | 18.0 (194) | 51.0 | 42.0 | same black void; car ~64% of hero w |
| Right livery grid | 75.5 (1450) | 14.5 | 23.5 | 21.5 | **7 columns** × 4 rows in shot; cell ~3.3%w×4.6%h, gap 0.2%w |
| Right description | 75.5 | 37.0 | 23.5 | 16 | 11–12px@1000, lh 1.45 |
| Rating stars (right, right-aligned) | 83.5 | 54.5 | 15 | 3.2 | 5 gold stars, each ~2.2%w |
| Tag chips (under hero, removable) | 22.5 | 61.2 | 51 | 3.4 | same 7 tags + `×` each + trailing ▾ |
| Bottom info band | 22.5 | 65.5 | 76.5 | 25.5 | graph left (label `Power graph:`), spec col centre, stats right |
| Footer actions row 1 | 22.5 | 92.0 | 76.5 | 3.2 | text buttons, ~12px: `Folder Reload Showroom CM Showroom Drive Skins Setups Analyze Replace Tyres`; **`Drive` green+bold**, others white/grey |
| Footer actions row 2 | 22.5 | 95.8 | 76.5 | 3.2 | `Disable Save Delete Find Information Update Previews Replace Sound Pack Data` (`Save`/`Pack Data` dimmed/disabled in shot) |

List behaviour: alphabetical by name within filter; parent model then indented variants (e.g. base → `drift`/`Step1`/`Gr.A`); clicking row swaps hero+specs+graph+stars instantly (pre-rendered preview, no spinner). Search/filter is instant over name/class/tag/brand/country (https://www.content-manager.org/ ; https://www.content-manager.org/mods).

## 4. Vanilla AC brand/car select — geometry (600×338 frame, ±2%)

- Backdrop: full-frame dark blue-grey gradient/vignette, sampled bg ≈`#2A2F33`, darker at edges/bottom (bottom ~45%h is near-empty darkness — panel floats in upper-centre).
- Centre panel: x≈29–71% (557–1363px@1920), y≈9–59% (97–637px@1080). Left vertical **red rail** x≈29–32.5%w full panel height, icon stack inside; top strip holds mode tabs/icons, selected tab red-filled; small circular category icons row under it (brand/class/country-style filters) with red chevron pager at right (x≈68%).
- Heading `Select brand`: x≈36%, y≈24%, white ~13px@600→42px@1920, regular weight.
- Brand badge grid: x≈36–66%, y≈29–55%, ~7 columns × 4 rows visible, cell ~4.2%w×6%h, badges on transparent (no tile bg), first cell red `All`-style tile. Hover shows brand name in red tape/bar at screen bottom (https://www.overtake.gg/threads/moving-cars-on-the-brands-screen.158169/); broken/missing brand = tiny unknown icon (https://WWW.Dedoimedo.com/games/assetto-corsa-unknown-car.html). Brand grouping comes from `ui/ui_car.json` `"brand"` + first car's `badge.png` (same OverTake thread).
- Flow after brand: car panel (preview + specs + skin/colour selector + Showroom entry); liveries are texture skins, **no in-game livery editor** — skinning is external PSD/DDS (https://steamcommunity.com/sharedfiles/filedetails/?id=1272335985). Cars panel historically 5 columns × 4 rows = 20 items (theme notes, https://www.overtake.gg/downloads/rosso-corsa-theme.5293/updates).
- Known flaw: small fixed fonts, poor scaling >1080p (prior recon); clone must not reproduce.

## 5. ACC car selection/showroom — geometry (ESTIMATE, no clean screenshot obtained)

No ACC UI screenshot was successfully fetched this wave (Steam press shots are on-track; recorded as fail, moved on). Positions below are estimates from labelled descriptions: dark studio, car centred on reflective circular platform, logo top-left, breadcrumb `SINGLE PLAYER / CAR SELECTION`, bottom-left model/team/drivers, bottom button bar `FILTER CUSTOMIZE +ADD EDIT CONFIRM LIGHTS DOORS CAMERA SHOWROOM` (threads description via search; 1.2 changelog https://www.overtake.gg/threads/assetto-corsa-competizione-build-1-2-now-live-and-its-massive.176580/ ; https://assettocorsa.gg/assetto-corsa-competizione-update-1-2-is-out-on-steam/).

| Element | x % | y % | w % | h % | Confidence |
|---|---|---|---|---|---|
| Logo block TL | 2 | 3 | 16 | 8 | described |
| Breadcrumb | 2 | 12 | 24 | 3 | described, caps ~14px@1920 |
| Car (side/3-4, spotter-guide default angle) | 24 | 26 | 52 | 42 | described; default angle changed to spotter-guide view in 1.1-era notes (https://store.steampowered.com/oldnews/?feed=steam_community_announcements&appids=805550&enddate=1577865600&appgroupname=Assetto) |
| Reflective platform ellipse | 20 | 66 | 60 | 14 | described |
| Bottom-left info (model+year, team, drivers) | 3 | 72 | 28 | 16 | described; driver rows: avatar+name+category (PLATINUM/GOLD…)+nationality flag; click avatar = bio popup (1.2) |
| Bottom action bar | 3 | 91 | 94 | 6 | buttons ~9–13%w each, caps bold ~16–18px@1920, dark translucent fill, white text; CONFIRM is primary |
| Studio bg / platform | — | — | — | — | ≈`#2A2A2C` / `#3A3A3E` reflective (prior recon, not re-sampled) |

ACC showroom interaction: interactive in selection screen — zoom/pan/rotate, remembers last position; gamepad right-stick view + triggers zoom; keyboard `,` `.` `A` `Z` + arrows; hide UI = scroll/middle button (Steam news URL above). 1.2: lights + doors operable in showroom, customisation interface in showroom, team/driver nationality shown, `Official` filter added (OverTake/assettocorsa.gg URLs above).

## 6. Spec fields shown (exact labels + example values, CM frames)

Modal (compact): `Brand: Ferrari` · `Class: street` · `Parent: None` · `Country: Italy` · `Year: ?` · `Author: Kunos (EP)` · `Specs: 300bhp, 294Nm, 880kg, 0.34 hp/kg, 280km/h, 6.1s 0-100` (one line, units glued, comma-space separators).
Browser (expanded, same car): `Parent: None` · `Brand: Ferrari` · `Country: Italy` · `Year: ?` · `Class: street` · `Author: Kunos (EP)` · `BHP: 300bhp` · `Torque: 294Nm` · `Weight: 880kg` · `Max Speed: 280km/h` · `Acceleration: 6.1s 0-100` · `P/W Ratio: 2.93kg/hp`. Note modal shows hp/kg, browser kg/hp — same datum, inverted.
Stats col: `Rating: ★★★★★` · `Setups on TSM: 3` · `Total driven: 7.2 km` · `Speed achieved: 227.3 km/h` · `Steer lock: 1170°` · `Best laps:` rows `Donington Park GP 1…  02:47.724` (track truncated with ellipsis, time right-aligned tabular).
Metadata field set behind it (AC UI metadata): power bhp, torque Nm, weight kg, top speed km/h, 0–100 s, kg/hp, drivetrain (RWD/AWD/4WD/FWD), transmission (Manual/Semi-automatic/Sequential), induction (Turbocharged…), class (`street`/`race`), description paragraph — e.g. https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/ferrari-f40 ; https://assetto-db.com/car/ks_mclaren_p1 . Missing values render as `?`, `--s 0-100`, `275+km/h` style (plus = at-least) in metadata.
Power graph: plot ~22%w×20%h of frame; x RPM 0–8000+ ticks/2000 (browser labels `RPM` under axis; modal unlabelled), left axis Nm yellow ticks 0/100/200/300, right axis BHP red 0/100/200/300, dotted gridlines at ticks only, 1.5px lines no fill, legend inside bottom-right `— Power` (red) / `— Torque` (yellow). Curve colours ≈ power `#D81E1E`–`#E53935`, torque `#F5E216`–`#FFD91A` (prior sampling).

## 7. Filter / sort options enumerated

**CM picker grouping tabs (exact):** `BRANDS` · `COUNTRIES` · `CATEGORIES` · `DLCS` · `TAGS` · `RATINGS & FAVOURITES` · `ALL` — selecting one re-groups the right list under a bold caps group heading (e.g. `FERRARI PACK` under DLCS); `Filter:` free-text narrows within group. This grouping *is* the sort (alphabetical inside group; no explicit sort dropdown in picker frame).
**CM Content browser:** chip filters with `×` removal + search; filterable by name, class, tag, brand, country, author, folder/disabled status (https://www.content-manager.org/mods ; https://mobilestalk.net/assetto-corsa-content-manager-for-windows/); drivetrain/year/favourite also cited (mobilestalk). Quick Drive picker sort-by brand/country/tag/category, Kunos-vs-mod separation, DLC grouping (https://videodb.org/assetto-corsa-pc-getting-started-guide-including-content-manager-sim-racing-system-the-crew-chief/759TcHZCBww).
**Vanilla:** brand badge grid (incl. All tile) + category icon row + pager chevrons; no text search.
**ACC:** `FILTER` button; `Official` filter (official entries only, 1.2); class/season/team structure — classes GT3, GT4, GT2, CUP (Porsche Cup), ST (Super Trofeo), CHL (Ferrari Challenge), GTC umbrella, TCX (https://bazarmilo.weebly.com/blog/cars-in-assetto-corsa-competizione); custom entries appear alongside official via CUSTOMIZE ADD.
**Clone sort set (recommended, labelled as addition):** Name A–Z · Power ↓ · Weight ↑ · Top speed ↓ · P/W ↓ · Year · Recently driven — CM itself does not expose these in the picker; do not claim otherwise.

## 8. Livery picker / editor

- **CM picker:** strip (modal, 2 rows, §2) or 7-wide grid (browser, §3); each cell = skin `livery.png` icon (base colour + number roundel); click = hero preview swaps to that skin's `preview.jpg`; selected cell has no strong ring in frames (hero change is the feedback — clone should add 2px `#3A8CBC` ring). Skin metadata: name/driver/team/number in `ui_skin.json`.
- **CM livery-icon editor** (prior img 08): left black-void preview ~62%w, right form (style/shape dropdowns, colour hex + swatch, number slider, text colour), OK/Cancel BR.
- **Vanilla:** colour-selection button → skin list → Showroom button (Steam guide §4); PageUp/PageDown cycles skins inside showroom (§9).
- **ACC editor (CUSTOMIZE ▸ ADD/EDIT):** fields = team name, car number, nationality, cup category, sponsor (banner/wing), base design/template, body layers **base / accent / trim** each colour + finish (Matte/Glossy/Metallic), wheels colour/finish, auxiliary lights; actions `SAVE` · `SAVE AS NEW` · `DELETE` · `SHOWROOM` (described in search-indexed screenshot summary; layer/finish model corroborated https://docs.simracertools.com/tutorials/acc-custom-liveries/what-is-a-custom-livery/ ; flow https://www.overtake.gg/threads/true2life-racing-how-to-full-custom-liveries-in-assetto-corsa-competizione.183706/). Custom cars usable in Quick Race/Custom Race Weekend/Multiplayer; per-car licensing limits (1.2 changelog).

## 9. Showroom environments, camera, keys

**Vanilla envs (exact list):** `Standard showroom` · `The Beach` · `Hangar` · `Industrial` · `Sunset` (https://help.bisecthosting.com/hc/en-us/articles/40521221454107-Keyboard-Commands-List-for-Assetto-Corsa for keys; env list via store mirrors e.g. https://vicigame.com/product/assetto-corsasteam/). Full-screen 3D, minimal/no HUD.
**CM:** Custom Showroom renderer + library browser (prior img 03: 59 installed — Hangar, Industrial variants, Kunos, Playa, HDRI Forest/Night/Sunny/After Rain, Gasstation, Parkinglot, Shipyard…); deep imgs 01–06 show env/lighting variants incl. saturated colour-wall studio (deep-01: yellow/magenta/green walls, cyan floor, headlights on, dead-front camera, car ~58%w centred, horizon/floor line at ~83%h). Features: dynamic lights (≤50, ≤25 shadow-casting), DOF + Ctrl+Click autofocus, accumulation AA, ambient-shadow/AO updating, Paint Shop, multi-car loading, move/rotate car (`T`, Alt = fine), preview regeneration (https://acstuff.club/f/d/10-content-manager-detailed-changelog/117).
**ACC:** single dark studio (no env picker); CAMERA cycles presets, SHOWROOM = free rotate/zoom; LIGHTS/DOORS toggles animate in place.

| Action | Vanilla showroom | CM Custom Showroom | ACC selection showroom |
|---|---|---|---|
| Orbit/pivot | RMB drag; arrow keys pivot | mouse drag; arrow keys move camera (https://www.overtake.gg/downloads/retrolux-studio-showroom.25772/) | drag rotate/pan; `,` `.` `A` `Z` + arrows; gamepad R-stick |
| Zoom | mouse wheel | wheel; Ctrl+wheel = FOV | wheel/triggers |
| Doors | `Space` | `D` | DOORS button |
| Headlights | `Numpad 7` (brake `Numpad 8`) | `L` | LIGHTS button |
| Wipers | `W` | `Alt+W` | — |
| Gear/shifter anim | `I` | animation controls | — |
| Wings | `Numpad 0–3` | `Num 0–3` (+ extra anims `Num 4–6`) | — |
| Enter/exit car | `Enter` | camera presets `F1/F6` (car/dash/cameras.ini) | CAMERA presets |
| Skin cycle | `PageUp/PageDown` | skin selector panel + Paint Shop | FILTER/CUSTOMIZE list |
| Exposure | `Numpad +/-` | visual settings (aperture/DOF) | — |
| Steering | `,`/`.` steer (prior recon) | steering-angle slider (car tab) | — |
| Free camera | `F7` toggle; `F/G` roll | free orbit default | SHOWROOM mode |
| Screenshot | `F8` → Documents/Assetto Corsa/screens | accumulation render | hide UI = middle/scroll button |
| Exit | `Esc` | close window | CONFIRM / back |

Vanilla key source: https://help.bisecthosting.com/hc/en-us/articles/40521221454107-Keyboard-Commands-List-for-Assetto-Corsa (also https://help.chiphead.tech/en/articles/327-assetto-corsa-command-list). CM keys: https://acstuff.club/f/d/10-content-manager-detailed-changelog/91 and /117, Retrolux page above. ACC keys: Steam news URL §5.

## 10. Colour + type tokens (sampled)

| Token | Hex | Where |
|---|---|---|
| `--bg` | `#252525` | CM window (dominant PIL, both frames) |
| `--bg-deep` | `#1B1B1B`–`#1E1E1C` | list/panel recesses |
| `--hero-void` | `#000000` → floor `#0D1114` | preview void + vignette (dominant pair in preview frame) |
| `--selected` | `#3A8CBC` | CM selected row (point sample) |
| `--text` | `#E8E8E6` / headings `#FFFFFF` | |
| `--muted` | `#9A9A96`; inactive `#6E6E6A` | labels/tabs |
| `--chip` | `#333331` bg, `#D8D8D4` text | tag chips |
| `--go` | `#8BC34A`–`#A4C639` | Drive/Go text, owned dot |
| `--bookmark` | `#DD5911` | favourite ribbon (point sample) |
| `--power` / `--torque` | `#E53935` / `#F5E216` | graph lines; stars ≈ torque yellow |
| Vanilla red | saturated red rail/tab (low-res frame, not point-sampled reliably) | clone token `#E10600`-class, label as approximation |
| ACC studio | `#2A2A2C` bg, `#3A3A3E` platform | prior recon estimate |

Type: humanist sans (Segoe/Roboto-like in CM — do not ship; use Inter/Roboto/system). Scale @1000w→@1920w: car name modal 24→46px/300; section tabs 26→50px/300; group heading 14→27px/700 caps; list/body 12–13→23–25px/400 (clone: cap body at 15–16px, see CSS — literal ×1.92 is oversized for web); labels 11–12px/600; micro-nav/filter caps 10–11px, ls 0.04–0.06em; description 11–12px lh1.45. ACC: bold caps buttons/breadcrumb, italic-leaning display for model name (prior recon).

## 11. Images index (deep set)

| File | Shows |
|---|---|
| `car-select-deep-01-cm-showroom-a.jpg` | Colour-wall studio, dead-front, lights on (1000×562, 52KB) |
| `car-select-deep-02..06-cm-showroom-b..f.jpg` | Further CM Custom Showroom env/lighting variants (1000×562, 56–84KB) |
| `car-select-deep-07-cm-stats.jpg` | CM stats screen (usage-stats context) 1000×722 |
| `car-select-deep-08-cm-lap-times.jpg` | CM lap-times screen (best-laps context) 879×640 |

All https://assettocorsa.club/content-manager.html gallery, reference only. **Failures/discards:** ACC UI screenshot — none fetched (press shots on-track), geometry §5 labelled estimate; CM gallery `00_Bounced light.jpg` + `02_Volumetric headlights.jpg` downloaded but are track-shader shots, deleted; first download batch timed out on slow server, retried per-file with curl (succeeded).

## Replicate in WEB-AC:

```css
/* Tokens */
:root{
  --bg:#252525; --bg-deep:#1b1b1b; --hero:#000; --hero-floor:#0d1114;
  --selected:#3a8cbc; --text:#e8e8e6; --muted:#9a9a96; --inactive:#6e6e6a;
  --chip:#333331; --go:#9ccc3c; --bookmark:#dd5911;
  --power:#e53935; --torque:#f5e216; --vanilla-red:#e10600; /* approx */
  --font:"Inter","Roboto",system-ui,sans-serif;
}
/* Modal picker: 67/31 split (§2) */
.car-picker{display:grid;grid-template-columns:67% 31%;gap:2%;background:var(--bg);
  color:var(--text);font-family:var(--font);padding:2.5% 2%;height:100dvh;box-sizing:border-box}
.car-picker h1{font-size:clamp(22px,2.4vw,46px);font-weight:300;margin:0}
.livery-strip{display:grid;grid-template-columns:repeat(19,1fr);gap:4px;margin:1.2vh 0}
.livery-strip button{aspect-ratio:1;border:0;padding:0;cursor:pointer}
.livery-strip button[aria-selected="true"]{outline:2px solid var(--selected);outline-offset:-2px}
.hero{position:relative;background:radial-gradient(ellipse at 50% 78%,var(--hero-floor),var(--hero) 62%);
  aspect-ratio:64/42; /* §2 hero w:h in % terms ≈1.52 */ overflow:hidden}
.hero canvas{position:absolute;inset:0;width:100%;height:100%}
.hero .icon-btn{position:absolute;bottom:4%;width:46px;height:46px;border-radius:50%;
  border:1.5px solid #fff8;background:transparent;color:#fff;cursor:pointer}
.hero .icon-btn.left{left:2%}.hero .icon-btn.right{right:2%}
.tags{display:flex;gap:6px;flex-wrap:wrap;margin:1vh 0}
.tags button{background:var(--chip);color:#d8d8d4;border:0;border-radius:3px;
  padding:4px 8px;font-size:12px;cursor:pointer}
.info-band{display:grid;grid-template-columns:31% 34% 35%;gap:2%;font-size:13px}
.info-band dt{color:var(--muted);font-weight:600;float:left;width:38%}
.info-band dd{margin:0 0 4px 40%;font-variant-numeric:tabular-nums}
.spec-line{white-space:nowrap} /* "300bhp, 294Nm, 880kg, 0.34 hp/kg, 280km/h, 6.1s 0-100" pattern */
.desc{font-size:12.5px;line-height:1.45;color:var(--text)}
/* Right rail (§2/§7) */
.rail .groups{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:11px;letter-spacing:.05em;
  text-transform:uppercase;color:var(--inactive)}
.rail .groups [aria-selected="true"]{color:#fff}
.rail h2{font-size:14px;font-weight:700;text-transform:uppercase;margin:1.4vh 0 .6vh}
.rail input{width:100%;background:var(--bg-deep);border:1px solid #ffffff22;color:var(--text);
  padding:6px 8px;font-size:13px}
.car-list{list-style:none;margin:0;padding:0;overflow-y:auto}
.car-list li{height:31px;display:flex;align-items:center;gap:8px;padding:0 8px;
  font-size:13px;cursor:pointer;white-space:nowrap}
.car-list li.variant{padding-left:26px} /* indent under parent */
.car-list li[aria-selected="true"]{background:var(--selected);color:#fff}
.car-list .owned{margin-left:auto;width:6px;height:6px;border-radius:50%;background:var(--go)}
.dialog-actions{display:flex;gap:8px;justify-content:flex-end}
.dialog-actions button{min-width:125px;height:39px;background:#3a3a3a;color:#fff;border:0;cursor:pointer}
/* Content browser variant (§3): 21/51/24 columns */
.car-browser{display:grid;grid-template-columns:21% 51% 24%;gap:1.5%;background:var(--bg);height:100dvh}
.car-browser .tabs{font-size:clamp(20px,2.6vw,50px);font-weight:300;color:var(--inactive)}
.car-browser .tabs [aria-selected="true"]{color:#fff}
.livery-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.footer-actions{display:flex;gap:22px;font-size:13px;padding:8px 0}
.footer-actions .primary{color:var(--go);font-weight:700;background:none;border:0;cursor:pointer}
.footer-actions button{background:none;border:0;color:var(--text);cursor:pointer;padding:0}
.footer-actions button:disabled{color:var(--inactive)}
/* Showroom full-screen (ACC pattern §5 + vanilla envs §9) */
.showroom{position:fixed;inset:0;background:#2a2a2c}
.showroom .platform{position:absolute;left:20%;right:20%;top:66%;height:14%;
  border-radius:50%;background:radial-gradient(ellipse,#3a3a3e,#2a2a2c 70%)}
.showroom .bar{position:absolute;left:3%;right:3%;bottom:3%;height:6%;display:flex;gap:10px}
.showroom .bar button{flex:1;background:#0009;color:#fff;border:1px solid #fff3;
  font:700 15px var(--font);letter-spacing:.06em;text-transform:uppercase;cursor:pointer}
.showroom .info{position:absolute;left:3%;bottom:12%;width:28%;color:#fff}
@media (max-width:1023px){ /* stack: list strip on top, hero 16:9, info stacks */
  .car-picker,.car-browser{grid-template-columns:1fr;height:auto}
  .hero{aspect-ratio:16/9}.info-band{grid-template-columns:1fr}
  .car-list{display:flex;overflow-x:auto}.car-list li{flex:0 0 auto}
}
```

Behaviour spec: instant hero/spec/graph swap on row or swatch click (keep old model until new ready, ≤150ms fade); grouping tabs `BRANDS COUNTRIES CATEGORIES DLCS TAGS RATINGS & FAVOURITES ALL` + `Filter:` text + clone-only sort (§7, labelled addition); variant indent; favourite bookmark toggle; 5-star rating + stats/best-laps from local records (hide if empty, never fake); power graph SVG dual-axis red/yellow (§6); showroom = full-screen canvas, env presets `studio-black/beach/hangar/industrial/sunset/garage` (procedural gradient+lights), orbit drag + wheel zoom, keys per §9 vanilla column (`Space` doors, `L`/`Numpad7` lights, `W` wipers, `PageUp/Down` skin, `Esc` back: showroom→picker→setup), ACC-style bottom bar `FILTER CUSTOMIZE CONFIRM LIGHTS DOORS CAMERA SHOWROOM` with original labels; livery editor fields base/accent/trim colour+finish, wheels, number, team (§8); persist last car/livery/scene/rating in localStorage. Do not ship Kunos/CM/ACC screenshots, badges, logos, or verbatim strings beyond factual field labels decided elsewhere.
