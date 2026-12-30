// Reviewer 11 R3 offline AI lap verification on Monza geometry.
// Pure modules only: computeSpline (track.js) + AIController + Vehicle,
// stepped at 120 Hz with AI polled at 10 Hz (same rates as game.js).
// Surface grip approximated from lateral offset vs halfWidth (asphalt 1.0,
// kerb/apron 0.85, grass 0.45) — no barriers/collisions, so this verifies
// the AI can lap the geometry/racing line, not racecraft.
// Usage: node --import ./qa/reviewers/fast-circuit/register-three.mjs \
//          qa/reviewers/fast-circuit/offline-ai.mjs
import { computeSpline } from '../../../src/world/track.js';
import { trackById } from '../../../src/data/tracks.js';
import { carById } from '../../../src/data/cars.js';
import { AIController } from '../../../src/race/ai.js';
import { Vehicle } from '../../../src/physics/vehicle.js';

const trackDef = trackById(process.argv[2] || 'monza');
const spline = computeSpline(trackDef);
const carDef = carById('abarth-500-assetto-corse') || carById('abarth-500');
console.log('track lengthM', spline.lengthM.toFixed(1),
  'samples', spline.samples.length, 'car', carDef?.id);

for (const skill of [0.9, 0.98]) {
  const vehicle = new Vehicle(carDef, { abs: true, tc: true, autoGear: true, stability: 0.4 });
  const start = spline.pointAt(0.99, 0);
  vehicle.reset(start.x, start.z, start.heading);
  const ai = new AIController(skill, spline.racingLine,
    { carDef, aggression: 0.5, seed: 11, startDelay: 0, trackWidth: trackDef.width });
  const half = trackDef.width / 2;
  let input = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  let worst = null;
  let t = 0, lastProg = 0.99, total = 0, lapTime = null, maxLat = 0, off = 0;
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 400 && lapTime === null; i++) {
    const st = vehicle.state;
    input = ai.update(st, [], dt, true);
    // lateral via nearest sample (coarse, every step is fine offline)
    let best = 1e18, bi = 0;
    for (let j = 0; j < spline.samples.length; j += 2) {
      const dx = st.x - spline.samples[j].x, dz = st.z - spline.samples[j].z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = j; }
    }
    const smp = spline.samples[bi];
    const lat = (st.x - smp.x) * smp.rx + (st.z - smp.z) * smp.rz;
    if (Math.abs(lat) > maxLat) { maxLat = Math.abs(lat); worst = { prog: +smp.progress.toFixed(3), lat: +lat.toFixed(1), kmh: Math.round(st.speedKmh), t: +t.toFixed(1) }; }
    const grip = Math.abs(lat) <= half ? 1.0
      : Math.abs(lat) <= half + 3.4 ? 0.85 : 0.45;
    if (Math.abs(lat) > half + 3.4) off++;
    vehicle.step(dt, input, { surface: 'asphalt', grip,
      progress: smp.progress, lateral: lat, heading: smp.heading,
      curvature: smp.curvature });
    t += dt;
    let d = smp.progress - lastProg;
    if (d < -0.5) d += 1; else if (d > 0.5) d -= 1;
    total += d; lastProg = smp.progress;
    if (total >= 1.0) lapTime = t;
  }
  console.log(`skill=${skill} lapTime=${lapTime ? lapTime.toFixed(1) + 's' : 'DNF'}`,
    `totalProgress=${total.toFixed(3)} maxLat=${maxLat.toFixed(1)}m`,
    `offTrackSteps=${off} worst=${JSON.stringify(worst)}`);
}
