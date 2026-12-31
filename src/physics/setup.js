// setup.js — car setup schema + physics mapping (pure JS, no three.js,
// node-testable). Round2 T6-A1.
//
// Sources: recon/physics/setup-screens-deep.md (ACC 6 tabs, AC1 12 tabs,
// per-class defaults §5), setup-tuning.md §2/§4 (ranges + physics hooks),
// numbers-assists-setup.md §2 (JS-ready ranges), NUMBERS.md §8.
// Flag discipline from recon: ranges are TYPICAL per-class spans [EST]
// unless noted V (ACC cold pressure 20.3-35.0 psi, ARB GT3 0-6 clicks).
// Neither AC1 nor ACC has one universal range — real ranges live per car —
// so every range here is resolved per class via getSetupSchema(cls).
//
// Shape of a setup: a flat plain object { class, preset, compound,
// pressureFL, ..., finalDrive } so a UI can bind rows 1:1 to schema fields
// and JSON save/load is trivial (ACC .json / AC1 .ini sections map onto the
// `tab` / `group` of each field).
//
// Tabs follow ACC (TYRES · ELECTRONICS · FUEL & STRATEGY · MECHANICAL GRIP
// · DAMPERS · AERO) plus GEARS (AC1 tab; ACC homologates gearing away).
// Alignment lives inside TYRES as in ACC, tagged group:'alignment' so an
// AC1-style ALIGNMENT tab can be generated from the same schema. Brake
// bias/power/pads are MECHANICAL GRIP rows tagged group:'brakes'.
//
// applyToVehicle(setup, carDef) is a PURE function: it never mutates the
// setup, the carDef, or any Vehicle. It returns a params object.
// applySetupToCarDef(setup, carDef) returns a NEW carDef carrying the
// fields vehicle.js already reads (tyreGrip, downforce, brakePower,
// massKg, finalDrive, topSpeedKmh) plus `setupParams` for the hooks
// vehicle.js does not read yet (brakeBiasF is currently geo-only there,
// aeroFrontFrac / latStiffF/R / cgHeight likewise — see REPORT-model.md).
// assistsFromSetup(setup) bridges TC/ABS levels to the boolean assists
// shape vehicle.js normaliseAssists() accepts today.
//
// Direction conventions (ACC): TC/ABS higher level = STRONGER/earlier
// intervention, 0 = off. (AC1 raw TC clicks run the other way; never mix.)
// Toe: front negative = toe-out, rear positive = toe-in, degrees/wheel.
// Camber negative = top of tyre leaning in. Brake bias = % front.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const fin = (v, fallback) => (Number.isFinite(v) ? v : fallback);
// Round to `step` and kill binary float dust (24.600000000000001 -> 24.6).
const snap = (v, step) => {
  if (!(step > 0)) return v;
  const decimals = Math.min(6, Math.max(0, -Math.floor(Math.log10(step))));
  return Number((Math.round(v / step) * step).toFixed(decimals));
};

export const SETUP_CLASSES = Object.freeze(['road', 'gt4', 'gt3', 'formula', 'classic', 'drift']);
const LEGACY_PRESET_IDS = Object.freeze(['safe', 'aggressive', 'wet']);
const PRESET_IDS = Object.freeze(['default', 'lowDrag', 'highDownforce', 'qualifying', 'drift']);
const ALL_PRESET_IDS = Object.freeze([...PRESET_IDS, ...LEGACY_PRESET_IDS]);
const DEFAULT_FUEL_PER_LAP = Object.freeze({
  road: 1.6, gt4: 2.6, gt3: 2.9, formula: 2.4, classic: 2.5, drift: 2.2,
});
const DEFAULT_TOP_SPEED_KMH = Object.freeze({
  road: 240, gt4: 265, gt3: 275, formula: 330, classic: 295, drift: 245,
});

function softestDryCompound(cls) {
  const spec = CLASS_SPECS[cls];
  let best = spec.defaults.compound;
  let bestMu = -Infinity;
  for (const id of spec.compounds) {
    if (id === 'wet') continue;
    const mu = COMPOUNDS[id]?.mu ?? 0;
    if (mu > bestMu) { bestMu = mu; best = id; }
  }
  return best;
}

function fuelPerLapFor(cls, carDef = null) {
  const custom = fin(carDef?.fuelPerLap, 0);
  if (custom > 0) return custom;
  return DEFAULT_FUEL_PER_LAP[cls] ?? 2.5;
}

function schemaMapFor(cls) {
  return Object.fromEntries(schemaFor(cls).map((f) => [f.key, f]));
}

function makePresetBase(carDef = null, baseSetup = null) {
  const cls = normaliseClass(carDef?.class ?? baseSetup?.class);
  const base = defaultSetup(cls, 'default', carDef);
  if (!Number.isFinite(carDef?.finalDrive) && Number.isFinite(baseSetup?.finalDrive)) {
    base.finalDrive = baseSetup.finalDrive;
  }
  return { cls, spec: CLASS_SPECS[cls], schema: schemaMapFor(cls), base: clampSetup(base, cls) };
}

const lerpVal = (a, b, t) => a + (b - a) * t;

export const SETUP_PRESETS = Object.freeze([
  Object.freeze({
    id: 'default',
    label: 'Baseline',
    desc: 'Balanced class baseline tuned for predictable pace across most circuits.',
    apply(carDef = null, baseSetup = null) {
      const { cls, base } = makePresetBase(carDef, baseSetup);
      return clampSetup({ ...base, preset: 'default' }, cls);
    },
  }),
  Object.freeze({
    id: 'lowDrag',
    label: 'Low Drag',
    desc: 'Monza / Fuji spec: lower rear wing, taller top gearing, softer rake and trimmed drag.',
    apply(carDef = null, baseSetup = null) {
      const { cls, schema, base } = makePresetBase(carDef, baseSetup);
      const out = { ...base, preset: 'lowDrag' };
      out.frontWing = Math.round(lerpVal(schema.frontWing.min, base.frontWing, 0.35));
      out.rearWing = Math.round(lerpVal(schema.rearWing.min, base.rearWing, 0.25));
      out.finalDrive = base.finalDrive * 0.92;
      out.brakeDuctF = Math.max(schema.brakeDuctF.min, base.brakeDuctF - 1);
      out.brakeDuctR = Math.max(schema.brakeDuctR.min, base.brakeDuctR - 1);
      // Softer rake without dipping negative (front stays neutral/slightly up, rear drops).
      const frontTarget = clamp(base.rideHeightF + 2, schema.rideHeightF.min, schema.rideHeightF.max);
      const rearMinPositive = Math.min(schema.rideHeightR.max, frontTarget + 2);
      const softRakeMm = Math.min(4, Math.max(2, (base.rideHeightR - base.rideHeightF) * 0.3));
      out.rideHeightF = frontTarget;
      out.rideHeightR = Math.max(rearMinPositive, frontTarget + softRakeMm);
      out.springF = base.springF * 0.95;
      out.springR = base.springR * 0.95;
      out.toeF = base.toeF * 0.5;
      out.toeR = base.toeR * 0.7;
      return clampSetup(out, cls);
    },
  }),
  Object.freeze({
    id: 'highDownforce',
    label: 'High Downforce',
    desc: 'Spa / Bathurst / Tsukuba spec: higher wings, tighter gearing, stiffer ARBs and firmer platform.',
    apply(carDef = null, baseSetup = null) {
      const { cls, schema, base } = makePresetBase(carDef, baseSetup);
      const out = { ...base, preset: 'highDownforce' };
      out.frontWing = Math.round(lerpVal(base.frontWing, schema.frontWing.max, 0.25));
      out.rearWing = Math.round(lerpVal(base.rearWing, schema.rearWing.max, 0.9));
      out.finalDrive = base.finalDrive * 1.08;
      out.arbF = Math.max(base.arbF + 1, Math.round(schema.arbF.max * 0.75));
      out.arbR = Math.max(base.arbR + 2, Math.round(schema.arbR.max * 0.7));
      out.springF = base.springF * 1.12;
      out.springR = base.springR * 1.12;
      out.rideHeightF = base.rideHeightF - 4;
      out.rideHeightR = Math.max(base.rideHeightR + 2, base.rideHeightF + 6);
      out.brakeDuctF = base.brakeDuctF + 1;
      out.brakeDuctR = base.brakeDuctR + 1;
      out.bumpF = base.bumpF + 1;
      out.bumpR = base.bumpR + 1;
      out.reboundF = base.reboundF + 1;
      out.reboundR = base.reboundR + 1;
      return clampSetup(out, cls);
    },
  }),
  Object.freeze({
    id: 'qualifying',
    label: 'Qualifying',
    desc: 'One-lap attack: softest compound, low fuel load, crisp camber and sharper front bite.',
    apply(carDef = null, baseSetup = null) {
      const { cls, spec, base } = makePresetBase(carDef, baseSetup);
      const out = { ...base, preset: 'qualifying' };
      const softId = softestDryCompound(cls);
      const comp = COMPOUNDS[softId];
      const idealCold = comp ? snap(comp.pIdealHot - comp.hotRisePsi, 0.1) : base.pressureFL;
      out.compound = softId;
      out.pressureFL = idealCold;
      out.pressureFR = idealCold;
      out.pressureRL = idealCold;
      out.pressureRR = idealCold;
      out.fuelL = clamp(Math.round(fuelPerLapFor(cls, carDef) * 3.5), 4, spec.tankL);
      out.camberF = base.camberF - 0.5;
      out.camberR = base.camberR - 0.3;
      out.toeF = base.toeF - 0.04;
      out.toeR = base.toeR - 0.02;
      out.caster = base.caster + 1.0;
      out.arbR = base.arbR + 1;
      out.rideHeightF = base.rideHeightF - 4;
      out.rideHeightR = base.rideHeightR - 5;
      out.brakeBias = base.brakeBias - 1.0;
      out.brakePads = 1;
      out.brakeDuctF = base.brakeDuctF - 1;
      out.brakeDuctR = base.brakeDuctR - 1;
      out.ecuMap = 1;
      out.tc = Math.max(0, base.tc - 2);
      out.tc2 = Math.max(0, base.tc2 - 1);
      out.abs = Math.max(0, base.abs - 1);
      out.bumpF = base.bumpF + 1;
      out.bumpR = base.bumpR + 1;
      out.reboundF = base.reboundF + 1;
      out.reboundR = base.reboundR + 1;
      return clampSetup(out, cls);
    },
  }),
  Object.freeze({
    id: 'drift',
    label: 'Drift',
    desc: 'Sideways balance: stiffer rear ARB/springs, higher rear pressure, locked diff and quicker front lock feel.',
    apply(carDef = null, baseSetup = null) {
      const { cls, schema, base } = makePresetBase(carDef, baseSetup);
      const out = { ...base, preset: 'drift' };
      out.pressureRL = Math.min(schema.pressureRL.max, base.pressureRL + 7);
      out.pressureRR = Math.min(schema.pressureRR.max, base.pressureRR + 7);
      out.springF = base.springF * 0.92;
      out.springR = Math.max(base.springR * 1.35, out.springF * 1.2);
      out.arbF = Math.max(schema.arbF.min, base.arbF - 2);
      out.arbR = Math.max(base.arbR + 3, Math.round(schema.arbR.max * 0.85));
      out.diffPower = cls === 'drift' ? 100 : 95;
      out.diffCoast = Math.max(base.diffCoast, 80);
      out.diffPreload = Math.max(base.diffPreload, 200);
      out.steerRatio = base.steerRatio - 2;
      out.camberF = base.camberF - 0.7;
      out.camberR = base.camberR + 0.6;
      out.toeF = base.toeF - 0.1;
      out.toeR = Math.min(base.toeR, -0.04);
      out.caster = base.caster + 2.5;
      out.rearWing = Math.round(lerpVal(schema.rearWing.min, base.rearWing, 0.25));
      out.brakeBias = base.brakeBias - 2;
      out.tc = 0;
      out.tc2 = 0;
      return clampSetup(out, cls);
    },
  }),
]);

// ACC tab order + GEARS (AC1). `id` is the field.tab value.
export const SETUP_TABS = Object.freeze([
  { id: 'tyres', label: 'TYRES' },
  { id: 'electronics', label: 'ELECTRONICS' },
  { id: 'fuel', label: 'FUEL & STRATEGY' },
  { id: 'mechanical', label: 'MECHANICAL GRIP' },
  { id: 'dampers', label: 'DAMPERS' },
  { id: 'aero', label: 'AERO' },
  { id: 'gears', label: 'GEARS' },
]);

// Compounds. mu / pIdealHot / wear mirror src/physics/tyres.js
// TYRE_COMPOUNDS (muY, pIdeal, wear) so the two modules agree; hotRisePsi
// is the cold->hot pressure rise [EST] (setup-tuning.md: GT +3..5 AC1,
// ACC dry cold 25.0 -> hot 26.5; street +2..3; wet set higher cold).
// gripRel is mu relative to slickM, used only for direction-sized deltas.
export const COMPOUNDS = Object.freeze({
  street:  { label: 'Street (ST)',       mu: 1.00, pIdealHot: 31.5, hotRisePsi: 2.0, wear: 0.6, optTempC: [75, 85] },
  semi:    { label: 'Semislick (SM)',    mu: 1.20, pIdealHot: 29.0, hotRisePsi: 3.0, wear: 1.0, optTempC: [75, 100] },
  slickS:  { label: 'Slick Soft (S)',    mu: 1.52, pIdealHot: 27.0, hotRisePsi: 2.0, wear: 2.2, optTempC: [90, 105] },
  slickM:  { label: 'Slick Medium (M)',  mu: 1.45, pIdealHot: 27.0, hotRisePsi: 2.0, wear: 1.0, optTempC: [75, 105] },
  slickH:  { label: 'Slick Hard (H)',    mu: 1.40, pIdealHot: 27.0, hotRisePsi: 2.0, wear: 0.45, optTempC: [70, 100] },
  formula: { label: 'Formula Slick',     mu: 1.70, pIdealHot: 22.5, hotRisePsi: 1.5, wear: 1.4, optTempC: [90, 115] },
  wet:     { label: 'Wet',               mu: 0.80, pIdealHot: 30.0, hotRisePsi: 3.5, wear: 1.2, optTempC: [40, 70] },
});

export const FUEL_KG_PER_L = 0.74; // NUMBERS.md §10

// ---------------------------------------------------------------------------
// Field definitions. Base range = widest typical span; CLASS_SPECS narrows
// per class. A field whose class max == min is "not fitted" on that class:
// UIs should hide the row (AC1/ACC behaviour), clampSetup pins the value.
// ---------------------------------------------------------------------------
// [key, tab, group, label, unit, min, max, step]
const FIELD_ROWS = [
  ['compound', 'tyres', 'tyres', 'Compound', '', null, null, null],
  ['pressureFL', 'tyres', 'tyres', 'Pressure FL (cold)', 'psi', 15, 45, 0.1],
  ['pressureFR', 'tyres', 'tyres', 'Pressure FR (cold)', 'psi', 15, 45, 0.1],
  ['pressureRL', 'tyres', 'tyres', 'Pressure RL (cold)', 'psi', 15, 45, 0.1],
  ['pressureRR', 'tyres', 'tyres', 'Pressure RR (cold)', 'psi', 15, 45, 0.1],
  ['camberF', 'tyres', 'alignment', 'Camber Front', '°', -7, 0, 0.1],
  ['camberR', 'tyres', 'alignment', 'Camber Rear', '°', -4.5, 0, 0.1],
  ['toeF', 'tyres', 'alignment', 'Toe Front', '°', -0.3, 0.2, 0.01],
  ['toeR', 'tyres', 'alignment', 'Toe Rear', '°', -0.1, 0.4, 0.01],
  ['caster', 'tyres', 'alignment', 'Caster', '°', 5, 16, 0.1],
  ['tc', 'electronics', 'electronics', 'Traction Control (TC1)', 'level', 0, 12, 1],
  ['tc2', 'electronics', 'electronics', 'TC2 (cut)', 'level', 0, 8, 1],
  ['abs', 'electronics', 'electronics', 'ABS', 'level', 0, 12, 1],
  ['ecuMap', 'electronics', 'electronics', 'ECU Map', 'map', 1, 8, 1],
  ['engineBrake', 'electronics', 'electronics', 'Engine Braking', 'level', 0, 10, 1],
  ['fuelL', 'fuel', 'fuel', 'Fuel', 'L', 1, 132, 1],
  ['springF', 'mechanical', 'suspension', 'Wheel Rate Front', 'N/m', 15000, 280000, 1000],
  ['springR', 'mechanical', 'suspension', 'Wheel Rate Rear', 'N/m', 15000, 280000, 1000],
  ['arbF', 'mechanical', 'suspension', 'Anti-Roll Bar Front', 'clicks', 0, 10, 1],
  ['arbR', 'mechanical', 'suspension', 'Anti-Roll Bar Rear', 'clicks', 0, 10, 1],
  ['bumpstopRateF', 'mechanical', 'suspension', 'Bumpstop Rate Front', 'N', 250, 2500, 50],
  ['bumpstopRateR', 'mechanical', 'suspension', 'Bumpstop Rate Rear', 'N', 250, 2500, 50],
  ['bumpstopRangeF', 'mechanical', 'suspension', 'Bumpstop Range Front', 'mm', 0, 40, 1],
  ['bumpstopRangeR', 'mechanical', 'suspension', 'Bumpstop Range Rear', 'mm', 0, 40, 1],
  ['diffPower', 'mechanical', 'drivetrain', 'Diff Power Lock', '%', 0, 100, 5],
  ['diffCoast', 'mechanical', 'drivetrain', 'Diff Coast Lock', '%', 0, 100, 5],
  ['diffPreload', 'mechanical', 'drivetrain', 'Diff Preload', 'Nm', 0, 300, 10],
  ['steerRatio', 'mechanical', 'steering', 'Steer Ratio', ':1', 9, 18, 0.5],
  ['brakeBias', 'mechanical', 'brakes', 'Brake Bias (front)', '%', 47, 70, 0.1], // ACC steps 0.2; 0.1 grid keeps 56.5 preset exact
  ['brakePower', 'mechanical', 'brakes', 'Brake Power', '%', 80, 100, 1],
  ['brakePads', 'mechanical', 'brakes', 'Brake Pads', 'pad', 1, 4, 1],
  ['bumpF', 'dampers', 'dampers', 'Bump Front', 'clicks', 0, 20, 1],
  ['bumpR', 'dampers', 'dampers', 'Bump Rear', 'clicks', 0, 20, 1],
  ['fastBumpF', 'dampers', 'dampers', 'Fast Bump Front', 'clicks', 0, 20, 1],
  ['fastBumpR', 'dampers', 'dampers', 'Fast Bump Rear', 'clicks', 0, 20, 1],
  ['reboundF', 'dampers', 'dampers', 'Rebound Front', 'clicks', 0, 20, 1],
  ['reboundR', 'dampers', 'dampers', 'Rebound Rear', 'clicks', 0, 20, 1],
  ['fastReboundF', 'dampers', 'dampers', 'Fast Rebound Front', 'clicks', 0, 20, 1],
  ['fastReboundR', 'dampers', 'dampers', 'Fast Rebound Rear', 'clicks', 0, 20, 1],
  ['rideHeightF', 'aero', 'suspension', 'Ride Height Front', 'mm', 25, 170, 1],
  ['rideHeightR', 'aero', 'suspension', 'Ride Height Rear', 'mm', 35, 180, 1],
  ['frontWing', 'aero', 'aero', 'Front Wing / Splitter', 'clicks', 0, 30, 1],
  ['rearWing', 'aero', 'aero', 'Rear Wing', 'clicks', 0, 30, 1],
  ['brakeDuctF', 'aero', 'brakes', 'Brake Ducts Front', 'clicks', 0, 6, 1],
  ['brakeDuctR', 'aero', 'brakes', 'Brake Ducts Rear', 'clicks', 0, 6, 1],
  ['finalDrive', 'gears', 'gearing', 'Final Drive', ':1', 3.0, 5.5, 0.01], // UI steps 0.05; 0.01 grid keeps per-car ratios (4.44) exact
];

const BASE_FIELDS = FIELD_ROWS.map(([key, tab, group, label, unit, min, max, step]) => ({
  key, tab, group, label, unit,
  type: key === 'compound' ? 'enum' : 'number',
  min, max, step,
}));

// ---------------------------------------------------------------------------
// Per-class specs. defaults = recon §5 quick defaults expanded to every
// field; ranges override [min, max] (step optionally third element);
// base = the class anchors applyToVehicle measures deltas against
// (vehicle.js CLASS_GEO tyreGrip/downforce/brakeBias where they exist).
// ---------------------------------------------------------------------------
const GT_DAMPERS = { bumpF: 7, bumpR: 8, fastBumpF: 5, fastBumpR: 6, reboundF: 10, reboundR: 11, fastReboundF: 8, fastReboundR: 9 };

const CLASS_SPECS = {
  road: {
    tankL: 60,
    compounds: ['street', 'semi', 'wet'],
    base: { tyreGrip: 1.02, downforce: 0.08, brakeBias: 0.63, aeroFrontFrac: 0.50, finalDrive: 3.8 },
    ranges: {
      pressureFL: [22, 40], pressureFR: [22, 40], pressureRL: [22, 40], pressureRR: [22, 40],
      camberF: [-3, -0.3], camberR: [-2.5, -0.2], caster: [5, 12],
      tc: [0, 8], tc2: [0, 0], abs: [0, 8], ecuMap: [1, 4], engineBrake: [0, 0],
      springF: [20000, 80000], springR: [20000, 80000], arbF: [0, 6], arbR: [0, 6],
      rideHeightF: [90, 160], rideHeightR: [95, 170],
      frontWing: [0, 3], rearWing: [0, 3], brakeDuctF: [0, 0], brakeDuctR: [0, 0],
      brakeBias: [55, 70],
    },
    defaults: {
      compound: 'street', pressureFL: 30, pressureFR: 30, pressureRL: 30, pressureRR: 30,
      camberF: -1.5, camberR: -1.3, toeF: -0.02, toeR: 0.10, caster: 7,
      tc: 4, tc2: 0, abs: 4, ecuMap: 1, engineBrake: 0, fuelL: 20,
      springF: 35000, springR: 40000, arbF: 3, arbR: 2,
      bumpstopRateF: 400, bumpstopRateR: 400, bumpstopRangeF: 25, bumpstopRangeR: 25,
      diffPower: 30, diffCoast: 30, diffPreload: 40, steerRatio: 14,
      brakeBias: 62, brakePower: 100, brakePads: 2,
      bumpF: 6, bumpR: 6, fastBumpF: 5, fastBumpR: 5, reboundF: 8, reboundR: 8, fastReboundF: 7, fastReboundR: 7,
      rideHeightF: 110, rideHeightR: 120, frontWing: 0, rearWing: 0, brakeDuctF: 0, brakeDuctR: 0,
      finalDrive: 3.8,
    },
  },
  gt4: {
    tankL: 110,
    compounds: ['slickS', 'slickM', 'slickH', 'wet'],
    base: { tyreGrip: 1.28, downforce: 0.70, brakeBias: 0.58, aeroFrontFrac: 0.45, finalDrive: 4.1 },
    ranges: {
      pressureFL: [20.3, 35], pressureFR: [20.3, 35], pressureRL: [20.3, 35], pressureRR: [20.3, 35],
      camberF: [-4, -2.5], camberR: [-3.2, -1.8], caster: [5, 16],
      tc: [0, 8], tc2: [0, 8], abs: [0, 12], ecuMap: [1, 8], engineBrake: [0, 0],
      springF: [90000, 200000], springR: [90000, 220000], arbF: [0, 3], arbR: [0, 3],
      rideHeightF: [50, 75], rideHeightR: [55, 95], frontWing: [0, 5], rearWing: [0, 10],
    },
    defaults: {
      compound: 'slickM', pressureFL: 24.8, pressureFR: 24.8, pressureRL: 24.8, pressureRR: 24.8,
      camberF: -3.2, camberR: -2.4, toeF: -0.06, toeR: 0.15, caster: 10.5,
      tc: 4, tc2: 3, abs: 4, ecuMap: 1, engineBrake: 0, fuelL: 30,
      springF: 130000, springR: 140000, arbF: 2, arbR: 1,
      bumpstopRateF: 600, bumpstopRateR: 700, bumpstopRangeF: 20, bumpstopRangeR: 25,
      diffPower: 40, diffCoast: 40, diffPreload: 90, steerRatio: 13,
      brakeBias: 58, brakePower: 100, brakePads: 2,
      ...GT_DAMPERS,
      rideHeightF: 60, rideHeightR: 72, frontWing: 0, rearWing: 4, brakeDuctF: 3, brakeDuctR: 2,
      finalDrive: 4.1,
    },
  },
  gt3: {
    tankL: 120,
    compounds: ['slickS', 'slickM', 'slickH', 'wet'],
    base: { tyreGrip: 1.35, downforce: 1.15, brakeBias: 0.60, aeroFrontFrac: 0.45, finalDrive: 4.3 },
    ranges: {
      pressureFL: [20.3, 35], pressureFR: [20.3, 35], pressureRL: [20.3, 35], pressureRR: [20.3, 35],
      camberF: [-4, -2.5], camberR: [-3.2, -1.8], caster: [5, 16],
      tc: [0, 8], tc2: [0, 8], abs: [0, 12], ecuMap: [1, 8], engineBrake: [0, 0],
      springF: [110000, 195000], springR: [120000, 265000], arbF: [0, 6], arbR: [0, 6],
      rideHeightF: [50, 70], rideHeightR: [55, 90], frontWing: [0, 5], rearWing: [0, 12],
    },
    // Default = ACC Safe preset (recon §4/§5).
    defaults: {
      compound: 'slickM', pressureFL: 25, pressureFR: 25, pressureRL: 25, pressureRR: 25,
      camberF: -3.3, camberR: -2.4, toeF: -0.04, toeR: 0.15, caster: 10.5,
      tc: 5, tc2: 4, abs: 5, ecuMap: 1, engineBrake: 0, fuelL: 60,
      springF: 150000, springR: 160000, arbF: 4, arbR: 2,
      bumpstopRateF: 600, bumpstopRateR: 700, bumpstopRangeF: 20, bumpstopRangeR: 25,
      diffPower: 40, diffCoast: 40, diffPreload: 100, steerRatio: 13,
      brakeBias: 58, brakePower: 100, brakePads: 2,
      ...GT_DAMPERS,
      rideHeightF: 62, rideHeightR: 80, frontWing: 0, rearWing: 8, brakeDuctF: 4, brakeDuctR: 3,
      finalDrive: 4.3,
    },
  },
  formula: {
    tankL: 110,
    compounds: ['formula', 'slickS', 'slickM', 'wet'],
    base: { tyreGrip: 1.55, downforce: 2.4, brakeBias: 0.57, aeroFrontFrac: 0.45, finalDrive: 4.85 },
    ranges: {
      pressureFL: [16, 30], pressureFR: [16, 30], pressureRL: [16, 30], pressureRR: [16, 30],
      camberF: [-4.5, -2], camberR: [-3, -0.8], caster: [5, 12],
      tc: [0, 0], tc2: [0, 0], abs: [0, 0], ecuMap: [1, 4], engineBrake: [0, 10],
      springF: [60000, 200000], springR: [60000, 200000], arbF: [0, 10], arbR: [0, 10],
      rideHeightF: [25, 45], rideHeightR: [40, 70],
      frontWing: [0, 30], rearWing: [0, 30], brakeBias: [50, 65],
    },
    defaults: {
      compound: 'formula', pressureFL: 21, pressureFR: 21, pressureRL: 21, pressureRR: 21,
      camberF: -3.8, camberR: -1.8, toeF: -0.05, toeR: 0.15, caster: 7,
      tc: 0, tc2: 0, abs: 0, ecuMap: 1, engineBrake: 5, fuelL: 30,
      springF: 120000, springR: 95000, arbF: 5, arbR: 3,
      bumpstopRateF: 800, bumpstopRateR: 800, bumpstopRangeF: 15, bumpstopRangeR: 15,
      diffPower: 40, diffCoast: 40, diffPreload: 80, steerRatio: 11,
      brakeBias: 56, brakePower: 100, brakePads: 1,
      bumpF: 8, bumpR: 8, fastBumpF: 6, fastBumpR: 6, reboundF: 11, reboundR: 11, fastReboundF: 9, fastReboundR: 9,
      rideHeightF: 32, rideHeightR: 50, frontWing: 15, rearWing: 15, brakeDuctF: 3, brakeDuctR: 2,
      finalDrive: 4.85,
    },
  },
  classic: {
    tankL: 90,
    compounds: ['slickH', 'slickM', 'semi', 'wet'],
    base: { tyreGrip: 0.95, downforce: 0.02, brakeBias: 0.62, aeroFrontFrac: 0.48, finalDrive: 5.0 },
    ranges: {
      pressureFL: [18, 36], pressureFR: [18, 36], pressureRL: [18, 36], pressureRR: [18, 36],
      camberF: [-3.5, -0.3], camberR: [-3, -0.2], caster: [5, 12],
      tc: [0, 0], tc2: [0, 0], abs: [0, 0], ecuMap: [1, 1], engineBrake: [0, 0],
      springF: [30000, 120000], springR: [30000, 120000], arbF: [0, 6], arbR: [0, 6],
      rideHeightF: [50, 110], rideHeightR: [55, 120],
      frontWing: [0, 0], rearWing: [0, 12], brakeDuctF: [0, 3], brakeDuctR: [0, 3],
    },
    defaults: {
      compound: 'slickH', pressureFL: 24, pressureFR: 24, pressureRL: 24, pressureRR: 24,
      camberF: -2.0, camberR: -1.5, toeF: -0.02, toeR: 0.10, caster: 7,
      tc: 0, tc2: 0, abs: 0, ecuMap: 1, engineBrake: 0, fuelL: 30,
      springF: 60000, springR: 70000, arbF: 2, arbR: 1,
      bumpstopRateF: 400, bumpstopRateR: 400, bumpstopRangeF: 25, bumpstopRangeR: 25,
      diffPower: 45, diffCoast: 35, diffPreload: 60, steerRatio: 14,
      brakeBias: 62, brakePower: 100, brakePads: 2,
      bumpF: 6, bumpR: 6, fastBumpF: 5, fastBumpR: 5, reboundF: 8, reboundR: 8, fastReboundF: 7, fastReboundR: 7,
      rideHeightF: 70, rideHeightR: 80, frontWing: 0, rearWing: 6, brakeDuctF: 1, brakeDuctR: 1,
      finalDrive: 5.0,
    },
  },
  drift: {
    tankL: 60,
    compounds: ['semi', 'street', 'wet'],
    base: { tyreGrip: 1.12, downforce: 0.15, brakeBias: 0.60, aeroFrontFrac: 0.52, finalDrive: 3.86 },
    ranges: {
      pressureFL: [20, 42], pressureFR: [20, 42], pressureRL: [20, 45], pressureRR: [20, 45],
      camberF: [-7, -2], camberR: [-2.5, 0], caster: [5, 14],
      tc: [0, 5], tc2: [0, 0], abs: [0, 5], ecuMap: [1, 4], engineBrake: [0, 0],
      springF: [30000, 120000], springR: [30000, 120000], arbF: [0, 6], arbR: [0, 6],
      rideHeightF: [70, 140], rideHeightR: [75, 150],
      frontWing: [0, 3], rearWing: [0, 6], brakeDuctF: [0, 0], brakeDuctR: [0, 0],
    },
    defaults: {
      compound: 'semi', pressureFL: 27, pressureFR: 27, pressureRL: 28, pressureRR: 28,
      camberF: -5.5, camberR: -1.0, toeF: -0.15, toeR: -0.05, caster: 9,
      tc: 0, tc2: 0, abs: 2, ecuMap: 1, engineBrake: 0, fuelL: 20,
      springF: 70000, springR: 50000, arbF: 4, arbR: 1,
      bumpstopRateF: 500, bumpstopRateR: 400, bumpstopRangeF: 20, bumpstopRangeR: 25,
      diffPower: 90, diffCoast: 70, diffPreload: 150, steerRatio: 12,
      brakeBias: 60, brakePower: 100, brakePads: 2,
      bumpF: 8, bumpR: 6, fastBumpF: 6, fastBumpR: 5, reboundF: 10, reboundR: 8, fastReboundF: 8, fastReboundR: 7,
      rideHeightF: 95, rideHeightR: 105, frontWing: 0, rearWing: 2, brakeDuctF: 0, brakeDuctR: 0,
      finalDrive: 3.86,
    },
  },
};

// Preset deltas applied over class defaults, then clamped. GT3 aggressive /
// wet use the exact recon §5 values; other classes use generic deltas [EST]
// in the same direction (aggressive: more camber/toe-out, less wing/TC/ABS,
// bias rearward; wet: wet compound, higher cold pressure, more TC/ABS/wing).
const PRESET_DELTAS = {
  safe: {},
  aggressive: {
    pressureFL: -0.4, pressureFR: -0.4, pressureRL: -0.4, pressureRR: -0.4,
    camberF: -0.5, camberR: -0.5, toeF: -0.04, toeR: -0.05, caster: 1.5,
    tc: -2, tc2: -2, abs: -2, arbR: 1, diffPreload: 10,
    brakeBias: -1.5, brakePads: -1, rearWing: -3, brakeDuctF: -1, brakeDuctR: -1,
    rideHeightF: -6, rideHeightR: -10, bumpF: 1, bumpR: 1,
  },
  wet: {
    compound: 'wet',
    pressureFL: 2, pressureFR: 2, pressureRL: 2, pressureRR: 2,
    camberF: 0.3, camberR: 0.2, toeF: 0.02, toeR: 0.03,
    tc: 2, tc2: 1, abs: 2, ecuMap: 2, arbF: -1, arbR: -1,
    brakeBias: 0.5, brakePads: 1, rearWing: 2, brakeDuctF: -2, brakeDuctR: -2,
    rideHeightF: 4, rideHeightR: 4, springF: -10000, springR: -10000,
  },
};
// Absolute preset values that must land exactly (recon §5), per class.
const PRESET_OVERRIDES = {
  gt3: {
    aggressive: { pressureFL: 24.6, pressureFR: 24.6, pressureRL: 24.6, pressureRR: 24.6, camberF: -3.8, camberR: -2.9, toeF: -0.08, toeR: 0.10, tc: 3, tc2: 2, abs: 3, brakeBias: 56.5, rearWing: 5, rideHeightF: 53, rideHeightR: 62, brakeDuctF: 3, brakeDuctR: 2, diffPreload: 110, arbF: 4, arbR: 3, caster: 12 },
    wet: { pressureFL: 27, pressureFR: 27, pressureRL: 27, pressureRR: 27, camberF: -3.0, camberR: -2.2, toeF: -0.02, toeR: 0.15, tc: 6, abs: 6, brakeBias: 58, rearWing: 9 },
  },
};

export function normaliseClass(cls) {
  const c = String(cls || 'road').toLowerCase();
  return CLASS_SPECS[c] ? c : 'road';
}

function specFor(cls) { return CLASS_SPECS[normaliseClass(cls)]; }

/**
 * Resolved schema for one class: every field with class range/step/default.
 * `fitted:false` rows (min==max, e.g. TC on formula) should be hidden by UI.
 */
const SCHEMA_CACHE = {};
function schemaFor(carClass) {
  const cls = normaliseClass(carClass);
  if (SCHEMA_CACHE[cls]) return SCHEMA_CACHE[cls];
  const spec = CLASS_SPECS[cls];
  const schema = BASE_FIELDS.map((f) => {
    if (f.type === 'enum') {
      return { ...f, options: [...spec.compounds], default: spec.defaults.compound, fitted: spec.compounds.length > 1 };
    }
    const r = spec.ranges[f.key];
    const min = f.key === 'fuelL' ? 1 : (r ? r[0] : f.min);
    const max = f.key === 'fuelL' ? spec.tankL : (r ? r[1] : f.max);
    const step = r && r[2] !== undefined ? r[2] : f.step;
    // Formula wings are degrees in AC1, clicks elsewhere (setup-tuning §2).
    const unit = cls === 'formula' && (f.key === 'frontWing' || f.key === 'rearWing') ? '°' : f.unit;
    return { ...f, unit, min, max, step, default: spec.defaults[f.key], fitted: max > min };
  });
  SCHEMA_CACHE[cls] = schema;
  return schema;
}

export function getSetupSchema(carClass) {
  return schemaFor(carClass).map((f) => ({ ...f, ...(f.options ? { options: [...f.options] } : {}) }));
}

export function tankLitres(carClass) { return specFor(carClass).tankL; }

/**
 * Fresh default setup for a class + preset. Pass carDef to seed the two
 * car-specific values (finalDrive, and fuel capped at the car's tank if
 * carDef.tankL is present) so applying the untouched default is a no-op
 * for that car. Returns a new object every call; mutating it is safe.
 */
export function defaultSetup(carClass, preset = 'default', carDef = null) {
  const cls = normaliseClass(carClass ?? carDef?.class);
  const spec = CLASS_SPECS[cls];
  const presetObj = SETUP_PRESETS.find((item) => item.id === preset);
  if (presetObj && preset !== 'default') {
    return presetObj.apply(carDef || { class: cls }, { class: cls });
  }
  const p = ALL_PRESET_IDS.includes(preset) ? preset : 'default';
  const out = { class: cls, preset: p, ...spec.defaults };
  if (p !== 'default') {
    for (const [k, d] of Object.entries(PRESET_DELTAS[p] || {})) {
      out[k] = typeof d === 'string' ? d : out[k] + d;
    }
    Object.assign(out, PRESET_OVERRIDES[cls]?.[p] || {});
    if (p === 'wet' && !spec.compounds.includes('wet')) out.compound = spec.defaults.compound;
  }
  if (carDef && Number.isFinite(carDef.finalDrive)) out.finalDrive = carDef.finalDrive;
  return clampSetup(out, cls);
}

/**
 * Apply one of the motorsport presets (or a legacy preset id) and return a
 * fresh clamped setup object without mutating carDef or currentSetup.
 */
export function applySetupPreset(presetId, carDef = null, currentSetup = null) {
  const cls = normaliseClass(carDef?.class ?? currentSetup?.class);
  const id = String(presetId || 'default');
  const preset = SETUP_PRESETS.find((item) => item.id === id)
    || SETUP_PRESETS.find((item) => item.id.toLowerCase() === id.toLowerCase());
  if (preset) {
    return clampSetup(preset.apply(carDef, currentSetup), cls);
  }
  if (LEGACY_PRESET_IDS.includes(id.toLowerCase())) {
    return defaultSetup(cls, id.toLowerCase(), carDef);
  }
  return SETUP_PRESETS[0].apply(carDef, currentSetup);
}

function extractGearRatios(carDef = null, setup = null) {
  let raw = null;
  if (Array.isArray(setup?.gearRatios) && setup.gearRatios.length) {
    raw = setup.gearRatios;
  } else if (Array.isArray(setup?.gears) && setup.gears.length) {
    raw = setup.gears;
  } else if (setup?.gears && typeof setup.gears === 'object') {
    raw = Object.keys(setup.gears)
      .filter((k) => /^gear\d+$/.test(k))
      .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))
      .map((k) => setup.gears[k]);
  } else if (Array.isArray(carDef?.gears) && carDef.gears.length) {
    raw = carDef.gears;
  }
  const clean = (raw || [])
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v > 0)
    .map((v) => Number(clamp(v, 0.3, 6.0).toFixed(3)));
  return clean.length ? clean : [3.1, 2.2, 1.72, 1.38, 1.12, 0.92];
}

/**
 * Pure summary metrics for garage UI display. All returned numbers are finite
 * and safely clamped with zero NaN even when carDef or setup is partial/null.
 */
export function estimateSetupSummary(carDef = null, setup = null) {
  const safeCar = (carDef && typeof carDef === 'object') ? carDef : {};
  const cls = normaliseClass(setup?.class ?? safeCar.class);
  const s = clampSetup(setup, cls);
  const params = applyToVehicle(s, safeCar);
  const gearRatios = extractGearRatios(safeCar, setup);
  const topGear = gearRatios[gearRatios.length - 1];
  const wheelR = clamp(fin(safeCar.wheelRadiusM ?? safeCar.wheelRadius, 0.34), 0.2, 0.6);
  const gearedTop = fin(safeCar.redlineRpm, 0) > 0 && topGear > 0 && s.finalDrive > 0
    ? (safeCar.redlineRpm / 60) * 2 * Math.PI * wheelR / (topGear * s.finalDrive) * 3.6
    : NaN;
  const baseTop = fin(safeCar.topSpeedKmh, NaN) > 0
    ? safeCar.topSpeedKmh
    : (Number.isFinite(gearedTop) && gearedTop > 0 ? gearedTop : (DEFAULT_TOP_SPEED_KMH[cls] ?? 260));
  const scaledTop = fin(baseTop * fin(params.topSpeedMult, 1), DEFAULT_TOP_SPEED_KMH[cls] ?? 260);
  const estTopSpeedKmh = Math.round(clamp(scaledTop, 120, 380));
  const aeroBalancePct = Number(clamp(fin(params.aeroBalanceFront, 0.45) * 100, 15, 75).toFixed(1));
  const perLap = Math.max(0.2, fuelPerLapFor(cls, safeCar) * clamp(fin(params.fuelUseMult, 1), 0.5, 1.5));
  const fuelLaps = Number(clamp(fin(s.fuelL, 0) / perLap, 0, 200).toFixed(1));
  const compoundLabel = COMPOUNDS[s.compound]?.label || COMPOUNDS[CLASS_SPECS[cls].defaults.compound].label;
  return { estTopSpeedKmh, aeroBalancePct, fuelLaps, compoundLabel, gearRatios };
}

/**
 * Validate without modifying. ok=false only for structural problems
 * (unknown class/compound, non-finite, out of class range); warnings are
 * setup-quality notes a UI can surface (hot pressure window, rake, ...).
 */
export function validateSetup(setup, carClass) {
  const errors = [];
  const warnings = [];
  if (!setup || typeof setup !== 'object') {
    return { ok: false, errors: ['setup is not an object'], warnings };
  }
  const cls = normaliseClass(carClass ?? setup.class);
  if (setup.class !== undefined && !CLASS_SPECS[String(setup.class).toLowerCase()]) {
    errors.push(`unknown class "${setup.class}"`);
  }
  const spec = CLASS_SPECS[cls];
  if (setup.compound !== undefined && !COMPOUNDS[setup.compound]) {
    errors.push(`unknown compound "${setup.compound}"`);
  } else if (setup.compound !== undefined && !spec.compounds.includes(setup.compound)) {
    errors.push(`compound "${setup.compound}" not available for ${cls}`);
  }
  for (const f of schemaFor(cls)) {
    if (f.type !== 'number' || setup[f.key] === undefined) continue;
    const v = setup[f.key];
    if (!Number.isFinite(v)) { errors.push(`${f.key} is not a finite number`); continue; }
    if (v < f.min - 1e-9 || v > f.max + 1e-9) {
      errors.push(`${f.key}=${v} outside ${cls} range ${f.min}..${f.max} ${f.unit}`);
    }
  }
  // Quality warnings (only when the inputs needed are present and sane).
  const s = clampSetup(setup, cls);
  const comp = COMPOUNDS[s.compound];
  const hot = hotPressures(s);
  const hotAvg = (hot.fl + hot.fr + hot.rl + hot.rr) / 4;
  if (Math.abs(hotAvg - comp.pIdealHot) > 2) {
    warnings.push(`predicted hot pressure ${hotAvg.toFixed(1)} psi is >2 psi from ${s.compound} ideal ${comp.pIdealHot} psi`);
  }
  if (s.rideHeightR < s.rideHeightF) warnings.push('negative rake (rear lower than front)');
  if (s.compound === 'wet' && s.tc === 0 && spec.ranges.tc?.[1] > 0) warnings.push('wet compound with TC off');
  if (s.fuelL >= spec.tankL) warnings.push('full tank: maximum fuel mass');
  const schema = Object.fromEntries(schemaFor(cls).map((f) => [f.key, f]));
  if (s.rideHeightF <= schema.rideHeightF.min + 2 && (cls === 'gt3' || cls === 'gt4' || cls === 'formula')) {
    warnings.push('front ride height near minimum: bottoming / splitter stall risk');
  }
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Return a NEW setup with every field present, clamped to the class range
 * and snapped to the class step. Missing/invalid values fall back to the
 * class default (ACC wrong-car-file behaviour, softened to per-field).
 * Input is never mutated.
 */
export function clampSetup(setup, carClass) {
  const src = (setup && typeof setup === 'object') ? setup : {};
  const cls = normaliseClass(carClass ?? src.class);
  const spec = CLASS_SPECS[cls];
  const out = {
    class: cls,
    preset: ALL_PRESET_IDS.includes(src.preset) ? src.preset : 'default',
  };
  for (const f of schemaFor(cls)) {
    if (f.type === 'enum') {
      out[f.key] = spec.compounds.includes(src[f.key]) ? src[f.key] : spec.defaults.compound;
    } else {
      const v = fin(src[f.key], spec.defaults[f.key]);
      out[f.key] = snap(clamp(v, f.min, f.max), f.step);
      // Snapping can push a clamped edge value back out (e.g. max 35.0
      // step 0.1 is fine, finalDrive max 5.5 step 0.05 is fine) — re-clamp.
      out[f.key] = clamp(out[f.key], f.min, f.max);
    }
  }
  return out;
}
export const normaliseSetup = clampSetup;

/** Predicted hot pressures (psi) per corner from cold set + compound rise. */
export function hotPressures(setup) {
  const s = clampSetup(setup);
  const rise = COMPOUNDS[s.compound].hotRisePsi;
  return {
    fl: s.pressureFL + rise, fr: s.pressureFR + rise,
    rl: s.pressureRL + rise, rr: s.pressureRR + rise,
  };
}

// Peak-at-optimum quadratic: 1 at optimum, falling either side. `width`
// is the deviation that costs `depth` of grip.
const peak = (v, optimum, width, depth) =>
  1 - depth * Math.min(1.5, ((v - optimum) / width) ** 2);

/**
 * Pure setup -> vehicle params mapping. `carDef` (optional) anchors the
 * absolute values (tyreGrip/downforce/brakePower/massKg/finalDrive/
 * topSpeedKmh); without it, class base anchors are used. All multipliers
 * are 1.0 at the class default setup (except where a preset default is
 * deliberately off-peak, e.g. drift rear pressure).
 */
export function applyToVehicle(setup, carDef = null) {
  const cls = normaliseClass(setup?.class ?? carDef?.class);
  const spec = CLASS_SPECS[cls];
  const d = spec.defaults;
  const s = clampSetup(setup, cls);
  const comp = COMPOUNDS[s.compound];
  const defComp = COMPOUNDS[d.compound];
  const schema = Object.fromEntries(schemaFor(cls).map((f) => [f.key, f]));
  // Normalised position of a value vs its default, in units of range span.
  const rel = (key) => {
    const f = schema[key];
    const span = Math.max(1e-9, f.max - f.min);
    return (s[key] - d[key]) / span;
  };

  // --- Tyres: compound + pressure window + alignment ---------------------
  const compoundGripMult = comp.mu / defComp.mu;
  const hot = hotPressures(s);
  const pressureGrip = (hotPsi) => peak(hotPsi, comp.pIdealHot, 4, 0.06);
  const pressureGripF = (pressureGrip(hot.fl) + pressureGrip(hot.fr)) / 2;
  const pressureGripR = (pressureGrip(hot.rl) + pressureGrip(hot.rr)) / 2;
  // Camber optimum sits a little beyond the (safe) default: aggressive
  // camber gains a touch of lateral grip, excess loses it + braking patch.
  const camberGripF = peak(s.camberF, d.camberF - 0.4, 1.6, 0.035);
  const camberGripR = peak(s.camberR, d.camberR - 0.3, 1.4, 0.035);
  // Toe: front toe-out sharpens turn-in, rear toe-in stabilises; both scrub.
  const toeGripF = 1 + clamp((d.toeF - s.toeF), -0.2, 0.2) * 0.06;
  const toeGripR = 1 + clamp((s.toeR - d.toeR), -0.2, 0.3) * 0.05;
  const toeDragMult = 1
    + Math.max(0, Math.abs(s.toeF) - Math.abs(d.toeF)) * 0.05
    + Math.max(0, Math.abs(s.toeR) - Math.abs(d.toeR)) * 0.04;

  // --- Suspension balance: springs + ARB share of roll stiffness ---------
  // Axle roll stiffness proxy: wheel rate + ARB clicks scaled to N/m-ish.
  const arbNm = (clicks, key) => clicks * (schema[key].max > 0 ? 12000 : 0);
  const rollF = s.springF + arbNm(s.arbF, 'arbF');
  const rollR = s.springR + arbNm(s.arbR, 'arbR');
  const rollStiffnessFrontFrac = rollF / Math.max(1, rollF + rollR);
  const defRollF = d.springF + arbNm(d.arbF, 'arbF');
  const defRollR = d.springR + arbNm(d.arbR, 'arbR');
  const defRollFrac = defRollF / Math.max(1, defRollF + defRollR);
  // Stiffer front share -> more front load transfer -> understeer: front
  // axle grip down, rear up (and vice versa). Overall stiffness off the
  // default costs a little grip both ways (bumps vs platform control).
  const balanceShift = rollStiffnessFrontFrac - defRollFrac;
  const stiffnessGrip = peak((s.springF + s.springR) / (d.springF + d.springR), 1, 0.9, 0.03);
  const gripFrontMult = compoundGripMult * pressureGripF * camberGripF * toeGripF
    * stiffnessGrip * (1 - balanceShift * 0.25);
  const gripRearMult = compoundGripMult * pressureGripR * camberGripR * toeGripR
    * stiffnessGrip * (1 + balanceShift * 0.25);
  const gripMult = (gripFrontMult + gripRearMult) / 2;

  // Dampers: transient load-transfer rate, peak near default clicks.
  const damperKeys = ['bumpF', 'bumpR', 'fastBumpF', 'fastBumpR', 'reboundF', 'reboundR', 'fastReboundF', 'fastReboundR'];
  const damperDev = damperKeys.reduce((acc, k) => acc + Math.abs(s[k] - d[k]), 0) / damperKeys.length;
  const transientMult = clamp(1 - damperDev * 0.008, 0.9, 1);
  const bumpstopEngagementF = clamp(1 - s.bumpstopRangeF / 40, 0, 1) * (s.bumpstopRateF / 1000);
  const bumpstopEngagementR = clamp(1 - s.bumpstopRangeR / 40, 0, 1) * (s.bumpstopRateR / 1000);

  // --- Aero: wings, ride height / rake, brake ducts -----------------------
  // Wing effect sized per class by how much aero the class has: a GT3 rear
  // click is worth far more DF/drag than a road-car spoiler click.
  const aeroAuthority = clamp(spec.base.downforce, 0.05, 2.4);
  const frontWingDelta = rel('frontWing') * aeroAuthority;
  const rearWingDelta = rel('rearWing') * aeroAuthority;
  const rakeMm = s.rideHeightR - s.rideHeightF;
  const defRakeMm = d.rideHeightR - d.rideHeightF;
  // Lower front / more rake -> floor & splitter work harder (to a point);
  // raising the car bleeds downforce.
  const heightDfMult = clamp(
    1 + (d.rideHeightF - s.rideHeightF) * 0.004 + (rakeMm - defRakeMm) * 0.0015,
    0.85, 1.18,
  );
  const downforceFrontMult = clamp((1 + frontWingDelta * 0.55) * heightDfMult, 0.4, 2.2);
  const downforceRearMult = clamp((1 + rearWingDelta * 0.55) * (1 + (rakeMm - defRakeMm) * 0.001), 0.4, 2.2);
  const baseAeroFrac = spec.base.aeroFrontFrac;
  const downforceMult = baseAeroFrac * downforceFrontMult + (1 - baseAeroFrac) * downforceRearMult;
  const aeroBalanceFront = clamp(
    (baseAeroFrac * downforceFrontMult) / Math.max(1e-9, downforceMult), 0.15, 0.75,
  );
  const ductDrag = ((s.brakeDuctF - d.brakeDuctF) + (s.brakeDuctR - d.brakeDuctR)) * 0.006;
  const dragMult = clamp(
    1 + frontWingDelta * 0.16 + rearWingDelta * 0.20 + ductDrag
      + (s.rideHeightF - d.rideHeightF) * 0.0008,
    0.7, 1.6,
  ) * toeDragMult;

  // --- Brakes --------------------------------------------------------------
  const brakeBiasF = s.brakeBias / 100;
  // Pads: 1 sprint (most bite), 2 endurance, 3 wet (soft initial), 4 demo.
  const padBite = { 1: 1.03, 2: 1.0, 3: 0.94, 4: 0.85 };
  const brakePowerMult = (s.brakePower / 100) * ((padBite[s.brakePads] ?? 1) / (padBite[d.brakePads] ?? 1));
  const brakeCoolingMult = clamp(1 + ((s.brakeDuctF - d.brakeDuctF) + (s.brakeDuctR - d.brakeDuctR)) * 0.12, 0.5, 2);

  // --- Fuel mass -------------------------------------------------------------
  // carDef.massKg is assumed to include the class-default fuel load, so
  // only the delta vs default moves mass. fuelMassKg is absolute.
  const fuelMassKg = s.fuelL * FUEL_KG_PER_L;
  const fuelDeltaKg = (s.fuelL - d.fuelL) * FUEL_KG_PER_L;
  const baseMassKg = fin(carDef?.massKg, null);
  const massKg = baseMassKg === null ? null : clamp(baseMassKg + fuelDeltaKg, 450, 2600);

  // --- Gearing ---------------------------------------------------------------
  const baseFinalDrive = fin(carDef?.finalDrive, spec.base.finalDrive);
  const gearingMult = s.finalDrive / baseFinalDrive; // >1 = shorter gearing
  const topSpeedMult = clamp((1 / gearingMult) * Math.pow(dragMult, -1 / 3), 0.6, 1.4);

  // --- Electronics -------------------------------------------------------------
  const strength01 = (level, key) => {
    const max = schema[key].max;
    return level <= 0 || max <= 0 ? 0 : clamp(level / max, 0, 1);
  };
  const tcStrength01 = strength01(s.tc, 'tc');
  const absStrength01 = strength01(s.abs, 'abs');
  // ECU map 1 = full power; higher maps soften delivery + save fuel.
  const powerMult = clamp(1 - (s.ecuMap - 1) * 0.035, 0.7, 1);
  const fuelUseMult = clamp(1 - (s.ecuMap - 1) * 0.06, 0.6, 1);
  const coastDragMult = 1 + (s.engineBrake - d.engineBrake) * 0.03;

  // --- Drivetrain / steering ---------------------------------------------------
  const tractionMult = clamp(1 + (s.diffPower - d.diffPower) * 0.0012 + (s.diffPreload - d.diffPreload) * 0.0002, 0.9, 1.12);
  const entryStabilityMult = clamp(1 + (s.diffCoast - d.diffCoast) * 0.001 + (s.diffPreload - d.diffPreload) * 0.00015, 0.9, 1.1);
  const steerResponseMult = clamp(d.steerRatio / s.steerRatio, 0.7, 1.5);
  const selfCentreMult = clamp(1 + (s.caster - d.caster) * 0.04, 0.8, 1.3);

  // --- Absolute anchors for vehicle.js fields ----------------------------------
  const baseGrip = fin(carDef?.tyreGrip, spec.base.tyreGrip);
  const baseDownforce = fin(carDef?.downforce, spec.base.downforce);
  const baseBrakePower = fin(carDef?.brakePower, 1);

  return {
    class: cls,
    compound: s.compound,
    // Grip
    gripMult, gripFrontMult, gripRearMult,
    compoundGripMult, pressureGripF, pressureGripR,
    tyreGrip: clamp(baseGrip * gripMult, 0.55, 1.9),
    wearMult: comp.wear / defComp.wear,
    hotPressurePsi: hot,
    // Aero
    dragMult, downforceMult, downforceFrontMult, downforceRearMult,
    downforce: baseDownforce * downforceMult,
    aeroBalanceFront, rakeMm,
    cgHeightDeltaMm: ((s.rideHeightF - d.rideHeightF) + (s.rideHeightR - d.rideHeightR)) / 2,
    // Brakes
    brakeBiasF, brakePowerMult, brakePower: baseBrakePower * brakePowerMult,
    brakeCoolingMult,
    // Mass / fuel
    fuelL: s.fuelL, fuelMassKg, fuelDeltaKg, massKg,
    fuelFraction: s.fuelL / spec.tankL,
    // Gearing
    finalDrive: s.finalDrive, gearingMult, topSpeedMult,
    accelMult: clamp(gearingMult, 0.8, 1.25) * powerMult,
    // Electronics
    tcLevel: s.tc, tc2Level: s.tc2, absLevel: s.abs, ecuMap: s.ecuMap,
    tcStrength01, absStrength01, powerMult, fuelUseMult, coastDragMult,
    // Chassis balance / transients
    rollStiffnessFrontFrac, understeerIndex: balanceShift,
    transientMult, bumpstopEngagementF, bumpstopEngagementR,
    tractionMult, entryStabilityMult, steerResponseMult, selfCentreMult,
    diff: { powerLock: s.diffPower / 100, coastLock: s.diffCoast / 100, preloadNm: s.diffPreload },
    setup: s,
  };
}

/**
 * New carDef with setup applied to the fields vehicle.js already reads.
 * topSpeedKmh is scaled by topSpeedMult because vehicle.js calibrates
 * dragK from topSpeed + downforce — that is how dragMult reaches physics
 * today. Everything else rides along in `setupParams` for future hooks.
 * Input carDef is not mutated.
 */
export function applySetupToCarDef(setup, carDef) {
  const base = (carDef && typeof carDef === 'object') ? carDef : {};
  const p = applyToVehicle(setup, base);
  const out = { ...base, setupParams: p };
  out.tyreGrip = p.tyreGrip;
  out.downforce = p.downforce;
  out.brakePower = p.brakePower;
  out.finalDrive = p.finalDrive;
  if (p.massKg !== null) out.massKg = p.massKg;
  if (Number.isFinite(base.topSpeedKmh)) {
    out.topSpeedKmh = clamp(base.topSpeedKmh * p.topSpeedMult, 120, 380);
  }
  // Not read by vehicle.js yet (brakeBiasF is geo-only there); carried so
  // the integrator hook is a one-line read. See REPORT-model.md.
  out.brakeBiasF = p.brakeBiasF;
  return out;
}

/** TC/ABS levels -> boolean assists shape vehicle.js accepts today. */
export function assistsFromSetup(setup, baseAssists = {}) {
  const s = clampSetup(setup);
  return {
    ...baseAssists,
    tc: s.tc > 0,
    abs: s.abs > 0,
    tcMode: s.tc > 0 ? 'on' : 'off',
    absMode: s.abs > 0 ? 'on' : 'off',
    tcLevel: s.tc,
    tc2Level: s.tc2,
    absLevel: s.abs,
    ecuMap: s.ecuMap,
  };
}
