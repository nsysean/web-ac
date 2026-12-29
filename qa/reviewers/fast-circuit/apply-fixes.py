#!/usr/bin/env python3
"""Reviewer 11 R2: Monza track.js + scenery.js fixes. Assertive replacements."""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parents[3]

def patch(rel, pairs):
    p = root / rel
    s = p.read_text()
    for old, new in pairs:
        if old not in s:
            print(f"MISS in {rel}: {old[:90]!r}"); sys.exit(1)
        s = s.replace(old, new, 1)
    p.write_text(s)
    print(f"patched {rel}: {len(pairs)} edits")

# ---------------- track.js ----------------
patch("src/world/track.js", [
# palette: Monza tricolore exit kerbs, plain Armco, chicane-only sausages
("""// Kerb/sausage paint per circuit (recon gap-shipped-circuits.md):
// Spa red/yellow #C8102E/#FFD200, NO sausages (inside buttons instead);
// Monza red-white with historic yellow sausages; Brands red-white
// #C1272D/#F2F0EB, NO sausages (narrow kerbs, banks/gravel/close Armco).
function trackPalette(trackDef) {
  const id = String(trackDef?.id || '').toLowerCase();
  if (id.includes('spa')) return { kerbA: '#c8102e', kerbB: '#ffd200', sausage: [] };
  if (id.includes('monza')) return { kerbA: '#c1272d', kerbB: '#f4f4ef', sausage: [0xffc400, 0xd92323] };
  return { kerbA: '#c1272d', kerbB: '#f2f0eb', sausage: [] };
}""",
"""// Kerb/sausage paint per circuit (recon gap-shipped-circuits.md):
// Spa red/yellow #C8102E/#FFD200, NO sausages (inside buttons instead);
// Monza red/white apex kerbs + tricolore (#009246/#F4F4EF/#CE2B37) EXIT
// kerbs (the signature, recon monza-corners-deep paint system), plain
// galvanised Armco (no red/white top band, recon monza-deep-03), historic
// AC-era sausages at Rettifilo/Roggia/Ascari ONLY (never Lesmo/Parabolica);
// Brands red-white #C1272D/#F2F0EB, NO sausages.
function trackPalette(trackDef) {
  const id = String(trackDef?.id || '').toLowerCase();
  if (id.includes('spa')) return { kerbA: '#c8102e', kerbB: '#ffd200', sausage: [] };
  if (id.includes('monza')) return {
    kerbA: '#c1272d', kerbB: '#f4f4ef', sausage: [0xffc400, 0xd92323],
    tricoloreExit: ['#009246', '#f4f4ef', '#ce2b37'], armcoPlain: true,
    sausageCorners: /rettifilo|roggia|ascari/i,
  };
  return { kerbA: '#c1272d', kerbB: '#f2f0eb', sausage: [] };
}"""),
# tricolore texture after kerb texture
("""  // Green painted apron beyond the exit kerb (low-grip painted asphalt).""",
"""  // Monza tricolore exit kerb: green/white/red blocks along the kerb.
  if (palette.tricoloreExit) {
    tex.kerbExit = makeTexture([64, S], (ctx, w, h) => {
      palette.tricoloreExit.forEach((c, i) => {
        ctx.fillStyle = c; ctx.fillRect(0, (i * h) / 3, w, h / 3);
      });
      speckle(ctx, w, h, rng, 700, ['rgba(0,0,0,0.20)', 'rgba(255,255,255,0.12)', 'rgba(120,120,118,0.35)']);
      ctx.fillStyle = 'rgba(15,15,15,0.28)';
      for (let i = 0; i < 7; i++) ctx.fillRect(rng() * w, 0, 2 + rng() * 5, h);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = 0; i < 3; i++) ctx.fillRect(0, (i * h) / 3, w, 3);
    }, aniso);
  }

  // Green painted apron beyond the exit kerb (low-grip painted asphalt)."""),
# plain Armco
("""  // Armco: u along the barrier (red/white top band), v = height.
  tex.armco = makeTexture([S, 64], (ctx, w, h) => {
    ctx.fillStyle = '#b8bcc0'; ctx.fillRect(0, 0, w, h); // galvanised rails
    ctx.fillStyle = palette.kerbA; ctx.fillRect(0, 0, w / 2, h * 0.34);
    ctx.fillStyle = palette.kerbB; ctx.fillRect(w / 2, 0, w / 2, h * 0.34);""",
"""  // Armco: u along the barrier, v = height. Monza = plain galvanised
  // (recon monza-deep-03); others keep the red/white top band.
  tex.armco = makeTexture([S, 64], (ctx, w, h) => {
    ctx.fillStyle = '#b8bcc0'; ctx.fillRect(0, 0, w, h); // galvanised rails
    if (!palette.armcoPlain) {
      ctx.fillStyle = palette.kerbA; ctx.fillRect(0, 0, w / 2, h * 0.34);
      ctx.fillStyle = palette.kerbB; ctx.fillRect(w / 2, 0, w / 2, h * 0.34);
    }"""),
# kerb soup split + flatter profile
("""    const kerbSoup = new QuadSoup();
    const apronSoup = new QuadSoup();""",
"""    const kerbSoup = new QuadSoup();
    const kerbExitSoup = new QuadSoup(); // Monza tricolore outside/exit kerbs
    const apronSoup = new QuadSoup();"""),
("""          // Profiled kerb: 0.03 m at the white line rising to 0.09 m outside.
          const ky = [0.03, 0.03, 0.09, 0.09];
          if (side < 0) { kc.reverse(); ku.reverse(); ky.reverse(); }
          kerbSoup.quad(""",
"""          // Flat kerb profile 0.02 -> 0.05 m (FIA build-spec, recon
          // gap-monza-spa §3; was 0.03 -> 0.09, too tall).
          const ky = [0.02, 0.02, 0.05, 0.05];
          if (side < 0) { kc.reverse(); ku.reverse(); ky.reverse(); }
          // Outside of the turn = exit kerb: tricolore at Monza.
          const outside = Math.sign(a.curvature || 1) === -side;
          const soup = (palette.tricoloreExit && outside) ? kerbExitSoup : kerbSoup;
          soup.quad("""),
("""    if (!kerbSoup.empty) addMesh(kerbSoup.build(), matKerb);""",
"""    if (!kerbSoup.empty) addMesh(kerbSoup.build(), matKerb);
    if (!kerbExitSoup.empty) {
      addMesh(kerbExitSoup.build(),
        flat({ map: tex.kerbExit, color: tex.kerbExit ? 0xffffff : 0x009246, roughness: 0.85 }));
    }"""),
# sausages only at named chicane corners
("""    const sausageMats = [];
    for (let i = 0; palette.sausage.length && i < n; i += 2) {
      const s = samples[i];
      if (Math.abs(s.curvature) < 0.012) continue;""",
"""    const sausageMats = [];
    // Monza AC-era sausages only at Rettifilo/Roggia/Ascari apexes, never
    // Lesmo/Parabolica (removed there long before; recon deep file).
    const sausageAt = palette.sausageCorners
      ? (trackDef.corners || []).filter((c) => palette.sausageCorners.test(c.name || ''))
          .map((c) => c.progress)
      : null;
    for (let i = 0; palette.sausage.length && i < n; i += 2) {
      const s = samples[i];
      if (Math.abs(s.curvature) < 0.012) continue;
      if (sausageAt && !sausageAt.some((p) => {
        const d = Math.abs(s.progress - p); return Math.min(d, 1 - d) * lengthM < 85;
      })) continue;"""),
# pit building dedup: scenery.js builds it (pit-lane side) for every circuit
("""    buildGantry(tex, matDark, matSteel);
    if (quality > 0) buildPitBuilding(tex, matDark);""",
"""    buildGantry(tex, matDark, matSteel);
    // No pit building here: scenery.js buildScenery places the (single)
    // pit building on the pit-lane side with the main grandstand opposite
    // for every circuit. Building a second one here duplicated it on the
    // same side (Monza recon monza-deep-09: one building, stand opposite)."""),
# Monza braking boards: exact left-side inventory, no Lesmo 1 boards
("""  function buildDistanceBoards(tex, matSteel) {
    let boards = 0;""",
"""  function buildDistanceBoards(tex, matSteel) {
    // Monza board inventory (recon gap-monza-spa §4): left-side runs
    // Rettifilo 200/150/100/50, Roggia 150/100/50, Lesmo 1 NONE (marshal
    // stand is the reference), Lesmo 2 100/50, Ascari + Parabolica
    // 150/100/50. Nowhere else.
    if (String(trackDef?.id || '').toLowerCase().includes('monza')) {
      const spec = [
        [/rettifilo/i, [200, 150, 100, 50]], [/roggia/i, [150, 100, 50]],
        [/lesmo 2/i, [100, 50]], [/ascari/i, [150, 100, 50]],
        [/parabolica/i, [150, 100, 50]],
      ];
      for (const corner of trackDef.corners || []) {
        const hit = spec.find(([re]) => re.test(corner.name || ''));
        if (!hit) continue;
        for (const dist of hit[1]) {
          const p = pointAt(corner.progress - dist / lengthM, -(halfWidth + 3.2));
          const label = String(dist);
          const board = new THREE.Mesh(
            new THREE.PlaneGeometry(1.5, 1.5),
            new THREE.MeshStandardMaterial({
              map: tex.board[label], color: tex.board[label] ? 0xffffff : 0xf2f2f0,
              roughness: 0.8, side: THREE.DoubleSide,
            }));
          board.position.set(p.x, 1.35, p.z);
          board.rotation.y = -p.heading;
          group.add(board);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), matSteel);
          post.position.set(p.x, 0.7, p.z);
          group.add(post);
        }
      }
      return;
    }
    let boards = 0;"""),
])

# remove now-dead buildPitBuilding fn in track.js (keep texture gen harmless? no: drop fn only)
p = root / "src/world/track.js"; s = p.read_text()
a = s.index("  function buildPitBuilding(tex, matDark) {")
b = s.index("  // Braking boards before real braking zones")
s = s[:a] + s[b:]
p.write_text(s); print("removed dead track.js buildPitBuilding")

# ---------------- scenery.js Monza profile ----------------
patch("src/world/scenery.js", [
("""  monza: {
    treeMul: 1.3, pineShare: 0.16, treeH: 1.28, treeLat: [7, 82],
    hillH: 0.26, mountains: 0, snow: false, houses: 0.15, pond: true,
    flood: 0.35, billboards: 1.05, adBoards: 1, marshalM: 480, ground: 0.9,""",
"""  monza: {
    // Walled royal park (recon monza-deep): no houses/village, no blimp,
    // sparse hoardings, floodlight poles only around Ascari/Parabolica.
    treeMul: 1.3, pineShare: 0.16, treeH: 1.28, treeLat: [7, 82],
    hillH: 0.26, mountains: 0, snow: false, houses: 0, pond: true,
    flood: 0.12, billboards: 0.5, adBoards: 0.55, marshalM: 480, ground: 0.9,
    blimp: false,"""),
("""      { match: 'parabolica', width: 66, rows: 9, label: 'WEB-AC  •  PARABOLIC CURVE' },
    ],
    banks: [{ match: 'lesmo 1', width: 46 }, { match: 'curva grande', width: 52 }],""",
"""      { match: 'parabolica', width: 66, rows: 9, label: 'WEB-AC  •  PARABOLIC CURVE' },
      // Lesmo stands (recon deep): 34 outside Lesmo 1, 10-bis INSIDE Lesmo 2.
      { match: 'lesmo 1', width: 48, rows: 8, label: 'WEB-AC  •  LESMO' },
      { match: 'lesmo 2', width: 40, rows: 7, label: 'WEB-AC  •  LESMO INTERNO', inside: true },
    ],
    // No spectator bank at Curva Grande (no bowl there, recon deep T3);
    // grass bank only at Lesmo 1.
    banks: [{ match: 'lesmo 1', width: 46 }],"""),
# stand side override support (inside stands)
("""      const stand = buildGrandstand(ctx, { width: st.width, rows: st.rows, label: st.label });
      const placed = placeStructure(ctx, group, stand, st.progress, outsideSide(ctx, st.progress),""",
"""      const stand = buildGrandstand(ctx, { width: st.width, rows: st.rows, label: st.label });
      const prefSide = st.inside ? -outsideSide(ctx, st.progress) : outsideSide(ctx, st.progress);
      const placed = placeStructure(ctx, group, stand, st.progress, prefSide,"""),
])
print("done")
