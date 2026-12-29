import pathlib, sys
p = pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else pathlib.Path.home()/'workspace/web-ac/src/ui/select.js'
s = p.read_text()
def rep(old, new, n=1):
    global s
    c = s.count(old); assert c == n, f'anchor {c}!={n}: {old[:90]!r}'
    s = s.replace(old, new)
STAGE = r'''  // ---- 3D hero stage + showroom -------------------------------------------
  // CM hero: front-3/4 car in a black void (deep §2; preview camera ~44.6°
  // azimuth, 30° vFOV). Vanilla showroom envs (§9): Standard showroom /
  // The Beach / Hangar / Industrial / Sunset as gradient + light rigs over
  // the same renderer/canvas (reparented). game.previewCar() swaps a mesh
  // in the main scene behind this opaque screen, so the visible hero needs
  // its own stage here. SVG silhouette stays underneath as no-WebGL fallback.
  const SHOWROOM_ENVS = [
    { id: 'standard', label: 'Standard showroom', hemi: [0xdfe8ff, 0x14161c, 0.85], key: [0xffffff, 2.6], rim: [0x9fc4ff, 1.5] },
    { id: 'beach', label: 'The Beach', hemi: [0xcfe8ff, 0xd8c39a, 1.25], key: [0xfff2d8, 2.8], rim: [0xbfe0ff, 0.9] },
    { id: 'hangar', label: 'Hangar', hemi: [0xe8ecf2, 0x2a2d33, 1.0], key: [0xffffff, 2.2], rim: [0xc8d4e8, 1.1] },
    { id: 'industrial', label: 'Industrial', hemi: [0xf2e2cc, 0x241c14, 0.8], key: [0xffd9a8, 2.4], rim: [0xff9a5c, 1.2] },
    { id: 'sunset', label: 'Sunset', hemi: [0xffc9a3, 0x2c1a24, 0.75], key: [0xffa668, 2.7], rim: [0x7a86ff, 1.0] },
  ];
  const CAMERA_PRESETS = [ // az/el around nose=-Z; +az = front-right, nose-right
    { az: 0.78, el: 0.24 }, { az: 1.57, el: 0.13 },
    { az: 2.36, el: 0.26 }, { az: 0, el: 0.18 },
  ];

  function ensureStage() {
    if (stage) return stage;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { return null; }
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 2, 0.1, 120);
    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x14161c, 0.85);
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(4.5, 6.5, -3.5);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 1.5);
    rim.position.set(-5.5, 3.2, 4.5);
    const fill = new THREE.DirectionalLight(0xffffff, 0.55);
    fill.position.set(-3.5, 2.0, -5.0);
    scene.add(hemi, key, rim, fill);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.4, 56),
      new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.32, metalness: 0.25 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.012;
    scene.add(floor);
    const canvas = renderer.domElement;
    canvas.className = 'sel-hero-canvas';
    canvas.setAttribute('aria-label', 'Car preview — drag to orbit, scroll to zoom');
    stage = {
      renderer, scene, camera, hemi, key, rim, floor, canvas,
      mesh: null, meshKey: '', az: CAMERA_PRESETS[0].az, el: CAMERA_PRESETS[0].el,
      dist: 7.6, camIdx: 0, lights: false, dirty: true, raf: 0, w: 0, h: 0,
    };
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      stage.az -= (e.clientX - drag.x) * 0.008;
      stage.el = clamp(stage.el + (e.clientY - drag.y) * 0.005, 0.03, 1.15);
      drag = { x: e.clientX, y: e.clientY };
      stage.dirty = true;
    });
    const endDrag = () => { drag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      stage.dist = clamp(stage.dist * (e.deltaY > 0 ? 1.09 : 0.92), 4.6, 13);
      stage.dirty = true;
    }, { passive: false });
    const loop = () => {
      stage.raf = requestAnimationFrame(loop);
      const host = canvas.parentElement;
      if (!host || !canvas.isConnected) return;
      const w = host.clientWidth; const h = host.clientHeight;
      if (!w || !h) return;
      if (w !== stage.w || h !== stage.h) {
        stage.w = w; stage.h = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        stage.dirty = true;
      }
      if (!stage.dirty) return; // static hero: render on demand only
      stage.dirty = false;
      const dist = stage.dist * clamp(Math.sqrt(2.15 / camera.aspect), 0.8, 1.3);
      camera.position.set(
        Math.sin(stage.az) * Math.cos(stage.el) * dist,
        Math.sin(stage.el) * dist + 0.42,
        -Math.cos(stage.az) * Math.cos(stage.el) * dist);
      camera.lookAt(0, 0.42, 0);
      renderer.render(scene, camera);
    };
    loop();
    return stage;
  }

  function applyEnv() {
    const st = stage; if (!st) return;
    const env = SHOWROOM_ENVS.find((e) => e.id === (showroom.open ? showroom.env : 'standard'))
      || SHOWROOM_ENVS[0];
    st.hemi.color.setHex(env.hemi[0]); st.hemi.groundColor.setHex(env.hemi[1]);
    st.hemi.intensity = env.hemi[2];
    st.key.color.setHex(env.key[0]); st.key.intensity = env.key[1];
    st.rim.color.setHex(env.rim[0]); st.rim.intensity = env.rim[1];
    st.floor.material.color.setHex(showroom.open && env.id === 'beach' ? 0xcbb489 : 0x14181f);
    st.dirty = true;
  }

  function syncStage() {
    const st = ensureStage();
    if (!st) return;
    const c = car(); if (!c) return;
    const meshKey = `${c.id}|${state.color}`;
    if (meshKey !== st.meshKey) {
      st.meshKey = meshKey;
      const old = st.mesh;
      try {
        st.mesh = buildCarMesh(c, state.color, { quality: 'medium', headlights: st.lights });
        st.scene.add(st.mesh);
      } catch { st.mesh = null; }
      if (old) { st.scene.remove(old); disposeCarMesh(old); }
    }
    const host = showroom.open
      ? showroomEl?.querySelector('[data-role="showroom-stage"]')
      : q('[data-role="hero-void"]');
    if (host && st.canvas.parentElement !== host) host.prepend(st.canvas);
    applyEnv();
    st.dirty = true;
  }

  function ensureShowroom() {
    if (showroomEl) return showroomEl;
    showroomEl = document.createElement('div');
    showroomEl.className = 'sel-showroom';
    showroomEl.dataset.env = showroom.env;
    showroomEl.hidden = true;
    showroomEl.innerHTML = `
      <div class="sel-showroom-stage" data-role="showroom-stage"></div>
      <div class="sel-showroom-crumb">Showroom <span data-role="showroom-env"></span></div>
      <div class="sel-showroom-info" data-role="showroom-info"></div>
      <div class="sel-showroom-hint">Drag to orbit &middot; scroll to zoom &middot;
        L lights &middot; PgUp/PgDn colour &middot; Esc back</div>
      <div class="sel-showroom-bar">
        <button type="button" data-env-cycle>Environment</button>
        <button type="button" data-lights-toggle aria-pressed="false">Lights</button>
        <button type="button" data-colour-cycle>Colour</button>
        <button type="button" data-camera-cycle>Camera</button>
        <button type="button" class="is-confirm" data-showroom-close>Confirm</button>
      </div>`;
    q('.sel-root').appendChild(showroomEl);
    return showroomEl;
  }

  function renderShowroomInfo() {
    if (!showroomEl) return;
    const c = car(); if (!c) return;
    const env = SHOWROOM_ENVS.find((e) => e.id === showroom.env) || SHOWROOM_ENVS[0];
    showroomEl.dataset.env = env.id;
    showroomEl.querySelector('[data-role="showroom-env"]').textContent = `/ ${env.label}`;
    const power = carPower(c); const mass = carMass(c);
    showroomEl.querySelector('[data-role="showroom-info"]').innerHTML = `
      <strong>${esc(carName(c))}</strong>
      <span>${esc(classLabel(c))} &middot; ${esc(c.year ?? '')} &middot; ${esc(carCountry(c))}</span>
      <span>${power ? `${Math.round(power)}bhp` : ''}${mass ? ` &middot; ${Math.round(mass)}kg` : ''}</span>`;
    showroomEl.querySelector('[data-lights-toggle]')
      ?.setAttribute('aria-pressed', String(!!stage?.lights));
  }

  function openShowroom() {
    ensureShowroom();
    showroom.open = true;
    showroomEl.hidden = false;
    if (stage) stage.dist = 8.8;
    renderShowroomInfo();
    syncStage();
  }
  function closeShowroom() {
    showroom.open = false;
    if (showroomEl) showroomEl.hidden = true;
    if (stage) stage.dist = 7.6;
    syncStage();
  }
  function cycleColour(delta) {
    const palette = carColors(car());
    if (!palette.length) return;
    const i = Math.max(0, palette.indexOf(state.color));
    selectCar(state.carId, palette[(i + delta + palette.length) % palette.length]);
  }
  function cycleCamera() {
    const st = ensureStage(); if (!st) return;
    st.camIdx = (st.camIdx + 1) % CAMERA_PRESETS.length;
    st.az = CAMERA_PRESETS[st.camIdx].az;
    st.el = CAMERA_PRESETS[st.camIdx].el;
    st.dirty = true;
  }
  function toggleLights() {
    const st = ensureStage(); if (!st) return;
    st.lights = !st.lights;
    try { st.mesh?.userData?.setHeadlights?.(st.lights); } catch { /* optional */ }
    st.dirty = true;
    renderShowroomInfo();
  }
  function disposeStage() {
    if (!stage) return;
    cancelAnimationFrame(stage.raf);
    if (stage.mesh) disposeCarMesh(stage.mesh);
    stage.renderer.dispose();
    stage.canvas.remove();
    stage = null;
  }

'''
rep("  // ---- actions ----------------------------------------------------------------",
    STAGE + "  // ---- actions ----------------------------------------------------------------")
rep("""  function onClick(e) {
    const swatch = e.target.closest('[data-swatch]');""",
"""  function onClick(e) {
    if (e.target.closest('[data-showroom-open]')) { openShowroom(); return; }
    if (e.target.closest('[data-showroom-close]')) { closeShowroom(); return; }
    if (e.target.closest('[data-env-cycle]')) {
      const i = SHOWROOM_ENVS.findIndex((x) => x.id === showroom.env);
      showroom.env = SHOWROOM_ENVS[(i + 1) % SHOWROOM_ENVS.length].id;
      renderShowroomInfo(); applyEnv(); return;
    }
    if (e.target.closest('[data-lights-toggle]')) { toggleLights(); return; }
    if (e.target.closest('[data-colour-cycle]')) { cycleColour(1); return; }
    if (e.target.closest('[data-camera-cycle]')) { cycleCamera(); return; }
    if (e.target.closest('[data-fav]')) {
      if (favCars.has(state.carId)) favCars.delete(state.carId);
      else favCars.add(state.carId);
      storeSet('webac.favCars', [...favCars]);
      renderHero(); renderCars(); return;
    }
    const rateBtn = e.target.closest('[data-rate]');
    if (rateBtn) {
      const n = +rateBtn.dataset.rate;
      if (Math.round(carRatings[state.carId] || 0) === n) delete carRatings[state.carId];
      else carRatings[state.carId] = n;
      storeSet('webac.carRatings', carRatings);
      renderHero(); renderCars(); return;
    }
    const groupBtn = e.target.closest('[data-group]');
    if (groupBtn) { state.groupMode = groupBtn.dataset.group; renderCars(); return; }
    const swatch = e.target.closest('[data-swatch]');""")
rep("""    const filterBtn = e.target.closest('[data-filter]');
    if (filterBtn) { state.classFilter = filterBtn.dataset.filter; renderCars(); return; }
""", "")
rep("""  function onInput(e) {
    const role = e.target.dataset?.role;""",
"""  function onInput(e) {
    const role = e.target.dataset?.role;
    if (role === 'car-search') { state.carQuery = e.target.value; renderCars(); return; }""")
rep("""  function onKeydown(e) {
    const inSearch = e.target?.dataset?.role === 'track-search';""",
"""  function onKeydown(e) {
    if (showroom.open) { // vanilla showroom keys (deep §9)
      if (e.key === 'Escape') { e.preventDefault(); closeShowroom(); }
      else if (e.key === 'l' || e.key === 'L') toggleLights();
      else if (e.key === 'PageDown') { e.preventDefault(); cycleColour(1); }
      else if (e.key === 'PageUp') { e.preventDefault(); cycleColour(-1); }
      else if (e.key.startsWith('Arrow') && stage) {
        e.preventDefault();
        if (e.key === 'ArrowLeft') stage.az += 0.14;
        if (e.key === 'ArrowRight') stage.az -= 0.14;
        if (e.key === 'ArrowUp') stage.el = clamp(stage.el + 0.06, 0.03, 1.15);
        if (e.key === 'ArrowDown') stage.el = clamp(stage.el - 0.06, 0.03, 1.15);
        stage.dirty = true;
      }
      return;
    }
    const inSearch = e.target?.dataset?.role === 'track-search';""")
rep("    if (e.key === 'Enter') {\n      if (inSearch) {",
    "    if (e.key === 'Enter') {\n      if (e.target?.dataset?.role === 'car-search') { e.preventDefault(); return; }\n      if (inSearch) {")
rep("      rootEl.removeEventListener('click', onClick);",
    "      disposeStage();\n      rootEl.removeEventListener('click', onClick);")
rep("${rpm / 1000}k</text>`;", "${rpm}</text>`;")
rep('stroke="#f5e216" stroke-width="1.8"', 'stroke="#f5e216" stroke-width="1.5"')
rep('stroke="#e53935" stroke-width="1.8"', 'stroke="#e53935" stroke-width="1.5"')
p.write_text(s); print('part3 ok')
