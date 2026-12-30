// tests/settings.test.js — settings schema/defaults/merge gate (round-2 T8-A5).
//
// Headless, node:test + assert only; imports the pure settings module.
// Locks: assist preset single source (Gamer SC 100% / Racer 50% / Pro 0%,
// FIDELITY Top-30 #11), vertical FOV 56 default clamped 10-120, quality
// default medium, round-2 breadth rows (muted/input/assists multipliers),
// and the defensive merge (partial objects keep defaults, unknown future
// rows persist in bounded form, junk never throws / never pollutes).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ASSIST_PRESETS,
  ASSIST_PRESET_IDS,
  DEFAULT_SETTINGS,
  applyAssistPreset,
  assistPresetFor,
  assistPresetValues,
  loadSettings,
  resetSettings,
  saveSettings,
  validateSettings,
} from '../src/core/settings.js';

// ------------------------------------------------------------------ presets

test('presets: stability Gamer 100% / Racer 50% / Pro 0% (FIDELITY #11)', () => {
  assert.equal(ASSIST_PRESETS.gamer.stability, 1);
  assert.equal(ASSIST_PRESETS.racer.stability, 0.5);
  assert.equal(ASSIST_PRESETS.pro.stability, 0);
  assert.deepEqual([...ASSIST_PRESET_IDS], ['custom', 'gamer', 'racer', 'pro']);
});

test('presets: matrix core matches recon (all-on / factory / aids-off)', () => {
  const g = ASSIST_PRESETS.gamer;
  assert.equal(g.absMode, 'on'); assert.equal(g.tcMode, 'on');
  assert.equal(g.autoGear, true); assert.equal(g.idealLine, true);
  const r = ASSIST_PRESETS.racer;
  assert.equal(r.absMode, 'factory'); assert.equal(r.tcMode, 'factory');
  assert.equal(r.autoGear, false);
  assert.equal(r.autoClutch, true); assert.equal(r.autoBlip, true);
  const p = ASSIST_PRESETS.pro;
  // Pro: aids off but factory ABS/TC retained (not boolean-off).
  assert.equal(p.absMode, 'factory'); assert.equal(p.tcMode, 'factory');
  assert.equal(p.abs, true); assert.equal(p.tc, true);
  assert.equal(p.autoClutch, false); assert.equal(p.autoBlip, false);
  assert.equal(p.damage, 1);
  for (const preset of Object.values(ASSIST_PRESETS)) {
    assert.equal(preset.abs, preset.absMode !== 'off');
    assert.equal(preset.tc, preset.tcMode !== 'off');
    assert.ok(Object.isFrozen(preset), 'presets are frozen single source');
  }
});

test('presets: default assists ARE the Racer preset', () => {
  const { preset, damageMultiplier, fuelMultiplier, tyreWearMultiplier, ...rows }
    = DEFAULT_SETTINGS.assists;
  assert.equal(preset, 'racer');
  assert.deepEqual(rows, assistPresetValues('racer'));
  assert.equal(assistPresetFor(DEFAULT_SETTINGS.assists), 'racer');
});

test('presets: apply/derive round-trip, manual change -> custom', () => {
  for (const id of ['gamer', 'racer', 'pro']) {
    const a = applyAssistPreset({}, id);
    assert.equal(a.preset, id);
    assert.equal(assistPresetFor(a), id);
    assert.equal(validateSettings({ assists: a }).assists.preset, id);
  }
  const tweaked = applyAssistPreset({}, 'gamer');
  tweaked.stability = 0.9;
  assert.equal(assistPresetFor(tweaked), 'custom');
  assert.equal(validateSettings({ assists: tweaked }).assists.preset, 'custom');
  // Multipliers are not matrix rows: they never flip the preset.
  const withMult = { ...applyAssistPreset({}, 'pro'), damageMultiplier: 2 };
  assert.equal(validateSettings({ assists: withMult }).assists.preset, 'pro');
  // Unknown/custom apply is a no-op; junk derives custom.
  assert.deepEqual(applyAssistPreset({ stability: 0.3 }, 'custom'), { stability: 0.3 });
  assert.equal(assistPresetValues('nope'), null);
  assert.equal(assistPresetFor(null), 'custom');
});

test('presets: preset-only input applies; rows win over stored preset id', () => {
  const gamer = validateSettings({ assists: { preset: 'gamer' } }).assists;
  assert.equal(gamer.stability, 1);
  assert.equal(gamer.autoGear, true);
  assert.equal(gamer.preset, 'gamer');
  const rowsWin = validateSettings(
    { assists: { preset: 'pro', ...assistPresetValues('racer') } }).assists;
  assert.equal(rowsWin.preset, 'racer');
  assert.equal(rowsWin.stability, 0.5);
});

// ----------------------------------------------------------------- defaults

test('defaults: vertical FOV 56 clamped 10-120 step 1', () => {
  assert.equal(DEFAULT_SETTINGS.fov, 56);
  assert.equal(validateSettings({}).fov, 56);
  assert.equal(validateSettings({ fov: 5 }).fov, 10);
  assert.equal(validateSettings({ fov: 999 }).fov, 120);
  assert.equal(validateSettings({ fov: 56.6 }).fov, 57);
  assert.equal(validateSettings({ fov: 'wide' }).fov, 56);
  assert.equal(validateSettings({ fov: '70' }).fov, 70);
});

test('defaults: quality medium, derived from worldDetail only if absent', () => {
  assert.equal(DEFAULT_SETTINGS.quality, 'medium');
  assert.equal(validateSettings({}).quality, 'medium');
  assert.equal(validateSettings({ quality: 'ultra' }).quality, 'ultra');
  assert.equal(validateSettings({ quality: 'bogus' }).quality, 'medium');
  assert.equal(validateSettings({ video: { worldDetail: 'maximum' } }).quality, 'ultra');
  assert.equal(validateSettings(
    { quality: 'low', video: { worldDetail: 'maximum' } }).quality, 'low');
});

test('defaults: validate(defaults) is identity and does not mutate defaults', () => {
  assert.deepEqual(validateSettings(DEFAULT_SETTINGS), DEFAULT_SETTINGS);
  const out = validateSettings({ assists: { stability: 0.1 }, input: { ffbGain: 5 } });
  out.assists.stability = 1; out.input.ffbGain = 999; out.fov = 1;
  assert.equal(DEFAULT_SETTINGS.assists.stability, 0.5);
  assert.equal(DEFAULT_SETTINGS.input.ffbGain, 100);
  assert.equal(DEFAULT_SETTINGS.fov, 56);
});

// ------------------------------------------------------------- breadth rows

test('breadth: muted + assists multipliers default and clamp', () => {
  const d = validateSettings({});
  assert.equal(d.muted, false);
  assert.equal(d.assists.damageMultiplier, 1);
  assert.equal(d.assists.fuelMultiplier, 1);
  assert.equal(d.assists.tyreWearMultiplier, 1);
  const c = validateSettings({
    muted: true,
    assists: { damageMultiplier: 99, fuelMultiplier: -1, tyreWearMultiplier: 'x' },
  });
  assert.equal(c.muted, true);
  assert.equal(c.assists.damageMultiplier, 2);
  assert.equal(c.assists.fuelMultiplier, 0);
  assert.equal(c.assists.tyreWearMultiplier, 1);
  assert.equal(validateSettings({ muted: 'yes' }).muted, false);
});

test('breadth: input Advanced rows default to UI spec and clamp to UI ranges', () => {
  const d = validateSettings({}).input;
  assert.equal(d.triggerDeadzone, 0.05);
  assert.equal(d.triggerSaturation, 0.98);
  assert.equal(d.oppositeLockSpeed, 2.5);
  assert.equal(d.steerReturnRate, 1.8);
  assert.equal(d.wheelRotation, 900);
  assert.equal(d.ffbGain, 100);
  assert.equal(d.ffbDamper, 100);
  assert.equal(d.combineKeyboard, true);
  assert.equal(d.mousePedals, false);
  const c = validateSettings({ input: {
    steerDeadzone: 2, triggerDeadzone: 9, triggerSaturation: 0,
    brakeGamma: 99, pedalRate: 0, wheelRotation: 99999, ffbGain: 999,
    ffbKerb: -5, ffbInvert: true, combineKeyboard: 'no',
  } }).input;
  assert.equal(c.steerDeadzone, 0.5);
  assert.equal(c.triggerDeadzone, 0.4);
  assert.equal(c.triggerSaturation, 0.5);
  assert.equal(c.brakeGamma, 3);
  assert.equal(c.pedalRate, 0.5);
  assert.equal(c.wheelRotation, 1080);
  assert.equal(c.ffbGain, 150);
  assert.equal(c.ffbKerb, 0);
  assert.equal(c.ffbInvert, true);
  assert.equal(c.combineKeyboard, true); // non-boolean -> default
});

test('breadth: photo/minimap/shadows rows other modules read', () => {
  const d = validateSettings({});
  assert.equal(d.photoFov, null); // unset -> photo mode falls back to fov
  assert.equal(d.shadows, true);
  assert.deepEqual(d.minimap,
    { size: 1, opacity: 1, rotationMode: 'north', sectorColors: true });
  const c = validateSettings({
    photoFov: 999, photoRoll: -999, photoCaptureScale: 3, photoFlySpeed: 0,
    shadows: false, minimap: { size: 9, opacity: 0, rotationMode: 'heading' },
  });
  assert.equal(c.photoFov, 110);
  assert.equal(c.photoRoll, -60);
  assert.equal(c.photoCaptureScale, 1);
  assert.equal(c.photoFlySpeed, 1);
  assert.equal(c.shadows, false);
  assert.equal(c.video.shadows, false); // kept in sync
  assert.equal(c.minimap.size, 1.5);
  assert.equal(c.minimap.opacity, 0.2);
  assert.equal(c.minimap.rotationMode, 'heading');
  // Flat minimap aliases fold in (px size -> multiplier), not persisted.
  const flat = validateSettings({ minimapSize: 270, minimapOpacity: 0.5 });
  assert.equal(flat.minimap.size, 1.5);
  assert.equal(flat.minimap.opacity, 0.5);
  assert.equal('minimapSize' in flat, false);
  // hud alias folds into showHud.
  assert.equal(validateSettings({ hud: false }).showHud, false);
  assert.equal('hud' in validateSettings({ hud: false }), false);
});

// -------------------------------------------------------------------- merge

test('merge: partial nested objects keep defaults for omitted fields', () => {
  const out = validateSettings({
    assists: { stability: 0.25 },
    input: { ffbGain: 120 },
    video: { vsync: true },
    bindings: { throttle: 'ArrowUp' },
    lastConfig: { laps: 9 },
  });
  assert.equal(out.assists.stability, 0.25);
  assert.equal(out.assists.absMode, 'factory');
  assert.equal(out.assists.preset, 'custom');
  assert.equal(out.input.ffbGain, 120);
  assert.equal(out.input.method, DEFAULT_SETTINGS.input.method);
  assert.equal(out.video.vsync, true);
  assert.equal(out.video.msaa, DEFAULT_SETTINGS.video.msaa);
  assert.equal(out.bindings.throttle, 'ArrowUp');
  assert.equal(out.bindings.brake, DEFAULT_SETTINGS.bindings.brake);
  assert.equal(out.lastConfig.laps, 9);
  assert.equal(out.lastConfig.opponents, DEFAULT_SETTINGS.lastConfig.opponents);
});

test('merge: unknown future rows persist (bounded), known keys still win', () => {
  const out = validateSettings({
    futureRow: 3,
    futurePanel: { enabled: true, level: 2 },
    input: { newSlider: 0.7 },
    assists: { newAssist: true },
    fov: 999, // known key: clamped, not preserved verbatim
  });
  assert.equal(out.futureRow, 3);
  assert.deepEqual(out.futurePanel, { enabled: true, level: 2 });
  assert.equal(out.input.newSlider, 0.7);
  assert.equal(out.assists.newAssist, true);
  assert.equal(out.fov, 120);
  // Round-trips through save/load (in-memory backend under Node).
  try {
    saveSettings(out);
    const loaded = loadSettings();
    assert.equal(loaded.futureRow, 3);
    assert.equal(loaded.input.newSlider, 0.7);
    assert.equal(loaded.assists.preset, 'racer');
  } finally {
    resetSettings();
  }
});

test('merge: unknown data is sanitised — no pollution, cycles, or functions', () => {
  const cyclic = { a: 1 };
  cyclic.self = cyclic;
  const out = validateSettings(JSON.parse(
    '{"__proto__":{"polluted":1},"constructor":{"x":1},"ok":2}'));
  assert.equal({}.polluted, undefined);
  assert.equal(out.ok, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(out, '__proto__'), false);
  const cyc = validateSettings({ cyclic, fn: () => 1, big: 10n, nan: NaN });
  assert.deepEqual(cyc.cyclic, { a: 1 });
  assert.equal('fn' in cyc, false);
  assert.equal('big' in cyc, false);
  assert.equal('nan' in cyc, false);
  // Long strings / huge arrays are bounded.
  const bounded = validateSettings({
    s: 'x'.repeat(5000), arr: Array.from({ length: 500 }, (_, i) => i),
  });
  assert.equal(bounded.s.length, 512);
  assert.equal(bounded.arr.length, 64);
});

test('merge: unknown binding action kept only if code valid and unused', () => {
  const out = validateSettings({ bindings: {
    wipers: 'KeyV', // new action, free code -> kept
    indicators: 'KeyH', // duplicates horn default -> dropped
    broken: 'not a code!', // invalid code -> dropped
  } });
  assert.equal(out.bindings.wipers, 'KeyV');
  assert.equal('indicators' in out.bindings, false);
  assert.equal('broken' in out.bindings, false);
  const codes = Object.values(out.bindings);
  assert.equal(new Set(codes).size, codes.length, 'one key per action');
});

test('merge: junk input never throws and yields complete defaults', () => {
  for (const junk of [null, undefined, 42, 'nope', [], { assists: 'x' },
    { input: [1] }, { video: null }, { bindings: 7 }, { minimap: 'x' }]) {
    const out = validateSettings(junk);
    assert.equal(out.fov, 56);
    assert.equal(out.quality, 'medium');
    assert.equal(out.assists.preset, 'racer');
    assert.equal(out.input.ffbGain, 100);
    assert.ok(out.bindings.throttle);
  }
});
