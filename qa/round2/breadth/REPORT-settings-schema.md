# Round-2 T8-A5 — Settings schema + defaults audit

Scope honoured: edited only `src/core/settings.js`, `tests/settings.test.js`
(new), and this report. No git. Ran only `node --test tests/settings.test.js`
— **16/16 pass**.

Sources read: `recon/FIDELITY.md` Top-30 #11–13, `recon/ui/settings-deep.md`
(§1.3 FOV, §2 audio, §3 controls, §4 assists, §6 general),
`recon/physics/assists-levels-deep.md` §3 (preset core), `recon/ui/audit-settings.md`
P2-9 (unknown keys dropped), plus the live `settingsScreen.js` breadth spec
and every `settings.*` key other modules read/write.

## 1. Assist preset inconsistency (FIDELITY #11) — single source exported

`src/core/settings.js` now exports the one canonical matrix:

- `ASSIST_PRESETS` (deep-frozen) — `{gamer, racer, pro}`, each
  `{label, abs, tc, absMode, tcMode, autoGear, autoClutch, autoBlip,
  idealLine, stability, damage, fuelConsumption, tyreWear, tyreBlankets,
  slipstream, penalties}`. **Stability: Gamer 1.0 (100%), Racer 0.5 (50%),
  Pro 0** per assists-levels-deep §3. Gamer ABS/TC `on` + all aids on;
  Racer ABS/TC `factory`, manual gear, auto clutch/blip; Pro aids off with
  factory ABS/TC retained (`abs/tc` booleans `true`, synced to
  `mode !== 'off'` for game.js/physics/select.js). Non-core cells
  (ideal line/damage/fuel/wear/blankets) are the existing settingsScreen
  matrix — recon marks them inferred, and the code comment says so.
- `ASSIST_PRESET_IDS` (`custom|gamer|racer|pro`),
  `assistPresetValues(id)` (fresh copy, no label),
  `applyAssistPreset(target, id)` (in-place, syncs booleans + `preset`),
  `assistPresetFor(assists)` (exact matrix match else `'custom'`).
- `DEFAULT_SETTINGS.assists` is now built from `assistPresetValues('racer')`
  + `preset:'racer'` + multipliers, so the default cannot drift from the
  preset again. `validateSettings` re-derives `assists.preset` from the
  rows (rows win over a stored id; preset-only input `{preset:'gamer'}`
  applies the preset; multipliers never flip preset→Custom).

**Not fixed here (files outside my scope) — exact follow-ups:**
- `src/ui/select.js:90-93` still declares its own wrong matrix
  (Gamer stability 0.5, Racer 0.25, Pro `abs/tc:false`). Replace with
  `import { ASSIST_PRESETS } from '../core/settings.js'` — shape is
  compatible (`label/abs/tc/autoGear/stability` all present); note Pro
  `abs/tc` become `true` (factory), which is the FIDELITY #12 fix. Its
  4-field `settings.assists = {abs,tc,autoGear,stability}` writes
  (lines ~290, ~1401) should use `applyAssistPreset(settings.assists, id)`
  so the full matrix + `preset` persist.
- `src/ui/settingsScreen.js:42-63` matrix already matches the canonical
  values; it can now import `ASSIST_PRESETS`/`assistPresetFor` and delete
  its copy + `activePreset`.

## 2. FOV + quality defaults (already correct, now locked by tests)

- `fov: 56` vertical degrees; validation now `clampInt` 10–120 (slider
  step 1; was float clamp). Junk → 56, numeric strings accepted.
- `quality: 'medium'` default. Added defensive derivation: if `quality`
  is absent/invalid but `video.worldDetail` was set, tier derives via the
  settingsScreen `QUALITY_BY_WORLD` map instead of resetting to medium.

## 3. Schema for all new breadth rows teammates added

Defaults/ranges copied exactly from the UI specs so rows persist via
`saveSettings` with no sidecar:

- Top level: `muted:false` (Options Mute row / game M key),
  `shadows:true` (game.js gate; kept in sync with A3's `video.shadows`,
  explicit top-level wins), photo-mode keys photoMode.js already
  reads/writes (`photoFov:null`=unset→driving-FOV fallback, clamped
  15–110 when set; `photoRoll` ±60; `photoGrid/photoLetterbox` bool;
  `photoCaptureScale` 1|2; `photoFlySpeed` 1–80).
- `assists.damageMultiplier` 1 [0,2], `fuelMultiplier` 1 [0,3],
  `tyreWearMultiplier` 1 [0,3] (settingsScreen multiplier rows).
- `input.*` Advanced breadth (26 keys, table-driven
  `INPUT_BREADTH_NUMERIC/BOOLEAN`): deadzones (steer/throttle/brake
  0–0.5, trigger 0–0.4 dflt 0.05), `triggerSaturation` 0.5–1 dflt 0.98,
  `speedSensitivity/steerFilter` 0–1, `brakeGamma/throttleGamma` 0.2–3,
  `pedalRate` 0.5–2, `oppositeLockSpeed` 0.5–5 dflt 2.5,
  `steerReturnRate` 0.5–4 dflt 1.8, `wheelRotation` 180–1080 dflt 900,
  FFB percents (`ffbGain` 0–150 dflt 100, `ffbDamper` dflt 100,
  filter/minForce/kerb/road/slip/abs 0–100 dflt 0), booleans
  `ffbInvert/ffbEnhancedUndersteer/ffbHalfRate/mousePedals` false,
  `combineKeyboard` true.
- Merged with concurrent T8-A3 additions already in the file (video CM
  extras, `general.showDriverNames/uiModules`, `minimap`): removed a
  duplicate `minimap` default my patch briefly created, added
  `minimap.sectorColors:true`, flat `minimapSize/Opacity/RotationMode`
  aliases fold into nested `minimap` (flat px size → multiplier; nested
  size clamped 0.5–1.5, opacity 0.2–1), unknown boolean
  `general.uiModules.<futureApp>` ids preserved, `hud:false` alias folds
  into `showHud` (hud.js AND-gate semantics). Aliases are consumed, never
  persisted alongside canonical keys.

**Sidecar now deletable:** `settingsScreen.js` `webac.settings.breadth2.v1`
+ `BREADTH_SPEC`/`saveBreadth` (its own comment says delete once
settings.js gains the fields — it has, with identical defaults/ranges).
Left in place only because that file is outside my scope; it is harmless
(live value wins) but should be removed by its owner.

## 4. Defensive merge (audit-settings P2-9)

`validateSettings` previously **dropped unknown keys**, so any UI row
added ahead of its schema field silently failed to persist. Now:

- Known fields: unchanged strict validation/clamping; partial nested
  objects keep defaults; junk input → complete defaults; never throws.
- Unknown keys (top level and inside assists/video/profile/general/
  input/minimap/lastConfig) are **preserved in bounded JSON-safe form**:
  primitives, strings ≤512 chars, arrays ≤64, plain objects to depth 4,
  ≤128 unknown keys total; `__proto__/constructor/prototype`, functions,
  symbols, bigint, NaN/Infinity and cycles dropped (no prototype
  pollution — tested). When a row graduates into the schema, strict
  validation takes over automatically.
- Unknown `bindings.<action>` kept only with a valid, still-unused key
  code, preserving the one-key-per-action invariant.

Trade-off, deliberate: a renamed/removed row's old key now lingers in
storage (bounded) instead of being cleaned. Acceptable vs. silently
losing live rows; a future schema-version bump can prune.

## 5. Tests

`tests/settings.test.js` (new, 16 tests): preset SC values + matrix core +
frozen, default==Racer, apply/derive/Custom, preset-only vs rows-win,
FOV 56/10–120/step-1, quality medium + worldDetail derivation,
validate(defaults) identity + no default mutation, breadth
defaults/clamps (muted, multipliers, input, photo/minimap/shadows,
aliases), partial-merge, unknown-row persistence through save/load,
sanitisation (pollution/cycles/functions/bounds), unknown bindings,
junk-input completeness.

## Remaining / for coordinator

1. select.js + settingsScreen.js import `ASSIST_PRESETS` (above) — until
   then the select screen still applies wrong stability values.
2. Delete breadth2 sidecar in settingsScreen.js.
3. FFB/deadzone/gamma input rows and assist multipliers persist but have
   no physics/input consumer yet (pre-existing; noted in settingsScreen).
