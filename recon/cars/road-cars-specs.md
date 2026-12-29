# AC road cars — specs table (R3-12 recon, reference only)

Scope: 20 representative Kunos road/street cars spanning hatch→hypercar, FWD/RWD/AWD, manual/DCT. **Power/torque/mass/top/0–100 = Assetto Corsa UI metadata** (bhp≈hp, PS sometimes conflated by Kunos) unless marked `*`=real-car figure where AC UI is blank/anomalous. Gears/redline† = real car (AC data files not public in sources checked). Mass = AC UI dry-ish figure, often 75–150 kg under real kerb — do not mix with kerb weights. Roster context: 178 cars Ultimate Edition [1][2].

| Car (AC pack) | hp | Nm | kg | Drive | Gears† | 0–100 s | Top km/h | Redline† rpm | kg/hp |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|
| Abarth 500 EsseEsse (Base) | 160 | 230 | 1025 | FWD | 5 MT | 7.4 | 211 | ~6500 | 6.41 |
| Mazda MX-5 NA (Japanese) | 130 | 152 | 1040 | RWD | 5 MT | 8.8 | 197 | 7200 | 8.00 |
| Toyota GT86 (Prestige) | 200 | 205 | 1250 | RWD | 6 MT | 7.6 | 233 | 7450 | 6.25 |
| BMW M3 E30 (Base) | 238 | 240 | 1200 | RWD | 5 MT dogleg | 7.4 | 248 | ~7300 | 5.04 |
| Alfa Romeo 4C (Dream 1) | 240 | 350 | 925 | RWD | 6 DCT | 4.5 | 245 | 6750 | 3.85 |
| KTM X-Bow R (Base) | 300 | 400 | 795 | RWD | 6 MT | 3.7 | 250 | ~7000 | 2.65 |
| Lotus Exige S V6 (Base) | 345 | 400 | 1176 | RWD | 6 MT | 4.0 | 274 | 7200 | 3.41 |
| BMW 1M Coupé (Base) | 340 | 500 | 1495 | RWD | 6 MT | 4.9* | 250* | 7000 | 4.40 |
| BMW M3 E92 (Base) | 414 | 400 | 1605 | RWD | 7 DCT | 4.3 | 250+ | 8400 | 3.87 |
| Ford Mustang GT 2015 (Prestige) | 435 | 542 | 1680 | RWD | 6 MT | 4.8* | 250* | 7000 | 3.86 |
| Chevrolet Corvette C7 Stingray (Prestige) | 455 | 625 | 1496 | RWD | 7 MT | 4.2* | 290* | 6600 | 3.29 |
| Porsche 911 Carrera S 991.2 (Porsche 1) | 420 | 500* | ~1496* | RWD | 7 PDK | 3.9 | 308 | 7500 | 3.56 |
| Audi R8 V10 Plus (Prestige) | 550 | 540 | 1620 | AWD | 7 DCT | 3.5 | 317 | 8700 | 2.95 |
| Ferrari 458 Italia (Base) | 570 | 540 | 1573 | RWD | 7 DCT | 3.3 | 325+ | 9000 | 2.76 |
| Nissan GT-R NISMO (Japanese) | 592 | 652 | 1750 | AWD | 6 DCT | 2.1⚠ | 313 | 7100 | 2.96 |
| McLaren MP4-12C (Base) | 616 | 600 | 1434 | RWD | 7 DCT | 3.2 | 330 | 8500 | 2.33 |
| Lamborghini Huracán Performante (Bonus 3) | 640 | 600 | 1382 | AWD | 7 DCT | 2.9 | 325 | 8500 | 2.16 |
| Pagani Huayra (Base) | 730 | 1000 | 1360 | RWD | 7 AMT | 2.7⚠ | 370+ | 6700 | 1.86 |
| McLaren P1 (Dream 1) | 903 | 900 | 1450 | RWD hybrid | 7 DCT | <2.8* | 350* | 8500 | 1.61 |
| Ferrari LaFerrari (Base) | 963 | >900 | —/1600* | RWD hybrid | 7 DCT | <3.0* | 350+* | 9250 | ~1.66* |

⚠ AC UI 0–100 is optimistic vs manufacturer (GT-R NISMO real ≈2.7 s, Huayra ≈3.3 s) — use manufacturer for physics calibration, AC figure only for menu display parity. Similar small gaps: 4C description claims 258 km/h vs UI 245 [3]; GT86 real top 226 vs UI 233 [4]; M3 E30 AC 238 hp = Sport Evolution tune, base real car 195–215 hp [5]. Sources for table rows: Abarth/MX-5/GT86/X-Bow/Exige/MP4-12C/GT-R [4][6][7][8]; 4C [3]; M3 E30/E92, 458 [5][9][10]; 1M, Mustang, C7, GT86 pack data [2][11]; 911 [12]; R8 [13]; Huracán [14]; Huayra/LaFerrari/P1 [15][16][17].

## Handling character (what to feel, per tier)
- **Momentum/light:** MX-5 NA — soft roll, low grip, throttle-steerable, brakes tiny; GT86 — same but sharper, torque hole mid-range, easy sustained drift on skinny tyres; Abarth 500 — tall FWD, lift-off rotation, torque-steer, understeer if greedy; M3 E30 — balanced, communicative, needs revs, mild power oversteer; 4C — unassisted steering feel, mid-engine snap, turbo lag then surge, nervous braking; X-Bow/Exige — kart-like turn-in, huge mechanical grip/kg, Exige V6 torque makes exit oversteer real.
- **Muscle/GT:** 1M — short wheelbase + 500 Nm = slidey; M3 E92 — heavy, precise, power only up top (400 Nm, 8400 rpm); Mustang — soft, heavy nose, axle tramp/power oversteer, long braking; C7 — torque everywhere, planted, gearing long; 911 Carrera S — rear traction monster, light front on turn-in, trail-brake to rotate.
- **Supercar:** 458 — razor throttle, E-diff, approachable at limit; R8/Huracán AWD — launch + exit traction, initial understeer, Huracán active aero (ALA) = high-speed stability; GT-R — heavy but AWD/ATTESA masks it, brake/tyre fade is the limiter; MP4-12C — hydraulic roll control, flat, turbo surge, brake-steer rotation.
- **Hypercar:** Huayra — 1000 Nm single-clutch shifts, traction-limited to 3rd, active flaps; P1/LaFerrari — electric torque fill = instant response, huge brakes/downforce, LaFerrari KERS always-on; all three need tyre-temp/downforce scaling, not just more power.

## Colours / liveries typical (AC skins ≈ factory palette)
Abarth: white/red stripes, grey, black. MX-5 NA: Classic Red, British Racing Green, white, silver. GT86: pearl white, orange, blue, red. M3 E30: Alpine White (M stripes), red, black, silver. 4C: Rosso Alfa, white, grey. X-Bow: orange/black exposed carbon. Exige: Motorsport Green/yellow stripe, orange, grey. 1M: Valencia Orange, white, black. M3 E92: Alpine White, Melbourne Red, Interlagos Blue, Space Grey. Mustang: Race Red, Grabber Blue, black, white. C7: Torch Red, Laguna Blue, yellow, white. 911: GT Silver, Guards Red, Racing Yellow, Miami Blue. R8: Ibis White, Daytona Grey, Sepang Blue. 458: Rosso Corsa, Giallo Modena, white, black. GT-R NISMO: white/black/red accents (signature), silver, black. MP4-12C: McLaren Orange, Volcano Red, silver, black. Huracán Perf: Arancio Borealis, Verde Mantis, Grigio Titans, white. Huayra: exposed carbon, white, silver, red. P1: Volcano Orange/Yellow, black. LaFerrari: Rosso Corsa (black roof), yellow, black, white. Road cars: solid/metallic + optional centre stripes only — no number roundels/sponsor liveries (that's GT/race content).

## Replicate in WEB-AC:
Map 1:1 `{powerHp,torqueNm,massKg,drivetrain,gears,redlineRpm,topSpeedKmh,accel0_100}` from table (use manufacturer 0–100 for GT-R/Huayra). Remaining fields are **calibration estimates** (not AC data): `finalDrive` chosen so top gear ≈ topSpeed at redline; `tyreGrip` μ≈0.95 road / 1.05 sport / 1.15 semi-slick supercar / 1.25 hypercar; `downforce` = CL·A proxy (0.1 hatch → 1.4 hypercar, scaled ∝v²); `brakePower` ≈ peak decel g on warm tyres.
```js
// id: [powerHp,torqueNm,massKg,drive,gears,finalDrive,redline,topKmh,0-100,tyreGrip,downforce,brakePower]
abarth500:[160,230,1025,'FWD',5,3.73,6500,211,7.4,0.95,0.10,0.95]
mx5na:[130,152,1040,'RWD',5,4.30,7200,197,8.8,0.92,0.05,0.90]
gt86:[200,205,1250,'RWD',6,4.10,7450,233,7.6,0.95,0.12,0.95]
m3e30:[238,240,1200,'RWD',5,3.25,7300,248,7.4,0.98,0.15,0.95]
alfa4c:[240,350,925,'RWD',6,3.90,6750,258,4.5,1.08,0.35,1.20]
xbowr:[300,400,795,'RWD',6,3.90,7000,250,3.7,1.15,0.55,1.20]
exiges:[345,400,1176,'RWD',6,3.78,7200,274,4.0,1.12,0.40,1.15]
bmw1m:[340,500,1495,'RWD',6,3.15,7000,250,4.9,1.02,0.20,1.05]
m3e92:[414,400,1605,'RWD',7,3.15,8400,280,4.3,1.05,0.25,1.10]
mustang:[435,542,1680,'RWD',6,3.55,7000,250,4.8,1.00,0.15,1.00]
corvettec7:[455,625,1496,'RWD',7,3.42,6600,290,4.2,1.08,0.30,1.15]
porsche911:[420,500,1496,'RWD',7,3.44,7500,308,3.9,1.10,0.35,1.20]
audir8:[550,540,1620,'AWD',7,3.77,8700,317,3.5,1.12,0.45,1.25]
ferrari458:[570,540,1573,'RWD',7,4.44,9000,325,3.3,1.15,0.55,1.30]
gtrnismo:[592,652,1750,'AWD',6,3.70,7100,313,2.7,1.15,0.50,1.25]
mp412c:[616,600,1434,'RWD',7,3.98,8500,330,3.2,1.15,0.60,1.30]
huracanperf:[640,600,1382,'AWD',7,3.55,8500,325,2.9,1.18,0.85,1.35]
huayra:[730,1000,1360,'RWD',7,3.15,6700,370,3.3,1.18,0.90,1.35]
mclarenp1:[903,900,1450,'RWD',7,3.98,8500,350,2.8,1.25,1.30,1.45]
laferrari:[963,900,1585,'RWD',7,4.00,9250,350,2.9,1.25,1.20,1.45]
```
Tiering for career/menu: N-class ≤200 hp (Abarth/MX-5/GT86), C 238–345 (E30/4C/X-Bow/Exige/1M), B 414–455 (E92/Mustang/C7/911), A 550–640 (R8/458/GT-R/12C/Huracán), S 730+ (Huayra/P1/LaFerrari). Physics must differentiate by mass/grip/downforce, not power alone — X-Bow (300 hp) should out-corner Mustang (435 hp); GT-R launch ≠ lap pace (mass/brakes).

## Sources
[1] https://www.overtake.gg/news/assetto-corsa-complete-vanilla-car-list.4770/
[2] https://bloxodes.com/wiki/assetto-corsa/cars
[3] https://assetto-db.com/car/ks_alfa_romeo_4c
[4] http://xgamingserver.com/tools/assetto-corsa/car/ks_toyota_gt86
[5] https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/bmw-m3-e30
[6] http://xgamingserver.com/tools/assetto-corsa/car/abarth500
[7] https://xgamingserver.com/tools/assetto-corsa/car/ks_mazda_miata
[8] http://xgamingserver.com/tools/assetto-corsa/car/lotus_exige_s
[9] https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/bmw-m3-e92
[10] https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/ferrari-458-italia
[11] https://bloxodes.com/wiki/assetto-corsa/cars/page/2
[12] https://www.gamebillet.com/assetto-corsa-porsche-pack-i
[13] https://unitedcorsa.wiki/en/discover/assetto-corsa/cars/audi-r8-v10-plus
[14] https://unitedcorsa.wiki/en-gb/discover/assetto-corsa/cars/lamborghini-huracan-performante
[15] https://usa2.assettohosting.com:50852/car/pagani_huayra
[16] https://fastestlaps.com/comparisons/aulrueha974l
[17] https://assetto-db.com/car/ks_mclaren_p1
Also: http://xgamingserver.com/tools/assetto-corsa/car/mclaren_mp412c · http://xgamingserver.com/tools/assetto-corsa/car/ks_nissan_gtr · http://xgamingserver.com/tools/assetto-corsa/car/ktm_xbow_r
