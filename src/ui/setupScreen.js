// src/ui/setupScreen.js — WEB-AC pit car-setup screen (round2 T6-A2).
// Original UI in the house style of src/ui/select.js (dark #252525/#1b1b1b
// surfaces, square corners, Inter/system sans, red accent), laid out after
// the recon setup screens (recon/physics/setup-screens-deep.md): slate tab
// bar with red active tab, translucent charcoal edit panel of
// "label  − [ value unit ] +" stepper rows with a red range-fill bar, live
// Car Status panel on the right, BACK / LOAD-SAVE / APPLY footer.
// DOM only, injects its own <style> (removed on unmount), no three.js.
//
// Contract: mount(root, game, ctx) -> { unmount, getSetup, apply, setTab }
//           unmount()                 (module-level, single instance)
//           openSetup(root, game, ctx)  (alias; root may be omitted)
// ctx (all optional): {
//   car / carDef / carId,        // car being set up (else game/settings)
//   setup / values,              // initial values, nested or flat dot-keys
//   schema,                      // external schema (see normalizeSchema)
//   trackId / trackName,         // header + preset scoping label
//   onApply(nestedSetup, meta),  // meta {flat, carId, preset, changed}
//   onBack(), onChange(flat, key),
//   closeOnApply: bool,          // default false: stay, show "Applied"
// }
// Fallbacks when callbacks are absent: game.applySetup(setup, meta),
// game.setup = nestedSetup, game.events.emit('setup:apply'|'setup:back'),
// game.closeSetup() for Back; otherwise Back just unmounts.
//
// Schema source, in order: ctx.schema / game.setupSchema -> dynamic import
// of ../physics/setup.js (T6-A1, landed: getSetupSchema(class) flat fields
// grouped into the ten tabs below + supplementary gear-ratio/pitstop rows;
// a missing/changed module is silently ignored) -> the built-in fallback
// schema. Values are a flat map (physics keys verbatim, supplementary rows
// dotted); onApply receives {class, preset, ...values} with dotted rows
// nested, ready for clampSetup/applyToVehicle.

import { CARS } from '../data/cars.js';
import {
  SETUP_PRESETS,
  applySetupPreset,
  estimateSetupSummary,
} from '../physics/setup.js';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fb) => (Number.isFinite(+v) ? +v : fb);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const storeGet = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
const storeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

export const PRESET_STORE_KEY = 'web-ac.setup.presets.v1';
export const LAST_STORE_KEY = 'web-ac.setup.last.v1';

// Flatten {tyres:{pressureFL:25}} -> {'tyres.pressureFL':25}; flat maps and
// {values:{...}} wrappers pass through. Arrays/scalars are leaf values.
export function flattenSetup(obj, prefix = '', out = {}) {
  if (!isObj(obj)) return out;
  const src = isObj(obj.values) && !prefix ? obj.values : obj;
  for (const [k, v] of Object.entries(src)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isObj(v)) flattenSetup(v, key, out);
    else if (v !== undefined) out[key] = v;
  }
  return out;
}
export function unflattenSetup(flat) {
  const out = {};
  for (const [key, v] of Object.entries(flat || {})) {
    const parts = key.split('.');
    let node = out;
    for (let i = 0; i < parts.length - 1; i++) node = node[parts[i]] ??= {};
    node[parts[parts.length - 1]] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fallback schema (seeded from recon/physics/setup-screens-deep.md §3–5:
// AC1 tab order, ACC click ranges, per-class Safe defaults). Ranges are
// typical spans, not one car's homologation list.
// Field: {key,label,unit,min,max,step,def,dec} | {key,label,options,def}
//        | {key,label,type:'bool',def}
// ---------------------------------------------------------------------------

const CLASS_DEFAULTS = {
  road:    { psi: 30, camF: -1.5, camR: -1.3, toeF: -0.02, toeR: 0.10, wingF: 0, wingR: 2, tc: 4, abs: 4, bias: 62, fuel: 20, tank: 70, compound: 'Semislick', springF: 35, springR: 40, heightF: 110, heightR: 120, caster: 7 },
  gt3:     { psi: 25, camF: -3.3, camR: -2.4, toeF: -0.04, toeR: 0.15, wingF: 1, wingR: 8, tc: 5, abs: 5, bias: 58, fuel: 60, tank: 120, compound: 'Slick Medium', springF: 150, springR: 160, heightF: 62, heightR: 80, caster: 10.5 },
  formula: { psi: 21, camF: -3.8, camR: -1.8, toeF: -0.05, toeR: 0.15, wingF: 12, wingR: 14, tc: 0, abs: 0, bias: 56, fuel: 30, tank: 110, compound: 'Slick Soft', springF: 120, springR: 95, heightF: 32, heightR: 50, caster: 7 },
  classic: { psi: 28, camF: -1.2, camR: -1.0, toeF: -0.02, toeR: 0.08, wingF: 0, wingR: 3, tc: 0, abs: 0, bias: 60, fuel: 30, tank: 80, compound: 'Semislick', springF: 45, springR: 50, heightF: 95, heightR: 105, caster: 6 },
  drift:   { psi: 28, camF: -5.5, camR: -1.0, toeF: -0.15, toeR: -0.05, wingF: 0, wingR: 2, tc: 0, abs: 2, bias: 60, fuel: 20, tank: 60, compound: 'Street', springF: 60, springR: 45, heightF: 90, heightR: 95, caster: 8 },
};
const COMPOUNDS = ['Street', 'Semislick', 'Slick Soft', 'Slick Medium', 'Slick Hard', 'Wet'];

export function fallbackSchema(car) {
  const cls = CLASS_DEFAULTS[car?.class] || CLASS_DEFAULTS.gt3;
  const gears = (Array.isArray(car?.gears) && car.gears.length) ? car.gears : [3.1, 2.3, 1.8, 1.45, 1.2, 1.0];
  const f = (key, label, unit, min, max, step, def, dec = 0, hint = '') =>
    ({ key, label, unit, min, max, step, def, dec, hint });
  const e = (key, label, options, def) => ({ key, label, options, def, unit: '' });
  const b = (key, label, def) => ({ key, label, type: 'bool', def, unit: '' });
  const corners = (base, label, unit, min, max, step, def, dec) =>
    ['FL', 'FR', 'RL', 'RR'].map((c) => f(`${base}${c}`, `${label} ${c}`, unit, min, max, step, def, dec));
  const tabs = [
    { id: 'gears', label: 'GEARS', help: 'Shorter gearing (higher ratio) accelerates harder but tops out earlier. Final drive moves every gear at once.', fields: [
      ...gears.map((g, i) => f(`gears.gear${i + 1}`, `Gear ${i + 1}`, ':1', 0.4, 4.5, 0.01, +g, 2)),
      f('gears.finalDrive', 'Final drive', ':1', 2.5, 5.5, 0.01, num(car?.finalDrive, 3.8), 2),
    ] },
    { id: 'tyres', label: 'TYRES', help: 'Cold pressures are set here; hot pressure on track runs roughly 1.5 psi higher. Softer compounds grip more and wear faster.', fields: [
      e('tyres.compound', 'Compound', COMPOUNDS, cls.compound),
      ...corners('tyres.pressure', 'Pressure', 'psi', 15, 40, 0.1, cls.psi, 1),
    ] },
    { id: 'fuel', label: 'FUEL', help: 'Every 10 L is roughly 7 kg. Carry race distance plus a lap; the status panel estimates laps from consumption.', fields: [
      f('fuel.load', 'Fuel load', 'L', 1, cls.tank, 1, cls.fuel),
      f('fuel.lowWarning', 'Low-fuel warning', 'L', 0, 20, 1, 5),
      f('fuel.perLap', 'Consumption override (0 = auto)', 'L/lap', 0, 8, 0.1, 0, 1),
    ] },
    { id: 'electronics', label: 'ELECTRONICS', help: 'Higher TC/ABS levels intervene earlier. Brake bias forward is stable but locks fronts; rearward rotates the car.', fields: [
      f('electronics.tc', 'Traction control', 'level', 0, 11, 1, cls.tc),
      f('electronics.abs', 'ABS', 'level', 0, 11, 1, cls.abs),
      f('electronics.engineMap', 'Engine map', 'map', 1, 8, 1, 1),
      f('electronics.engineBrake', 'Engine braking', 'level', 0, 10, 1, 5),
      f('electronics.turboBoost', 'Turbo boost', '%', 0, 100, 5, 100),
      f('electronics.brakeBias', 'Brake bias (front)', '%', 47, 70, 0.2, cls.bias, 1),
      f('electronics.brakePower', 'Brake power', '%', 80, 100, 1, 100),
    ] },
    { id: 'aero', label: 'AERO', help: 'Rear wing is grip in fast corners paid for on straights. Brake ducts cool the discs but add drag.', fields: [
      f('aero.frontWing', 'Front wing / splitter', 'clicks', 0, car?.class === 'formula' ? 30 : 9, 1, cls.wingF),
      f('aero.rearWing', 'Rear wing', 'clicks', 0, car?.class === 'formula' ? 30 : 12, 1, cls.wingR),
      f('aero.brakeDuctF', 'Brake ducts front', 'clicks', 0, 6, 1, 3),
      f('aero.brakeDuctR', 'Brake ducts rear', 'clicks', 0, 6, 1, 2),
    ] },
    { id: 'alignment', label: 'ALIGNMENT', help: 'Negative camber keeps the tyre flat while cornering. Toe-out front sharpens turn-in; toe-in rear stabilises exits. Caster is a readout (status panel).', fields: [
      f('alignment.camberFL', 'Camber FL', '°', -7, 0, 0.1, cls.camF, 1),
      f('alignment.camberFR', 'Camber FR', '°', -7, 0, 0.1, cls.camF, 1),
      f('alignment.camberRL', 'Camber RL', '°', -5, 0, 0.1, cls.camR, 1),
      f('alignment.camberRR', 'Camber RR', '°', -5, 0, 0.1, cls.camR, 1),
      f('alignment.toeF', 'Toe front (per wheel)', '°', -0.3, 0.2, 0.01, cls.toeF, 2),
      f('alignment.toeR', 'Toe rear (per wheel)', '°', -0.1, 0.4, 0.01, cls.toeR, 2),
      f('alignment.steerRatio', 'Steer ratio', ':1', 9, 18, 1, 13),
    ] },
    { id: 'dampers', label: 'DAMPERS', help: 'Bump controls compression over kerbs, rebound controls how fast the wheel returns. Fast settings only act on sharp hits.', fields: [
      f('dampers.bumpF', 'Bump front', 'clicks', 0, 20, 1, 7),
      f('dampers.bumpR', 'Bump rear', 'clicks', 0, 20, 1, 8),
      f('dampers.reboundF', 'Rebound front', 'clicks', 0, 20, 1, 10),
      f('dampers.reboundR', 'Rebound rear', 'clicks', 0, 20, 1, 11),
      f('dampers.fastBumpF', 'Fast bump front', 'clicks', 0, 20, 1, 5),
      f('dampers.fastBumpR', 'Fast bump rear', 'clicks', 0, 20, 1, 6),
      f('dampers.fastReboundF', 'Fast rebound front', 'clicks', 0, 20, 1, 8),
      f('dampers.fastReboundR', 'Fast rebound rear', 'clicks', 0, 20, 1, 9),
    ] },
    { id: 'drivetrain', label: 'DRIVETRAIN', help: 'Power lock drives both wheels on throttle (traction, some push); coast lock stabilises braking. Preload is the always-on lock.', fields: [
      f('drivetrain.diffPower', 'Diff power lock', '%', 0, 100, 5, 40),
      f('drivetrain.diffCoast', 'Diff coast lock', '%', 0, 100, 5, 40),
      f('drivetrain.diffPreload', 'Diff preload', 'Nm', 0, 300, 10, 80),
      ...(car?.drivetrain === 'AWD'
        ? [f('drivetrain.awdSplitFront', 'AWD torque split (front)', '%', 0, 70, 5, 40)] : []),
    ] },
    { id: 'suspensions', label: 'SUSPENSIONS', help: 'Stiffer front springs/ARB push the nose wide; stiffer rear frees rotation. Lower ride height helps aero until it bottoms out.', fields: [
      f('suspensions.springF', 'Wheel rate front', 'N/mm', 15, 280, 5, cls.springF),
      f('suspensions.springR', 'Wheel rate rear', 'N/mm', 15, 280, 5, cls.springR),
      f('suspensions.arbF', 'Anti-roll bar front', 'clicks', 0, 10, 1, 4),
      f('suspensions.arbR', 'Anti-roll bar rear', 'clicks', 0, 10, 1, 2),
      f('suspensions.rideHeightF', 'Ride height front', 'mm', 25, 180, 1, cls.heightF),
      f('suspensions.rideHeightR', 'Ride height rear', 'mm', 25, 200, 1, cls.heightR),
      f('suspensions.bumpstopRangeF', 'Bumpstop range front', 'mm', 0, 40, 1, 20),
      f('suspensions.bumpstopRangeR', 'Bumpstop range rear', 'mm', 0, 40, 1, 25),
    ] },
    { id: 'pitstop', label: 'PITSTOP', help: 'What the crew does at your next stop. Repairs and a tyre change cost stationary time — fuel only is fastest.', fields: [
      f('pitstop.fuelToAdd', 'Fuel to add', 'L', 0, cls.tank, 1, 0),
      b('pitstop.changeTyres', 'Change tyres', false),
      e('pitstop.compound', 'Pit compound', COMPOUNDS, cls.compound),
      f('pitstop.pressure', 'Pit pressures (all)', 'psi', 15, 40, 0.1, cls.psi, 1),
      b('pitstop.repairBody', 'Repair bodywork', false),
      b('pitstop.repairSuspension', 'Repair suspension', false),
      b('pitstop.repairEngine', 'Repair engine', false),
    ] },
  ];
  return { tabs, casterDeg: cls.caster, tankL: cls.tank, source: 'fallback' };
}

// ---------------------------------------------------------------------------
// External schema normalisation — accepts, defensively:
//   [{id|key,label|title,fields|rows|options:[field...]}, ...]
//   {tabs:[...]}  |  {gears:[field...], tyres:[...]}  (tab-id -> fields)
// field: {key|id|name, label|title, unit, min, max, step, def|default|value,
//         dec|decimals, options|values|list (enum), type:'bool'|'enum'}
// A field key without a dot is namespaced under its tab id.
// Returns null when nothing recognisable is found.
// ---------------------------------------------------------------------------

export function normalizeSchema(raw) {
  if (!raw) return null;
  let tabList = null;
  if (Array.isArray(raw)) tabList = raw;
  else if (Array.isArray(raw.tabs)) tabList = raw.tabs;
  else if (isObj(raw)) {
    tabList = Object.entries(raw)
      .filter(([, v]) => Array.isArray(v) && v.length && isObj(v[0]))
      .map(([id, fields]) => ({ id, fields }));
  }
  if (!tabList?.length) return null;
  const tabs = [];
  for (const t of tabList) {
    const id = String(t.id || t.key || t.label || t.title || '').toLowerCase().replace(/\s+/g, '-');
    const rawFields = t.fields || t.rows || t.options || t.items || [];
    if (!id || !Array.isArray(rawFields)) continue;
    const fields = [];
    for (const rf of rawFields) {
      if (!isObj(rf)) continue;
      let key = String(rf.key || rf.id || rf.name || '');
      if (!key) continue;
      if (!key.includes('.')) key = `${id}.${key}`;
      const options = rf.options || rf.values || rf.list || rf.choices;
      const def = rf.def ?? rf.default ?? rf.value ?? rf.initial;
      if (rf.type === 'bool' || rf.type === 'boolean' || typeof def === 'boolean') {
        fields.push({ key, label: rf.label || rf.title || key, type: 'bool', def: !!def, unit: '' });
      } else if (Array.isArray(options) && options.length && typeof options[0] !== 'number') {
        const opts = options.map((o) => String(isObj(o) ? (o.value ?? o.label ?? o.id) : o));
        fields.push({ key, label: rf.label || rf.title || key, options: opts, def: String(def ?? opts[0]), unit: rf.unit || '' });
      } else {
        const list = Array.isArray(options) ? options.map(Number).filter(Number.isFinite) : null;
        fields.push({
          key, label: rf.label || rf.title || key, unit: rf.unit || '',
          min: num(rf.min, list ? Math.min(...list) : 0),
          max: num(rf.max, list ? Math.max(...list) : 100),
          step: Math.abs(num(rf.step, 1)) || 1,
          def: num(def, list ? list[Math.floor(list.length / 2)] : num(rf.min, 0)),
          dec: num(rf.dec ?? rf.decimals, 0), list, hint: rf.hint || rf.help || '',
        });
      }
    }
    if (fields.length) tabs.push({ id, label: String(t.label || t.title || id).toUpperCase(), help: t.help || t.description || '', fields });
  }
  return tabs.length ? { tabs, source: 'external' } : null;
}

const schemaFields = (schema) => schema.tabs.flatMap((t) => t.fields);
export function schemaDefaults(schema) {
  const out = {};
  for (const fld of schemaFields(schema)) out[fld.key] = fld.def;
  return out;
}
// Clamp/snap one value into its field definition.
function coerce(fld, v) {
  if (fld.type === 'bool') return !!v;
  if (fld.options) return fld.options.includes(String(v)) ? String(v) : fld.def;
  let n = clamp(num(v, fld.def), fld.min, fld.max);
  if (fld.list?.length) n = fld.list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
  else n = fld.min + Math.round((n - fld.min) / fld.step) * fld.step;
  return +clamp(n, fld.min, fld.max).toFixed(Math.max(fld.dec || 0, 4));
}
function coerceAll(schema, flat) {
  const out = {};
  for (const fld of schemaFields(schema)) {
    out[fld.key] = coerce(fld, flat && fld.key in flat ? flat[fld.key] : fld.def);
  }
  return out;
}

// Built-in presets derived from the schema defaults (key-based tweaks are
// skipped when an external schema does not carry that key).
function builtinPresets(schema) {
  const base = schemaDefaults(schema);
  const byKey = Object.fromEntries(schemaFields(schema).map((f) => [f.key, f]));
  const tweak = (vals, key, delta) => {
    if (byKey[key] && typeof vals[key] === 'number') vals[key] = coerce(byKey[key], vals[key] + delta);
  };
  const set = (vals, key, v) => { if (byKey[key]) vals[key] = coerce(byKey[key], v); };
  const aggressive = { ...base };
  tweak(aggressive, 'electronics.tc', -2); tweak(aggressive, 'electronics.abs', -2);
  tweak(aggressive, 'aero.rearWing', -3); tweak(aggressive, 'alignment.camberFL', -0.5);
  tweak(aggressive, 'alignment.camberFR', -0.5); tweak(aggressive, 'alignment.camberRL', -0.5);
  tweak(aggressive, 'alignment.camberRR', -0.5); tweak(aggressive, 'electronics.brakeBias', -1.5);
  tweak(aggressive, 'suspensions.rideHeightF', -6); tweak(aggressive, 'suspensions.rideHeightR', -8);
  for (const c of ['FL', 'FR', 'RL', 'RR']) tweak(aggressive, `tyres.pressure${c}`, -0.4);
  const wet = { ...base };
  set(wet, 'tyres.compound', 'Wet'); set(wet, 'pitstop.compound', 'Wet');
  tweak(wet, 'electronics.tc', 1); tweak(wet, 'electronics.abs', 1);
  tweak(wet, 'aero.rearWing', 1); tweak(wet, 'suspensions.rideHeightF', 5);
  tweak(wet, 'suspensions.rideHeightR', 5);
  for (const c of ['FL', 'FR', 'RL', 'RR']) tweak(wet, `tyres.pressure${c}`, 2);
  return { Default: base, Safe: { ...base }, Aggressive: aggressive, Wet: wet };
}

// ---------------------------------------------------------------------------
// Physics-schema adaptation (src/physics/setup.js): flat field keys are
// kept verbatim so an applied setup feeds clampSetup/applyToVehicle
// directly; field.group decides the tab. Supplementary dotted-key rows
// (gear ratios, pitstop, …) ride along in the payload as nested objects
// and are ignored by clampSetup.
// ---------------------------------------------------------------------------

const GROUP_TO_TAB = {
  gearing: 'gears', tyres: 'tyres', fuel: 'fuel', electronics: 'electronics',
  brakes: 'electronics', aero: 'aero', alignment: 'alignment',
  steering: 'alignment', dampers: 'dampers', drivetrain: 'drivetrain',
  suspension: 'suspensions',
};
const TAB_ORDER = ['gears', 'tyres', 'fuel', 'electronics', 'aero', 'alignment',
  'dampers', 'drivetrain', 'suspensions', 'pitstop'];
const TAB_HELP = {
  gears: 'Final drive moves every gear at once; individual ratios trim each shift point. Shorter gearing accelerates harder, tops out earlier.',
  tyres: 'Cold pressures are set here; the status panel predicts hot pressure. Softer compounds grip more and wear faster.',
  fuel: 'Every 10 L is roughly 7 kg. Carry race distance plus a lap; the status panel estimates laps from consumption.',
  electronics: 'Higher TC/ABS levels intervene earlier (0 = off). Brake bias forward is stable but locks fronts; rearward rotates the car.',
  aero: 'Rear wing is grip in fast corners paid for on straights. Brake ducts cool the discs but add drag.',
  alignment: 'Negative camber keeps the tyre flat while cornering. Toe-out front sharpens turn-in; toe-in rear stabilises exits.',
  dampers: 'Bump controls compression over kerbs, rebound controls how fast the wheel returns. Fast settings only act on sharp hits.',
  drivetrain: 'Power lock drives both wheels on throttle (traction, some push); coast lock stabilises braking. Preload is the always-on lock.',
  suspensions: 'Stiffer front springs/ARB push the nose wide; stiffer rear frees rotation. Lower ride height helps aero until it bottoms out.',
  pitstop: 'What the crew does at your next stop. Repairs and a tyre change cost stationary time — fuel only is fastest.',
};
// Fallback dotted key -> physics flat key (value carry-over on adoption).
const KEY_ALIASES = {
  'tyres.compound': 'compound', 'fuel.load': 'fuelL', 'gears.finalDrive': 'finalDrive',
  'electronics.tc': 'tc', 'electronics.abs': 'abs', 'electronics.engineMap': 'ecuMap',
  'electronics.engineBrake': 'engineBrake', 'electronics.brakeBias': 'brakeBias',
  'electronics.brakePower': 'brakePower', 'aero.frontWing': 'frontWing',
  'aero.rearWing': 'rearWing', 'aero.brakeDuctF': 'brakeDuctF', 'aero.brakeDuctR': 'brakeDuctR',
  'alignment.camberFL': 'camberF', 'alignment.camberFR': 'camberF',
  'alignment.camberRL': 'camberR', 'alignment.camberRR': 'camberR',
  'alignment.toeF': 'toeF', 'alignment.toeR': 'toeR', 'alignment.steerRatio': 'steerRatio',
  'drivetrain.diffPower': 'diffPower', 'drivetrain.diffCoast': 'diffCoast',
  'drivetrain.diffPreload': 'diffPreload',
  'suspensions.arbF': 'arbF', 'suspensions.arbR': 'arbR',
  'suspensions.rideHeightF': 'rideHeightF', 'suspensions.rideHeightR': 'rideHeightR',
  'suspensions.bumpstopRangeF': 'bumpstopRangeF', 'suspensions.bumpstopRangeR': 'bumpstopRangeR',
};
for (const c of ['FL', 'FR', 'RL', 'RR']) KEY_ALIASES[`tyres.pressure${c}`] = `pressure${c}`;
for (const k of ['bumpF', 'bumpR', 'reboundF', 'reboundR', 'fastBumpF', 'fastBumpR', 'fastReboundF', 'fastReboundR']) {
  KEY_ALIASES[`dampers.${k}`] = k;
}

const PHYSICS_TO_FALLBACK = {
  compound: ['tyres.compound'],
  fuelL: ['fuel.load'],
  finalDrive: ['gears.finalDrive'],
  tc: ['electronics.tc'],
  abs: ['electronics.abs'],
  ecuMap: ['electronics.engineMap'],
  engineBrake: ['electronics.engineBrake'],
  brakeBias: ['electronics.brakeBias'],
  brakePower: ['electronics.brakePower'],
  frontWing: ['aero.frontWing'],
  rearWing: ['aero.rearWing'],
  brakeDuctF: ['aero.brakeDuctF'],
  brakeDuctR: ['aero.brakeDuctR'],
  camberF: ['alignment.camberFL', 'alignment.camberFR'],
  camberR: ['alignment.camberRL', 'alignment.camberRR'],
  toeF: ['alignment.toeF'],
  toeR: ['alignment.toeR'],
  steerRatio: ['alignment.steerRatio'],
  diffPower: ['drivetrain.diffPower'],
  diffCoast: ['drivetrain.diffCoast'],
  diffPreload: ['drivetrain.diffPreload'],
  springF: ['suspensions.springF'],
  springR: ['suspensions.springR'],
  arbF: ['suspensions.arbF'],
  arbR: ['suspensions.arbR'],
  rideHeightF: ['suspensions.rideHeightF'],
  rideHeightR: ['suspensions.rideHeightR'],
  bumpstopRangeF: ['suspensions.bumpstopRangeF'],
  bumpstopRangeR: ['suspensions.bumpstopRangeR'],
};
for (const c of ['FL', 'FR', 'RL', 'RR']) PHYSICS_TO_FALLBACK[`pressure${c}`] = [`tyres.pressure${c}`];
for (const k of ['bumpF', 'bumpR', 'reboundF', 'reboundR', 'fastBumpF', 'fastBumpR', 'fastReboundF', 'fastReboundR']) {
  PHYSICS_TO_FALLBACK[k] = [`dampers.${k}`];
}
const COMPOUND_TO_FALLBACK = {
  street: 'Street', semi: 'Semislick', slickS: 'Slick Soft',
  slickM: 'Slick Medium', slickH: 'Slick Hard', formula: 'Slick Soft', wet: 'Wet',
};
const FALLBACK_TO_COMPOUND = {
  street: 'street', semislick: 'semi', semi: 'semi',
  'slick soft': 'slickS', 'slick medium': 'slickM', 'slick hard': 'slickH',
  formula: 'formula', 'formula slick': 'formula', wet: 'wet',
};
const CANONICAL_PRESETS = new Map([
  ...SETUP_PRESETS.map((p) => [p.id.toLowerCase(), p.id]),
  ['default', 'default'], ['safe', 'safe'], ['aggressive', 'aggressive'], ['wet', 'wet'],
]);

function flatPhysicsFromValues(values, car) {
  const out = { class: car?.class || 'road' };
  const byFallback = Object.entries(values || {});
  const numOrUndef = (val) => (val !== '' && val !== null && val !== undefined && Number.isFinite(+val) ? +val : undefined);
  for (const [k, val] of byFallback) {
    if (!k.includes('.')) {
      out[k] = val;
      continue;
    }
    const pk = KEY_ALIASES[k];
    if (pk && !(pk in out)) {
      if (pk === 'compound') {
        out.compound = FALLBACK_TO_COMPOUND[String(val || '').trim().toLowerCase()] || 'street';
      } else {
        const n = numOrUndef(val);
        if (n !== undefined) out[pk] = n;
      }
    }
  }
  const sf = numOrUndef(values?.['suspensions.springF']);
  const sr = numOrUndef(values?.['suspensions.springR']);
  if (sf !== undefined && !('springF' in out)) out.springF = sf * 1000;
  if (sr !== undefined && !('springR' in out)) out.springR = sr * 1000;
  const gearKeys = Object.keys(values || {}).filter((k) => /^gears\.gear\d+$/.test(k))
    .sort((a, b) => Number(a.slice(10)) - Number(b.slice(10)));
  if (gearKeys.length) {
    out.gearRatios = gearKeys.map((k) => +values[k]).filter((v) => Number.isFinite(v) && v > 0);
  }
  return out;
}

function mapPhysicsPresetToSchema(presetFlat, schema, currentValues) {
  const out = { ...currentValues };
  const fieldsByKey = Object.fromEntries(schemaFields(schema).map((f) => [f.key, f]));
  for (const [pk, val] of Object.entries(presetFlat || {})) {
    if (pk === 'class' || pk === 'preset') continue;
    if (fieldsByKey[pk]) {
      out[pk] = val;
      continue;
    }
    const targets = PHYSICS_TO_FALLBACK[pk];
    if (!targets) continue;
    for (const tk of targets) {
      if (!fieldsByKey[tk]) continue;
      if (pk === 'compound') out[tk] = COMPOUND_TO_FALLBACK[val] || String(val);
      else if (pk === 'springF' || pk === 'springR') out[tk] = val / 1000;
      else out[tk] = val;
    }
  }
  if (presetFlat?.compound === 'wet' && fieldsByKey['pitstop.compound']) {
    out['pitstop.compound'] = 'Wet';
  }
  return out;
}

export function adaptPhysicsSchema(mod, car) {
  let fields;
  try { fields = mod.getSetupSchema(car?.class); } catch { return null; }
  if (!Array.isArray(fields) || !fields.length) return null;
  const byTab = Object.fromEntries(TAB_ORDER.map((id) => [id, []]));
  for (const f of fields) {
    if (!f || f.fitted === false) continue; // not fitted on this class: hide row
    const tab = f.key.startsWith('brakeDuct') ? 'aero'
      : GROUP_TO_TAB[f.group] || (byTab[f.tab] ? f.tab : null);
    if (!tab) continue;
    if (f.type === 'enum' || Array.isArray(f.options)) {
      byTab[tab].push({ key: f.key, label: f.label || f.key, unit: f.unit || '',
        options: f.options.map(String), def: String(f.default ?? f.options[0]),
        optionLabels: Object.fromEntries(f.options.map((o) =>
          [o, mod.COMPOUNDS?.[o]?.label || String(o)])) });
    } else {
      const step = Math.abs(num(f.step, 1)) || 1;
      byTab[tab].push({ key: f.key, label: f.label || f.key, unit: f.unit || '',
        min: num(f.min, 0), max: num(f.max, 100), step,
        def: num(f.default, num(f.min, 0)),
        dec: step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step))) });
    }
  }
  // Supplementary rows the physics schema does not carry.
  const fb = fallbackSchema(car);
  const supplement = (tabId, keys) => {
    const src = fb.tabs.find((t) => t.id === tabId);
    for (const fld of src?.fields || []) {
      if (keys(fld.key)) byTab[tabId].push(fld);
    }
  };
  supplement('gears', (k) => /^gears\.gear\d+$/.test(k));
  supplement('fuel', (k) => k === 'fuel.lowWarning' || k === 'fuel.perLap');
  supplement('electronics', (k) => k === 'electronics.turboBoost');
  supplement('drivetrain', (k) => k === 'drivetrain.awdSplitFront');
  supplement('pitstop', () => true);
  // Gear ratios read before final drive.
  byTab.gears.sort((a, b) => (a.key === 'finalDrive') - (b.key === 'finalDrive'));
  const tabs = TAB_ORDER
    .filter((id) => byTab[id].length)
    .map((id) => ({ id, label: id.toUpperCase(), help: TAB_HELP[id] || '', fields: byTab[id] }));
  return tabs.length ? { tabs, source: 'external' } : null;
}

// ---------------------------------------------------------------------------
// Mount
// ---------------------------------------------------------------------------

let current = null;
export function unmount() {
  if (!current) return;
  const c = current; current = null; c.teardown();
}

export function mount(root, game, ctx = {}) {
  unmount();
  if (!root) return { unmount() {}, getSetup: () => ({}), apply: () => null, setTab() {} };
  game = game || {}; ctx = ctx || {};
  const settings = isObj(game.settings) ? game.settings : {};
  const carIdWanted = ctx.carId || ctx.car?.id || game.carId || game.currentCar?.id
    || settings.lastConfig?.carId || null;
  const car = ctx.car || ctx.carDef || game.currentCar || game.carDef
    || CARS.find((c) => c.id === carIdWanted) || CARS[0] || { id: 'car', name: 'Car', class: 'gt3' };
  const carId = car.id || carIdWanted || 'car';
  const carLabel = [car.brand, car.name].filter(Boolean).join(' ') || carId;
  const trackLabel = ctx.trackName || ctx.track?.name || ctx.trackId || '';

  let schema = normalizeSchema(ctx.schema || game.setupSchema) || fallbackSchema(car);
  const defaultsOf = () => schemaDefaults(schema);
  // Initial values: ctx.setup > last applied for this car > schema defaults.
  const lastApplied = storeGet(LAST_STORE_KEY, {})?.[carId];
  let values = coerceAll(schema, { ...flattenSetup(lastApplied), ...flattenSetup(ctx.setup || ctx.values) });
  let appliedSnapshot = { ...values };
  const initialPresetId = String(ctx.setup?.preset || lastApplied?.preset || '').toLowerCase();
  let activePresetId = CANONICAL_PRESETS.has(initialPresetId) && SETUP_PRESETS.some((p) => p.id.toLowerCase() === initialPresetId)
    ? CANONICAL_PRESETS.get(initialPresetId)
    : (lastApplied || ctx.setup ? null : 'default');
  let presetName = ctx.presetName
    || (activePresetId ? SETUP_PRESETS.find((p) => p.id === activePresetId)?.label : null)
    || (lastApplied ? 'Last applied' : 'Baseline');
  let presetSelected = false;
  let activeTab = schema.tabs[0].id;
  const touched = new Set();
  let notice = '';
  let physicsMod = null; // src/physics/setup.js once adopted (see below)

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.innerHTML = `
  <div class="stp" role="dialog" aria-label="Car setup">
    <header class="stp-head">
      <div class="stp-title"><span class="stp-pits">PITS / SETUP</span>
        <span class="stp-car">${esc(carLabel)}</span>
        ${trackLabel ? `<span class="stp-track">${esc(trackLabel)}</span>` : ''}</div>
      <div class="stp-headmeta" data-el="headmeta"></div>
    </header>
    <div class="stp-preset-strip" data-el="presetStrip" role="group" aria-label="Setup presets"></div>
    <div class="stp-summary-bar" data-el="summaryBar" aria-label="Live garage summary"></div>
    <nav class="stp-tabs" data-el="tabs" role="tablist"></nav>
    <div class="stp-body">
      <section class="stp-panel">
        <p class="stp-help" data-el="help"></p>
        <div class="stp-rows" data-el="rows"></div>
      </section>
      <aside class="stp-status" data-el="status" aria-label="Car status"></aside>
    </div>
    <footer class="stp-foot">
      <button class="stp-btn" data-act="back">‹ BACK</button>
      <button class="stp-btn" data-act="reset">RESET</button>
      <div class="stp-presets">
        <select class="stp-select" data-el="presetSelect" aria-label="Preset"></select>
        <input class="stp-input" data-el="presetName" placeholder="Preset name" maxlength="40" aria-label="New preset name">
        <button class="stp-btn" data-act="save">SAVE</button>
        <button class="stp-btn" data-act="load">LOAD</button>
        <button class="stp-btn" data-act="delete">DELETE</button>
      </div>
      <span class="stp-notice" data-el="notice" role="status"></span>
      <button class="stp-btn stp-apply" data-act="apply">APPLY</button>
    </footer>
  </div>`;
  const el = (n) => root.querySelector(`[data-el="${n}"]`);
  const tabsEl = el('tabs'), rowsEl = el('rows'), statusEl = el('status');
  const presetStripEl = el('presetStrip'), summaryBarEl = el('summaryBar');

  const fmt = (fld, v) => fld.type === 'bool' ? (v ? 'ON' : 'OFF')
    : fld.options ? String(fld.optionLabels?.[v] ?? v)
    : Math.abs(v) >= 10000 ? Math.round(v).toLocaleString('en-GB') : (+v).toFixed(fld.dec || 0);
  const changedKeys = () => Object.keys(values).filter((k) => values[k] !== appliedSnapshot[k]);

  function renderPresetStrip() {
    presetStripEl.innerHTML = `<span class="stp-strip-label">PRESETS</span>` +
      SETUP_PRESETS.map((p) => {
        const active = activePresetId === p.id;
        return `<button type="button" class="stp-preset-btn${active ? ' is-active' : ''}"
          data-preset="${esc(p.id)}" title="${esc(p.desc)}" aria-pressed="${active}">${esc(p.label)}</button>`;
      }).join('');
  }
  function renderSummary() {
    const flat = flatPhysicsFromValues(values, car);
    const fuelOverride = num(values['fuel.perLap'], 0);
    const summaryCar = fuelOverride > 0 ? { ...car, fuelPerLap: fuelOverride } : car;
    const summary = estimateSetupSummary(summaryCar, flat);
    const compKey = String(flat.compound || 'street').replace(/[^a-zA-Z0-9_-]/g, '');
    const activeFd = num(values.finalDrive ?? values['gears.finalDrive'], num(car.finalDrive, 3.8));
    const maxGear = Math.max(...summary.gearRatios, 1);
    const maxEff = Math.max(maxGear * 5.5, maxGear * activeFd, 1);
    const bars = summary.gearRatios.map((r, i) => {
      const eff = r * activeFd;
      const pct = clamp(Math.round((eff / maxEff) * 100), 10, 100);
      return `<div class="stp-gear-col" title="G${i + 1}: ${r.toFixed(2)}:1 (eff ${eff.toFixed(2)})">
        <span class="stp-gear-bar" style="height:${pct}%"></span>
        <span class="stp-gear-lbl">${i + 1}</span>
      </div>`;
    }).join('');
    summaryBarEl.innerHTML = `
      <div class="stp-stat"><span class="stp-stat-k">EST. TOP SPEED</span>
        <span class="stp-stat-v"><b>${summary.estTopSpeedKmh}</b><small>km/h</small></span></div>
      <div class="stp-stat"><span class="stp-stat-k">AERO BALANCE</span>
        <span class="stp-stat-v"><b>${summary.aeroBalancePct.toFixed(1)}%</b><small>Front</small></span></div>
      <div class="stp-stat"><span class="stp-stat-k">FUEL RANGE</span>
        <span class="stp-stat-v"><b>${summary.fuelLaps.toFixed(1)}</b><small>laps</small></span></div>
      <div class="stp-stat"><span class="stp-stat-k">COMPOUND</span>
        <span class="stp-comp-badge stp-comp-${esc(compKey)}">${esc(summary.compoundLabel)}</span></div>
      <div class="stp-stat stp-stat-gears"><span class="stp-stat-k">GEARS <small>FD ${activeFd.toFixed(2)}</small></span>
        <div class="stp-gears-chart" role="img" aria-label="Gear ratio chart">${bars}</div></div>`;
  }
  function renderTabs() {
    tabsEl.innerHTML = schema.tabs.map((t) =>
      `<button role="tab" aria-selected="${t.id === activeTab}" data-tab="${esc(t.id)}"
        class="stp-tab${t.id === activeTab ? ' is-active' : ''}">${esc(t.label)}</button>`).join('');
  }
  function renderRows() {
    const tab = schema.tabs.find((t) => t.id === activeTab) || schema.tabs[0];
    el('help').textContent = tab.help || '';
    rowsEl.innerHTML = tab.fields.map((fld) => {
      const v = values[fld.key];
      const pct = (!fld.options && fld.type !== 'bool' && fld.max > fld.min)
        ? clamp(((v - fld.min) / (fld.max - fld.min)) * 100, 0, 100) : null;
      const isDefault = v === fld.def;
      return `<div class="stp-row${isDefault ? '' : ' is-changed'}" data-key="${esc(fld.key)}" tabindex="0"
          aria-label="${esc(fld.label)}">
        <span class="stp-label">${esc(fld.label)}</span>
        <span class="stp-stepper">
          <button class="stp-step" data-step="-1" aria-label="Decrease ${esc(fld.label)}">−</button>
          <span class="stp-value">${pct !== null ? `<i class="stp-fill" style="width:${pct}%"></i>` : ''}
            <b>${esc(fmt(fld, v))}</b>${fld.unit ? `<small>${esc(fld.unit)}</small>` : ''}</span>
          <button class="stp-step" data-step="1" aria-label="Increase ${esc(fld.label)}">+</button>
        </span></div>`;
    }).join('');
  }
  function renderStatus() {
    const v = values;
    // Read either key style: physics flat keys (pressureFL) or fallback
    // dotted keys (tyres.pressureFL).
    const g = (...keys) => { for (const k of keys) if (k in v) return v[k]; return null; };
    let hot = null;
    try { hot = physicsMod?.hotPressures?.({ class: car.class, ...v }) || null; } catch { hot = null; }
    const corner = (c, camber, toe) => {
      const cold = g(`pressure${c}`, `tyres.pressure${c}`);
      const hotPsi = hot ? hot[c.toLowerCase()] : (cold !== null ? +cold + 1.5 : null);
      return `<div class="stp-corner"><h4>${c}</h4>
        <div>Camber <b>${camber !== null ? camber + '°' : '—'}</b></div>
        <div>Toe <b>${toe !== null ? (+toe).toFixed(2) + '°' : '—'}</b></div>
        <div>Pressure <b>${cold !== null ? `Cold ${(+cold).toFixed(1)} · Hot ~${(+hotPsi).toFixed(1)} psi` : '—'}</b></div>
      </div>`;
    };
    const perLap = num(g('fuel.perLap'), 0) > 0 ? +g('fuel.perLap')
      : num(ctx.fuelPerLap ?? car.fuelPerLap, car.class === 'formula' ? 2.4 : car.class === 'road' ? 1.6 : 2.9);
    const fuel = num(g('fuelL', 'fuel.load'), 0);
    const topGear = Math.max(...Object.keys(v).filter((k) => /^gears\.gear\d+$/.test(k))
      .map((k) => +k.slice(10)), 0);
    const ratio = topGear ? num(v[`gears.gear${topGear}`], 0) * num(g('finalDrive', 'gears.finalDrive'), 0) : 0;
    const wheelR = num(car.wheelRadiusM ?? car.wheelRadius, 0.34);
    const topSpeed = ratio > 0 && car.redlineRpm
      ? Math.round((car.redlineRpm / 60) * 2 * Math.PI * wheelR / ratio * 3.6) : null;
    const powerWeight = car.powerHp && car.massKg
      ? Math.round(car.powerHp / ((car.massKg + fuel * 0.74) / 1000)) : null;
    const changed = changedKeys().length;
    const compoundId = g('compound', 'tyres.compound');
    const compoundLabel = physicsMod?.COMPOUNDS?.[compoundId]?.label || compoundId || '—';
    const caster = g('caster') ?? schema.casterDeg ?? null;
    const heightF = g('rideHeightF', 'suspensions.rideHeightF');
    const heightR = g('rideHeightR', 'suspensions.rideHeightR');
    let warnings = [];
    try { warnings = physicsMod?.validateSetup?.({ class: car.class, ...v }, car.class)?.warnings || []; }
    catch { warnings = []; }
    statusEl.innerHTML = `<h3>CAR STATUS</h3>
      <div class="stp-corners">
        ${corner('FL', g('camberF', 'alignment.camberFL'), g('toeF', 'alignment.toeF'))}
        ${corner('FR', g('camberF', 'alignment.camberFR'), g('toeF', 'alignment.toeF'))}
        ${corner('RL', g('camberR', 'alignment.camberRL'), g('toeR', 'alignment.toeR'))}
        ${corner('RR', g('camberR', 'alignment.camberRR'), g('toeR', 'alignment.toeR'))}
      </div>
      <dl class="stp-readouts">
        <div><dt>Caster (front)</dt><dd>${caster ?? '—'}${caster !== null ? '°' : ''}</dd></div>
        <div><dt>Ride height F / R</dt><dd>${heightF ?? '—'} / ${heightR ?? '—'} mm</dd></div>
        <div><dt>Rake</dt><dd>${heightR !== null && heightF !== null ? (+heightR - +heightF) + ' mm' : '—'}</dd></div>
        <div><dt>Compound</dt><dd>${esc(compoundLabel)}</dd></div>
        <div><dt>Fuel</dt><dd>${fuel} L · ~${perLap > 0 ? (fuel / perLap).toFixed(1) : '—'} laps (est. ${perLap} L/lap)</dd></div>
        <div><dt>Brake bias</dt><dd>${g('brakeBias', 'electronics.brakeBias') ?? '—'}% front</dd></div>
        <div><dt>Wings F / R</dt><dd>${g('frontWing', 'aero.frontWing') ?? '—'} / ${g('rearWing', 'aero.rearWing') ?? '—'} clicks</dd></div>
        <div><dt>Diff power / coast</dt><dd>${g('diffPower', 'drivetrain.diffPower') ?? '—'}% / ${g('diffCoast', 'drivetrain.diffCoast') ?? '—'}%</dd></div>
        ${topSpeed ? `<div><dt>Gearing top speed</dt><dd>~${topSpeed} km/h at redline</dd></div>` : ''}
        ${powerWeight ? `<div><dt>Power / weight</dt><dd>${powerWeight} hp/t incl. fuel</dd></div>` : ''}
      </dl>
      ${warnings.length ? `<ul class="stp-warnings">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
      <p class="stp-dirty">${changed ? `${changed} change${changed > 1 ? 's' : ''} not applied` : 'Setup applied / unchanged'}</p>`;
    el('headmeta').innerHTML =
      `<span>Preset <b>${esc(presetName)}</b></span>` +
      (car.class ? `<span>${esc(String(car.class).toUpperCase())}</span>` : '') +
      `<span>${schema.source === 'external' ? 'physics schema' : 'built-in schema'}</span>`;
    el('notice').textContent = notice;
  }
  function renderPresets() {
    const saved = storeGet(PRESET_STORE_KEY, {})?.[carId] || {};
    const names = Object.keys(saved).sort();
    el('presetSelect').innerHTML =
      `<optgroup label="Built-in">${Object.keys(builtinPresets(schema))
        .map((n) => `<option value="builtin:${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>` +
      (names.length ? `<optgroup label="Saved for this car">${names
        .map((n) => `<option value="saved:${esc(n)}">${esc(n)}</option>`).join('')}</optgroup>` : '');
  }
  const renderAll = () => { renderPresetStrip(); renderSummary(); renderTabs(); renderRows(); renderStatus(); };

  function setValue(key, next, { silent = false } = {}) {
    const fld = schemaFields(schema).find((f) => f.key === key);
    if (!fld) return;
    values[key] = coerce(fld, next);
    touched.add(key);
    activePresetId = null;
    if (!silent) { notice = ''; renderPresetStrip(); renderSummary(); renderRows(); renderStatus(); }
    try { ctx.onChange?.({ ...values }, key); } catch (e) { console.warn(e); }
  }
  function stepValue(key, dir, mult = 1) {
    const fld = schemaFields(schema).find((f) => f.key === key);
    if (!fld) return;
    if (fld.type === 'bool') return setValue(key, dir > 0);
    if (fld.options) {
      const i = clamp(fld.options.indexOf(String(values[key])) + dir, 0, fld.options.length - 1);
      return setValue(key, fld.options[i]);
    }
    if (fld.list?.length) {
      const i = clamp(fld.list.indexOf(values[key]) + dir * mult, 0, fld.list.length - 1);
      return setValue(key, fld.list[i]);
    }
    setValue(key, values[key] + dir * fld.step * mult);
  }

  function apply(opts = {}) {
    const close = opts.close !== false;
    const resolvedPreset = activePresetId
      || CANONICAL_PRESETS.get(String(presetName).toLowerCase())
      || 'default';
    const nested = { class: car.class || 'gt3',
      preset: resolvedPreset,
      ...unflattenSetup(values) };
    const meta = { flat: { ...values }, carId, preset: presetName, presetId: resolvedPreset, changed: changedKeys() };
    const all = storeGet(LAST_STORE_KEY, {}); all[carId] = nested; storeSet(LAST_STORE_KEY, all);
    appliedSnapshot = { ...values };
    notice = opts.noticeText || 'Applied ✓';
    try {
      if (ctx.onApply) ctx.onApply(nested, meta);
      else if (typeof game.applySetup === 'function') game.applySetup(nested, meta);
      else game.setup = nested;
      game.events?.emit?.('setup:apply', nested, meta);
    } catch (e) { console.warn(e); notice = 'Apply callback failed — setup kept locally'; }
    renderPresetStrip();
    renderSummary();
    renderStatus();
    if (close && ctx.closeOnApply) unmount();
    return nested;
  }
  function applyPreset(presetId) {
    const presetObj = SETUP_PRESETS.find((p) => p.id === presetId);
    if (!presetObj) return null;
    const nextFlat = applySetupPreset(presetObj.id, car, flatPhysicsFromValues(values, car));
    const mapped = mapPhysicsPresetToSchema(nextFlat, schema, values);
    values = coerceAll(schema, mapped);
    for (const k of Object.keys(values)) touched.add(k);
    activePresetId = presetObj.id;
    presetName = presetObj.label;
    presetSelected = true;
    try { ctx.onChange?.({ ...values }, 'preset'); } catch (e) { console.warn(e); }
    renderRows();
    return apply({ close: false, noticeText: `Applied “${presetObj.label}” ✓` });
  }
  function back() {
    try {
      if (ctx.onBack) ctx.onBack();
      else if (typeof game.closeSetup === 'function') game.closeSetup();
      game.events?.emit?.('setup:back');
    } catch (e) { console.warn(e); }
    if (current) unmount(); // no-op if the callback already remounted a screen
  }

  // --- events -------------------------------------------------------------
  let repeatTimer = null;
  const stopRepeat = () => { clearInterval(repeatTimer); repeatTimer = null; };
  const onPointerDown = (e) => {
    const btn = e.target.closest?.('[data-step]');
    if (!btn) return;
    const row = btn.closest('[data-key]');
    const dir = +btn.dataset.step, mult = e.shiftKey ? 10 : 1;
    stepValue(row.dataset.key, dir, mult);
    stopRepeat();
    let ticks = 0;
    repeatTimer = setInterval(() => { if (++ticks > 2) stepValue(row.dataset.key, dir, mult); }, 90);
  };
  const onClick = (e) => {
    const presetBtn = e.target.closest?.('[data-preset]');
    if (presetBtn) { applyPreset(presetBtn.dataset.preset); return; }
    const tab = e.target.closest?.('[data-tab]');
    if (tab) { activeTab = tab.dataset.tab; renderTabs(); renderRows(); return; }
    const act = e.target.closest?.('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'back') back();
    else if (act === 'apply') apply();
    else if (act === 'reset') {
      values = coerceAll(schema, defaultsOf()); presetName = 'Baseline'; activePresetId = 'default';
      presetSelected = true;
      notice = 'Reset to defaults (not applied)'; renderPresetStrip(); renderSummary(); renderRows(); renderStatus();
    } else if (act === 'save') {
      const name = el('presetName').value.trim() || presetName;
      if (!name || ['Default', 'Safe', 'Aggressive', 'Wet', ...SETUP_PRESETS.map((p) => p.label)].includes(name)) {
        notice = 'Type a preset name first'; renderStatus(); return;
      }
      const all = storeGet(PRESET_STORE_KEY, {});
      (all[carId] ??= {})[name] = { savedAt: Date.now(), values: { ...values } };
      storeSet(PRESET_STORE_KEY, all);
      presetName = name; notice = `Saved “${name}”`; renderPresets(); renderStatus();
    } else if (act === 'load') {
      const sel = el('presetSelect').value || '';
      const [kind, ...rest] = sel.split(':'); const name = rest.join(':');
      const src = kind === 'builtin' ? (physicsMod ? physicsPresetValues(name) : builtinPresets(schema)[name])
        : storeGet(PRESET_STORE_KEY, {})?.[carId]?.[name]?.values;
      if (!src) { notice = 'Nothing to load'; renderStatus(); return; }
      values = coerceAll(schema, flattenSetup(src));
      activePresetId = kind === 'builtin' && name.toLowerCase() === 'default' ? 'default' : null;
      presetSelected = true;
      presetName = name; notice = `Loaded “${name}” (not applied)`;
      renderPresetStrip(); renderSummary(); renderRows(); renderStatus();
    } else if (act === 'delete') {
      const sel = el('presetSelect').value || '';
      if (!sel.startsWith('saved:')) { notice = 'Built-in presets cannot be deleted'; renderStatus(); return; }
      const name = sel.slice(6);
      const all = storeGet(PRESET_STORE_KEY, {});
      if (all[carId]) delete all[carId][name];
      storeSet(PRESET_STORE_KEY, all);
      notice = `Deleted “${name}”`; renderPresets(); renderStatus();
    }
  };
  const onKeydown = (e) => {
    if (e.target.matches?.('input,select,textarea')) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const row = e.target.closest?.('[data-key]');
    if (e.key === 'Escape') { e.preventDefault(); back(); }
    else if (row && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      stepValue(row.dataset.key, e.key === 'ArrowRight' ? 1 : -1, e.shiftKey ? 10 : 1);
      rowsEl.querySelector(`[data-key="${CSS.escape(row.dataset.key)}"]`)?.focus();
    } else if (row && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const rows = [...rowsEl.querySelectorAll('[data-key]')];
      const i = rows.indexOf(row) + (e.key === 'ArrowDown' ? 1 : -1);
      rows[clamp(i, 0, rows.length - 1)]?.focus();
    } else if (e.key === '[' || e.key === ']') {
      const ids = schema.tabs.map((t) => t.id);
      activeTab = ids[(ids.indexOf(activeTab) + (e.key === ']' ? 1 : ids.length - 1)) % ids.length];
      renderTabs(); renderRows();
    }
  };
  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', stopRepeat);
  root.addEventListener('pointerleave', stopRepeat);
  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown);

  renderPresets();
  renderAll();

  // Adopt the physics team's schema (src/physics/setup.js, T6-A1) when it
  // is present: getSetupSchema(class) flat fields grouped into this
  // screen's ten tabs, supplemented with the rows that module does not
  // carry (individual gear ratios, pitstop strategy, fuel helpers).
  // A missing/changed module leaves the fallback schema in place; keys the
  // user already touched keep their edited values across the swap.
  function physicsPresetValues(name) {
    const preset = name.toLowerCase();
    const base = physicsMod.defaultSetup(car.class, preset, car);
    // Supplementary (non-physics) rows keep their schema defaults, with
    // the wet compound mirrored into the pitstop row.
    const out = { ...schemaDefaults(schema), ...base };
    if (preset === 'wet' && 'pitstop.compound' in out) out['pitstop.compound'] = 'Wet';
    return out;
  }
  if (!ctx.schema && !game.setupSchema && !ctx.noDynamicSetup) {
    import('../physics/setup.js').then((mod) => {
      if (!current || typeof mod.getSetupSchema !== 'function') return;
      const adapted = adaptPhysicsSchema(mod, car);
      if (!adapted) return;
      physicsMod = mod;
      const mapFallbackEntry = (target, k, val) => {
        if (k === 'suspensions.springF' && Number.isFinite(+val)) { target.springF = +val * 1000; return; }
        if (k === 'suspensions.springR' && Number.isFinite(+val)) { target.springR = +val * 1000; return; }
        if (k === 'tyres.compound') {
          target.compound = FALLBACK_TO_COMPOUND[String(val || '').trim().toLowerCase()] || val;
          return;
        }
        target[KEY_ALIASES[k] || k] = val;
      };
      const keep = {};
      for (const k of touched) mapFallbackEntry(keep, k, values[k]);
      const prior = {};
      for (const [k, val] of Object.entries(values)) mapFallbackEntry(prior, k, val);
      schema = adapted;
      if (!schema.tabs.some((t) => t.id === activeTab)) activeTab = schema.tabs[0].id;
      // Physics defaults seed anything the fallback/last-applied values
      // do not already cover; user edits and clicked presets win.
      const baseSeed = physicsPresetValues(presetName === 'Last applied' ? 'Safe' : presetName);
      values = coerceAll(schema, presetSelected
        ? { ...baseSeed, ...flattenSetup(ctx.setup || ctx.values), ...prior, ...keep }
        : { ...baseSeed, ...prior, ...keep, ...flattenSetup(ctx.setup || ctx.values) });
      appliedSnapshot = { ...values };
      renderPresets(); renderAll();
    }).catch(() => { /* setup.js absent — fallback schema stands */ });
  }

  const handle = {
    unmount,
    getSetup: () => unflattenSetup(values),
    getFlatSetup: () => ({ ...values }),
    apply,
    applyPreset,
    setTab(id) { if (schema.tabs.some((t) => t.id === id)) { activeTab = id; renderTabs(); renderRows(); } },
    root,
  };
  current = {
    teardown() {
      stopRepeat();
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', stopRepeat);
      root.removeEventListener('pointerleave', stopRepeat);
      root.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeydown);
      style.remove();
      root.innerHTML = '';
    },
  };
  return handle;
}

// Convenience opener: openSetup(root, game, ctx) or openSetup(game, ctx)
// (creates its own full-screen overlay root in the latter form).
export function openSetup(rootOrGame, gameOrCtx, maybeCtx) {
  if (rootOrGame && typeof rootOrGame.appendChild === 'function') {
    return mount(rootOrGame, gameOrCtx, maybeCtx);
  }
  const root = document.createElement('div');
  root.className = 'web-ac-setup-root';
  root.style.cssText = 'position:absolute;inset:0;pointer-events:auto;z-index:35;';
  (gameOrCtx?.overlayRoot || document.body).appendChild(root);
  const handle = mount(root, rootOrGame, gameOrCtx);
  const origUnmount = handle.unmount;
  handle.unmount = () => { origUnmount(); root.remove(); };
  return handle;
}

// ---------------------------------------------------------------------------
// Styles — select.js house tokens: #252525 window, #1b1b1b recess, square
// corners, Inter/system sans; setup accents from recon (slate tab bar,
// red #bf0709 active tab / range fill, translucent charcoal panels).
// ---------------------------------------------------------------------------

const CSS = `
.stp{position:absolute;inset:0;display:flex;flex-direction:column;color:#e8e8e6;
  background:linear-gradient(180deg,rgba(10,10,12,.88),rgba(10,10,12,.96));
  font-family:Inter,Roboto,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:13px;overflow:hidden}
.stp *{box-sizing:border-box}
.stp-head{display:flex;justify-content:space-between;align-items:baseline;gap:16px;
  padding:14px 18px 10px;flex:none}
.stp-pits{color:#e10600;font-weight:800;letter-spacing:.14em;margin-right:14px}
.stp-car{font-size:20px;font-weight:700;color:#fff}
.stp-track{margin-left:12px;color:#9a9a94}
.stp-headmeta{display:flex;gap:16px;color:#9a9a94;white-space:nowrap}
.stp-headmeta b{color:#e8e8e6}
.stp-preset-strip{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:none;
  padding:6px 18px;background:#16181c;border-top:1px solid #2b2e35;border-bottom:1px solid #2b2e35}
.stp-strip-label{font-size:11px;font-weight:800;letter-spacing:.12em;color:#8e949d;margin-right:4px}
.stp-preset-btn{background:#23262c;border:1px solid #3a3f47;color:#d6d8db;font:inherit;
  font-size:12px;font-weight:700;letter-spacing:.05em;padding:5px 12px;cursor:pointer;transition:background .12s,border-color .12s,color .12s}
.stp-preset-btn:hover{background:#30353e;border-color:#5a6270;color:#fff}
.stp-preset-btn.is-active{background:#bf0709;border-color:#e10600;color:#fff}
.stp-summary-bar{display:flex;align-items:center;gap:18px;flex-wrap:wrap;flex:none;
  padding:8px 18px;background:#1b1d22;border-bottom:1px solid #333331}
.stp-stat{display:flex;flex-direction:column;gap:2px;min-width:96px}
.stp-stat-k{font-size:10px;font-weight:700;letter-spacing:.1em;color:#8e949d;white-space:nowrap}
.stp-stat-k small{font-weight:600;color:#b8bcc4;margin-left:6px;letter-spacing:.04em}
.stp-stat-v{font-size:15px;color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
.stp-stat-v small{font-size:11px;color:#9a9a94;margin-left:4px}
.stp-comp-badge{display:inline-block;padding:2px 8px;font-size:11px;font-weight:700;
  letter-spacing:.04em;background:#2a2e35;color:#f4f5f6;border-left:3px solid #8b949e;white-space:nowrap}
.stp-comp-slickS{border-left-color:#e10600}
.stp-comp-slickM{border-left-color:#f0b429}
.stp-comp-slickH{border-left-color:#d0d4da}
.stp-comp-formula{border-left-color:#c060ff}
.stp-comp-wet{border-left-color:#2f9eff}
.stp-comp-semi{border-left-color:#ff7a2f}
.stp-comp-street{border-left-color:#8b949e}
.stp-stat-gears{flex:1 1 160px;min-width:140px;max-width:260px;margin-left:auto}
.stp-gears-chart{display:flex;align-items:flex-end;gap:4px;height:28px;padding-top:2px}
.stp-gear-col{flex:1 1 0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:1px}
.stp-gear-bar{display:block;width:100%;min-height:3px;background:linear-gradient(180deg,#e10600,#8a0b0d)}
.stp-gear-lbl{font-size:9px;line-height:1;color:#8e949d;font-variant-numeric:tabular-nums}
.stp-tabs{display:flex;overflow-x:auto;flex:none;background:#3a4652;scrollbar-width:none}
.stp-tabs::-webkit-scrollbar{display:none}
.stp-tab{flex:1 0 auto;background:transparent;border:0;border-right:1px solid rgba(255,255,255,.25);
  color:#fff;font:inherit;font-weight:700;letter-spacing:.08em;padding:10px 14px;cursor:pointer}
.stp-tab:hover{background:rgba(255,255,255,.12)}
.stp-tab.is-active{background:#bf0709}
.stp-body{flex:1;display:flex;gap:14px;padding:14px 18px;min-height:0}
.stp-panel{flex:1 1 58%;background:rgba(50,48,49,.72);border:1px solid #333331;
  padding:12px 16px;overflow-y:auto;scrollbar-width:thin}
.stp-help{margin:0 0 10px;color:#b9b9b2;line-height:1.45}
.stp-row{display:flex;justify-content:space-between;align-items:center;gap:16px;
  padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.07);outline:none}
.stp-row:focus,.stp-row:hover{background:rgba(255,255,255,.06)}
.stp-row.is-changed .stp-label{color:#ffb3ab}
.stp-label{flex:1}
.stp-stepper{display:flex;align-items:stretch;flex:none}
.stp-step{width:34px;background:#1b1b1b;border:1px solid #3a3a3a;color:#fff;
  font-size:17px;cursor:pointer;padding:5px 0;user-select:none;touch-action:none}
.stp-step:hover{background:#bf0709}
.stp-value{position:relative;min-width:128px;text-align:center;background:#fff;color:#111;
  padding:6px 10px;overflow:hidden}
.stp-value .stp-fill{position:absolute;left:0;top:0;bottom:0;background:rgba(217,5,4,.28)}
.stp-value b{position:relative;font-variant-numeric:tabular-nums}
.stp-value small{position:relative;margin-left:5px;color:#555}
.stp-status{flex:1 1 42%;max-width:520px;background:rgba(50,48,49,.72);border:1px solid #333331;
  padding:12px 16px;overflow-y:auto;scrollbar-width:thin}
.stp-status h3{margin:0 0 10px;text-align:center;letter-spacing:.14em;color:#fff}
.stp-corners{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.stp-corner{background:rgba(0,0,0,.35);border:1px solid #333331;padding:8px 10px;color:#b9b9b2}
.stp-corner h4{margin:0 0 4px;color:#e10600;letter-spacing:.1em}
.stp-corner b{color:#fff;font-variant-numeric:tabular-nums}
.stp-readouts{margin:12px 0 0}
.stp-readouts div{display:flex;justify-content:space-between;gap:14px;
  padding:5px 2px;border-bottom:1px solid rgba(255,255,255,.07)}
.stp-readouts dt{color:#9a9a94}.stp-readouts dd{margin:0;color:#fff;text-align:right;
  font-variant-numeric:tabular-nums}
.stp-dirty{color:#ffb3ab;margin:12px 0 0}
.stp-warnings{margin:12px 0 0;padding-left:18px;color:#f5c542;line-height:1.5}
.stp-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:none;
  padding:10px 18px;border-top:1px solid #333331;background:#1b1b1b}
.stp-btn{background:#252525;border:1px solid #3a3a3a;color:#e8e8e6;font:inherit;
  font-weight:700;letter-spacing:.06em;padding:9px 16px;cursor:pointer}
.stp-btn:hover{background:#333331;color:#fff}
.stp-apply{background:#bf0709;border-color:#bf0709;color:#fff;margin-left:auto;padding:9px 30px}
.stp-apply:hover{background:#e10600}
.stp-presets{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.stp-select,.stp-input{background:#101114;border:1px solid #3a3a3a;color:#e8e8e6;
  font:inherit;padding:8px}
.stp-input{width:130px}
.stp-notice{color:#9a9a94;min-width:0}
@media (max-width:820px){
  .stp-body{flex-direction:column;overflow-y:auto}
  .stp-panel,.stp-status{flex:none;max-width:none;overflow:visible}
  .stp-headmeta{display:none}
  .stp-summary-bar{gap:10px 14px}
  .stp-stat{min-width:78px}
  .stp-stat-gears{margin-left:0;max-width:none}
  .stp-value{min-width:104px}
}`;
