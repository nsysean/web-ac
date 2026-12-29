# Assetto Corsa (2014) — Career Mode Structure (Recon R6-26)

Reference only. Original AC career = a **ladder of named series**, no story/money/garage economy: complete a series' *goal* (medals for single-events, points for championships) to unlock the next. Cars/tracks are fixed per event; nothing is bought. Achievements mirror the ladder 1:1 (one per series, one per tier, `Pro Driver` = all gold) [3][4].

## Structure: tiers / series / events

Two interleaved tracks: **Single Events** (any order inside a series, medal per event) and **Championships** (rounds in fixed order, points total). 57 single-event golds total [1][6].

| Tier (in unlock order) | Series | Type | Events | Cars / flavour (examples) | Series goal / unlock |
|---|---|---|---|---|---|
| Novice | N1–N4 | Single | 5+6+5+7=23 | Abarth 500 EsseEsse, Giulietta QV, BMW M3 E30 (N1); BMWs @ Nürburgring configs (N2); KTM X-Bow R (N3); Lotuses (N4) [2] | N1: 3 bronze; N2/N3: 1 silver+2 bronze; N4: 1 silver+3 bronze [7] |
| Intermediate | I1–I3 | Single | 5+5+4=14 | McLaren MP4-12C (I1), Mercedes SLS AMG (I2), Ferrari 458 Italia (I3); mostly races, 1 time-attack in I3 [2] | Medal quota per series (e.g. I1 unlocks next after ~3 golds) [2] |
| Trofeo | T1–T4 | Championship | ~4–8 rounds each | T1 Lotus Lightweight, T2 Ferrari 458, T3 Formula Abarth (8 rounds), T4 Ferrari 599XX Evo [5] | Points: T1 15, T2 15, T3 40, T4 36 [5] |
| Trofeo Advanced | AT1–AT3+ | Championship | ~6 rounds each | AT1 Ferrari 458 Adv., AT2 Formula Abarth (first *Race Weekend* w/ practice+qualifying), AT3 Ferrari 599XX Evo Adv. [5] | Points: AT1 30, AT2 60, … [5] |
| GT / GT Extreme | G-series / GE-series | Championship | ~7 rounds each | GT3/GT2 machinery; GT Extreme = harder/faster GT, 60 pts to complete a series [8] | Points quota; does **not** count toward Pro Driver golds [6] |
| Hypercars | 1 series | Single | 7 (1 time-attack + 6 races) | Hypercars; goal met after 5 golds [9] | Medal quota; unlocks GT1 [9] |
| GT1 (GT Advanced) | 1 series | Single | 7 quick races | GT1 cars; goal after 5 golds [9] | Medal quota |
| Formula | 1 series (last) | Single | 6 (2 time-attack, 2 quick race, 2 race weekend) [9] | Open-wheel; completing all-gold = `Pro Driver`, 57 golds [9] | Medal quota |

Notes: exact GT/GT-Extreme series count varies by DLC/console edition — treat counts above as base-game/console-walkthrough figures, not canonical. One retail blurb claims "7 tiers × 4 categories, 4–8 races each" [10] — inconsistent with walkthroughs; do not use. Modern launchers (Content Manager / SimDeckOS "AC Classic") expose the same Kunos series list in original order, locked series stating their unlock condition, progress stored in AC's own career file [11].

## Scoring: medals & points

- **Single events:** bronze/silver/gold per event. Races & championships: medal = finishing P3/P2/P1. Time Attack: medal = score target (points for fast sectors/laps within time). Hotlap/drift-style targets exist in Special Events, not core career [6].
- **Series goal (single):** a *quota*, not completion — e.g. "2 bronze + 1 silver" [10]; you may skip events once quota met, and all events in an unlocked series are selectable in any order [10]. Gold-chasing (57) is the long-tail completionist layer on top.
- **Championships:** rounds unlock sequentially; a completed round re-locks (no skipping, no re-running a round to farm points — restart whole season if goal missed [11]). Points per finishing position, scale varies by series: early Trofeo win = 10 pts (goal 15 ⇒ 2 wins), later win = 25 pts (T3 goal 40, AT2 goal 60) [5]. Goal is a points threshold, **not** necessarily winning the title — meeting it early lets you stop mid-championship [5].
- **Unlock graph:** linear-ish with prerequisites — e.g. Hypercars requires T1+T3 completed [5]; each series completion unlocks the next in its chain; locked tiles show requirement text. No currency, XP, licence tests, or car unlocks in original AC (all content usable in Quick Race from start; career only gates career).
- **Difficulty is free:** AI level/assists/damage/penalties do not affect medals — guides recommend Very Easy + assists for gold farming [6]. (Design flaw worth fixing in WEB-AC, see below.)

## Event types inside career

Quick Race (grid start, fixed laps/opponents), Time Attack (score vs clock), Race Weekend (practice + qualifying + race; skippable sessions) [5][9]. Fixed car, track, opponents, laps per event — player choice is only assists/AI/setup.

## UI layout / colours

**Original (console/PC launcher):** dark charcoal/black background, AC red accent, white condensed uppercase type. Career home: top-left logo + `CAREER`, `TOTAL MEDALS` count (gold/silver/bronze icons), centre-top overall `% completed`; right panel = *Current series* card (hero car image, `x/y events`, red `CONTINUE` button); below, a paged grid of series tiles (code badge `N1`…, car photo, name, `x/y single events`, padlock + greyed art when locked); bottom controller prompts (Select/Back/Prev/Next page) [12]. Series page: event list rows (type icon, car @ track, medal earned, target), series-goal banner (medal quota or `points x/goal`), championship standings table between rounds. Medal colours: gold `#E8B33C`-ish, silver light grey, bronze copper; locked = desaturated + lock glyph.

**Modern reference UIs (screenshots saved):** SimDeckOS licence-school career — near-black `#101216` cards, cyan `#4FC3E8` CTA/progress, gold target numerals, car-on-dark hero card, tier cards row, trophy shelf [11] (`career-ac-classic-simdeck.jpg`). Vita Corsa (AC EVO fan career mod) — black, white type, orange-red `#E64A19` CTA/accent, standings table with per-round columns + gap, title-calculator side panel, points scale `25,18,15,12,10,8,6,4,2,1` in footer (`career-cup-standings-vita.jpg`); also licence-test medal cards, driver card, milestones, race-result screens [13][14]. ACC career (for contrast): team name, career points, overall medal, difficulty preset, progress %, next-event card [15] — richer than AC1, still just medals+points.

## Images (reference only, `../images/modes/`)

`career-ac-classic-simdeck.jpg` (licence-school/AC-Classic UI), `career-licence-tests-vita.jpg`, `career-cup-standings-vita.jpg`, `career-race-result-vita.jpg`, `career-driver-card-vita.jpg`, `career-milestones-vita.jpg` (Vita Corsa EVO mod UI), `career-steam-01/02.jpg` (official Steam screenshots, gameplay). Sources/licenses in `sources-career-mode.json`.

## Replicate in WEB-AC:

Lightweight ladder, data-driven, no economy: **5 tiers × 3 series × 4–6 events ≈ 60–75 events**, reusing existing cars/tracks/AI.

```ts
type Medal = 0|1|2|3; // none/bronze/silver/gold
interface CareerEvent { id:string; type:'race'|'timeAttack'|'hotlap'; carId:string; trackId:string;
  laps?:number; opponents?:number; aiLevel:number; // fixed per event, rises by tier
  targets:{bronze:number;silver:number;gold:number} } // race: finish pos 3/2/1; TA/hotlap: score/time
interface Series { id:string; tier:number; name:string; kind:'single'|'championship';
  events:CareerEvent[]; goal:{medals?:{b:number;s:number;g:number}; points?:number};
  requires:string[] } // series ids completed
// save: localStorage { medals:Record<eventId,Medal>, champ:{seriesId,round,points,standings[]}, completed:string[] }
```

- **Tiers:** 1 Novice (slow road cars, short tracks, AI 70–80) → 2 Intermediate (sports cars, AI 82–88) → 3 Trofeo (one-make championships, AI 88–93) → 4 GT (GT3, race weekends, AI 93–97) → 5 Extreme/Formula (hypercars + open-wheel, AI 97–100). Each tier: 2 single-event series + 1 championship (4–6 rounds).
- **Scoring:** race medal P1/P2/P3 = gold/silver/bronze; time-attack/hotlap medal vs target time/score (set gold ≈ AI-95 lap). Championship points `25,18,15,12,10,8,6,4,2,1`, goal = ~55% of max (meet goal ⇒ series complete, may stop early — AC's best pacing trick). Single-series goal = medal quota (e.g. 1 silver + 2 bronze), never require all events.
- **Unlocks:** series unlocks when `requires` met; tile shows exact missing requirement; tier N+1 first series requires any 2 series of tier N (branching, not a single chain — avoids one hard event walling progress). Completion % = golds/57-style counter + total medals in header; `Pro Driver` badge at all-gold.
- **Fix AC's flaw:** medal validity tied to difficulty — gold only counts at AI ≥ event's `aiLevel` (allow lowering AI for bronze/silver progression, cap medal accordingly); assists free.
- **UI:** one screen, AC-style: dark `#111`, red `#E10600` accent, white uppercase condensed; header (TOTAL MEDALS, % complete), right *Continue* card (next incomplete series, hero car, x/y, red button), paged tile grid per tier (code badge, car thumb, progress, lock+requirement), series page = event rows w/ medal pips + goal banner, championship = standings table (pos/driver/per-round/points/gap). All static JSON + localStorage; zero backend.

## Sources

[1] https://www.trueachievements.com/a220258/pro-driver-achievement
[2] https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/8
[3] https://www.trueachievements.com/game/Assetto-Corsa/achievements?gamerid=541979
[4] https://levelunlock.com/game/assetto-corsa-xbox-one-achievements
[5] https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/9
[6] https://trophieshunter.com/games/assetto-corsa-xbox/achievements/pro-driver
[7] https://trophieshunter.com/games/assetto-corsa-kp-ps4/achievements/novice-driver
[8] https://www.trueachievements.com/a220257/gt-extreme-achievement
[9] https://www.trueachievements.com/game/Assetto-Corsa/walkthrough/10
[10] https://www.desertcart.co.za/products/171738832-ps4-assetto-corsa-us
[11] https://simdeckos.com/docs/rc/career
[12] https://www.instagram.com/p/DLyX4ZrswhE/
[13] https://vitacorsa.github.io/
[14] https://www.overtake.gg/downloads/vita-corsa-%E2%80%93-career-mod.88146/
[15] https://www.instagram.com/p/DfK3XXFI3L8/
