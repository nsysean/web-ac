// Reviewer 12/15 circuits-env: Spa + Brands + weather/time/headlights/skids.
// UI path first (Quick Race -> Spa card -> Heavy Fog 08:00 -> Go), then
// __webac.startRace restarts for clear/Brands/rain-night variants.
import { launchGame, clickText, shot, sleep, holdKeys, gameState } from '../harness.mjs';

const iter = process.argv[2] || '1';
const dir = 'qa/reviewers/circuits-env';

async function dump(page, label) {
  const d = await page.evaluate(() => {
    const g = window.__webac, e = g?.environment, p = g?.player?.vehicle?.state;
    // net heading change of shipped control polygon (+ = clockwise/right)
    const pts = g?.trackDef?.controlPoints || [];
    let net = 0; const turns = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [c[0] - b[0], c[1] - b[1]];
      const crossY = v1[1] * v2[0] - v1[0] * v2[1]; // + = left (y-up)
      const dot = v1[0] * v2[0] + v1[1] * v2[1];
      const deg = -Math.atan2(crossY, dot) * 180 / Math.PI; // + = right
      net += deg; turns.push(Math.round(deg));
    }
    return {
      track: g?.trackDef?.id, width: g?.trackDef?.width, netDeg: Math.round(net), turns,
      config: g?.config, state: g?.state,
      env: e ? { preset: e.weatherPreset, coarse: e.weather, clock: e.clockHour,
        fog: +e.fogDensity?.toFixed(5), rain: e.rainAmount, grip: e.gripFactor?.toFixed(3),
        headlights: e.headlightsNeeded, hlFactor: e.headlightFactor, sunEl: e.sunElevationDeg } : null,
      player: p ? { kmh: Math.round(p.speedKmh), x: Math.round(p.x), z: Math.round(p.z), gear: p.gear } : null,
      scenery: g?.scenery?.stats ?? null, trackStats: g?.track?.stats ?? null,
      headlightsOn: g?.entries?.[0]?.mesh?.userData?.headlightsOn ?? null,
      spotI: g?.entries?.[0]?.mesh?.userData?._headlightSpots?.map(x=>x.intensity) ?? null,
      skid: g?.skidmarks?.stats ?? null, particles: g?.particles?.stats ?? null,
    };
  }).catch((err) => ({ error: String(err) }));
  console.log(label, JSON.stringify(d));
  return d;
}

async function drive(page, label, steerKey = 'KeyD') {
  await holdKeys(page, ['KeyW'], 5000);
  await shot(page, `${dir}/iter${iter}-${label}-drive.png`);
  await holdKeys(page, ['KeyW', steerKey], 2500);
  await shot(page, `${dir}/iter${iter}-${label}-corner.png`);
  await dump(page, label.toUpperCase());
}

const s = await launchGame();
try {
  console.log('booted', s.booted, 'errors', s.errors);
  console.log('click Quick Race ->', await clickText(s.page, 'Quick Race'));
  await sleep(1200);
  // pick Spa card + Heavy Fog + 08:00 via real DOM controls
  const picked = await s.page.evaluate(() => {
    const card = document.querySelector('[data-track-card="spa-francorchamps"]');
    card?.scrollIntoView({ block: 'center' }); card?.click();
    const wx = document.querySelector('[data-role="weather"]');
    if (wx) { wx.value = 'heavyFog'; wx.dispatchEvent(new Event('change', { bubbles: true })); wx.dispatchEvent(new Event('input', { bubbles: true })); }
    const tm = document.querySelector('[data-role="time"]');
    if (tm) { tm.value = '8'; tm.dispatchEvent(new Event('input', { bubbles: true })); tm.dispatchEvent(new Event('change', { bubbles: true })); }
    return { card: !!card, wx: wx?.value, time: tm?.value,
      summary: document.querySelector('[data-role="summary"]')?.textContent?.trim() };
  });
  console.log('UI pick', JSON.stringify(picked));
  await shot(s.page, `${dir}/iter${iter}-setup-spa-fog.png`);
  console.log('click Go ->', await clickText(s.page, 'Go!'));
  await sleep(7000);
  await shot(s.page, `${dir}/iter${iter}-spa-fog-grid.png`);
  await dump(s.page, 'SPA-FOG-UI');
  await drive(s.page, 'spa-fog');

  const variants = [
    ['spa-clear', { trackId: 'spa-francorchamps', mode: 'practice', opponents: 0, timeOfDay: 'noon', weather: 'clear', weatherPreset: 'clear', timeClock: 13 }],
    ['brands-clear', { trackId: 'brands-hatch-indy', mode: 'practice', opponents: 0, timeOfDay: 'noon', weather: 'clear', weatherPreset: 'clear', timeClock: 13 }],
    ['brands-dusk-clear', { trackId: 'brands-hatch-indy', mode: 'practice', opponents: 0, timeOfDay: 'noon', weather: 'clear', weatherPreset: 'clear', timeClock: 18 }],
    ['brands-rain-night', { trackId: 'brands-hatch-indy', mode: 'practice', opponents: 0, timeOfDay: 'night', weather: 'rain', weatherPreset: 'rain', timeClock: 22 }],
  ];
  for (const [label, cfg] of variants) {
    await s.page.evaluate((c) => window.__webac.startRace(c), cfg);
    await sleep(7000);
    await shot(s.page, `${dir}/iter${iter}-${label}-grid.png`);
    await dump(s.page, label.toUpperCase() + '-GRID');
    if (label === 'brands-clear') {
      // skid/smoke: launch + handbrake turn
      await holdKeys(s.page, ['KeyW'], 3500);
      await holdKeys(s.page, ['KeyW', 'KeyA', 'Space'], 1800);
      await shot(s.page, `${dir}/iter${iter}-brands-skid.png`);
      await dump(s.page, 'BRANDS-SKID');
    } else {
      await drive(s.page, label);
    }
  }
  console.log('STATE', JSON.stringify(await gameState(s.page)));
  console.log('errors', s.errors.length ? s.errors : 'none');
} finally { await s.close(); }
console.log('closed');
