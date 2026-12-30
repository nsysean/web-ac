// Round2 T2-A3 circuits-env verification: Spa + Brands Hatch after un-mirror.
// ONE browser via harness flock, low quality + 960x540 to survive SwiftShader.
// Teleport stops (vehicle.reset at track.pointAt) — keyboard lap infeasible
// under SwiftShader time dilation (fast-circuit R3 evidence).
import { launchGame, shot, sleep, gameState } from '../../../reviewers/harness.mjs';

const dir = 'qa/round2/verify/circuits';
const s = await launchGame({ width: 960, height: 540 });
const page = s.page;
const t0 = Date.now();
const log = (...a) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, ...a);

async function safeShot(name) {
  try {
    await Promise.race([shot(page, `${dir}/${name}.png`),
      sleep(60000).then(() => { throw new Error('shot cap 60s'); })]);
    log('shot ok', name);
  } catch (e) { log('shot FAILED', name, String(e).slice(0, 120)); }
}

async function dump(label) {
  const d = await page.evaluate(() => {
    const g = window.__webac, e = g?.environment, p = g?.playerState;
    // heading delta across each named corner (+deg = right/clockwise turn)
    const corners = (g?.trackDef?.corners || []).map((c) => {
      const span = 90 / g.track.lengthM;
      const h = (pr) => g.track.pointAt(((pr % 1) + 1) % 1, 0).heading;
      let d = h(c.progress + span) - h(c.progress - span);
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return `${c.name}@${c.progress}:${d >= 0 ? 'R' : 'L'}${Math.abs(Math.round(d * 180 / Math.PI))}deg`;
    });
    return {
      track: g?.trackDef?.id, lengthM: Math.round(g?.track?.lengthM || 0),
      width: g?.track?.width, state: g?.state, phase: g?.director?.phase,
      entries: g?.entries?.length, quality: g?.settings?.quality,
      config: g?.config ? { mode: g.config.mode, timeOfDay: g.config.timeOfDay,
        weather: g.config.weather, weatherPreset: g.config.weatherPreset,
        timeClock: g.config.timeClock } : null,
      env: e ? { preset: e.weatherPreset, coarse: e.weather, clock: e.clockHour,
        fog: e.fogDensity != null ? +e.fogDensity.toFixed(5) : null,
        rain: e.rainAmount, grip: e.gripFactor?.toFixed?.(3),
        headlightsNeeded: e.headlightsNeeded, hlFactor: e.headlightFactor,
        sunEl: e.sunElevationDeg != null ? +e.sunElevationDeg.toFixed(1) : null,
        isNight: e.isNight } : null,
      headlightsOn: g?.entries?.[0]?.mesh?.userData?.headlightsOn ?? null,
      spotI: g?.entries?.[0]?.mesh?.userData?._headlightSpots?.map((x) => Math.round(x.intensity)) ?? null,
      player: p ? { kmh: Math.round(p.speedKmh), x: Math.round(p.x), z: Math.round(p.z) } : null,
      scenery: g?.scenery?.stats ?? null,
      corners,
    };
  }).catch((err) => ({ error: String(err).slice(0, 200) }));
  log(label, JSON.stringify(d));
  return d;
}

async function start(cfg, label) {
  log('startRace', label, JSON.stringify(cfg));
  await page.evaluate((c) => window.__webac.startRace(c), cfg);
  for (let i = 0; i < 45; i++) {
    const ok = await page.evaluate(() =>
      !!(window.__webac.playerState && window.__webac.track && window.__webac.entries?.length))
      .catch(() => false);
    if (ok) break;
    await sleep(2000);
  }
  await sleep(6000); // first frames / env lerp settle
  await dump(label + '-DUMP');
}

async function stop(prog, name, settleMs = 7000) {
  const placed = await page.evaluate((p) => {
    const g = window.__webac;
    const pose = g.track.pointAt(p, 0);
    g.player.vehicle.reset(pose.x, pose.z, pose.heading);
    return { x: Math.round(pose.x), z: Math.round(pose.z),
      heading: +pose.heading.toFixed(2),
      curvature: pose.curvature != null ? +pose.curvature.toFixed(4) : null };
  }, prog).catch((e) => ({ error: String(e).slice(0, 160) }));
  log(`stop ${name} progress=${prog}`, JSON.stringify(placed));
  await sleep(settleMs);
  await safeShot(name);
}

try {
  log('booted', s.booted, 'errors', JSON.stringify(s.errors));
  const q = await page.evaluate(() => {
    window.__webac.applySettings({ quality: 'low' });
    return window.__webac.settings.quality;
  });
  log('quality set to', q);

  // ---- Spa, clear noon, race grid (5 opponents, player at back) ----
  await start({ mode: 'race', trackId: 'spa-francorchamps', opponents: 5,
    timeOfDay: 'noon', weather: 'clear', weatherPreset: 'clear', timeClock: 13 }, 'SPA-CLEAR');
  await safeShot('spa-grid');
  await stop(0.995, 'spa-pit-straight');
  await stop(0.028, 'spa-la-source-approach');
  await stop(0.043, 'spa-la-source');
  await stop(0.10, 'spa-eau-rouge');
  await stop(0.125, 'spa-raidillon-kemmel');

  // ---- Brands Hatch Indy, clear noon, race grid ----
  await start({ mode: 'race', trackId: 'brands-hatch-indy', opponents: 5,
    timeOfDay: 'noon', weather: 'clear', weatherPreset: 'clear', timeClock: 13 }, 'BRANDS-CLEAR');
  await safeShot('brands-grid');
  await stop(0.99, 'brands-pit-straight');
  await stop(0.125, 'brands-paddock-approach');
  await stop(0.16, 'brands-paddock-hill');
  await stop(0.42, 'brands-druids');

  // ---- Headlights: Brands clear 18:00 (dusk, low sun) ----
  await start({ mode: 'practice', trackId: 'brands-hatch-indy', opponents: 0,
    timeOfDay: 'dusk', weather: 'clear', weatherPreset: 'clear', timeClock: 18 }, 'BRANDS-DUSK');
  await stop(0.99, 'brands-dusk-headlights', 9000);

  // ---- Headlights + rain at night: Spa rain, night ----
  await start({ mode: 'practice', trackId: 'spa-francorchamps', opponents: 0,
    timeOfDay: 'night', weather: 'rain', weatherPreset: 'rain', timeClock: 18 }, 'SPA-RAIN-NIGHT');
  await stop(0.995, 'spa-rain-night-headlights', 9000);
  await stop(0.043, 'spa-rain-la-source', 9000);

  log('STATE', JSON.stringify(await gameState(page)));
  log('errors', s.errors.length ? JSON.stringify(s.errors.slice(0, 30)) : 'none');
  log('warnings', s.warnings.length, JSON.stringify(s.warnings.slice(0, 10)));
} finally { await s.close(); }
log('closed, lock released');
