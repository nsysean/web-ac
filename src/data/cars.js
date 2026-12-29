// src/data/cars.js — fictional car roster for WEB-AC (Team B3).
// Pure data module: no imports (must stay node-testable, never import three).
//
// All brands/models are original inventions; no real trademarks are used.
// Specs are realistic for each archetype and internally consistent:
//   * Gearing reaches topSpeedKmh at (very near) redline in top gear:
//       speedKmh = rpm/60 * 2*PI*wheelRadius / (gear * finalDrive) * 3.6
//     e.g. formula: 15000 rpm, r=0.36, 1.20 x 4.99 -> 340 km/h.
//   * powerHp / massKg is consistent with accel0_100 (traction-limited cars
//     such as the FWD hatch and the drift car are deliberately slower than
//     their power-to-weight ratio alone would suggest).
//
// Field scales (for physics/audio/UI consumers):
//   tyreGrip    multiplier, ~0.8 (period classic tyres) .. 1.45 (formula slicks)
//   downforce   0..1 coefficient-ish: 0 = none, 1 = full formula aero
//   brakePower  normalised braking capacity, ~0.6 (1960s) .. 1.55 (formula);
//               treat as achievable deceleration in g on a grippy surface
//   steerLockDeg maximum road-wheel steering angle, degrees each way
//   engine      sound-synthesis archetype for the audio team

export const CAR_CLASSES = {
  road:    { id: 'road',    label: 'Road',    desc: 'Production cars on road tyres. Forgiving, varied, and the best place to learn a circuit.' },
  gt3:     { id: 'gt3',     label: 'GT3',     desc: 'Balance-of-performance GT racers: slicks, big wings, sequential gearboxes, huge brakes.' },
  formula: { id: 'formula', label: 'Formula', desc: 'Open-wheel single-seater. Extreme downforce and braking; grip grows with speed.' },
  classic: { id: 'classic', label: 'Classic', desc: '1960s sports-racer on skinny period tyres. Low grip, long braking zones, all feel.' },
  drift:   { id: 'drift',   label: 'Drift',   desc: 'Built to go sideways: huge power, extra steering lock and a deliberately loose rear end.' },
};

export const CARS = [
  {
    id: 'kestrel-pipit-cup',
    name: 'Pipit Cup',
    brand: 'Kestrel',
    class: 'road',
    year: 2024,
    powerHp: 320,
    torqueNm: 420,
    massKg: 1420,
    drivetrain: 'FWD',
    gears: [3.45, 2.05, 1.42, 1.08, 0.90, 0.79],
    finalDrive: 4.11,
    redlineRpm: 6800,
    idleRpm: 900,
    topSpeedKmh: 260,
    accel0_100: 5.6,
    tyreGrip: 1.02,
    downforce: 0.08,
    brakePower: 0.85,
    colors: ['#c8102e', '#f2f2f2', '#1d4e89', '#f5b301', '#2e7d5b'],
    desc: 'A turbocharged hot hatch with a limited-slip diff and a chassis tuned by people who clearly enjoy roundabouts. ' +
      'Front-wheel drive means it pulls itself out of slow corners and shrugs off clumsy throttle inputs, but ask for ' +
      'full power too early and it will push wide. Light, eager and honest — the perfect first car on a new track.',
    lengthM: 4.32,
    widthM: 1.80,
    wheelbaseM: 2.63,
    wheelRadius: 0.33,
    engine: 'i4turbo',
    steerLockDeg: 34,
  },
  {
    id: 'vantara-solace-s',
    name: 'Solace S',
    brand: 'Vantara',
    class: 'road',
    year: 2025,
    powerHp: 420,
    torqueNm: 430,
    massKg: 1425,
    drivetrain: 'RWD',
    gears: [3.55, 2.15, 1.60, 1.26, 1.06, 0.90],
    finalDrive: 3.90,
    redlineRpm: 8000,
    idleRpm: 950,
    topSpeedKmh: 292,
    accel0_100: 4.1,
    tyreGrip: 1.08,
    downforce: 0.14,
    brakePower: 1.00,
    colors: ['#8a8d93', '#101216', '#274156', '#7a1f2b', '#e8e3d5'],
    desc: 'A rear-drive sports coupe with a naturally aspirated flat-six that begs to be revved to its 8,000 rpm redline. ' +
      'Near-perfect weight distribution makes it neutral and adjustable: trail-brake to rotate it, then feed the power ' +
      'in and feel the rear axle take the load. Not the fastest thing here, but arguably the most satisfying.',
    lengthM: 4.52,
    widthM: 1.85,
    wheelbaseM: 2.65,
    wheelRadius: 0.34,
    engine: 'flat6',
    steerLockDeg: 32,
  },
  {
    id: 'nordhavn-fjell-x',
    name: 'Fjell X',
    brand: 'Nordhavn',
    class: 'road',
    year: 2024,
    powerHp: 360,
    torqueNm: 500,
    massKg: 1490,
    drivetrain: 'AWD',
    gears: [3.60, 2.20, 1.58, 1.20, 0.98, 0.83],
    finalDrive: 4.35,
    redlineRpm: 7000,
    idleRpm: 950,
    topSpeedKmh: 248,
    accel0_100: 4.4,
    tyreGrip: 1.05,
    downforce: 0.12,
    brakePower: 0.95,
    colors: ['#2456a6', '#f4f6f8', '#3a3f44', '#b3541e', '#5b7553'],
    desc: 'A rally-bred all-wheel-drive hatch from the frozen north, geared short for punching out of hairpins rather ' +
      'than chasing top speed. Torque arrives in one big turbocharged shove and all four tyres share the work, so it ' +
      'launches hard and stays composed on kerbs, grass and wet asphalt alike. In the rain, this is the car to have.',
    lengthM: 4.38,
    widthM: 1.86,
    wheelbaseM: 2.64,
    wheelRadius: 0.34,
    engine: 'i4turbo',
    steerLockDeg: 30,
  },
  {
    id: 'vantara-nocturne-v12',
    name: 'Nocturne V12',
    brand: 'Vantara',
    class: 'road',
    year: 2025,
    powerHp: 780,
    torqueNm: 720,
    massKg: 1525,
    drivetrain: 'RWD',
    gears: [3.65, 2.45, 1.85, 1.45, 1.18, 1.00, 0.90],
    finalDrive: 3.74,
    redlineRpm: 8800,
    idleRpm: 1000,
    topSpeedKmh: 345,
    accel0_100: 2.9,
    tyreGrip: 1.15,
    downforce: 0.30,
    brakePower: 1.25,
    colors: ['#15161c', '#5e1224', '#c0c4cc', '#173f35', '#d97706'],
    desc: 'A front-engined V12 grand tourer with supercar pace and a soundtrack like tearing silk. The long bonnet hides ' +
      '780 horsepower delivered through the rear wheels only, so respect the throttle in the first three gears. ' +
      'Once it hooks up it simply keeps pulling — 345 km/h is genuinely on the table on a long enough straight.',
    lengthM: 4.85,
    widthM: 1.98,
    wheelbaseM: 2.85,
    wheelRadius: 0.35,
    engine: 'v12',
    steerLockDeg: 28,
  },
  {
    id: 'corvath-manticore-gt3',
    name: 'Manticore GT3',
    brand: 'Corvath',
    class: 'gt3',
    year: 2024,
    powerHp: 550,
    torqueNm: 640,
    massKg: 1245,
    drivetrain: 'RWD',
    gears: [3.10, 2.20, 1.72, 1.38, 1.12, 0.90],
    finalDrive: 4.22,
    redlineRpm: 8500,
    idleRpm: 1200,
    topSpeedKmh: 295,
    accel0_100: 3.2,
    tyreGrip: 1.28,
    downforce: 0.55,
    brakePower: 1.35,
    colors: ['#e10600', '#111111', '#f7f7f7', '#0033a0', '#ffb700'],
    desc: 'A front-engined V8 GT3 racer: all torque, all theatre. The big rear wing and flat floor glue it to fast ' +
      'corners, the sequential gearbox cracks through shifts, and the brakes will happily rearrange your internal ' +
      'organs. Slightly nose-heavy on turn-in, devastatingly stable on the way out — a favourite for endurance stints.',
    lengthM: 4.95,
    widthM: 2.05,
    wheelbaseM: 2.75,
    wheelRadius: 0.35,
    engine: 'v8',
    steerLockDeg: 24,
  },
  {
    id: 'sable-talon-gt3',
    name: 'Talon GT3',
    brand: 'Sable',
    class: 'gt3',
    year: 2023,
    powerHp: 530,
    torqueNm: 600,
    massKg: 1220,
    drivetrain: 'RWD',
    gears: [2.95, 2.12, 1.66, 1.34, 1.10, 0.90],
    finalDrive: 4.52,
    redlineRpm: 9000,
    idleRpm: 1300,
    topSpeedKmh: 292,
    accel0_100: 3.3,
    tyreGrip: 1.26,
    downforce: 0.50,
    brakePower: 1.32,
    colors: ['#0f5132', '#e9ecef', '#212529', '#6f42c1', '#fd7e14'],
    desc: 'Sable\'s rear-engined GT3 challenger trades a little outright power for traction and agility. With the ' +
      'flat-six slung behind the rear axle it squats and fires out of slow corners like nothing else in class, ' +
      'but lift off mid-corner and the pendulum reminds you who is boss. Smooth hands are rewarded with serious pace.',
    lengthM: 4.72,
    widthM: 2.02,
    wheelbaseM: 2.61,
    wheelRadius: 0.35,
    engine: 'flat6',
    steerLockDeg: 24,
  },
  {
    id: 'lumen-af26',
    name: 'AF26',
    brand: 'Lumen Dynamics',
    class: 'formula',
    year: 2026,
    powerHp: 1020,
    torqueNm: 850,
    massKg: 798,
    drivetrain: 'RWD',
    gears: [3.00, 2.45, 2.08, 1.80, 1.58, 1.42, 1.30, 1.20],
    finalDrive: 4.99,
    redlineRpm: 15000,
    idleRpm: 4000,
    topSpeedKmh: 340,
    accel0_100: 2.4,
    tyreGrip: 1.45,
    downforce: 1.00,
    brakePower: 1.55,
    colors: ['#00b4d8', '#ef233c', '#ffd60a', '#212529', '#7209b7'],
    desc: 'The pinnacle: a hybrid V6 single-seater with over a thousand horsepower, 798 kilograms and enough downforce ' +
      'to corner at speeds that feel physically rude. Grip builds with velocity, so commitment is everything — brake ' +
      'later than you think, turn harder than you dare. At low speed it is twitchy and traction-limited; flat out, ' +
      'nothing else in the garage exists in the same universe.',
    lengthM: 5.63,
    widthM: 2.00,
    wheelbaseM: 3.60,
    wheelRadius: 0.36,
    engine: 'v6hybrid',
    steerLockDeg: 18,
  },
  {
    id: 'halcyon-serenata-275',
    name: 'Serenata 275',
    brand: 'Halcyon',
    class: 'classic',
    year: 1967,
    powerHp: 300,
    torqueNm: 380,
    massKg: 1080,
    drivetrain: 'RWD',
    gears: [3.05, 2.05, 1.50, 1.16, 0.92],
    finalDrive: 3.86,
    redlineRpm: 7000,
    idleRpm: 800,
    topSpeedKmh: 245,
    accel0_100: 5.9,
    tyreGrip: 0.82,
    downforce: 0.02,
    brakePower: 0.62,
    colors: ['#7f1d1d', '#1e3a5f', '#e5e0d0', '#355e3b', '#c9a227'],
    desc: 'A hand-built 1967 V12 sports-racer: wire wheels, skinny cross-ply tyres and not a gram of downforce. ' +
      'Everything happens in slow motion and four-wheel drifts — brake early (the period brakes insist), turn in ' +
      'gently, and balance the car on the throttle all the way through. Slow by modern standards, and utterly ' +
      'magnificent. The five-speed manual rewards heel-and-toe downshifts.',
    lengthM: 4.55,
    widthM: 1.72,
    wheelbaseM: 2.50,
    wheelRadius: 0.33,
    engine: 'v12',
    steerLockDeg: 28,
  },
  {
    id: 'rook-ronin-dspec',
    name: 'Ronin D-Spec',
    brand: 'Rook Performance',
    class: 'drift',
    year: 2022,
    powerHp: 780,
    torqueNm: 920,
    massKg: 1280,
    drivetrain: 'RWD',
    gears: [3.20, 2.25, 1.70, 1.30, 1.05, 0.88],
    finalDrive: 4.10,
    redlineRpm: 7800,
    idleRpm: 1100,
    topSpeedKmh: 277,
    accel0_100: 3.6,
    tyreGrip: 0.92,
    downforce: 0.10,
    brakePower: 1.05,
    colors: ['#ff2e88', '#0d0d0f', '#00f5d4', '#fee440', '#9b5de5'],
    desc: 'A competition drift car built around a supercharged V8 and a simple philosophy: the rear tyres are a ' +
      'consumable. Overall grip is deliberately modest and heavily rear-biased toward sliding — the back end breaks ' +
      'away early and stays out with throttle alone, while 48 degrees of steering lock lets you catch angles that ' +
      'would end the run in anything else. Handbrake entries, clutch kicks and big smoke are all on the menu.',
    lengthM: 4.60,
    widthM: 1.92,
    wheelbaseM: 2.66,
    wheelRadius: 0.34,
    engine: 'v8',
    steerLockDeg: 48,
  },
];

// Look up a car by id; falls back to the first car for unknown/missing ids
// so UI and race setup never have to null-check the result.
export function carById(id) {
  return CARS.find((car) => car.id === id) || CARS[0];
}
