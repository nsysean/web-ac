#!/usr/bin/env python3
"""Reviewer10 fixes — applied only AFTER iter1 before-shots are captured."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[3]

def sub(path, old, new, count=1):
    p = ROOT / path; s = p.read_text()
    assert old in s, f"NOT FOUND in {path}: {old[:90]!r}"
    p.write_text(s.replace(old, new, count))
    print("patched", path, old[:60].replace("\n", " "))

P = "src/world/carMeshParts.js"
M = "src/world/carMesh.js"

# --- 1. racing number: per-skin (id+paint) instead of per-model hash ---
sub(P, """function racingNumber(carDef, explicit) {
  const n = explicit ?? (carDef && (carDef.number ?? carDef.racingNumber ?? carDef.carNumber));
  if (Number.isFinite(+n) && +n > 0) return Math.floor(+n) % 1000;
  const seed = String((carDef && (carDef.id || carDef.name || carDef.brand)) || 'web-ac');""",
"""function racingNumber(carDef, explicit, paintHex) {
  const n = explicit ?? (carDef && (carDef.number ?? carDef.racingNumber ?? carDef.carNumber));
  if (Number.isFinite(+n) && +n > 0) return Math.floor(+n) % 1000;
  // Seed by model + paint: colour choice IS the skin/livery here, so the
  // same model in different liveries carries different numbers (AC skins
  // have fixed numbers), while hero/preview/race of one skin agree.
  const seed = String((carDef && (carDef.id || carDef.name || carDef.brand)) || 'web-ac')
    + '|' + String(paintHex || '');""")
sub(P, "const numText = String(racingNumber(carDef, number));",
       "const numText = String(racingNumber(carDef, number, paint.getHexString()));")

# --- 2. no manufacturer/model text on the exterior (original/no logos) ---
sub(P, """    const brand = String((carDef && carDef.brand) || 'WEB-AC').toUpperCase().slice(0, 22);
    const modelName = String((carDef && carDef.name) || '').toUpperCase().slice(0, 22);
    const plateText = modelName && !brand.includes(modelName) ? `${brand} ${modelName}` : brand;
    const cls = carClassOf(carDef).toUpperCase();""",
"""    const cls = carClassOf(carDef).toUpperCase();
    // Generic plate only — no manufacturer/model lettering on the bodywork.
    const plateText = `WEB-AC ${cls}`;""")
sub(P, """    const text = `${String((carDef && carDef.brand) || 'WEB-AC')} ${String((carDef && carDef.name) || '')}`
      .trim().toUpperCase().slice(0, 30);""",
"""    const text = `WEB-AC ${carClassOf(carDef).toUpperCase()}`;""")

# --- 3. thread explicit number buildBody -> roundel (kills duplicate decal) ---
sub(P, "function roundel(parent, carDef, colorHex, size, pos, rotY, name) {\n  const tex = makeLiveryTexture(carDef, colorHex);",
       "function roundel(parent, carDef, colorHex, number, size, pos, rotY, name) {\n  const tex = makeLiveryTexture(carDef, colorHex, number);")
p = ROOT / P; s = p.read_text()
n = s.count("roundel(group, carDef, colorHex,")
s = s.replace("roundel(group, carDef, colorHex,", "roundel(group, carDef, colorHex, ctx.number,")
p.write_text(s); print(f"patched {n} roundel call sites")
sub(P, "export function buildBody(carDef, colorHex) {",
       "export function buildBody(carDef, colorHex, number) {")
sub(P, "    group, dims, carDef: def, colorHex, model: modelOf(def),",
       "    group, dims, carDef: def, colorHex, number, model: modelOf(def),")

# --- 4. paint finish by colour family (metallic silver/grey, pearl white) ---
# Adapted post-merge: Sean's paint is metalness~0.27/rough~0.26/cc1.0/ccR.04
# for every colour; keep that gloss for saturated solid, differentiate others.
sub(P, """function makePaintMaterial(color) {
  let lum = 0.5;
  try {
    const c = color && color.isColor ? color : new THREE.Color(color);
    lum = clamp(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, 0, 1);
  } catch { /* keep neutral luminance */ }
  // Dark paint reads slightly deeper (a hair smoother); light metallics get
  // a touch more roughness so highlights stay broad instead of mirror-like.
  const opts = {
    color, metalness: 0.30 - (1 - lum) * 0.06, roughness: 0.24 + lum * 0.04,
    clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.35,
    ior: 1.5, specularIntensity: 1.0,
  };""",
"""export function paintFinish(color) {
  // Finish inferred from the colour itself (roster has no finish field):
  // near-neutral mid/light = metallic, near-white = pearl, near-black =
  // satin, saturated = solid gloss. Judged in sRGB, not linear working space.
  const srgb = (color && color.isColor ? color.clone() : new THREE.Color(color))
    .convertLinearToSRGB();
  const mx = Math.max(srgb.r, srgb.g, srgb.b), mn = Math.min(srgb.r, srgb.g, srgb.b);
  const lum = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
  const sat = mx - mn;
  if (lum > 0.82 && sat < 0.10) {
    return { metalness: 0.10, roughness: 0.26, clearcoat: 1.0, clearcoatRoughness: 0.04,
             iridescence: 0.35, iridescenceIOR: 1.3 };
  }
  if (sat < 0.09 && lum > 0.16) {
    return { metalness: 0.85, roughness: 0.30, clearcoat: 0.7, clearcoatRoughness: 0.10 };
  }
  if (lum <= 0.09 && sat < 0.06) {
    return { metalness: 0.30, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.14 };
  }
  return { metalness: 0.27, roughness: 0.26, clearcoat: 1.0, clearcoatRoughness: 0.04 };
}

function makePaintMaterial(color) {
  const opts = {
    color, ...paintFinish(color), envMapIntensity: 1.35,
    ior: 1.5, specularIntensity: 1.0,
  };""")

# --- 5. mSide stripes legible on blue/red bases (contrast backing band) ---
sub(P, """    if (pattern === 'mSide') { // three parallel slashes, light→dark→red
      g.rotate(-0.42);""",
"""    if (pattern === 'mSide') { // three parallel slashes, light→dark→red
      g.rotate(-0.42);
      // On a blue/red base one stripe would vanish: lay a contrast band
      // behind the trio only when the paint is close to a stripe colour.
      const srgb = paint.clone().convertLinearToSRGB();
      const nearStripe = ['#5aa7d6', '#1c3f77', '#d22630'].some((h) => {
        const c = new THREE.Color(h).convertLinearToSRGB();
        return Math.abs(c.r - srgb.r) + Math.abs(c.g - srgb.g) + Math.abs(c.b - srgb.b) < 0.55;
      });
      if (nearStripe) {
        const lum = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
        g.fillStyle = lum < 0.45 ? '#f2f2ee' : '#14161a'; g.globalAlpha = 0.92;
        g.fillRect(-S, 128, S * 2, 132);
      }""")

# --- 6. caliper must not spin: expose it for reparenting to the upright ---
sub(P, """  box(group, caliperMat(), [width * 0.5, R * 0.30, R * 0.20],
    [0, R * 0.10, R * 0.34], null, 'brakeCaliper');""",
"""  const caliper = box(group, caliperMat(), [width * 0.5, R * 0.30, R * 0.20],
    [0, R * 0.10, R * 0.34], null, 'brakeCaliper');
  // A caliper is fixed to the upright — it must NOT orbit with the spinning
  // wheel. carMesh reparents this to the (steering, non-spinning) pivot.
  group.userData.caliper = caliper;""")
sub(P, "  group.userData = { wheelRadius: R, width, front: !!front };",
       "  group.userData.wheelRadius = R; group.userData.width = width; group.userData.front = !!front;")

# --- carMesh: pass number, drop duplicate-decal branch, caliper reparent ---
sub(M, "    if (typeof parts.buildBody === 'function') body = parts.buildBody(carDef, color);",
       "    if (typeof parts.buildBody === 'function') body = parts.buildBody(carDef, color, number);")
sub(M, """  // --- livery / number roundels (defensive; parts may already liveried) ---
  // The model path places its own door roundels when opts.number is given.
  if (!body.usedModel && number != null && typeof parts.makeLiveryTexture === 'function') {
    try {
      const tex = parts.makeLiveryTexture(carDef, color, number);
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        const liveryMat = body.materials &&
          (body.materials.livery || body.materials.numberRoundel);
        if (liveryMat && 'map' in liveryMat && !liveryMat.map) {
          liveryMat.map = tex;
          liveryMat.needsUpdate = true;
        } else {
          const roundelMat = new THREE.MeshStandardMaterial({
            map: tex, transparent: true, roughness: 0.4, metalness: 0.05,
            polygonOffset: true, polygonOffsetFactor: -2,
          });
          const size = carDef.class === 'formula' ? 0.42 : 0.58;
          for (const s of [-1, 1]) {
            const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), roundelMat);
            p.position.set(s * (carDef.class === 'formula' ? 0.72 : dims.widthM / 2 + 0.012),
              carDef.class === 'formula' ? 0.42 : 0.58, 0.05);
            p.rotation.y = s * Math.PI / 2;
            p.userData.noShadow = true;
            sprung.add(p);
          }
        }
      }
    } catch (err) { console.warn('[carMesh] livery failed', err); }
  }""",
"""  // Livery/roundels are built inside parts.buildBody (number threaded
  // through). The old code pasted a SECOND generic decal over the door
  // roundels whenever opts.number was set (duplicate/z-fight, and roundels
  // on road cars that should have none) — removed.""")
sub(M, """      // No mirroring: parts/fallback wheels are finished on both faces, and
      // a -1 scale flips winding/normals for no visual gain.
      pivot.add(wheel);""",
"""      // No mirroring: parts/fallback wheels are finished on both faces, and
      // a -1 scale flips winding/normals for no visual gain.
      pivot.add(wheel);
      pivot.name = c.front ? 'steerPivot' : 'wheelPivot';
      // Caliper belongs to the upright: steer with the pivot, never spin.
      if (wheel.userData && wheel.userData.caliper) pivot.add(wheel.userData.caliper);""")

# --- 7. steering-wheel travel per recon cockpit-dash §1 + ratio cap ---
for old, new in [("wheelHalfDeg: 420", "wheelHalfDeg: 450"),
                 ("wheelHalfDeg: 150", "wheelHalfDeg: 135"),
                 ("wheelHalfDeg: 200", "wheelHalfDeg: 270"),
                 ("wheelHalfDeg: 300", "wheelHalfDeg: 450")]:
    sub(M, old, new)
sub(M, "const ratio = clamp(tune.wheelHalfDeg / Math.max(THREE.MathUtils.radToDeg(lock), 8), 1.5, 12);",
       "const ratio = clamp(tune.wheelHalfDeg / Math.max(THREE.MathUtils.radToDeg(lock), 8), 1.5, 16);")
# --- 8. Sean GLB path (carModel.js): same paint finish + race roundels ---
# GLB 'brake' mesh is disc-only (metal_gray, no caliper mesh in ferrari.glb),
# so no caliper extraction needed there. But game.js never passes opts.number,
# so GLB GT3/drift cars shipped with NO door roundels, and GLB paint was one
# finish (m0.35/r0.28) for every colour.
CM = "src/world/carModel.js"
sub(CM, """    const paint = physical({
      color: paintColor, metalness: 0.35, roughness: 0.28,
      clearcoat: 1.0, clearcoatRoughness: 0.04,
      ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.3,
    });""",
"""    const paint = physical({
      color: paintColor,
      ...(typeof parts.paintFinish === 'function'
        ? parts.paintFinish(paintColor)
        : { metalness: 0.35, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.04 }),
      ior: 1.5, specularIntensity: 1.0, envMapIntensity: 1.3,
    });""")
sub(CM, "    if (opts.number != null && typeof parts.makeLiveryTexture === 'function') {",
"""    // Race classes carry door roundels even without an explicit number
    // (per-skin number from makeLiveryTexture); road cars stay plain.
    const raceClass = ['gt3', 'drift', 'formula', 'classic'].includes(carDef.class);
    if ((opts.number != null || raceClass) && typeof parts.makeLiveryTexture === 'function') {""")
print("ALL FIXES APPLIED")
