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
sub(P, """function makePaintMaterial(color) {
  const opts = {
    color, metalness: 0.15, roughness: 0.32,
    clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 1.0,
  };""",
"""function makePaintMaterial(color) {
  // Finish inferred from the colour itself (roster has no finish field):
  // near-neutral mid/light = metallic, near-white = pearl, near-black =
  // satin, saturated = solid gloss. Judged in sRGB, not linear working space.
  const srgb = color.clone().convertLinearToSRGB();
  const mx = Math.max(srgb.r, srgb.g, srgb.b), mn = Math.min(srgb.r, srgb.g, srgb.b);
  const lum = 0.2126 * srgb.r + 0.7152 * srgb.g + 0.0722 * srgb.b;
  const sat = mx - mn;
  let finish = { metalness: 0.12, roughness: 0.30, clearcoat: 0.9, clearcoatRoughness: 0.12 };
  if (lum > 0.82 && sat < 0.10) {
    finish = { metalness: 0.10, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.08,
               iridescence: 0.35, iridescenceIOR: 1.3 };
  } else if (sat < 0.09 && lum > 0.16) {
    finish = { metalness: 0.85, roughness: 0.30, clearcoat: 0.6, clearcoatRoughness: 0.18 };
  } else if (lum <= 0.05) {
    finish = { metalness: 0.30, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.30 };
  }
  const opts = { color, ...finish, envMapIntensity: 1.0 };""")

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
  if (number != null && typeof parts.makeLiveryTexture === 'function') {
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
sub(M, """    // No mirroring: parts/fallback wheels are finished on both faces, and
    // a -1 scale flips winding/normals for no visual gain.
    pivot.add(wheel);""",
"""    // No mirroring: parts/fallback wheels are finished on both faces, and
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
print("ALL FIXES APPLIED")
