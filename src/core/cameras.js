// cameras.js — CameraRig: chase / chaseFar / cockpit / hood / bumper / tv / orbit.
//
// Conventions (CONTRACT.md + team brief):
//   heading 0 = -Z, forward = (sin h, -cos h) in XZ, right = (cos h, sin h).
//   Car nose points along local -Z, so a local point (lx, ly, lz) maps to
//   world = carPos + right*lx + up*ly - forward*lz.
//   State: { x, z, heading, vx, vz, speedKmh, steeringAngle, lookBack?,
//            gLat?, gLong? }  (metres, radians, m/s, km/h)
//   Track (optional): pointAt(progress 0..1), sampleSurface(x, z).
//
// Feel notes: the smoothed camera position / look target are kept internally
// and shake is applied only to the rendered transform, so shake never feeds
// back into the smoothing (no jitter build-up). Chase heading is angle-damped
// separately from position, which gives drift visibility without lag-spin.

import * as THREE from 'three';

export const CAMERA_MODES = ['chase', 'chaseFar', 'cockpit', 'hood', 'bumper', 'tv'];
export const ALL_CAMERA_MODES = [...CAMERA_MODES, 'orbit'];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

// Exponential damping factor: frame-rate independent, never overshoots.
const dampT = (lambda, dt) => 1 - Math.exp(-lambda * dt);

function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
const dampAngle = (a, b, lambda, dt) => a + wrapPi(b - a) * dampT(lambda, dt);

// Normalise whatever track.pointAt() returns into {x, y, z} or null.
// Accepts Vector3-like, {position|point:{...}}, or [x,z] / [x,y,z].
function asPoint(p) {
  if (!p) return null;
  if (Array.isArray(p)) {
    if (p.length >= 3) return { x: finite(p[0]), y: finite(p[1]), z: finite(p[2]) };
    if (p.length === 2) return { x: finite(p[0]), y: 0, z: finite(p[1]) };
    return null;
  }
  const q = p.position || p.point || p;
  if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return null;
  return { x: q.x, y: finite(q.y), z: q.z };
}

export class CameraRig {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {{fov?:number, mode?:string, orbitRadius?:number,
   *          effects?:object}} [opts]
   */
  constructor(camera, opts = {}) {
    this.camera = camera;
    this.baseFov = clamp(finite(opts.fov, 60) || 60, 30, 110);
    this.mode = ALL_CAMERA_MODES.includes(opts.mode) ? opts.mode : 'chase';
    this.orbitRadius = clamp(finite(opts.orbitRadius, 7) || 7, 3, 30);

    // Internal smoothed transform (shake-free).
    this._pos = new THREE.Vector3(0, 3, 8);
    this._look = new THREE.Vector3(0, 1, 0);
    this._fov = this.baseFov;
    this._chaseHeading = 0; // damped heading the chase cam sits behind
    this._lookBackBlend = 0; // 0 = forward view, 1 = looking back
    this._time = 0;
    this._snap = true; // next update places the camera instantly
    this._appliedMode = null;
    this._lastState = null;
    this._lastCarPos = null; // {x,z} for teleport detection
    this._prevVx = 0;
    this._prevVz = 0;
    this._gLat = 0;
    this._gLong = 0;
    this._shakeImpulse = 0;
    this._orbitAngle = 0;
    this._orbitRadiusCur = this.orbitRadius;

    // TV trackside cameras (built lazily per track object).
    this._tvTrack = null;
    this._tvCams = []; // [{pos:Vector3, progress}]
    this._tvIndex = -1;
    this._tvDwell = 0;
    this._tvFallback = null; // Vector3 when no track.pointAt is available

    // Scratch vectors (no per-frame allocation).
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();

    // Team API: cameraEffects.js -> CameraEffects{update(dt,speedKmh,gLat,
    // gLong)->{shakeX,shakeY,fovKick}, addShake(amount)}. Loaded lazily so a
    // missing/late module can never break the rig; internal shake covers
    // the gap. An instance may also be injected via opts.effects.
    this.effects = opts.effects || null;
    if (!this.effects) {
      import('./cameraEffects.js')
        .then((m) => {
          if (m && m.CameraEffects && !this.effects) this.effects = new m.CameraEffects();
        })
        .catch(() => { /* internal shake fallback stays active */ });
    }
  }

  setMode(m) {
    if (!ALL_CAMERA_MODES.includes(m) || m === this.mode) {
      if (ALL_CAMERA_MODES.includes(m)) this.mode = m;
      return this.mode;
    }
    this.mode = m;
    this._snap = true; // AC-style hard cut between cameras
    this._tvDwell = 0;
    if (m === 'orbit' && this._lastState) {
      // Start the orbit where the camera already is: no jump on entry.
      const dx = this._pos.x - this._lastState.x;
      const dz = this._pos.z - this._lastState.z;
      if (dx * dx + dz * dz > 0.25) this._orbitAngle = Math.atan2(dx, dz);
    }
    return this.mode;
  }

  cycleMode() {
    const i = CAMERA_MODES.indexOf(this.mode);
    // From orbit (menu) cycling drops into chase; otherwise step the list.
    return this.setMode(i < 0 ? 'chase' : CAMERA_MODES[(i + 1) % CAMERA_MODES.length]);
  }

  setFov(deg) {
    if (Number.isFinite(deg)) this.baseFov = clamp(deg, 30, 110);
    return this.baseFov;
  }

  /** Impact / kerb thump. Forwarded to CameraEffects when present. */
  addShake(amount) {
    const a = clamp(finite(amount), 0, 2);
    if (this.effects && typeof this.effects.addShake === 'function') {
      try { this.effects.addShake(a); } catch { /* ignore */ }
    }
    this._shakeImpulse = clamp(this._shakeImpulse + a, 0, 2);
  }

  /** Snap behind/inside the car (race start, respawn, teleport). */
  reset(state) {
    if (state) this._lastState = state;
    this._lookBackBlend = 0;
    this._shakeImpulse = 0;
    this._tvIndex = -1;
    this._tvFallback = null;
    this._fov = this.baseFov;
    this._snap = true;
    if (this._lastState) {
      this._chaseHeading = finite(this._lastState.heading);
      this._lastCarPos = { x: finite(this._lastState.x), z: finite(this._lastState.z) };
      // Place immediately so even a paused first frame is framed correctly.
      this.update(1 / 60, this._lastState, null, null);
    }
  }

  /**
   * @param {number} dt seconds (clamped internally)
   * @param {object} state vehicle state (see header)
   * @param {object} [track] may expose pointAt(progress) / sampleSurface(x,z)
   * @param {THREE.Object3D} [carGroup] fallback pose source
   */
  update(dt, state, track = null, carGroup = null) {
    if (!this.camera) return;
    dt = clamp(finite(dt, 1 / 60), 0, 0.05);
    if (dt === 0) dt = 1 / 240; // keep damping maths well-defined when paused-stepping
    this._time += dt;

    const s = this._normaliseState(state, carGroup);
    if (!s) return;
    this._lastState = s;

    // External code may assign rig.mode directly; treat it like setMode().
    if (this._appliedMode !== this.mode) {
      if (this._appliedMode !== null) this._snap = true;
      this._appliedMode = this.mode;
    }

    // Teleport / respawn detection: never swoop across the map.
    if (this._lastCarPos) {
      const dx = s.x - this._lastCarPos.x;
      const dz = s.z - this._lastCarPos.z;
      if (dx * dx + dz * dz > 25 * 25) {
        this._snap = true;
        this._chaseHeading = s.heading;
        this._tvIndex = -1;
        this._tvFallback = null;
      }
    }
    this._lastCarPos = { x: s.x, z: s.z };

    this._updateG(s, dt);

    // lookBack eases around the side of the car instead of cutting through it.
    const lbTarget = s.lookBack && this.mode !== 'tv' && this.mode !== 'orbit' ? 1 : 0;
    this._lookBackBlend = this._snap
      ? lbTarget
      : lerp(this._lookBackBlend, lbTarget, dampT(7, dt));
    if (Math.abs(this._lookBackBlend - lbTarget) < 0.001) this._lookBackBlend = lbTarget;

    let fovTarget = this.baseFov;
    let shakeScale = 0.5;
    let roll = 0;

    switch (this.mode) {
      case 'cockpit':
        ({ fovTarget, shakeScale, roll } = this._cockpit(dt, s));
        break;
      case 'hood':
        ({ fovTarget, shakeScale } = this._rigid(dt, s, 0, 1.05, -1.55, 0.92));
        break;
      case 'bumper':
        ({ fovTarget, shakeScale } = this._rigid(dt, s, 0, 0.45, -2.05, 0.38));
        break;
      case 'tv':
        ({ fovTarget, shakeScale } = this._tv(dt, s, track));
        break;
      case 'orbit':
        ({ fovTarget, shakeScale } = this._orbit(dt, s));
        break;
      case 'chaseFar':
        ({ fovTarget, shakeScale, roll } = this._chase(dt, s, true));
        break;
      case 'chase':
      default:
        this.mode = this.mode === 'chaseFar' ? 'chaseFar' : 'chase';
        ({ fovTarget, shakeScale, roll } = this._chase(dt, s, false));
        break;
    }

    // ---- effects: shake + FOV kick (team module, internal fallback) ----
    let shakeX = 0;
    let shakeY = 0;
    let fovKick = 0;
    if (this.effects && typeof this.effects.update === 'function') {
      try {
        const fx = this.effects.update(dt, s.speedKmh, this._gLat, this._gLong) || {};
        shakeX = clamp(finite(fx.shakeX), -0.5, 0.5);
        shakeY = clamp(finite(fx.shakeY), -0.5, 0.5);
        fovKick = clamp(finite(fx.fovKick), -5, 15);
      } catch { /* fall through to internal shake */ }
    }
    if (this._shakeImpulse > 0.001) {
      // Deterministic multi-sine thump (no per-frame random jitter).
      const t = this._time;
      const a = this._shakeImpulse * 0.06;
      shakeX += Math.sin(t * 61.7) * a + Math.sin(t * 37.3 + 1.7) * a * 0.6;
      shakeY += Math.cos(t * 53.9 + 0.6) * a + Math.sin(t * 43.1) * a * 0.6;
      this._shakeImpulse *= Math.exp(-6 * dt);
    }
    shakeX *= shakeScale;
    shakeY *= shakeScale;

    // ---- FOV (damped; TV zoom arrives via fovTarget) ----
    const fovGoal = clamp(fovTarget + fovKick, 8, 120);
    this._fov = this._snap ? fovGoal : lerp(this._fov, fovGoal, dampT(2.6, dt));
    if (Math.abs(this.camera.fov - this._fov) > 0.01) {
      this.camera.fov = this._fov;
      this.camera.updateProjectionMatrix();
    }

    // ---- write rendered transform (internal state stays shake-free) ----
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    const rx = Math.cos(s.heading);
    const rz = Math.sin(s.heading);
    this.camera.position.set(
      this._pos.x + rx * shakeX,
      Math.max(this._pos.y + shakeY, this.mode === 'bumper' ? 0.22 : 0.35),
      this._pos.z + rz * shakeX,
    );
    this.camera.up.set(0, 1, 0);
    this._v1.set(
      this._look.x + rx * shakeX * 0.4,
      this._look.y + shakeY * 0.4,
      this._look.z + rz * shakeX * 0.4,
    );
    // Guard against lookAt degenerating if look == position.
    if (this._v1.distanceToSquared(this.camera.position) < 1e-6) {
      this._v1.set(this.camera.position.x + fx, this.camera.position.y, this.camera.position.z + fz);
    }
    this.camera.lookAt(this._v1);
    if (roll) this.camera.rotateZ(roll);

    this._snap = false;
  }

  // ------------------------------------------------------------------ modes

  _chase(dt, s, far) {
    const speedT = clamp(s.speedKmh / 260, 0, 1); // 0..1 across the speed range
    const dist = far ? 11.5 + speedT * 4.5 : 7.2 + speedT * 3.4;
    const height = far ? 4.0 + speedT * 1.1 : 2.55 + speedT * 0.75;

    // Chase heading lags the car a little: in a drift you see the car's
    // flank; at parking speeds / in reverse it barely moves (no spin).
    const signedSpeed = s.vx * Math.sin(s.heading) + s.vz * -Math.cos(s.heading);
    const headingLambda = (far ? 2.0 : 2.9) * clamp(Math.abs(signedSpeed) / 6, 0.12, 1);
    if (this._snap) this._chaseHeading = s.heading;
    else if (signedSpeed > -1.5) {
      this._chaseHeading = dampAngle(this._chaseHeading, s.heading, headingLambda, dt);
    }

    // Swing around the side for look-back.
    const camHeading = this._chaseHeading + this._lookBackBlend * Math.PI;
    const cfx = Math.sin(camHeading);
    const cfz = -Math.cos(camHeading);
    const crx = Math.cos(camHeading);
    const crz = Math.sin(camHeading);

    // Slight lateral offset against lateral slide, so the car stays framed
    // (and readable) mid-drift instead of sliding out of shot.
    const latVel = s.vx * Math.cos(s.heading) + s.vz * Math.sin(s.heading);
    const lateral = clamp(-latVel * 0.10, -1.1, 1.1) * (1 - this._lookBackBlend);

    const desired = this._v2.set(
      s.x - cfx * dist + crx * lateral,
      height,
      s.z - cfz * dist + crz * lateral,
    );

    // Look ahead of the car (more at speed); when looking back, look past
    // the car at what's behind it.
    const ahead = (far ? 5 : 3.5) + speedT * 9;
    const lookDir = 1 - this._lookBackBlend * 2; // +1 forward, -1 backward
    const look = this._v3.set(
      s.x + Math.sin(s.heading) * ahead * lookDir,
      1.05,
      s.z - Math.cos(s.heading) * ahead * lookDir,
    );

    if (this._snap) {
      this._pos.copy(desired);
      this._look.copy(look);
    } else {
      // Position damping is stiff (the heading lag already provides the
      // softness); look damping is stiffer still to avoid swimming.
      this._pos.lerp(desired, dampT(far ? 7 : 9, dt));
      this._look.lerp(look, dampT(11, dt));
    }
    this._pos.y = Math.max(this._pos.y, 0.5); // never under the ground

    return {
      fovTarget: this.baseFov + speedT * (far ? 6 : 10),
      shakeScale: far ? 0.35 : 0.55,
      roll: clamp(-this._gLat * 0.010, -0.035, 0.035),
    };
  }

  _cockpit(dt, s) {
    // Driver eye, left-hand drive: local (-0.36, 1.12, +0.15).
    this._localToWorld(s, -0.36, 1.12, 0.15, this._pos);

    // Tiny speed-scaled vibration (deterministic sines, ~mm amplitude).
    const vib = clamp(s.speedKmh / 220, 0, 1) * 0.006;
    if (vib > 0) {
      this._pos.y += Math.sin(this._time * 47.3) * vib + Math.sin(this._time * 31.7 + 1.3) * vib * 0.7;
    }

    // Look forward, leaning into steering; look-back rotates the gaze 180°.
    const steer = clamp(finite(s.steeringAngle), -0.7, 0.7);
    const gaze = s.heading + this._lookBackBlend * Math.PI + steer * 0.22 * (1 - this._lookBackBlend);
    this._look.set(
      this._pos.x + Math.sin(gaze) * 30,
      this._pos.y - 0.55, // slight downward pitch toward the road ahead
      this._pos.z - Math.cos(gaze) * 30,
    );

    const speedT = clamp(s.speedKmh / 260, 0, 1);
    return {
      fovTarget: this.baseFov + speedT * 6,
      shakeScale: 0.35,
      // Head/body roll against lateral load + a touch of steering lean.
      roll: clamp(this._gLat * 0.016 - steer * 0.03, -0.06, 0.06) * (1 - this._lookBackBlend),
    };
  }

  // Hood / bumper: rigidly attached, low and forward. Rigid is correct here —
  // any damping would let the camera sink into the bodywork under rotation.
  _rigid(dt, s, lx, ly, lz, lookY) {
    this._localToWorld(s, lx, ly, lz, this._pos);
    const vib = clamp(s.speedKmh / 220, 0, 1) * 0.004;
    if (vib > 0) this._pos.y += Math.sin(this._time * 43.9 + 0.8) * vib;
    this._look.set(
      s.x + Math.sin(s.heading) * 26,
      lookY,
      s.z - Math.cos(s.heading) * 26,
    );
    const speedT = clamp(s.speedKmh / 260, 0, 1);
    return { fovTarget: this.baseFov + speedT * 8, shakeScale: 0.45 };
  }

  _tv(dt, s, track) {
    this._buildTvCams(track);
    this._tvDwell += dt;

    let camPos = null;
    if (this._tvCams.length) {
      // Nearest vantage, with hysteresis + minimum dwell so cuts happen
      // when the car passes a camera, not on every distance tie-flip.
      let best = -1;
      let bestD2 = Infinity;
      for (let i = 0; i < this._tvCams.length; i++) {
        const p = this._tvCams[i].pos;
        const d2 = (p.x - s.x) ** 2 + (p.z - s.z) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
      const cur = this._tvCams[this._tvIndex];
      const curD2 = cur ? (cur.pos.x - s.x) ** 2 + (cur.pos.z - s.z) ** 2 : Infinity;
      const mustCut = !cur || curD2 > 230 * 230;
      const worthCut = best !== this._tvIndex
        && bestD2 < curD2 - 22 * 22
        && this._tvDwell > 2.2;
      if (mustCut || worthCut || this._snap) {
        if (best !== this._tvIndex) this._tvDwell = 0;
        this._tvIndex = best;
        this._snap = true; // broadcast cut, never a swoop
      }
      camPos = this._tvCams[this._tvIndex].pos;
    } else {
      // No usable track geometry: improvise a trackside vantage ahead-side
      // of the car and re-place it once the car has passed well beyond.
      if (!this._tvFallback
        || (this._tvFallback.x - s.x) ** 2 + (this._tvFallback.z - s.z) ** 2 > 110 * 110
        || this._snap) {
        const side = (Math.floor(this._time / 7) % 2 === 0) ? 1 : -1;
        const fx = Math.sin(s.heading);
        const fz = -Math.cos(s.heading);
        const rx = Math.cos(s.heading);
        const rz = Math.sin(s.heading);
        this._tvFallback = new THREE.Vector3(
          s.x + fx * 42 + rx * side * 26,
          8,
          s.z + fz * 42 + rz * side * 26,
        );
        this._snap = true;
      }
      camPos = this._tvFallback;
    }

    this._pos.copy(camPos);
    // Pan: lead the car slightly by its velocity so it stays centred.
    const lead = 0.28;
    const look = this._v3.set(s.x + s.vx * lead, 0.8, s.z + s.vz * lead);
    if (this._snap) this._look.copy(look);
    else this._look.lerp(look, dampT(6.5, dt));

    const dist = Math.hypot(camPos.x - s.x, camPos.z - s.z);
    // Telephoto zoom by distance: ~41° at 15 m, ~25° at 40 m, ~13° at 160 m.
    const fovTarget = clamp(160 / Math.sqrt(Math.max(dist, 4)), 10, 42);
    return { fovTarget, shakeScale: 0 };
  }

  _buildTvCams(track) {
    if (track === this._tvTrack) return;
    this._tvTrack = track || null;
    this._tvCams = [];
    this._tvIndex = -1;
    if (!track || typeof track.pointAt !== 'function') return;

    const N = 16;
    try {
      for (let i = 0; i < N; i++) {
        const p = i / N;
        const c = asPoint(track.pointAt(p));
        if (!c) continue;
        // Tangent from neighbouring samples -> lateral (side) direction.
        const a = asPoint(track.pointAt((p - 0.004 + 1) % 1));
        const b = asPoint(track.pointAt((p + 0.004) % 1));
        let tx = 0;
        let tz = -1;
        if (a && b) {
          tx = b.x - a.x;
          tz = b.z - a.z;
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
        }
        // Alternate sides around the circuit; deterministic heights 6–12 m.
        const side = i % 2 === 0 ? 1 : -1;
        const lateral = 25 * side;
        const height = 6 + ((i * 37) % 7); // 6..12
        this._tvCams.push({
          progress: p,
          pos: new THREE.Vector3(
            c.x + -tz * lateral,
            Math.max(c.y, 0) + height,
            c.z + tx * lateral,
          ),
        });
      }
    } catch {
      this._tvCams = []; // malformed track: fallback vantage takes over
    }
    // A "circuit" whose samples all collapse to one spot is not usable.
    if (this._tvCams.length > 1) {
      const p0 = this._tvCams[0].pos;
      const spread = this._tvCams.some(
        (c) => (c.pos.x - p0.x) ** 2 + (c.pos.z - p0.z) ** 2 > 50 * 50,
      );
      if (!spread) this._tvCams = [];
    }
  }

  _orbit(dt, s) {
    this._orbitAngle += dt * 0.28; // slow menu/showroom circle
    this._orbitRadiusCur = this._snap
      ? this.orbitRadius
      : lerp(this._orbitRadiusCur, this.orbitRadius, dampT(2.5, dt));
    const height = 2.1 + Math.sin(this._time * 0.35) * 0.55;
    const desired = this._v2.set(
      s.x + Math.sin(this._orbitAngle) * this._orbitRadiusCur,
      height,
      s.z + Math.cos(this._orbitAngle) * this._orbitRadiusCur,
    );
    if (this._snap) this._pos.copy(desired);
    else this._pos.lerp(desired, dampT(4.5, dt));
    this._look.set(s.x, 0.65, s.z);
    return { fovTarget: this.baseFov, shakeScale: 0 };
  }

  // ---------------------------------------------------------------- helpers

  _localToWorld(s, lx, ly, lz, out) {
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    const rx = Math.cos(s.heading);
    const rz = Math.sin(s.heading);
    out.set(s.x + rx * lx - fx * lz, ly, s.z + rz * lx - fz * lz);
    return out;
  }

  _normaliseState(state, carGroup) {
    let { x, z, heading } = state || {};
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) {
      if (carGroup && carGroup.position) {
        x = finite(carGroup.position.x);
        z = finite(carGroup.position.z);
        // Group rotation.y maps local -Z to (-sin ry, -cos ry); heading
        // convention needs (sin h, -cos h), hence h = -ry.
        heading = -finite(carGroup.rotation && carGroup.rotation.y);
      } else if (this._lastState) {
        return this._lastState;
      } else {
        return null;
      }
    }
    const vx = finite(state && state.vx);
    const vz = finite(state && state.vz);
    const speedKmh = Number.isFinite(state && state.speedKmh)
      ? Math.abs(state.speedKmh)
      : Math.hypot(vx, vz) * 3.6;
    return {
      x, z, heading, vx, vz, speedKmh,
      steeringAngle: finite(state && state.steeringAngle),
      lookBack: !!(state && state.lookBack),
      gLat: state && state.gLat,
      gLong: state && state.gLong,
    };
  }

  _updateG(s, dt) {
    if (Number.isFinite(s.gLat) && Number.isFinite(s.gLong)) {
      this._gLat = clamp(s.gLat, -3, 3);
      this._gLong = clamp(s.gLong, -3, 3);
    } else if (dt > 0) {
      // Estimate from velocity change, expressed in the car's frame.
      const ax = (s.vx - this._prevVx) / dt / 9.81;
      const az = (s.vz - this._prevVz) / dt / 9.81;
      const fx = Math.sin(s.heading);
      const fz = -Math.cos(s.heading);
      const rx = Math.cos(s.heading);
      const rz = Math.sin(s.heading);
      const t = dampT(6, dt);
      this._gLong = lerp(this._gLong, clamp(ax * fx + az * fz, -2.5, 2.5), t);
      this._gLat = lerp(this._gLat, clamp(ax * rx + az * rz, -2.5, 2.5), t);
    }
    this._prevVx = s.vx;
    this._prevVz = s.vz;
  }
}

export default CameraRig;
