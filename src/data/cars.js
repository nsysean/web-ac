// src/data/cars.js — real Assetto Corsa roster for WEB-AC (exact-clone override,
// Cosmic 02:10 HKT 30 Dec 2026: real car names/specs shipped, assets original).
// Pure data module: no imports (must stay node-testable, never import three).
//
// Spec sources (recon/cars/): road-cars-specs.md (AC UI metadata table +
// calibration replicate block), base-cars-race-deep.md (GT3/drift/Exos/312T
// AC figures), dlc-packs-deep.md (Abarth 500 Assetto Corse), formula-
// classic-drift-specs.md (SF15-T, 312T, Elise SC, E30 Drift), gt-race-cars-
// specs.md (GT3 BoP race-trim ~500-560 hp). Where recon marks a figure
// approximate (~) or AC UI is blank (GT3 0-100/top), values are calibrated
// estimates in the same range; GT-R 0-100 uses the manufacturer 2.7 s per
// recon (AC UI 2.1 s is optimistic). M3 E92 top speed is the delimited
// ~280 km/h from the recon replicate block (AC UI shows 250+ limited).
//
// Gearing reaches topSpeedKmh at (very near) redline in top gear:
//   speedKmh = rpm/60 * 2*PI*wheelRadius / (gear * finalDrive) * 3.6
// finalDrive is solved from that equation; gear ratios are real/typical
// for each gearbox (e.g. GT-R GR6, M3 M-DCT, 458 DCT spacing).
//
// Field scales (matched to the actual consumers, W2-4d audit 30 Dec 2026):
//   tyreGrip    tyre mu multiplier: 0.94 drift (hard rears) .. 1.50 formula
//               slicks; GT3 slicks 1.35 (BoP-equal), classic period slicks 0.98
//   downforce   vehicle.js coefficient form: DF(N) = downforce * 3 * q,
//               q = 0.5*1.225*v^2, i.e. ~578 kg at 200 km/h per 1.0.
//               GT3 ~0.98-1.05 (570-610 kg @200, recon 550-650), SF15-T 2.10
//               (~1,210 kg @200 = 1.72x weight, recon formula table), road
//               cars 0.04-0.32, classic 0.28, drift 0.04 (cosmetic wing)
//   brakePower  vehicle.js: target decel = brakePower * 11.5 m/s^2 (tyre
//               ellipse caps it): 0.95 classic .. 1.45 GT3 (BoP-equal) ..
//               1.90 formula; road 1.05-1.30 per road-cars replicate block
//   steerLockDeg maximum road-wheel steering angle, degrees each way
//               (formula 15, classic 25, drift 55 per recon steering table)
//   engine      audio profile key; every string below is an exact profile
//               in src/audio/engine.js (incl. flat12/v6turbo/v8turbo/i6/
//               i4supercharged), so no exotic-string renaming was needed
//
// Audit notes: GT3 top speed 275 km/h + 0-100 3.2 s are BoP-equalised
// estimates (AC UI blank / ~275 in recon); SF15-T power is the AC DLC
// figure 840 hp (recon range 840-850); SF15-T idleRpm 3000 is a consumer
// compromise (real/profile idle ~4000, physics clamps idle to 2000, smoke
// band caps 3000); X-Bow R top 250 is the AC UI figure (race-deep recon
// lists ~231 drag-limited - conflict recorded, AC parity kept); E30 Drift
// gearbox is 5-speed here (recon lists 5/6, E46 donor was 6MT).

export const CAR_CLASSES = {
  road:    { id: 'road',    label: 'Road',    desc: 'Production cars on road tyres. Forgiving, varied, and the best place to learn a circuit.' },
  gt3:     { id: 'gt3',     label: 'GT3',     desc: 'Balance-of-performance GT racers: slicks, big wings, sequential gearboxes, huge brakes.' },
  formula: { id: 'formula', label: 'Formula', desc: 'Open-wheel single-seater. Extreme downforce and braking; grip grows with speed.' },
  classic: { id: 'classic', label: 'Classic', desc: 'Historic Grand Prix car on period slicks. Modest aero, long braking zones, all feel.' },
  drift:   { id: 'drift',   label: 'Drift',   desc: 'Built to go sideways: extra steering lock, a locked-up rear end and a hydraulic handbrake.' },
};

export const CARS = [
  {
    id: 'abarth-500-assetto-corse',
    name: '500 Assetto Corse',
    brand: 'Abarth',
    class: 'road',
    year: 2014,
    powerHp: 195,
    torqueNm: 300,
    massKg: 930,
    drivetrain: 'FWD',
    gears: [3.00, 2.20, 1.70, 1.36, 1.12, 0.95],
    finalDrive: 3.62,
    redlineRpm: 6500,
    idleRpm: 900,
    topSpeedKmh: 221,
    accel0_100: 6.0,
    tyreGrip: 1.08,
    downforce: 0.10,
    brakePower: 1.05,
    colors: ['#f2f2f2', '#c8102e', '#3a3f44', '#101216'],
    desc: 'Abarth\'s one-make cup racer from Dream Pack 3: a stripped, caged 500 with a 1.4-litre turbo four making 195 hp ' +
      'for just 930 kg. Front-wheel drive, a sequential gearbox and semi-slick tyres make it eager and forgiving — ' +
      'lift off to rotate it, then let the front axle pull you out of the corner.',
    lengthM: 3.66,
    widthM: 1.75,
    wheelbaseM: 2.30,
    wheelRadius: 0.31,
    engine: 'i4turbo',
    steerLockDeg: 32,
  },
  {
    id: 'bmw-m3-e92',
    name: 'M3 E92',
    brand: 'BMW',
    class: 'road',
    year: 2011,
    powerHp: 414,
    torqueNm: 400,
    massKg: 1605,
    drivetrain: 'RWD',
    gears: [4.78, 3.06, 2.15, 1.68, 1.39, 1.20, 1.00],
    finalDrive: 3.85,
    redlineRpm: 8400,
    idleRpm: 800,
    topSpeedKmh: 280,
    accel0_100: 4.3,
    tyreGrip: 1.05,
    downforce: 0.06,
    brakePower: 1.10,
    colors: ['#f4f6f8', '#a6192e', '#2c4a73', '#8a8d93', '#101216'],
    desc: 'The E92 M3 pairs a 4.0-litre naturally aspirated V8 with a seven-speed M-DCT gearbox. Its 414 hp all lives at ' +
      'the top of the 8,400 rpm rev range — with only 400 Nm, short-shifting is slow. Heavy but precise, with a ' +
      'carbon roof and near-50:50 balance; a base-game Assetto Corsa staple.',
    lengthM: 4.61,
    widthM: 1.80,
    wheelbaseM: 2.76,
    wheelRadius: 0.34,
    engine: 'v8',
    steerLockDeg: 31,
  },
  {
    id: 'ferrari-458-italia',
    name: '458 Italia',
    brand: 'Ferrari',
    class: 'road',
    year: 2010,
    powerHp: 570,
    torqueNm: 540,
    massKg: 1573,
    drivetrain: 'RWD',
    gears: [3.08, 2.19, 1.63, 1.29, 1.03, 0.92, 0.80],
    finalDrive: 4.57,
    redlineRpm: 9000,
    idleRpm: 1000,
    topSpeedKmh: 325,
    accel0_100: 3.3,
    tyreGrip: 1.15,
    downforce: 0.25,
    brakePower: 1.30,
    colors: ['#d40000', '#ffcc00', '#f2f2f2', '#101216', '#c0c4cc'],
    desc: 'Ferrari\'s mid-engined V8 flagship of the base game: 570 hp from a 4.5-litre flat-plane V8 that revs to ' +
      '9,000 rpm, a seven-speed dual-clutch gearbox and an electronic differential. Razor-sharp throttle response ' +
      'and approachable manners at the limit made it the benchmark supercar of its era.',
    lengthM: 4.53,
    widthM: 1.94,
    wheelbaseM: 2.65,
    wheelRadius: 0.35,
    engine: 'v8',
    steerLockDeg: 28,
  },
  {
    id: 'nissan-gt-r-nismo',
    name: 'GT-R Nismo',
    brand: 'Nissan',
    class: 'road',
    year: 2015,
    powerHp: 592,
    torqueNm: 652,
    massKg: 1750,
    drivetrain: 'AWD',
    gears: [4.06, 2.30, 1.60, 1.25, 1.00, 0.80],
    finalDrive: 3.74,
    redlineRpm: 7100,
    idleRpm: 900,
    topSpeedKmh: 313,
    accel0_100: 2.7,
    tyreGrip: 1.15,
    downforce: 0.18,
    brakePower: 1.25,
    colors: ['#f4f6f8', '#8a8d93', '#101216', '#c8102e'],
    desc: 'The Nismo GT-R turns its twin-turbo 3.8-litre V6 up to 592 hp and 652 Nm, deployed through the ATTESA ' +
      'all-wheel-drive system and a six-speed dual-clutch transaxle. At 1,750 kg it is heavy, but the launch and ' +
      'corner-exit traction are immense; brakes and front tyres are the limiters over a stint.',
    lengthM: 4.67,
    widthM: 1.90,
    wheelbaseM: 2.78,
    wheelRadius: 0.35,
    engine: 'v6turbo',
    steerLockDeg: 27,
  },
  {
    id: 'bmw-z4-gt3',
    name: 'Z4 GT3',
    brand: 'BMW',
    class: 'gt3',
    year: 2013,
    powerHp: 530,
    torqueNm: 520,
    massKg: 1265,
    drivetrain: 'RWD',
    gears: [3.10, 2.20, 1.72, 1.38, 1.12, 0.92],
    finalDrive: 4.44,
    redlineRpm: 8500,
    idleRpm: 1200,
    topSpeedKmh: 275,
    accel0_100: 3.2,
    tyreGrip: 1.35,
    downforce: 1.00,
    brakePower: 1.45,
    colors: ['#f4f6f8', '#0033a0', '#e10600', '#101216'],
    desc: 'BMW\'s GT3 challenger wraps a 4.4-litre V8 — BoP-trimmed to about 530 hp — in the long-bonnet Z4 silhouette, ' +
      'with a huge rear wing, front splitter and fender louvres. One of the three base-game GT3 cars, it is stable ' +
      'and traction-rich, with a six-speed sequential gearbox and full slick tyres.',
    lengthM: 4.51,
    widthM: 2.01,
    wheelbaseM: 2.50,
    wheelRadius: 0.35,
    engine: 'v8',
    steerLockDeg: 24,
  },
  {
    id: 'mclaren-mp4-12c-gt3',
    name: 'MP4-12C GT3',
    brand: 'McLaren',
    class: 'gt3',
    year: 2013,
    powerHp: 500,
    torqueNm: 500,
    massKg: 1245,
    drivetrain: 'RWD',
    gears: [3.00, 2.15, 1.68, 1.35, 1.09, 0.88],
    finalDrive: 4.26,
    redlineRpm: 7800,
    idleRpm: 1200,
    topSpeedKmh: 275,
    accel0_100: 3.2,
    tyreGrip: 1.35,
    downforce: 1.05,
    brakePower: 1.45,
    colors: ['#ff8000', '#f4f6f8', '#101216', '#a4133c'],
    desc: 'McLaren\'s first GT3 car: a carbon MonoCell tub and a 3.8-litre twin-turbo V8 restricted to roughly 500 hp ' +
      'under Balance of Performance. The lightest of the base-game GT3 trio at 1,245 kg, it is pointy and ' +
      'aero-led, with splitter, canards, flat floor and a swan-neck-style rear wing.',
    lengthM: 4.51,
    widthM: 2.03,
    wheelbaseM: 2.67,
    wheelRadius: 0.35,
    engine: 'v8turbo',
    steerLockDeg: 24,
  },
  {
    id: 'mercedes-benz-sls-amg-gt3',
    name: 'SLS AMG GT3',
    brand: 'Mercedes-Benz',
    class: 'gt3',
    year: 2011,
    powerHp: 520,
    torqueNm: 600,
    massKg: 1265,
    drivetrain: 'RWD',
    gears: [3.00, 2.10, 1.62, 1.30, 1.05, 0.85],
    finalDrive: 4.24,
    redlineRpm: 7500,
    idleRpm: 1100,
    topSpeedKmh: 275,
    accel0_100: 3.2,
    tyreGrip: 1.35,
    downforce: 0.98,
    brakePower: 1.45,
    colors: ['#c0c4cc', '#101216', '#f4f6f8', '#c8102e'],
    desc: 'The gullwing SLS turned GT3 racer: a front-mid 6.2-litre naturally aspirated V8 making about 520 hp and ' +
      '600 Nm in BoP trim, driving through a six-speed sequential transaxle. Torque-rich and kerb-tolerant, with ' +
      'a long bonnet, side exhausts and the full GT3 wing-and-splitter aero kit.',
    lengthM: 4.66,
    widthM: 1.99,
    wheelbaseM: 2.68,
    wheelRadius: 0.35,
    engine: 'v8',
    steerLockDeg: 24,
  },
  {
    id: 'ferrari-sf15-t',
    name: 'SF15-T',
    brand: 'Ferrari',
    class: 'formula',
    year: 2015,
    powerHp: 840,
    torqueNm: 720,
    massKg: 702,
    drivetrain: 'RWD',
    gears: [3.00, 2.45, 2.05, 1.75, 1.52, 1.34, 1.19, 1.05],
    finalDrive: 4.85,
    redlineRpm: 13500,
    idleRpm: 3000,
    topSpeedKmh: 330,
    accel0_100: 2.5,
    tyreGrip: 1.50,
    downforce: 2.10,
    brakePower: 1.90,
    colors: ['#d40000', '#101216', '#f4f6f8'],
    desc: 'Ferrari\'s 2015 Formula 1 car from the Red Pack: a 1.6-litre V6 turbo hybrid with ERS producing around ' +
      '840 hp in a 702 kg car (driver included), through an eight-speed semi-automatic gearbox. Pre-halo, with ' +
      'downforce that grows with speed — commit harder the faster you go.',
    lengthM: 4.99,
    widthM: 1.80,
    wheelbaseM: 3.30,
    wheelRadius: 0.33,
    engine: 'v6hybrid',
    steerLockDeg: 15,
  },
  {
    id: 'ferrari-312t',
    name: '312T',
    brand: 'Ferrari',
    class: 'classic',
    year: 1975,
    powerHp: 495,
    torqueNm: 308,
    massKg: 606,
    drivetrain: 'RWD',
    gears: [2.90, 2.05, 1.60, 1.25, 0.95],
    finalDrive: 5.27,
    redlineRpm: 12500,
    idleRpm: 2000,
    topSpeedKmh: 320,
    accel0_100: 3.5,
    tyreGrip: 0.98,
    downforce: 0.28,
    brakePower: 0.95,
    colors: ['#d40000', '#f4f6f8', '#101216'],
    desc: 'Niki Lauda\'s 1975 championship Ferrari: a 3.0-litre flat-12 making 495 hp at 12,500 rpm, mounted ahead of a ' +
      'transverse five-speed gearbox for agility. Tall rear wing and wide rear slicks give modest downforce by ' +
      'modern standards — it slides, it sings, and it demands heel-and-toe downshifts.',
    lengthM: 4.49,
    widthM: 1.93,
    wheelbaseM: 2.56,
    wheelRadius: 0.34,
    engine: 'flat12',
    steerLockDeg: 25,
  },
  {
    id: 'bmw-m3-e30-drift',
    name: 'M3 E30 Drift',
    brand: 'BMW',
    class: 'drift',
    year: 1990,
    powerHp: 343,
    torqueNm: 365,
    massKg: 1150,
    drivetrain: 'RWD',
    gears: [3.72, 2.40, 1.77, 1.26, 1.00],
    finalDrive: 3.86,
    redlineRpm: 8000,
    idleRpm: 1000,
    topSpeedKmh: 250,
    accel0_100: 5.3,
    tyreGrip: 0.94,
    downforce: 0.04,
    brakePower: 1.05,
    colors: ['#f2f3f0', '#17181c', '#c1272d', '#1f3a5f'],
    desc: 'Assetto Corsa\'s base-game drift car: an E30 M3 shell, stripped to 1,150 kg, with the E46 M3\'s 3.2-litre ' +
      'straight-six swapped in for 343 hp. Angle kit, welded-diff behaviour and a hydraulic handbrake — the rear ' +
      'tyres are a consumable and big opposite lock is the whole point.',
    lengthM: 4.35,
    widthM: 1.68,
    wheelbaseM: 2.57,
    wheelRadius: 0.32,
    engine: 'i6',
    steerLockDeg: 55,
  },
  {
    id: 'lotus-elise-sc',
    name: 'Elise SC',
    brand: 'Lotus',
    class: 'road',
    year: 2008,
    powerHp: 217,
    torqueNm: 242,
    massKg: 929,
    drivetrain: 'RWD',
    gears: [3.17, 2.05, 1.48, 1.26, 1.08, 0.92],
    finalDrive: 4.59,
    redlineRpm: 8500,
    idleRpm: 900,
    topSpeedKmh: 235,
    accel0_100: 4.6,
    tyreGrip: 1.10,
    downforce: 0.07,
    brakePower: 1.10,
    colors: ['#f2c200', '#0b3d2e', '#c8102e', '#b9bdc2', '#101216'],
    desc: 'The supercharged Elise: a Toyota 1.8-litre four with a Roots blower making 217 hp in a 929 kg mid-engined ' +
      'chassis. Unassisted-feeling steering, telepathic turn-in and lift-off rotation on demand — a base-game ' +
      'Assetto Corsa lesson in momentum and low inertia.',
    lengthM: 3.79,
    widthM: 1.72,
    wheelbaseM: 2.30,
    wheelRadius: 0.31,
    engine: 'i4supercharged',
    steerLockDeg: 33,
  },
  {
    id: 'ktm-x-bow-r',
    name: 'X-Bow R',
    brand: 'KTM',
    class: 'road',
    year: 2011,
    powerHp: 300,
    torqueNm: 400,
    massKg: 795,
    drivetrain: 'RWD',
    gears: [3.40, 2.20, 1.65, 1.32, 1.06, 0.85],
    finalDrive: 4.10,
    redlineRpm: 7000,
    idleRpm: 900,
    topSpeedKmh: 250,
    accel0_100: 3.7,
    tyreGrip: 1.15,
    downforce: 0.32,
    brakePower: 1.20,
    colors: ['#ff6600', '#101216', '#f4f6f8'],
    desc: 'KTM\'s trackday special: an exposed carbon-fibre tub with no windscreen, an Audi 2.0-litre turbo four ' +
      'making 300 hp, and just 795 kg to move. Kart-like turn-in and huge mechanical grip for its power — the ' +
      'base game\'s lightweight handling showcase.',
    lengthM: 3.74,
    widthM: 1.92,
    wheelbaseM: 2.43,
    wheelRadius: 0.33,
    engine: 'i4turbo',
    steerLockDeg: 30,
  },
];

// Look up a car by id; returns undefined for unknown/missing ids
// (smoke-test contract; callers that need a default use CARS[0]).
export function carById(id) {
  return CARS.find((car) => car.id === id);
}
