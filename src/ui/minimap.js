// minimap.js — HUD track map (WEB-AC, original UI).
//
// Ribbon-style circuit outline with live car dots. Two rotation modes:
// 'north' (default, fixed north-up, vanilla AC) and 'heading' (whole
// circuit rotates so the player's heading points up, rescaled to fill
// the panel; aspect always preserved — rotation+uniform scale only).
// DOM/canvas only; no three.js. The pure helper `trackOutlinePoints`
// has no DOM dependency and can be reused by the track-select screen
// to draw a circuit preview.
//
// Coordinate / heading conventions (shared, see core/utils.js):
//   - World metres: +X east, +Z south, -Z north.
//   - Heading 0 faces -Z (north); forward = (sin h, -cos h).
//   - North-up map therefore maps screenX ∝ x and screenY ∝ z.
//
// API:
//   export class Minimap {
//     constructor(trackDef, opts = { size: 180 })
//     element                 // wrapper <div> containing the <canvas>
//     update(positions, opts?)// [{ x, z, isPlayer, heading?, isLeader?/
//                             //    position?, color?, inPit?, lapsDown? }]
//                             // opts: { yellowSector(s), sectorCount,
//                             //   rotationMode, opacity, size, settings }
//     setTrack(trackDef)
//     setSize(size)           // panel edge CSS px (<=3 = x180 multiplier)
//     setOpacity(0.15..1)     // whole-widget opacity (settings hook)
//     setRotationMode(mode)   // 'north' | 'heading'; toggleRotationMode()
//     applySettings(settings) // { minimap:{size,opacity,rotationMode,
//                             //   sectorColors} } or flat minimap* keys
//     unmount()               // destroy() alias
//   }
//   export function trackOutlinePoints(trackDef, n) -> [[x, z], ...]
//   export function minimapFit(trackDef, size, padding?) -> fit geometry
//
// trackDef shape (CONTRACT.md): { controlPoints: [[x, z], ...] (closed
// loop, metres), width?, startProgress? (0..1 along the loop), ... }.
// Points given as { x, z } objects are also tolerated, as is passing a
// bare control-point array instead of a trackDef.

const REDRAW_INTERVAL_MS = 50; // ~20 Hz cap north-up, regardless of rate
const REDRAW_HEADING_MS = 33; // heading-up rotation needs the extra step
// Always-on sector tinting (muted, over the asphalt, under centreline);
// yellow-flag arc overrides full-width. Cycles if sectorCount > palette.
const SECTOR_COLORS = ['#4da3ff', '#ffb84d', '#b07dff', '#3ddc97',
  '#ff7d9c', '#4dd8d0', '#d8d84d', '#ff9c4d'];
const OUTLINE_SAMPLES = 420; // spline samples for the drawn ribbon
const MAX_DPR = 3; // cap backing-store scale (3x phones stay crisp)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const finiteOr = (v, fallback) => (Number.isFinite(v) ? v : fallback);

// ---------------------------------------------------------------------------
// Pure geometry: closed Catmull-Rom sampling of the control points
// ---------------------------------------------------------------------------

/** Normalise control points to [[x, z], ...], dropping bad/duplicate pts. */
function normalizeControlPoints(trackDef) {
  const raw = Array.isArray(trackDef)
    ? trackDef
    : trackDef && Array.isArray(trackDef.controlPoints)
      ? trackDef.controlPoints
      : [];
  const pts = [];
  for (const p of raw) {
    let x, z;
    if (Array.isArray(p)) {
      [x, z] = p;
    } else if (p && typeof p === 'object') {
      x = p.x;
      z = p.z;
    }
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(x - prev[0], z - prev[1]) < 1e-6) continue;
    pts.push([x, z]);
  }
  // Closed loop: a final point repeating the first is redundant.
  if (pts.length > 1) {
    const [fx, fz] = pts[0];
    const [lx, lz] = pts[pts.length - 1];
    if (Math.hypot(lx - fx, lz - fz) < 1e-6) pts.pop();
  }
  return pts;
}

/**
 * Uniform Catmull-Rom through p1 -> p2 (p0 / p3 neighbours), u 0..1.
 * Deliberately the SAME spline family/formula as computeSpline() in
 * src/world/track.js: a centripetal variant (tried earlier) deviates from
 * the drivable road where control-point spacing varies (chicanes), so car
 * dots drifted off the drawn ribbon. Keep these formulas in lockstep.
 */
function catmullRomPoint(p0, p1, p2, p3, u) {
  const u2 = u * u;
  const u3 = u2 * u;
  const axis = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2
      + (-a + 3 * b - 3 * c + d) * u3);
  return [
    axis(p0[0], p1[0], p2[0], p3[0]),
    axis(p0[1], p1[1], p2[1], p3[1]),
  ];
}

/**
 * Sample the closed circuit outline through trackDef.controlPoints.
 * Returns exactly n points [[x, z], ...] in world metres, evenly spread
 * by spline segment (not arc length), with no duplicated closing point —
 * join last -> first to close the loop. Pure: no DOM, no mutation.
 * Degenerate input (< 3 usable control points) returns the points as-is.
 */
export function trackOutlinePoints(trackDef, n = 256) {
  const pts = normalizeControlPoints(trackDef);
  if (pts.length < 3) return pts.map(([x, z]) => [x, z]);

  const count = Math.max(3, Math.floor(finiteOr(n, 256)) || 256);
  const m = pts.length;
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    const s = (i / count) * m; // position in "segment space"
    const seg = Math.floor(s) % m;
    const u = s - Math.floor(s);
    out[i] = catmullRomPoint(
      pts[(seg - 1 + m) % m],
      pts[seg],
      pts[(seg + 1) % m],
      pts[(seg + 2) % m],
      u,
    );
  }
  return out;
}

/**
 * Point + unit tangent at arc-length fraction `progress` (0..1) around a
 * closed outline. Used for the start/finish tick.
 */
function pointAtProgress(outline, progress) {
  const m = outline.length;
  if (m === 0) return null;
  if (m === 1) return { x: outline[0][0], z: outline[0][1], tx: 0, tz: -1 };

  const lengths = new Array(m);
  let total = 0;
  for (let i = 0; i < m; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % m];
    lengths[i] = Math.hypot(b[0] - a[0], b[1] - a[1]);
    total += lengths[i];
  }
  if (total <= 0) return { x: outline[0][0], z: outline[0][1], tx: 0, tz: -1 };

  const frac = ((finiteOr(progress, 0) % 1) + 1) % 1;
  let target = frac * total;
  for (let i = 0; i < m; i++) {
    if (target <= lengths[i] || i === m - 1) {
      const a = outline[i];
      const b = outline[(i + 1) % m];
      const len = lengths[i] || 1;
      const f = clamp(target / len, 0, 1);
      return {
        x: a[0] + (b[0] - a[0]) * f,
        z: a[1] + (b[1] - a[1]) * f,
        tx: (b[0] - a[0]) / len,
        tz: (b[1] - a[1]) / len,
      };
    }
    target -= lengths[i];
  }
  return { x: outline[0][0], z: outline[0][1], tx: 0, tz: -1 };
}

/**
 * Data-driven panel fit for any trackDef: uniform scale (aspect exact,
 * never stretched per-axis), centred, with room for the ribbon's own
 * thickness so the thick outline is never clipped on elongated tracks.
 * Bounds come from the sampled outline, unioned with trackDef.bounds /
 * trackDef.mapBounds ({minX,maxX,minZ,maxZ}) when a track ships them.
 * Pure. Returns { scale, originX, originY, spanX, spanZ, aspect,
 * centerX, centerZ, trackPx, pad } (origin = screen px of world 0,0).
 */
export function minimapFit(trackDef, size = 180, padding = null) {
  const px = clamp(finiteOr(size, 180), 48, 1024);
  const pad = Number.isFinite(padding) ? Math.max(4, padding)
    : clamp(px * 0.09, 10, 20);
  const outline = trackOutlinePoints(trackDef, OUTLINE_SAMPLES);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of outline) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const b = trackDef && (trackDef.bounds || trackDef.mapBounds);
  if (b && [b.minX, b.maxX, b.minZ, b.maxZ].every(Number.isFinite)) {
    minX = Math.min(minX, b.minX); maxX = Math.max(maxX, b.maxX);
    minZ = Math.min(minZ, b.minZ); maxZ = Math.max(maxZ, b.maxZ);
  }
  if (!Number.isFinite(minX)) { // no usable geometry
    return { scale: 1, originX: px / 2, originY: px / 2, spanX: 0,
      spanZ: 0, aspect: 1, centerX: 0, centerZ: 0,
      trackPx: clamp(px * 0.045, 6, 11), pad };
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const widthM = trackDef && trackDef.width;
  const unit = px / 180;
  // Two passes: fit centreline, derive ribbon px, refit so centreline
  // span + ribbon + white edge fits inside the padded panel.
  let scale = Math.min((px - pad * 2) / spanX, (px - pad * 2) / spanZ);
  let trackPx = clamp(px * 0.045, 6, 11);
  for (let i = 0; i < 2; i++) {
    trackPx = Number.isFinite(widthM) && widthM > 0
      ? clamp(widthM * scale, 5, 13) : clamp(px * 0.045, 6, 11);
    const room = Math.max(8, px - pad * 2 - (trackPx + 3 * unit));
    scale = Math.min(room / spanX, room / spanZ);
  }
  const centerX = (minX + maxX) / 2;
  const centerZ = (minZ + maxZ) / 2;
  return { scale, spanX, spanZ, aspect: spanX / spanZ, centerX, centerZ,
    originX: px / 2 - centerX * scale, originY: px / 2 - centerZ * scale,
    trackPx, pad };
}

// ---------------------------------------------------------------------------
// Minimap component
// ---------------------------------------------------------------------------

export class Minimap {
  /**
   * @param {object|null} trackDef  see header; may be null, set later.
   * @param {object} [opts]
   * @param {number} [opts.size=180]     panel edge length, CSS px (square)
   * @param {number} [opts.padding]      inset for the outline, CSS px
   * @param {boolean} [opts.north=true]  draw the small "N" indicator
   * @param {string} [opts.rotationMode] 'north' (default) | 'heading'
   * @param {number} [opts.opacity]      whole-widget opacity 0.15..1
   * @param {boolean} [opts.sectorColors=true] always-on sector tinting
   * @param {object} [opts.settings]     see applySettings()
   */
  constructor(trackDef, opts = {}) {
    opts = opts || {};
    this._size = clamp(finiteOr(opts.size, 180), 48, 1024);
    this._padding = Number.isFinite(opts.padding) ? Math.max(4, opts.padding) : null;
    this._showNorth = opts.north !== false;
    this._rotationMode = opts.rotationMode === 'heading' ? 'heading' : 'north';
    this._opacity = clamp(finiteOr(opts.opacity, 1), 0.15, 1);
    this._sectorColors = opts.sectorColors !== false;
    this._angle = 0; // current drawn rotation (eased toward target)
    this._fitScale = 1; // heading-up fill factor (eased, >= ~0.4)

    this._positions = [];
    this._yellowSectors = [];
    // Director sectors are checkpoint-defined (world/track checkpoints
    // [.25,.5,.75] => 4 sectors), NOT thirds; hud passes lap.sectorCount.
    this._sectorCount = clamp(Math.round(finiteOr(opts.sectorCount, 3)), 1, 12);
    this._lastSignature = null;
    this._lastDraw = -Infinity;
    this._timer = null;
    this._mounted = true;
    this._dpr = 0;

    const el = document.createElement('div');
    el.className = 'webac-minimap';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Track map');
    Object.assign(el.style, {
      position: 'relative',
      width: `${this._size}px`,
      height: `${this._size}px`,
      borderRadius: '10px',
      overflow: 'hidden',
      background: 'rgba(10, 12, 16, 0.55)',
      boxShadow: '0 2px 10px rgba(0, 0, 0, 0.45)',
      opacity: String(this._opacity),
      pointerEvents: 'none',
      userSelect: 'none',
      WebkitUserSelect: 'none',
    });

    this._canvas = document.createElement('canvas');
    Object.assign(this._canvas.style, {
      display: 'block',
      width: '100%',
      height: '100%',
      aspectRatio: '1 / 1',
    });
    el.appendChild(this._canvas);
    this.element = el;
    this._ctx = this._canvas.getContext('2d');

    if (opts.settings) this.applySettings(opts.settings, true);
    this.setTrack(trackDef);
    // Let the first update() draw immediately rather than wait out the
    // throttle window started by the constructor's initial paint.
    this._lastDraw = -Infinity;
  }

  /** Replace the circuit and repaint immediately. */
  setTrack(trackDef) {
    this._trackDef = trackDef || null;
    // ~24 samples per control segment keeps tight chicanes round without
    // a heavy Path2D; floor/ceiling bound tiny/huge control sets.
    const m = normalizeControlPoints(trackDef).length;
    const samples = clamp(m * 24, OUTLINE_SAMPLES, 960);
    this._outline = trackOutlinePoints(trackDef, samples);
    this._lastSignature = null;
    this._cancelTimer();
    this._rebuildTransform();
    this._draw();
  }

  /** Resize the square panel (CSS px) and repaint immediately. */
  setSize(size) {
    const next = clamp(finiteOr(size, this._size), 48, 1024);
    if (next === this._size) return;
    this._size = next;
    this.element.style.width = `${next}px`;
    this.element.style.height = `${next}px`;
    this._lastSignature = null;
    this._cancelTimer();
    this._rebuildTransform();
    this._draw();
  }

  /** 'north' (fixed) or 'heading' (player heading up). Eases across. */
  setRotationMode(mode) {
    const next = mode === 'heading' ? 'heading' : 'north';
    if (next === this._rotationMode) return this._rotationMode;
    this._rotationMode = next;
    this._lastSignature = null;
    this._cancelTimer();
    this._draw();
    return next;
  }

  toggleRotationMode() {
    return this.setRotationMode(
      this._rotationMode === 'heading' ? 'north' : 'heading');
  }

  get rotationMode() { return this._rotationMode; }
  get opacity() { return this._opacity; }

  /** Whole-widget opacity (settings hook); clamped so it never vanishes. */
  setOpacity(value) {
    const next = clamp(finiteOr(value, this._opacity), 0.15, 1);
    if (next === this._opacity) return;
    this._opacity = next;
    this.element.style.opacity = String(next);
  }

  /**
   * Settings hook (hud/settings owner wires this; minimap owns no
   * storage). Accepts { minimap: { size, opacity, rotationMode|mode,
   * sectorColors } }, flat { minimapSize, minimapOpacity,
   * minimapRotationMode }, or the minimap object itself. size <= 3 is
   * a multiplier of the 180px base (Grasscutters-style 0.5..1.5x).
   */
  applySettings(settings, deferDraw = false) {
    if (!settings || typeof settings !== 'object' || !this.element) return;
    const m = (settings.minimap && typeof settings.minimap === 'object')
      ? settings.minimap : settings;
    let dirty = false;
    let transformDirty = false;

    // size <= 3 is a multiplier of the 180px base; larger values are px.
    const size = m.size ?? settings.minimapSize;
    if (Number.isFinite(size)) {
      const next = clamp(size <= 3 ? size * 180 : size, 48, 1024);
      if (next !== this._size) {
        this._size = next;
        this.element.style.width = `${next}px`;
        this.element.style.height = `${next}px`;
        transformDirty = true;
        dirty = true;
      }
    }
    const opacity = m.opacity ?? settings.minimapOpacity;
    if (Number.isFinite(opacity)) {
      // Opacity is a CSS change: no canvas redraw needed.
      this.setOpacity(opacity);
    }
    const mode = m.rotationMode ?? m.mode ?? settings.minimapRotationMode;
    if (mode != null) {
      const next = mode === 'heading' ? 'heading' : 'north';
      if (next !== this._rotationMode) {
        this._rotationMode = next;
        dirty = true;
      }
    }
    if (typeof m.sectorColors === 'boolean'
        && m.sectorColors !== this._sectorColors) {
      this._sectorColors = m.sectorColors;
      dirty = true;
    }
    if (!dirty) return;
    this._lastSignature = null;
    this._cancelTimer();
    // Constructor defers rebuild/draw until setTrack() runs; live changes
    // resize the canvas backing store, refit the circuit and redraw now.
    if (deferDraw) return;
    if (transformDirty) this._rebuildTransform();
    this._draw();
  }

  /**
   * Feed live car positions: [{ x, z, isPlayer, heading? }, ...] in world
   * metres. Safe to call every frame — painting is throttled internally
   * to ~20 Hz, with a trailing paint so the last positions always land.
   */
  update(positions, opts) {
    if (!this._mounted) return;
    this._positions = Array.isArray(positions) ? positions.slice() : [];
    if (opts && typeof opts === 'object') {
      if (opts.settings) this.applySettings(opts.settings);
      if (opts.rotationMode != null) this.setRotationMode(opts.rotationMode);
      if (Number.isFinite(opts.opacity)) this.setOpacity(opts.opacity);
      if (Number.isFinite(opts.size)) {
        this.setSize(opts.size <= 3 ? opts.size * 180 : opts.size);
      }
      if (typeof opts.sectorColors === 'boolean'
          && opts.sectorColors !== this._sectorColors) {
        this._sectorColors = opts.sectorColors;
        this._lastSignature = null;
      }
      if (Number.isFinite(opts.sectorCount)) {
        const n = clamp(Math.round(opts.sectorCount), 1, 12);
        if (n !== this._sectorCount) {
          this._sectorCount = n;
          this._rebuildTransform(); // sector ticks move with the count
          this._lastSignature = null;
        }
      }
      const raw = Array.isArray(opts.yellowSectors)
        ? opts.yellowSectors
        : (opts.yellowSector != null ? [opts.yellowSector] : []);
      this._yellowSectors = [...new Set(raw
        .map((v) => Math.floor(v))
        .filter((v) => v >= 0 && v < this._sectorCount))];
    }
    // Idle/paused: identical quantized state (incl. DPR, so a zoom or
    // monitor move still repaints crisp) needs no repaint at all.
    const signature = this._signature();
    // While the heading-up rotation is still easing, identical quantized
    // state still needs paints or the map would freeze mid-turn.
    const easing = Math.abs(this._angleDelta()) > 0.002
      || Math.abs(this._targetFitScale() - this._fitScale) > 0.004;
    if (signature === this._lastSignature && !easing) return;
    this._lastSignature = signature;

    const interval = this._rotationMode === 'heading'
      ? REDRAW_HEADING_MS : REDRAW_INTERVAL_MS;
    const now = performance.now();
    const elapsed = now - this._lastDraw;
    if (elapsed >= interval) {
      this._draw();
    } else if (this._timer === null) {
      this._timer = setTimeout(() => {
        this._timer = null;
        if (this._mounted) this._draw();
      }, interval - elapsed);
    }
  }

  _signature() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, MAX_DPR);
    let sig = `${this._size}|${dpr}|${this._rotationMode}|${this._sectorColors ? 1 : 0}`
      + `|${this._yellowSectors.join(',')}`;
    for (const p of this._positions) {
      if (!p) { sig += ';.'; continue; }
      sig += `;${Math.round(p.x * 2)},${Math.round(p.z * 2)},${p.isPlayer ? 1 : 0}`
        + `,${Number.isFinite(p.heading) ? Math.round(p.heading * 20) : ''}`
        + `,${p.isLeader || p.position === 1 ? 1 : 0},${p.color || ''}`
        + `,${p.inPit ? 1 : 0},${p.lapsDown || 0}`;
    }
    return sig;
  }

  /** Player heading (rad) from latest positions, or null. */
  _playerHeading() {
    const p = this._positions.find((c) => c && c.isPlayer);
    return p && Number.isFinite(p.heading) ? p.heading : null;
  }

  /** Signed shortest-arc delta from drawn angle to mode target. */
  _angleDelta() {
    const h = this._rotationMode === 'heading' ? this._playerHeading() : null;
    // Heading h: forward screen vec (sin h, -cos h); rotating the map by
    // -h puts it at (0,-1), i.e. heading-up. North mode target is 0.
    const target = h == null ? 0 : -h;
    let d = (target - this._angle) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /**
   * Fill factor for the rotated circuit: exact fit of the rotated
   * bounding box vs the north-up scale, so heading-up fills the panel
   * (Grasscutters-style) without ever stretching aspect. Capped so dot
   * sizes stay sane on near-square rotations of elongated tracks.
   */
  _targetFitScale() {
    if (this._rotationMode !== 'heading' || !this._spanX) return 1;
    const a = this._angle + this._angleDelta();
    const c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const room = Math.max(8, this._size - this._pad * 2
      - (this._trackPx + 3 * (this._size / 180)));
    const fit = Math.min(room / (c * this._spanX + sn * this._spanZ),
      room / (sn * this._spanX + c * this._spanZ));
    return clamp(fit / this._scale, 0.35, 1.5);
  }

  _cancelTimer() {
    if (this._timer !== null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  /** Stop timers and detach the element. update() is a no-op afterwards. */
  unmount() {
    this._mounted = false;
    this._cancelTimer();
    if (this._easeTimer) { clearTimeout(this._easeTimer); this._easeTimer = null; }
    if (this.element.parentNode) this.element.parentNode.removeChild(this.element);
  }

  /** Alias for unmount() (HUD teardown calls both; both are idempotent). */
  destroy() { this.unmount(); }

  // -- internals ------------------------------------------------------------

  /** Fit outline bounds into the panel (uniform scale, centred, padded). */
  _rebuildTransform() {
    const size = this._size;
    const pad = this._padding ?? clamp(size * 0.09, 10, 20);
    this._pad = pad;

    if (this._outline.length === 0) {
      this._scale = 1;
      this._originX = size / 2;
      this._originY = size / 2;
      this._trackPx = clamp(size * 0.045, 6, 11);
      this._path = null;
      this._start = null;
      this._sectorTicks = [];
      this._sectorSpans = [];
      this._sectorLabels = [];
      this._cumFrac = null;
      this._spanX = this._spanZ = 0;
      return;
    }

    // Uniform, ribbon-aware, data-driven fit (see minimapFit): aspect is
    // exact for every track, incl. new/elongated ones — letterboxed,
    // never stretched. North-up: x -> right, z -> down.
    const fit = minimapFit(this._trackDef, size, this._padding);
    this._scale = fit.scale;
    this._originX = fit.originX;
    this._originY = fit.originY;
    this._spanX = fit.spanX;
    this._spanZ = fit.spanZ;
    this._trackPx = fit.trackPx;

    // Cache the ribbon path in screen space; only cars move per paint.
    this._path = null;
    if (typeof Path2D !== 'undefined') {
      const path = new Path2D();
      this._outline.forEach(([x, z], i) => {
        const [sx, sy] = this._toScreen(x, z);
        if (i === 0) path.moveTo(sx, sy);
        else path.lineTo(sx, sy);
      });
      path.closePath();
      this._path = path;
    }

    this._startProgress = this._trackDef ? finiteOr(this._trackDef.startProgress, 0) : 0;
    // Cumulative arc-length fractions, for sector arcs/ticks.
    {
      const m = this._outline.length;
      const cum = new Float64Array(m + 1);
      for (let i = 0; i < m; i++) {
        const a = this._outline[i];
        const b = this._outline[(i + 1) % m];
        cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      const total = cum[m] || 1;
      for (let i = 0; i <= m; i++) cum[i] /= total;
      this._cumFrac = cum;
    }
    const start = pointAtProgress(this._outline, this._startProgress);
    if (start) {
      const [sx, sy] = this._toScreen(start.x, start.z);
      // Tangent in screen space (x -> right, z -> down), normalised.
      const tl = Math.hypot(start.tx, start.tz) || 1;
      this._start = { x: sx, y: sy, tx: start.tx / tl, ty: start.tz / tl };
    } else {
      this._start = null;
    }

    // Sector spans: real boundaries when the track ships them
    // (sectorBoundaries/checkpoints = lap fractions from start, e.g.
    // [.25,.5,.75]) and they agree with sectorCount; else equal splits
    // of lap distance from the start line (director default quarters).
    const nSec = this._sectorCount || 3;
    const rawB = this._trackDef
      && (this._trackDef.sectorBoundaries || this._trackDef.checkpoints);
    const bounds = Array.isArray(rawB)
      ? [...new Set(rawB.filter((v) => Number.isFinite(v) && v > 0 && v < 1))]
        .sort((a, b) => a - b)
      : [];
    const edges = (bounds.length === nSec - 1)
      ? [0, ...bounds, 1]
      : Array.from({ length: nSec + 1 }, (_, i) => i / nSec);
    this._sectorSpans = edges.slice(0, -1).map((from, i) => ({
      from, span: edges[i + 1] - from,
    }));
    // Sector split ticks at each internal boundary.
    this._sectorTicks = edges.slice(1, -1).map((f) => {
      const pt = pointAtProgress(this._outline, this._startProgress + f);
      if (!pt) return null;
      const [sx, sy] = this._toScreen(pt.x, pt.z);
      const tl = Math.hypot(pt.tx, pt.tz) || 1;
      return { x: sx, y: sy, tx: pt.tx / tl, ty: pt.tz / tl };
    }).filter(Boolean);
    this._buildSectorLabels();
  }

  /** S1..Sn labels at sector midpoints, offset outward from centroid. */
  _buildSectorLabels() {
    const unit = this._size / 180;
    this._sectorLabels = (this._sectorSpans || []).map((sp, k) => {
      const pt = pointAtProgress(this._outline,
        this._startProgress + sp.from + sp.span / 2);
      if (!pt) return null;
      const [sx, sy] = this._toScreen(pt.x, pt.z);
      const tl = Math.hypot(pt.tx, pt.tz) || 1;
      let nx = pt.tz / tl, ny = -pt.tx / tl; // screen-space normal
      const c = this._size / 2;
      if ((sx - c) * nx + (sy - c) * ny < 0) { nx = -nx; ny = -ny; }
      const off = this._trackPx / 2 + 8 * unit;
      return { x: sx + nx * off, y: sy + ny * off, text: `S${k + 1}`,
        color: SECTOR_COLORS[k % SECTOR_COLORS.length] };
    }).filter(Boolean);
  }

  /** Stroke sector k of the lap (arc-length span from the start line). */
  _sectorStroke(ctx, k) {
    if (!this._cumFrac) return;
    const m = this._outline.length;
    const sp = (this._sectorSpans || [])[k];
    if (!sp) return;
    const from = ((this._startProgress + sp.from) % 1 + 1) % 1;
    const span = sp.span;
    ctx.beginPath();
    let started = false;
    // Walk in arc order starting at the first vertex at/after `from`
    // (wrapping past progress 1), so a sector crossing the start line
    // still draws both pieces; dense vertices land ends within ~1 sample.
    let first = 0;
    while (first < m && this._cumFrac[first] < from) first++;
    for (let step = 0; step <= m; step++) {
      const i = (first + step) % m;
      let f = this._cumFrac[i] - from;
      if (f < 0) f += 1;
      if (f > span) break;
      const [sx, sy] = this._toScreen(this._outline[i][0], this._outline[i][1]);
      if (!started) { ctx.moveTo(sx, sy); started = true; }
      else ctx.lineTo(sx, sy);
    }
    if (started) ctx.stroke();
  }

  _toScreen(x, z) {
    return [this._originX + x * this._scale, this._originY + z * this._scale];
  }

  /** Keep the backing store matched to size x devicePixelRatio (HiDPI). */
  _syncCanvasSize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, MAX_DPR);
    const px = Math.round(this._size * dpr);
    if (this._canvas.width !== px || this._canvas.height !== px || dpr !== this._dpr) {
      this._canvas.width = px;
      this._canvas.height = px;
      this._dpr = dpr;
    }
  }

  _draw() {
    if (!this._ctx) return;
    this._lastDraw = performance.now();
    this._syncCanvasSize();

    const ctx = this._ctx;
    const size = this._size;
    const unit = size / 180; // dot/tick sizes scale with the panel
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Subtle translucent panel + hairline border.
    this._roundedRectPath(ctx, 0.5, 0.5, size - 1, size - 1, 10);
    ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Ease rotation + fill factor toward targets (time-based, so the
    // turn rate is frame-rate independent); snap when close.
    const nowMs = performance.now();
    const dt = clamp(nowMs - (this._lastDrawMs || nowMs), 0, 100);
    this._lastDrawMs = nowMs;
    const ease = 1 - Math.exp(-dt / 130);
    const dAngle = this._angleDelta();
    this._angle += Math.abs(dAngle) < 0.002 ? dAngle : dAngle * ease;
    const dFit = this._targetFitScale() - this._fitScale;
    this._fitScale += Math.abs(dFit) < 0.004 ? dFit : dFit * ease;

    // Track + cars rotate/scale together about the panel centre (a
    // similarity transform: aspect exact). Dot/label sizes counter-scale
    // by 1/fit so markers stay constant while the ribbon fills.
    ctx.save();
    if (this._angle !== 0 || this._fitScale !== 1) {
      const c = size / 2;
      ctx.translate(c, c);
      ctx.rotate(this._angle);
      ctx.scale(this._fitScale, this._fitScale);
      ctx.translate(-c, -c);
    }
    if (this._outline.length >= 2) this._drawTrack(ctx, unit);
    this._drawCars(ctx, unit / this._fitScale);
    ctx.restore();
    if (this._showNorth) this._drawNorth(ctx, unit);

    // Keep painting while easing even if update() goes quiet (paused).
    const stillEasing = Math.abs(this._angleDelta()) > 0.002
      || Math.abs(this._targetFitScale() - this._fitScale) > 0.004;
    if (stillEasing && this._mounted && !this._easeTimer) {
      this._easeTimer = setTimeout(() => {
        this._easeTimer = null;
        if (this._mounted) this._draw();
      }, REDRAW_HEADING_MS);
    }
  }

  _drawTrack(ctx, unit) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const strokeOutline = () => {
      if (this._path) {
        ctx.stroke(this._path);
      } else {
        ctx.beginPath();
        this._outline.forEach(([x, z], i) => {
          const [sx, sy] = this._toScreen(x, z);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.closePath();
        ctx.stroke();
      }
    };

    // White edge first (slightly wider), then the dark asphalt ribbon.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = this._trackPx + 3 * unit;
    strokeOutline();

    ctx.strokeStyle = 'rgba(38, 42, 50, 0.98)';
    ctx.lineWidth = this._trackPx;
    strokeOutline();

    // Sector colouring: muted per-sector band inside the asphalt rim
    // (S1 blue, S2 amber, S3 purple, S4 green, cycling).
    if (this._sectorColors && this._sectorSpans) {
      ctx.lineWidth = Math.max(2, this._trackPx * 0.58);
      ctx.globalAlpha = 0.75;
      for (let k = 0; k < this._sectorSpans.length; k++) {
        if (this._yellowSectors.includes(k)) continue; // yellow wins
        ctx.strokeStyle = SECTOR_COLORS[k % SECTOR_COLORS.length];
        this._sectorStroke(ctx, k);
      }
      ctx.globalAlpha = 1;
    }

    // Faint dashed centreline for direction/readability.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = Math.max(1, unit);
    ctx.setLineDash([4 * unit, 5 * unit]);
    strokeOutline();
    ctx.setLineDash([]);

    // Yellow-flag sector arcs tint the ribbon (mod convention).
    if (this._yellowSectors.length) {
      ctx.strokeStyle = 'rgba(255, 212, 0, 0.85)';
      ctx.lineWidth = this._trackPx;
      ctx.setLineDash([]);
      for (const k of this._yellowSectors) this._sectorStroke(ctx, k);
    }

    // Sector split ticks: short, quiet, perpendicular to travel.
    for (const t of this._sectorTicks || []) {
      const half = this._trackPx / 2 + 1.5 * unit;
      ctx.beginPath();
      ctx.moveTo(t.x + t.ty * half, t.y - t.tx * half);
      ctx.lineTo(t.x - t.ty * half, t.y + t.tx * half);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(1, 1.4 * unit);
      ctx.stroke();
    }

    // Sector labels (counter-scaled font: constant size when rotated).
    if (this._sectorColors && this._sectorLabels) {
      const inv = 1 / this._fitScale;
      ctx.font = `700 ${Math.max(7, 8.5 * unit * inv)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const l of this._sectorLabels) {
        ctx.save();
        ctx.translate(l.x, l.y);
        ctx.rotate(-this._angle); // label upright whatever the map angle
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillText(l.text, inv, inv);
        ctx.fillStyle = l.color;
        ctx.fillText(l.text, 0, 0);
        ctx.restore();
      }
    }

    // Start/finish: chequered band across the ribbon, perpendicular to
    // the direction of travel (recon: chequered S/F tick).
    if (this._start) {
      const { x, y, tx, ty } = this._start;
      const band = Math.max(4, 5 * unit); // along travel
      const across = this._trackPx + 3 * unit; // across ribbon + edge
      const rows = 2;
      const cols = 6;
      const cw = across / cols;
      const ch = band / rows;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(ty, tx)); // +x = direction of travel
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-band / 2, -across / 2, band, across);
      ctx.fillStyle = '#111318';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 === 0) {
            ctx.fillRect(-band / 2 + r * ch, -across / 2 + c * cw, ch, cw);
          }
        }
      }
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = Math.max(0.75, unit * 0.75);
      ctx.strokeRect(-band / 2, -across / 2, band, across);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawCars(ctx, unit) {
    if (this._outline.length === 0) return; // no transform to place cars in
    const inset = 6 * unit;
    const place = (p) => {
      const [sx, sy] = this._toScreen(p.x, p.z);
      // Keep off-track cars visible pinned at the panel edge.
      return [
        clamp(sx, inset, this._size - inset),
        clamp(sy, inset, this._size - inset),
      ];
    };
    const usable = this._positions.filter(
      (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z),
    );

    // AI cars first so the player dot always paints on top.
    for (const p of usable) {
      if (p.isPlayer) continue;
      const [sx, sy] = place(p);
      const leader = p.isLeader === true || p.position === 1;
      const r = Math.max(2, (leader ? 4 : 3.4) * unit);
      ctx.globalAlpha = p.inPit ? 0.45 : 1; // pit cars dimmed
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = leader ? '#ffffff'
        : (p.lapsDown > 0 ? '#6ab0ff' // lapped: blue tint (recon)
          : (typeof p.color === 'string' && p.color ? p.color : '#e8eaed'));
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (leader) this._leaderMarker(ctx, sx, sy, r, unit);
      ctx.globalAlpha = 1;
    }

    for (const p of usable) {
      if (!p.isPlayer) continue;
      const [sx, sy] = place(p);
      const r = Math.max(3.5, 5 * unit);

      // Heading tick: forward = (sin h, -cos h) in world, and screen
      // x ∝ world x / screen y ∝ world z, so it maps directly.
      if (Number.isFinite(p.heading)) {
        const dx = Math.sin(p.heading);
        const dy = -Math.cos(p.heading);
        const len = r + 6 * unit;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dx * len, sy + dy * len);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.lineWidth = 4 * unit;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dx * len, sy + dy * len);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 * unit;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(sx, sy, r + 2.5 * unit, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(225, 6, 0, 0.45)';
      ctx.lineWidth = Math.max(1.5, 2 * unit);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#e10600';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, 2 * unit);
      ctx.stroke();
      if (p.isLeader === true || p.position === 1) {
        this._leaderMarker(ctx, sx, sy, r, unit);
      }
    }
  }

  /** Leader marker: gold ring + chevron above the dot (P1 at a glance). */
  _leaderMarker(ctx, sx, sy, r, unit) {
    ctx.beginPath();
    ctx.arc(sx, sy, r + 2.2 * unit, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = Math.max(1.2, 1.6 * unit);
    ctx.stroke();
    const w = 4.5 * unit, top = sy - r - 9 * unit;
    ctx.beginPath();
    ctx.moveTo(sx - w, top);
    ctx.lineTo(sx + w, top);
    ctx.lineTo(sx, top + 5 * unit);
    ctx.closePath();
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
  }

  _drawNorth(ctx, unit) {
    const x = this._size - 11 * unit;
    const y = 13 * unit;
    ctx.save();
    this._roundedRectPath(ctx, x - 8 * unit, y - 11 * unit, 16 * unit, 20 * unit, 5 * unit);
    ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = `600 ${Math.max(8, 9 * unit)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', x, y);
    // Arrowhead points to true north on the (possibly rotated) map:
    // north-up it points up; heading-up it swings with the circuit.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this._angle);
    ctx.beginPath();
    ctx.moveTo(0, -9 * unit);
    ctx.lineTo(-3 * unit, -4.5 * unit);
    ctx.lineTo(3 * unit, -4.5 * unit);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  _roundedRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }
}

export default Minimap;
