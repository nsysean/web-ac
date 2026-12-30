import test from 'node:test';
import assert from 'node:assert/strict';
import '../qa/reviewers/fast-circuit/register-three.mjs';

const THREE = await import('three');
const { buildTrack } = await import('../src/world/track.js');
const { buildCarMesh, syncCarMesh, disposeCarMesh } = await import('../src/world/carMesh.js');
const { CameraRig } = await import('../src/core/cameras.js');
const { Game } = await import('../src/core/game.js');
const { CARS } = await import('../src/data/cars.js');
const { TRACKS } = await import('../src/data/tracks.js');
const { DEFAULT_SETTINGS, assistPresetValues } = await import('../src/core/settings.js');
const { Vehicle } = await import('../src/physics/vehicle.js');
const { surfaceGrip } = await import('../src/physics/tyres.js');
const setupPhysics = await import('../src/physics/setup.js');
const { ReplayPlayer } = await import('../src/race/replay.js');

const spa = TRACKS.find(t => t.id === 'spa-francorchamps');
const bmw = CARS.find(c => c.id === 'bmw-z4-gt3');
const noop = () => {};

function disposalCount(resource) {
  let count = 0;
  resource.addEventListener('dispose', () => count++);
  return () => count;
}

function gameFor(preset = 'racer') {
  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.assists = { ...assistPresetValues(preset), preset };
  settings.quality = 'low';
  settings.camera = 'chase';
  return Object.assign(Object.create(Game.prototype), {
    settings, cameraMode: settings.camera, _cameraPreference: settings.camera,
    audio: {}, input: {}, renderer: {},
    _disabled: new Set(), _setupPhysics: setupPhysics, _raceToken: 0,
    _focus: new THREE.Vector3(), playerIndex: 0, entries: [],
    _newScene() { this.scene = new THREE.Scene(); },
    _storedSetup: () => null, applyQuality: noop, _emit: noop, _applyVolumes: noop,
  });
}

test('ideal line resources are released exactly once', () => {
  const track = buildTrack(spa, new THREE.Scene(), { quality: 'low', idealLine: true });
  const line = track.idealLineMesh;
  const geometry = disposalCount(line.geometry);
  const material = disposalCount(line.material);
  track.dispose();
  track.dispose();
  assert.equal(geometry(), 1);
  assert.equal(material(), 1);
  assert.equal(line.parent, null);
});

test('wheel spin follows signed replay time including pause and 5x', () => {
  const mesh = buildCarMesh(bmw, '#ffffff', { proceduralOnly: true, quality: 'low' });
  const wheel = mesh.userData.wheels[0];
  const spin = dt => {
    const before = wheel.rotation.x;
    syncCarMesh(mesh, { wheelSpin: [60, 60, 60, 60] }, dt);
    return wheel.rotation.x - before;
  };
  const normal = spin(1 / 60);
  assert.equal(normal, -1);
  assert.equal(spin(0), 0);
  assert.equal(spin(-1 / 60), -normal);
  assert.equal(spin(5 / 60), 5 * normal);
  assert.equal(spin(0.2), 12 * normal);
  disposeCarMesh(mesh);
});

test('cached blob shadow survives car and scene disposal', () => {
  const ctx = {
    beginPath: noop, roundRect: noop, fill: noop, save: noop, restore: noop,
    translate: noop, scale: noop, arc: noop, createRadialGradient: () => ({ addColorStop: noop }),
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const build = () => buildCarMesh(bmw, '#ffffff', { proceduralOnly: true, quality: 'low' });
    const first = build();
    const second = build();
    const map = first.getObjectByName('blobShadow').material.map;
    assert.equal(second.getObjectByName('blobShadow').material.map, map);
    for (const key of ['shared', '__shared', '__sharedTexture']) assert.equal(map.userData[key], true);
    const count = disposalCount(map);
    disposeCarMesh(first);
    gameFor()._disposeObject(second);
    assert.equal(count(), 0);
  } finally {
    delete globalThis.document;
  }
});

for (const [name, dispose] of [['disposeCarMesh', disposeCarMesh], ['Game._disposeObject', mesh => gameFor()._disposeObject(mesh)]]) {
  test(name + ' preserves shared textures and releases owned maps', () => {
    const root = new THREE.Group();
    const counts = ['__shared', '__sharedTexture', null].map(key => {
      const map = new THREE.Texture();
      if (key) map.userData[key] = true;
      root.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map })));
      return disposalCount(map);
    });
    dispose(root);
    assert.deepEqual(counts.map(read => read()), [0, 0, 1]);
  });
}

test('CameraRig releases mirror meshes, material arrays and render target once', () => {
  const rig = new CameraRig(new THREE.PerspectiveCamera());
  rig.setVirtualMirror(true);
  rig._lastState = { x: 0, z: 0, heading: 0 };
  const renderer = {
    getSize: v => v.set(1280, 720), getRenderTarget: () => null,
    getViewport: v => v, getScissor: v => v, getScissorTest: () => false,
    setRenderTarget: noop, setViewport: noop, setScissor: noop, setScissorTest: noop, render: noop,
  };
  assert.equal(rig.renderMirror(renderer, new THREE.Scene()), true);
  const { quadScene, rt } = rig._mirror;
  const border = quadScene.children[0];
  border.material = [border.material, new THREE.MeshBasicMaterial()];
  const counts = [rt, ...quadScene.children.flatMap(m => [m.geometry, m.material].flat())].map(disposalCount);
  rig.dispose();
  rig.dispose();
  assert.equal(rig._mirror, null);
  assert.equal(quadScene.children.length, 0);
  for (const read of counts) assert.equal(read(), 1);
});

function buildRace(preset) {
  const game = gameFor(preset);
  game.config = game._normalizeConfig({ mode: 'practice', trackId: spa.id, carId: 'ferrari-312t', opponents: 0 });
  game._buildRace(game.config);
  return game;
}

for (const preset of ['racer', 'pro', 'gamer']) {
  test('Game builds the Ferrari 312T with ' + preset + ' assists', () => {
    const game = buildRace(preset);
    const { vehicle } = game.player;
    assert.equal(game.player.carId, 'ferrari-312t');
    const expected = assistPresetValues(preset);
    for (const key of ['absMode', 'tcMode', 'tyreBlankets', 'fuelConsumption', 'damage', 'tyreWear', 'autoGear', 'stability']) {
      assert.equal(vehicle.assists[key], expected[key], key);
    }
    assert.equal(vehicle.assists.abs, preset === 'gamer');
    assert.equal(vehicle.assists.tc, preset === 'gamer');
    assert.equal(vehicle.state.tyreTemp, preset === 'pro' ? 30 : 92);
  });
}

test('factory BMW assists respect zero TC and ABS setup levels', () => {
  const game = gameFor();
  const vehicle = new Vehicle(bmw, game.settings.assists);
  assert.ok(vehicle.assists.abs && vehicle.assists.tc);
  game._applySetupToVehicle({ vehicle, carDef: bmw }, { tc: 0, abs: 0 });
  assert.equal(vehicle.assists.abs, false);
  assert.equal(vehicle.assists.tc, false);
});

test('Spa menu car sits at start line elevation', () => {
  const game = gameFor();
  game._buildMenuScene(spa, bmw);
  assert.ok(Math.abs(game.menuCarState.y - 54.8) < 0.5, String(game.menuCarState.y));
});

test('exposure change preserves the runtime camera', () => {
  const game = gameFor();
  const mode = game.cycleCamera();
  assert.equal(mode, 'cockpit');
  game.applySettings({ video: { exposure: 110 } });
  assert.equal(game.cameraMode, mode);
});

test('wet surfaces carry authoritative grip with only one weather adjustment', () => {
  const game = gameFor();
  game.config = { weather: 'rain' };
  game.environment = { wetness: 1, gripFactor: 0.72 };
  game.track = { sampleSurface: x => x ? { surface: 'kerb', grip: 0.95 } : { surface: 'asphalt', grip: 1 } };
  const road = game._surfaceAt(0, 0, {});
  const kerb = game._surfaceAt(1, 0, {});
  for (const surface of [road, kerb]) {
    assert.equal(surface.gripAuthoritative, true);
    assert.equal(surface.wetness, 1);
  }
  assert.equal(road.grip, 0.72);
  assert.equal(kerb.grip, 0.95 * 0.72);
  const vehicle = new Vehicle(bmw, game.settings.assists);
  vehicle.step(1 / 120, {}, road);
  assert.equal(vehicle.state.surfaceGrip, road.grip);
  vehicle.step(1 / 120, {}, kerb);
  const relativeWetGrip = name => surfaceGrip(name, 1) / surfaceGrip(name, 0);
  const expected = kerb.grip * relativeWetGrip('kerb') / relativeWetGrip('asphalt');
  assert.ok(Math.abs(vehicle.state.surfaceGrip - expected) < 1e-10);
  assert.ok(vehicle.state.surfaceGrip < road.grip);
});

test('physics replay snapshot retains throttle and brake', () => {
  const game = buildRace('racer');
  game.state = 'race';
  game._stepCount = 11;
  game.player.vehicle.step = () => Object.assign(game.playerState, { throttle: 0.63, brake: 0.24 });
  game._physicsStep(1 / 120, true);
  const [snapshot] = game.replayFrames[0].states;
  assert.equal(snapshot.throttle, 0.63);
  assert.equal(snapshot.brake, 0.24);
});

const frame = t => ({ t, states: [{ x: t, z: 0, heading: 0 }, { x: t, z: 3, heading: 0 }] });
for (const [reason, data] of [
  ['unknown track', { trackId: 'unknown-track', frames: [frame(0), frame(1)] }],
  ['one frame', { frames: [frame(0)] }],
  ['arrays under states', { frames: [0, 1].map(t => ({ t, states: [[t, 0, 0]] })) }],
  ['duplicate rounded times', { frames: [frame(0), frame(0.000001), frame(1)] }],
]) {
  test('saved replay rejects ' + reason, async () => {
    const game = gameFor();
    assert.equal(await game.loadSavedReplay({ version: 1, trackId: spa.id, ...data }), false);
  });
}

function replayGame() {
  const game = gameFor();
  game.entries = [{ name: 'A' }, { name: 'B' }];
  game.replayPlayer = new ReplayPlayer({ frames: [frame(0), frame(1)] });
  game._playingSavedReplay = true;
  return game;
}

test('focusCar selects the same car in ReplayPlayer', () => {
  const game = replayGame();
  game.focusCar(1);
  assert.equal(game.replayPlayer.focusIndex, 1);
});

for (const speed of [1, -1]) {
  test('game and player pause at the same replay boundary at speed ' + speed, () => {
    const game = replayGame();
    const player = game.replayPlayer;
    const t = speed > 0 ? 0.95 : 0.05;
    game.replay = { t, duration: 1, speed, playing: true };
    player.seek(t);
    player.setSpeed(speed);
    player.play();
    game._updateReplay(0.1);
    assert.equal(game.replay.t, speed > 0 ? 1 : 0);
    assert.equal(player.time, game.replay.t);
    assert.equal(game.replay.playing, false);
    assert.equal(player.playing, false);
  });
}
