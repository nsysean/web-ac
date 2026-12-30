// Setup model tests (round2 T6-A1). Pure module: schema, class defaults,
// validation/clamping, and applyToVehicle mapping DIRECTION (not exact
// tuning values, which are [EST] per recon). Run: node --test tests/setup.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SETUP_CLASSES, SETUP_TABS, COMPOUNDS,
  getSetupSchema, defaultSetup, validateSetup, clampSetup,
  hotPressures, applyToVehicle, applySetupToCarDef, assistsFromSetup,
  tankLitres, FUEL_KG_PER_L,
} from '../src/physics/setup.js';

const GT3_CAR = {
  id: 'test-gt3', class: 'gt3', massKg: 1300, tyreGrip: 1.35,
  downforce: 1.15, brakePower: 1.45, finalDrive: 4.44, topSpeedKmh: 290,
};
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ---------------------------------------------------------------- schema
test('schema covers every setup area with AC tabs', () => {
  const schema = getSetupSchema('gt3');
  const keys = new Set(schema.map((f) => f.key));
  for (const k of [
    'compound', 'pressureFL', 'pressureFR', 'pressureRL', 'pressureRR', // tyres
    'fuelL', // fuel
    'frontWing', 'rearWing', 'brakeDuctF', 'brakeDuctR', // aero
    'camberF', 'camberR', 'toeF', 'toeR', 'caster', // alignment
    'springF', 'springR', 'bumpF', 'reboundR', 'arbF', 'arbR',
    'rideHeightF', 'rideHeightR', // suspension/dampers
    'finalDrive', // gearing
    'brakeBias', 'brakePower', 'brakePads', // brakes
    'tc', 'tc2', 'abs', 'ecuMap', // electronics
  ]) assert.ok(keys.has(k), `missing field ${k}`);
  assert.deepEqual(SETUP_TABS.map((t) => t.id),
    ['tyres', 'electronics', 'fuel', 'mechanical', 'dampers', 'aero', 'gears']);
  for (const f of schema) {
    assert.ok(SETUP_TABS.some((t) => t.id === f.tab), `${f.key} tab ${f.tab}`);
    if (f.type === 'number') {
      assert.ok(f.min <= f.default && f.default <= f.max, `${f.key} default in range`);
      assert.ok(f.step > 0, `${f.key} step`);
    }
  }
});

test('ranges are per-class (ACC pressure V, formula has no TC/ABS)', () => {
  const gt3 = Object.fromEntries(getSetupSchema('gt3').map((f) => [f.key, f]));
  assert.equal(gt3.pressureFL.min, 20.3); // ACC verified range
  assert.equal(gt3.pressureFL.max, 35.0);
  assert.equal(gt3.pressureFL.step, 0.1);
  assert.equal(gt3.arbF.max, 6); // ACC GT3 clicks
  assert.equal(gt3.rearWing.max, 12);
  const formula = Object.fromEntries(getSetupSchema('formula').map((f) => [f.key, f]));
  assert.equal(formula.tc.fitted, false);
  assert.equal(formula.abs.fitted, false);
  assert.equal(formula.frontWing.unit, '°'); // OW wings are degrees in AC1
  const road = Object.fromEntries(getSetupSchema('road').map((f) => [f.key, f]));
  assert.ok(road.springF.max < gt3.springF.min, 'road springs softer than GT3 range');
  assert.ok(road.rideHeightF.min > gt3.rideHeightF.max, 'road rides higher');
});

// ---------------------------------------------------------------- defaults
test('class defaults match recon quick-default table', () => {
  const gt3 = defaultSetup('gt3'); // = ACC Safe
  assert.equal(gt3.compound, 'slickM');
  assert.equal(gt3.pressureFL, 25.0);
  assert.equal(gt3.camberF, -3.3); assert.equal(gt3.camberR, -2.4);
  assert.equal(gt3.toeF, -0.04); assert.equal(gt3.toeR, 0.15);
  assert.equal(gt3.rearWing, 8); assert.equal(gt3.tc, 5); assert.equal(gt3.abs, 5);
  assert.equal(gt3.brakeBias, 58); assert.equal(gt3.fuelL, 60);

  const road = defaultSetup('road');
  assert.equal(road.pressureFL, 30); assert.equal(road.camberF, -1.5);
  assert.equal(road.brakeBias, 62); assert.equal(road.fuelL, 20);

  const formula = defaultSetup('formula');
  assert.equal(formula.pressureFL, 21); assert.equal(formula.tc, 0); assert.equal(formula.abs, 0);
  assert.equal(formula.brakeBias, 56);

  const drift = defaultSetup('drift');
  assert.equal(drift.camberF, -5.5); assert.equal(drift.tc, 0);
  assert.ok(drift.diffPower >= 80, 'drift diff near-locked');

  for (const cls of SETUP_CLASSES) {
    const s = defaultSetup(cls);
    assert.equal(s.class, cls);
    assert.deepEqual(validateSetup(s).errors, [], `${cls} default validates`);
    assert.ok(s.fuelL <= tankLitres(cls));
  }
  assert.equal(defaultSetup('nonsense').class, 'road', 'unknown class falls back to road');
});

test('presets: aggressive and wet move the right way from safe', () => {
  const safe = defaultSetup('gt3', 'safe');
  const aggr = defaultSetup('gt3', 'aggressive');
  assert.equal(aggr.pressureFL, 24.6);
  assert.equal(aggr.camberF, -3.8);
  assert.equal(aggr.rearWing, 5);
  assert.equal(aggr.tc, 3); assert.equal(aggr.abs, 3);
  assert.equal(aggr.brakeBias, 56.5);
  assert.ok(aggr.rideHeightF < safe.rideHeightF);
  const wet = defaultSetup('gt3', 'wet');
  assert.equal(wet.compound, 'wet');
  assert.equal(wet.pressureFL, 27);
  assert.ok(wet.tc > safe.tc && wet.abs > safe.abs, 'wet = more intervention');
  assert.ok(wet.rearWing > safe.rearWing, 'wet = more wing');
  // Generic presets also work off-GT3 and stay in range.
  for (const cls of SETUP_CLASSES) {
    for (const p of ['safe', 'aggressive', 'wet']) {
      assert.deepEqual(validateSetup(defaultSetup(cls, p)).errors, [], `${cls}/${p}`);
    }
  }
});

test('defaultSetup returns a fresh object; carDef seeds final drive', () => {
  const a = defaultSetup('gt3');
  a.rearWing = 0;
  assert.equal(defaultSetup('gt3').rearWing, 8, 'no shared state');
  assert.equal(defaultSetup('gt3', 'default', GT3_CAR).finalDrive, 4.44);
});

// ---------------------------------------------------------------- clamping
test('clampSetup clamps, snaps to step, fills missing, never mutates', () => {
  const input = Object.freeze({
    class: 'gt3', compound: 'banana', pressureFL: 99, pressureFR: 5,
    camberF: -9, toeF: -0.1234, tc: 99, abs: -3, fuelL: 9999,
    rearWing: 7.6, brakeBias: 58.13, finalDrive: 99,
  });
  const s = clampSetup(input);
  assert.equal(s.compound, 'slickM', 'invalid compound -> class default');
  assert.equal(s.pressureFL, 35.0);
  assert.equal(s.pressureFR, 20.3);
  assert.equal(s.camberF, -4.0);
  assert.equal(s.toeF, -0.12, 'snapped to 0.01 step');
  assert.equal(s.tc, 8); assert.equal(s.abs, 0);
  assert.equal(s.fuelL, tankLitres('gt3'), 'fuel capped at tank');
  assert.equal(s.rearWing, 8, 'clicks are integers');
  assert.equal(s.brakeBias, 58.1, 'snapped to 0.1 step');
  assert.equal(s.finalDrive, 5.5);
  assert.equal(s.springF, 150000, 'missing field filled from default');
  assert.equal(input.pressureFL, 99, 'input untouched');
  // Compound valid in general but not for the class -> default.
  assert.equal(clampSetup({ class: 'road', compound: 'slickS' }).compound, 'street');
  // Non-finite / junk input -> defaults, no throw.
  const junk = clampSetup({ class: 'gt3', pressureFL: NaN, tc: 'x' });
  assert.equal(junk.pressureFL, 25); assert.equal(junk.tc, 5);
  assert.equal(clampSetup(null).class, 'road');
});

test('validateSetup reports errors and quality warnings separately', () => {
  const bad = validateSetup({ class: 'gt3', compound: 'nope', pressureFL: 99, tc: NaN });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes('compound')));
  assert.ok(bad.errors.some((e) => e.includes('pressureFL')));
  const warn = validateSetup({ ...defaultSetup('gt3'), pressureFL: 35, pressureFR: 35, pressureRL: 35, pressureRR: 35 });
  assert.equal(warn.ok, true, 'in-range but bad setup is not an error');
  assert.ok(warn.warnings.some((w) => w.includes('hot pressure')));
  assert.equal(validateSetup(null).ok, false);
});

// ---------------------------------------------------------------- mapping
test('default setup is (near) neutral in applyToVehicle', () => {
  for (const cls of SETUP_CLASSES) {
    const p = applyToVehicle(defaultSetup(cls));
    assert.ok(Math.abs(p.gripMult - 1) < 0.02, `${cls} grip ${p.gripMult}`);
    assert.ok(near(p.downforceMult, 1, 1e-9), `${cls} DF`);
    assert.ok(near(p.dragMult, 1, 1e-9), `${cls} drag`);
    assert.ok(near(p.gearingMult, 1, 1e-9), `${cls} gearing`);
    assert.ok(near(p.topSpeedMult, 1, 1e-9), `${cls} top speed`);
    assert.ok(near(p.brakePowerMult, 1, 1e-9), `${cls} brake power`);
    assert.equal(p.fuelDeltaKg, 0);
  }
  const p = applyToVehicle(defaultSetup('gt3', 'default', GT3_CAR), GT3_CAR);
  assert.equal(p.massKg, GT3_CAR.massKg, 'seeded default keeps car mass');
  assert.ok(near(p.gearingMult, 1), 'seeded final drive = no gearing change');
});

test('compound: softer = more grip + more wear; wet = much less dry grip', () => {
  const base = defaultSetup('gt3');
  const soft = applyToVehicle({ ...base, compound: 'slickS' });
  const hard = applyToVehicle({ ...base, compound: 'slickH' });
  const wet = applyToVehicle({ ...base, compound: 'wet' });
  assert.ok(soft.gripMult > 1 && hard.gripMult < 1 && wet.gripMult < hard.gripMult);
  assert.ok(soft.wearMult > 1 && hard.wearMult < 1);
  assert.ok(COMPOUNDS.slickS.mu > COMPOUNDS.slickM.mu);
});

test('pressure: grip peaks at hot ideal, falls either side', () => {
  const base = defaultSetup('gt3'); // cold 25 -> hot 27 = slickM ideal
  assert.equal(hotPressures(base).fl, 27);
  const atIdeal = applyToVehicle(base).gripMult;
  const over = applyToVehicle({ ...base, pressureFL: 30, pressureFR: 30, pressureRL: 30, pressureRR: 30 }).gripMult;
  const under = applyToVehicle({ ...base, pressureFL: 20.3, pressureFR: 20.3, pressureRL: 20.3, pressureRR: 20.3 }).gripMult;
  assert.ok(over < atIdeal && under < atIdeal);
  // Axle split: over-inflating only the front hurts front grip, not rear.
  const frontOver = applyToVehicle({ ...base, pressureFL: 32, pressureFR: 32 });
  assert.ok(frontOver.gripFrontMult < applyToVehicle(base).gripFrontMult);
  assert.ok(near(frontOver.gripRearMult, applyToVehicle(base).gripRearMult, 1e-9));
});

test('aero: more rear wing = more rear DF + drag, balance moves rearward', () => {
  const base = defaultSetup('gt3');
  const lo = applyToVehicle({ ...base, rearWing: 2 });
  const hi = applyToVehicle({ ...base, rearWing: 12 });
  assert.ok(hi.downforceRearMult > lo.downforceRearMult);
  assert.ok(hi.downforceMult > lo.downforceMult);
  assert.ok(hi.dragMult > lo.dragMult);
  assert.ok(hi.aeroBalanceFront < lo.aeroBalanceFront);
  assert.ok(hi.topSpeedMult < lo.topSpeedMult, 'wing costs top speed');
  const splitter = applyToVehicle({ ...base, frontWing: 5 });
  assert.ok(splitter.downforceFrontMult > 1);
  assert.ok(splitter.aeroBalanceFront > applyToVehicle(base).aeroBalanceFront);
  // Lower front ride height -> more downforce; ducts -> drag + cooling.
  assert.ok(applyToVehicle({ ...base, rideHeightF: 50 }).downforceFrontMult > 1);
  const ducts = applyToVehicle({ ...base, brakeDuctF: 6, brakeDuctR: 6 });
  assert.ok(ducts.dragMult > 1 && ducts.brakeCoolingMult > 1);
});

test('brakes: bias maps to front fraction; power/pads scale brakePower', () => {
  const base = defaultSetup('gt3');
  assert.equal(applyToVehicle({ ...base, brakeBias: 62 }).brakeBiasF, 0.62);
  assert.ok(applyToVehicle({ ...base, brakeBias: 50 }).brakeBiasF
    < applyToVehicle({ ...base, brakeBias: 65 }).brakeBiasF);
  assert.ok(applyToVehicle({ ...base, brakePower: 80 }).brakePowerMult < 1);
  assert.ok(applyToVehicle({ ...base, brakePads: 1 }).brakePowerMult > 1, 'sprint pads bite more');
  assert.ok(applyToVehicle({ ...base, brakePads: 4 }).brakePowerMult < 1, 'demo pads bite less');
});

test('fuel: mass grows with litres at 0.74 kg/L', () => {
  const base = defaultSetup('gt3', 'default', GT3_CAR);
  const light = applyToVehicle({ ...base, fuelL: 10 }, GT3_CAR);
  const heavy = applyToVehicle({ ...base, fuelL: 110 }, GT3_CAR);
  assert.ok(near(heavy.massKg - light.massKg, 100 * FUEL_KG_PER_L, 1e-6));
  assert.ok(near(heavy.fuelMassKg, 110 * FUEL_KG_PER_L, 1e-6));
  assert.ok(heavy.fuelFraction > light.fuelFraction);
  assert.equal(applyToVehicle(base).massKg, null, 'no carDef -> no absolute mass');
});

test('gearing: shorter final drive = more accel, less top speed', () => {
  const base = defaultSetup('gt3', 'default', GT3_CAR);
  const short = applyToVehicle({ ...base, finalDrive: 5.0 }, GT3_CAR);
  const tall = applyToVehicle({ ...base, finalDrive: 3.8 }, GT3_CAR);
  assert.ok(short.gearingMult > 1 && tall.gearingMult < 1);
  assert.ok(short.accelMult > tall.accelMult);
  assert.ok(short.topSpeedMult < tall.topSpeedMult);
});

test('electronics: higher TC/ABS level = stronger; ECU map softens power', () => {
  const base = defaultSetup('gt3');
  const off = applyToVehicle({ ...base, tc: 0, abs: 0 });
  assert.equal(off.tcStrength01, 0); assert.equal(off.absStrength01, 0);
  const hi = applyToVehicle({ ...base, tc: 8, abs: 12 });
  assert.equal(hi.tcStrength01, 1); assert.equal(hi.absStrength01, 1);
  assert.ok(applyToVehicle({ ...base, tc: 3 }).tcStrength01
    < applyToVehicle({ ...base, tc: 6 }).tcStrength01);
  const eco = applyToVehicle({ ...base, ecuMap: 6 });
  assert.ok(eco.powerMult < 1 && eco.fuelUseMult < 1);
  const assists = assistsFromSetup({ ...base, tc: 0, abs: 5 }, { autoGear: true, stability: 0.5 });
  assert.equal(assists.tc, false); assert.equal(assists.abs, true);
  assert.equal(assists.autoGear, true, 'base assists preserved');
  assert.equal(assists.absLevel, 5);
});

test('alignment/suspension balance directions', () => {
  const base = defaultSetup('gt3');
  // More front camber (toward aggressive) gains front grip; extreme loses.
  assert.ok(applyToVehicle({ ...base, camberF: -3.8 }).gripFrontMult
    > applyToVehicle(base).gripFrontMult);
  assert.ok(applyToVehicle({ ...base, camberF: -2.5 }).gripFrontMult
    < applyToVehicle(base).gripFrontMult);
  // Front toe-out sharpens (front grip up) but scrubs (drag up).
  const toeOut = applyToVehicle({ ...base, toeF: -0.2 });
  assert.ok(toeOut.gripFrontMult > applyToVehicle(base).gripFrontMult);
  assert.ok(toeOut.dragMult > 1);
  // Stiffer front ARB -> understeer index up, front grip share down.
  const stiffF = applyToVehicle({ ...base, arbF: 6 });
  assert.ok(stiffF.understeerIndex > 0);
  assert.ok(stiffF.rollStiffnessFrontFrac > applyToVehicle(base).rollStiffnessFrontFrac);
  assert.ok(stiffF.gripFrontMult < applyToVehicle(base).gripFrontMult);
  const stiffR = applyToVehicle({ ...base, arbR: 6 });
  assert.ok(stiffR.understeerIndex < 0);
  // Dampers far from default -> transient response down.
  assert.ok(applyToVehicle({ ...base, bumpF: 20, reboundF: 20 }).transientMult < 1);
  // Diff power lock -> traction up; steer ratio down -> response up.
  assert.ok(applyToVehicle({ ...base, diffPower: 90 }).tractionMult > 1);
  assert.ok(applyToVehicle({ ...base, steerRatio: 10 }).steerResponseMult > 1);
});

test('applySetupToCarDef: new carDef, vehicle fields scaled, input untouched', () => {
  const car = Object.freeze({ ...GT3_CAR });
  const setup = { ...defaultSetup('gt3', 'default', GT3_CAR), rearWing: 12, fuelL: 110, compound: 'slickS' };
  const out = applySetupToCarDef(setup, car);
  assert.notEqual(out, car);
  assert.equal(car.rearWing, undefined);
  assert.ok(out.downforce > GT3_CAR.downforce, 'more wing -> more DF coefficient');
  assert.ok(out.tyreGrip > GT3_CAR.tyreGrip, 'soft compound -> more grip');
  assert.ok(out.massKg > GT3_CAR.massKg, 'more fuel -> more mass');
  assert.ok(out.topSpeedKmh < GT3_CAR.topSpeedKmh, 'drag reaches vehicle via topSpeedKmh');
  assert.equal(out.brakeBiasF, 0.58);
  assert.ok(out.setupParams && out.setupParams.dragMult > 1);
  // Untouched default on the seeded car is a no-op on vehicle fields.
  const noop = applySetupToCarDef(defaultSetup('gt3', 'default', GT3_CAR), GT3_CAR);
  assert.ok(near(noop.downforce, GT3_CAR.downforce, 1e-9));
  assert.ok(near(noop.topSpeedKmh, GT3_CAR.topSpeedKmh, 1e-6));
  assert.equal(noop.massKg, GT3_CAR.massKg);
  assert.equal(noop.finalDrive, GT3_CAR.finalDrive);
});

test('applyToVehicle is pure and total over junk input', () => {
  const setup = Object.freeze({ ...defaultSetup('gt3'), rearWing: 99 });
  const p = applyToVehicle(setup, Object.freeze({ ...GT3_CAR }));
  assert.equal(p.setup.rearWing, 12, 'clamped inside mapping');
  assert.ok(Number.isFinite(p.gripMult) && Number.isFinite(p.dragMult));
  const junk = applyToVehicle(null);
  assert.equal(junk.class, 'road');
  assert.ok(Number.isFinite(junk.tyreGrip));
});
