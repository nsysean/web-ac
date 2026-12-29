# Assetto Corsa (AC1) — Assists / Realism Recon (R5-22)

Scope: original Assetto Corsa (2014, PC launcher + Content Manager/CM), not ACC/EVO except where contrast prevents a wrong port. Reference only; diagrams are original.
Images: `../images/physics/assists-presets.jpg`, `assists-slip-thresholds.jpg`, `assists-ideal-line.jpg`, `assists-intervention-flow.jpg`.

## 1. Where assists live — three layers (do not conflate)

| Layer | Set when | Examples | Persisted in |
|---|---|---|---|
| Session assists (player) | Drive/Realism panel before session; some toggles live | auto gear/clutch/blip, ideal line, ABS/TC policy, stability %, damage %, fuel, tyre wear, blankets, slipstream | `Documents/Assetto Corsa/cfg/assists.ini [ASSISTS]` |
| Car electronics (per-car) | Car setup → Electronics tab; live cycling | ABS level, TC level (clicks defined by car), brake bias/power | setup `.ini`; car data `electronics.ini`+`setup.ini` |
| Server policy (multiplayer) | Host | `ABS_ALLOWED/TC_ALLOWED 0/1/2`, stability/autoclutch allowed, damage/fuel/tyre rates | `cfg/server_cfg.ini` |

CM exposes the same session set: ABS/TC (off/factory/on), stability, auto clutch/shift/blip, ideal line, mechanical+visual damage, fuel, tyre wear 0–3×, blankets, slipstream 1–5× [1]. Live keys: `Ctrl+A` ABS level, `Ctrl+T` TC level (Shift = step back), `Ctrl+G` auto-shifter, `Ctrl+I` ideal line [2][3]. On console the same toggles are in the pre-session Assists menu, no shortcuts [4].

## 2. Options / levels / defaults

| Option | Values (AC1/CM) | Typical/default | Notes |
|---|---|---|---|
| Automatic gearbox | Off / On | Gamer On, else Off | §4.3 |
| Automatic clutch | Off / On | On for 2-pedal/paddle | §4.4 |
| Automatic throttle blip | Off / On | On with paddles | §4.5 |
| Ideal (racing) line | Off / On | Gamer/Racer On, Pro Off | §5 |
| ABS (session policy) | **Off / Factory / On** (=0/1/2 server) | **Factory** | Factory = only cars fitted in reality; On = forced even on e.g. historic/formula cars [5][6] |
| Traction control (session) | **Off / Factory / On** | **Factory** | Same tri-state [5][6] |
| ABS level (car) | Off + car-defined clicks (commonly ~1–10/12 in setup UI; range is per-car, not universal) | Car default | Higher click in AC1 setup generally = *less* slip allowed? Verify per car LUT — see §3 warning |
| TC level (car) | Off + car-defined clicks | Car default | FAQ: "high value for TC is less restrictive/intrusive than a low one" [7] — **inverted vs ACC** (ACC TC 1–8, ABS 1–12, higher = more intervention [8]) |
| Stability control | **0–100% slider** (steps of 10% in launcher) | 0% Pro / 50% Racer / 100% Gamer | Pure game aid, not factory ESP [9] |
| Mechanical damage | 0–100% | 100% realistic, 0% Gamer | Scales crash/mechanical consequence [10] |
| Visual damage | Off / On (CM) | On | Cosmetic deformation separate from mechanical [1] |
| Fuel consumption | Off / 1× (CM; server `FUEL_RATE` %: 0=none,100=real, >100 faster) | 1×/100 | [5][10] |
| Tyre wear | Off / 1× / 2× / 3× (CM 0–3×; server `TYRE_WEAR_RATE` %) | 1×/100 | [1][5] |
| Tyre blankets | Off / On | On casual, varies league | Tyres at optimal temp at start/pit exit [5] |
| Slipstream effect | 1×–5× (CM) | 1× | Aero tow multiplier, arcade lever [1] |
| Penalties | Off / On | On | Track-cut gas-cut etc. (adjacent realism toggle) |

`assists.ini` keys mirror this: `IDEAL_LINE, AUTO_BLIP, STABILITY_CONTROL, AUTO_BRAKE, AUTO_SHIFTER, ABS, TRACTION_CONTROL` (ints; ABS/TC tri-state) [11]. Note hidden `AUTO_BRAKE` exists in config though not a headline launcher toggle.

Server defaults (typical): `ABS_ALLOWED=1, TC_ALLOWED=1, STABILITY_ALLOWED=0, AUTOCLUTCH_ALLOWED=0/1, DAMAGE_MULTIPLIER=100, FUEL_RATE=100, TYRE_WEAR_RATE=100, TYRE_BLANKETS_ALLOWED=0/1` [5][6][10]. Server policy caps the player: e.g. stability 100% locally does nothing if `STABILITY_ALLOWED=0`.

## 3. Realism presets

Launcher/CM presets: **Gamer / Racer / Pro / Custom** (changing any item → Custom) [12][13].

| Setting | Gamer | Racer | Pro |
|---|---|---|---|
| Auto gearbox | **On** | Off | Off |
| Auto clutch | On | On | Off* |
| Auto blip | On | On | Off* |
| Ideal line | On | On† | Off |
| ABS | On (forced) | On/Factory† | **Factory** |
| TC | On (forced) | Factory/On† | **Factory** |
| Stability | **100%** | **50%** | **0%** |
| Mechanical damage | 0%† | reduced† | 100% |
| Fuel / tyre wear | Off / Off† | 1× / 1×† | 1× / 1× |
| Tyre blankets | On† | On† | Off† |

Grounded core: Gamer = all assists max incl. auto transmission/clutch/blip, SC 100%, ABS; Racer = blip+clutch+ABS, SC 50%; Pro = all gaming aids off, mirroring the real car's aids (factory ABS/TC remain if fitted) [7][12][13][14]. † = inferred from preset intent/CM behaviour, version-dependent — do not present as exact Kunos table. *Pro auto-clutch/blip: off as *assists*, but cars with electronic sequential/DCT gearboxes still auto-blip/clutch as part of the car (forced-on in car data) — model that per-car, not as preset.

EVO contrast (do not port): Beginner/Rookie/Expert/Pro/Custom, stability+damage 0–100% sliders, ABS/TC/ESC shown in HUD as car systems [15].

## 4. How each assist intervenes (thresholds)

### 4.1 ABS
- Per-car `electronics.ini [ABS]: SLIP_RATIO_LIMIT, CURVE=abs_settings.lut (level→limit), PRESENT, ACTIVE, RATE_HZ` [16][17]. Example: limit 0.11, 240 Hz [17].
- Kunos guidance (v1.2.4): `RATE_HZ=250`, `SLIP_RATIO_LIMIT 0.14–0.20` for optimum ABS; new code prevents individual-wheel braking weirdness, improves stability/directionality and straight-line braking distance [18].
- Mechanism: each tick (~150–250 Hz electronics rate, sub-stepped vs physics), if a wheel's longitudinal slip ratio κ=(ωr−v)/max(|v|,ε) < −limit under braking, cap/release that axle's brake torque until κ recovers toward −limit; reapply progressively. Driver pedal is a *request*, ABS is a ceiling. Effect: no lockup/flat-spot, steering retained, slightly longer distance than perfect threshold braking, much shorter than locked slide.
- Level clicks remap the limit via LUT (and sometimes rate): more intervention = lower |κ| allowed, earlier dump. Because AC1 TC numbering is inverted vs ACC [7], store internal `absStrength 0..1` and map UI clicks explicitly; never assume click direction across cars.
- HUD/dash ABS lamp flashes only while actively dumping; pedal/FFB vibration cue in some cars.

### 4.2 Traction control
- `[TRACTION_CONTROL]: SLIP_RATIO_LIMIT≈0.08, CURVE=traction_control.lut, PRESENT, ACTIVE, RATE_HZ≈80–150, MIN_SPEED_KMH≈25–30` [16][17][19]. CSP extends with slip-angle input, engine-cut level/time, ignition cut, controllers vs speed/gear/lat-g/steer/yaw [19] — AC1 base is slip-ratio only.
- Mechanism: driven-wheel κ > +limit (and speed > min, throttle applied) → cut engine torque (throttle/ignition/fuel cut) proportional to excess slip, restore with ramp/hysteresis to avoid oscillation. No brake-based TC in base AC1. Effect: kills power oversteer/wheelspin, costs exit acceleration if set strong; in AC1 a *higher* TC click allows more slip (less intrusive) [7].
- Below `MIN_SPEED_KMH` TC is inactive so launches/hairpins can still spin — replicate or standing starts feel dead.

### 4.3 Automatic gearbox
- Upshift near power peak/redline (per-car auto-shifter RPM target; earlier at part throttle), downshift when RPM would fall below usable band for current gear / on braking, with slip-threshold + gas-cutoff anti-hunting (don't bounce gears while wheels spin) [20]. Kickdown on full throttle at low RPM.
- Manual override: paddles temporarily take over in many implementations; `Ctrl+G` toggles live [3][4]. Auto gear ≠ auto clutch/blip: three separate aids [4].

### 4.4 Automatic clutch
- On start/shift/stop: disengages, then re-engages along an S-curve vs time/RPM (`MinRpm` start engaging → `MaxRpm` fully engaged); prevents stall, allows 2-pedal driving [20]. Forced-on for DCT getaway / sequential shift even if assist off (`Forced On`, `Use on Changes`) [20].
- With assist off + H-shifter: wrong RPM window → gear grind, gearbox damage accumulates, shift can fail [20]. With paddles+auto-clutch on you get modern race-car behaviour [4].

### 4.5 Automatic throttle blip
- On downshift only: brief throttle pulse (curve: time ms → throttle 0–1) to rev-match engine to lower gear, preventing rear lockup/engine braking spike [20]. Electronic/sequential/DCT cars force it regardless of assist [20]. Off + manual = heel-and-toe required; too-early downshift still over-revs and can lock rears even with blip [4].

### 4.6 Stability control (0–100%)
- No public Kunos threshold table; behaviourally a yaw/slip-angle damper: when rear slip angle / yaw rate exceeds what steering+speed imply (oversteer) or car rotates beyond grip, it counteracts — effectively adding corrective yaw moment / cutting power / stabilising torque scaled by %. 100% = very hard to spin, also dulls rotation and drift; 50% = catches big slides; 0% = none. Guides: lower stepwise as skill grows; realistic practice = off, "no real car works like it" [9][15].
- Distinct from factory ESP/ESC in EVO/modern cars (brake-based, per-car) [19][20]. In WEB-AC implement as scaled yaw damping (§7), not individual-wheel braking, to match AC1 feel.

### 4.7 Damage / fuel / tyre wear / blankets / slipstream
- Multipliers on consequence rates, not inputs: `damage%` scales suspension/body/engine/gearbox damage per impact (0 = indestructible, still bounces); fuel rate scales consumption (mass decreases as fuel burns if on; Off = constant mass — exploit: set minimum fuel [21]); tyre wear scales degradation/grip falloff + flat-spot severity; blankets = spawn/pit-exit tyre temps at optimum instead of cold; slipstream ×N scales tow drag reduction [1][5][10].
- Typical casual combo seen in guides: SC 100%, damage 0%, tyre wear Off, blankets On, fuel Off [21].

## 5. Racing / ideal line — rendering & colours

- Toggle `Ctrl+I`; data per track: `ai/ideal_line.ai` is the visual helper spline for the human, distinct from `ai/fast_lane.ai` (AI opponents' path) [22][23]. No line file → no line.
- **AC1 default line is static**: a flat, translucent ribbon (~car-width fraction, ~1.5–2 m) draped on the asphalt following the spline, coloured by a *baked* speed profile: **green = full throttle / below ideal speed, yellow→orange = lift/prepare, red = braking zone**; colour transitions are precomputed from corner severity/ideal speed, **not** from your current speed. Evidence: dynamic-line mods exist precisely because "the default racing line only knows one speed" and add live red=brake-now/yellow=coast/green=full-throttle reacting to actual speed, grip, gradient [24][25][26].
- ACC/EVO line feels more dynamic (green→orange→red as you approach too fast) [27] — if WEB-AC wants that, it's an enhancement, label it Dynamic mode.
- Rendering notes: depth-tested against road but polygon-offset/raised ~2–5 cm to avoid z-fight; alpha ~0.5–0.7 so kerbs/rubber show through; fades with distance (visible ~150–300 m ahead, not whole lap); rendered under car, not through walls; no chevrons/arrows in AC1 default (solid ribbon). Mods add 3D standing blocks/arrows [25][26] — not stock.
- Line is a teaching aid, not optimal for every car: braking colour assumes a reference car/pace; fast cars brake later, slow cars earlier. Guides: on for first laps of a new track, then off [9].

## 6. HUD feedback
ABS/TC lamps (dash + HUD apps) flash on intervention; setup/assists toast on `Ctrl+A/T/G/I` change showing new level; EVO shows TC/ESC/ABS levels bottom-right [15]. Replicate: small `ABS`/`TC`/`SC` pills that light only while active + level readout on change — drivers learn thresholds from lamp, not menu.

## 7. Replicate in WEB-AC:

```ts
type TriState = 'off'|'factory'|'on';
interface Assists { autoGear:boolean; autoClutch:boolean; autoBlip:boolean; idealLine:boolean;
  abs:TriState; tc:TriState; stability:number; /*0..100*/ mechDamage:number; /*0..100*/
  visualDamage:boolean; fuelRate:number; /*0,1*/ tyreWear:number; /*0..3*/ blankets:boolean; slipstream:number; /*1..5*/ }
const PRESETS: Record<string,Assists> = {
  gamer:{autoGear:true,autoClutch:true,autoBlip:true,idealLine:true,abs:'on',tc:'on',stability:100,mechDamage:0,visualDamage:true,fuelRate:0,tyreWear:0,blankets:true,slipstream:1},
  racer:{autoGear:false,autoClutch:true,autoBlip:true,idealLine:true,abs:'factory',tc:'factory',stability:50,mechDamage:50,visualDamage:true,fuelRate:1,tyreWear:1,blankets:true,slipstream:1},
  pro:  {autoGear:false,autoClutch:false,autoBlip:false,idealLine:false,abs:'factory',tc:'factory',stability:0,mechDamage:100,visualDamage:true,fuelRate:1,tyreWear:1,blankets:false,slipstream:1},
}; // any manual edit -> preset='custom'; server policy caps abs/tc/stability/autoClutch
effective = (p:TriState, carHas:boolean) => p==='on' || (p==='factory' && carHas);
```

Per physics tick (≥120 Hz substeps; electronics at 150–250 Hz), in order `assists-intervention-flow.jpg`:
1. **Auto gear**: if `rpm > upRpm(gear,throttle)` upshift; if `rpm < downRpm` or braking & predicted rpm in lower gear < redline−500, downshift; 300 ms anti-hunt, suppress while driven slip >0.25. Kickdown if throttle>0.9 & rpm<0.45·redline.
2. **Shift event**: if autoClutch or car.forcedClutch: clutch 1→0 over 80 ms, gear change, re-engage S-curve 150–300 ms gated by rpm window. If autoBlip or car.electronicBlip and downshift: throttle = max(driver, blipCurve(t)) peaking ~0.6–1.0 for 150–250 ms targeting matched rpm. Manual clutch off-assist: stall if rpm<idle & clutch engaged & speed≈0; grind damage if |rpm mismatch|>window.
3. **Stability**: `yawErr = yawRate − steerAngle·speed/wheelbase/(1+(speed/25)²)`; if `|rearSlipAngle|>6°` or `|yawErr|>0.15 rad/s`: apply corrective yaw torque `−k·(stability/100)·yawErr` (k tuned so 100% prevents spin on full throttle, 50% only catches >12°), plus throttle scale `1−0.5·(stability/100)·excess`. Fade out <15 km/h and when handbrake/drift intent (large counter-steer) to allow drifting at low %.
4. **TC**: if effective TC and speed>25 km/h: driven κmax; `limit = lerp(0.05,0.18, tcLevel01)` (level01: 0=strongest); if κ>limit: `engineTorque *= clamp(1−(κ−limit)*8, 0.15, 1)`, smooth cut attack 20 ms / release 150 ms; lamp on while cut>5%.
5. **ABS**: if effective ABS and brake>0.05 and speed>5 km/h: per axle/wheel κ; `limit = lerp(0.10,0.20, absLevel01)`; if κ<−limit: `brakeTorqueCap *= clamp(1−(|κ|−limit)*6,0.2,1)` with 250 Hz update + hysteresis 0.02; lamp on while capped. Never increase brake beyond driver request.
6. **Consequences**: impact damage ×mechDamage/100 (0=none); fuel burn ×fuelRate, mass updates; tyre wear ×tyreWear; blankets set initial tyre temp=optimum; tow force ×slipstream.
7. **Ideal line**: precompute spline from track centreline optimised wide-apex-wide (or authored line), resample 2 m, compute curvature→ideal speed `v=sqrt(μg/κcurve)`, backward braking pass `v[i]=min(v[i],sqrt(v[i+1]²+2·aBrake·ds))`; colour per segment by required decel: green a≤0, yellow 0–0.3g, orange 0.3–0.7g, red >0.7g (static AC1 mode). Optional Dynamic mode: recolour by `vCurrent vs vIdeal(s+brakingDist)`. Render ribbon width 1.8 m, y=road+0.03 m, alpha 0.55, vertex colours, distance fade 250 m, depthWrite off.
8. **UI**: preset buttons Gamer/Racer/Pro/Custom + rows exactly as §2 (tri-state segmented ABS/TC, 0–100 sliders stability/damage, toggles rest); live keys Ctrl+A/T/G/I with toast; ABS/TC/SC HUD pills flash on intervention. Default new player = Racer; default realism/league = Pro (Factory ABS/TC).

## Sources
[1] https://github.com/zelbrad/assettolauncher/blob/HEAD/README.md
[2] https://modvault.space/content/guides/assetto-corsa-keyboard-shortcuts-the-full-list-worth-knowing
[3] https://help.bisecthosting.com/hc/en-us/articles/40521221454107-Keyboard-Commands-List-for-Assetto-Corsa
[4] https://solox.gg/disable-automatic-shift-on-assetto-corsa/
[5] https://docs.pixalab.co/en/cau-hinh-server-assetto-corsa
[6] https://www.assettocorsa.net/forum/?faq/assetto-corsa-dedicated-server-manual.28/
[7] https://www.overtake.gg/threads/assetto-corsa-faq-game-description.91105/
[8] https://configuracion.patagoniasimracing.cl/en/setups/acc
[9] https://corsacoach.com/blog/assetto-corsa-settings-for-realistic-practice/
[10] https://help.freakhosting.com/games/assetto-corsa/assetto-corsa-server-cfg-ini-explained
[11] https://www.adelaideautonomous.racing/docs/aci/configuration/simulation/
[12] https://manual.drivex-sim.com/en/assetto-corsa-information/
[13] https://tipidpc.com/topics/289509?page=1
[14] https://boxboxbox.in/learn/assetto-corsa/nordschleife
[15] https://www.modland.net/assetto-corsa-evo-mods/guides/driving-assists-in-assetto-corsa-evo-explained-which-to-use-as-a-beginner.html
[16] https://wiki.acmods.cn/en/car/physics/traction-control.html
[17] https://www.gtplanet.net/forum/threads/assetto-corsa-pc-mods-general-discussion.307899/page-3071
[18] https://isrtv.com/two-new-updates-to-assetto-corsa/
[19] https://wiki.acmods.cn/en/evo/car/physics/
[20] https://wiki.acmods.cn/en/evo/car/physics/ (gearbox/clutch/autoblip/autoshifter sections)
[21] http://www.trueachievements.com/game/Assetto-Corsa/walkthrough/2
[22] https://learncoachassist.com/cheat-sheets/assetto_corsa_modding_cards
[23] https://trecorsa.com/docs/?cat=ailines
[24] https://www.overtake.gg/downloads/dynamic-racing-line.89948/
[25] https://www.overtake.gg/downloads/mavil-real-dynamic-racing-line.81812/
[26] https://www.nexusmods.com/assettocorsa/mods/126
[27] https://videodb.org/ultimate-getting-started-guide-assetto-corsa-competizione-ps5-update-19/9nvUk5JMaBA
