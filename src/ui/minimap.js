// minimap.js — HUD track map (WEB-AC, original UI).
//
// North-up, fixed-orientation circuit outline with live car dots.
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
//     update(positions, opts?)// [{ x, z, isPlayer, heading?,
//                             //    isLeader?/position?, color? }, ...];
//                             // opts: { yellowSector } | { yellowSectors: [0..2] }
//     setTrack(trackDef)
//     setSize(size)           // extra: resize the square panel (CSS px)
//     unmount()               // destroy() alias
//   }
//   export function trackOutlinePoints(trackDef, n) -> [[x, z], ...]
//
// trackDef shape (CONTRACT.md): { controlPoints: [[x, z], ...] (closed
// loop, metres), width?, startProgress? (0..1 along the loop), ... }.
// Points given as { x, z } objects are also tolerated, as is passing a
// bare control-point array instead of a trackDef.

const REDRAW_INTERVAL_MS = 50; // ~20 Hz cap, regardless of update() rate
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
   */
  constructor(trackDef, opts = {}) {
    opts = opts || {};
    this._size = clamp(finiteOr(opts.size, 180), 48, 1024);
    this._padding = Number.isFinite(opts.padding) ? Math.max(4, opts.padding) : null;
    this._showNorth = opts.north !== false;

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

  /**
   * Feed live car positions: [{ x, z, isPlayer, heading? }, ...] in world
   * metres. Safe to call every frame — painting is throttled internally
   * to ~20 Hz, with a trailing paint so the last positions always land.
   */
  update(positions, opts) {
    if (!this._mounted) return;
    this._positions = Array.isArray(positions) ? positions.slice() : [];
    if (opts && typeof opts === 'object') {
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
    if (signature === this._lastSignature) return;
    this._lastSignature = signature;

    const now = performance.now();
    const elapsed = now - this._lastDraw;
    if (elapsed >= REDRAW_INTERVAL_MS) {
      this._draw();
    } else if (this._timer === null) {
      this._timer = setTimeout(() => {
        this._timer = null;
        if (this._mounted) this._draw();
      }, REDRAW_INTERVAL_MS - elapsed);
    }
  }

  _signature() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, MAX_DPR);
    let sig = `${this._size}|${dpr}|${this._yellowSectors.join(',')}`;
    for (const p of this._positions) {
      if (!p) { sig += ';.'; continue; }
      sig += `;${Math.round(p.x * 2)},${Math.round(p.z * 2)},${p.isPlayer ? 1 : 0}`
        + `,${Number.isFinite(p.heading) ? Math.round(p.heading * 20) : ''}`
        + `,${p.isLeader || p.position === 1 ? 1 : 0},${p.color || ''}`;
    }
    return sig;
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
      this._cumFrac = null;
      return;
    }

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of this._outline) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const avail = Math.max(8, size - pad * 2);
    this._scale = Math.min(avail / spanX, avail / spanZ);
    // Screen position of world (0, 0); north-up: x -> right, z -> down.
    this._originX = size / 2 - ((minX + maxX) / 2) * this._scale;
    this._originY = size / 2 - ((minZ + maxZ) / 2) * this._scale;

    // Ribbon thickness: real track width when known, kept legible.
    const widthM = this._trackDef && this._trackDef.width;
    this._trackPx = Number.isFinite(widthM) && widthM > 0
      ? clamp(widthM * this._scale, 5, 13)
      : clamp(size * 0.045, 6, 11);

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

    // Sector split ticks at k/sectorCount of lap distance from the start
    // line (director checkpoints are evenly spaced quarters by default).
    const nSec = this._sectorCount || 3;
    this._sectorTicks = Array.from({ length: nSec - 1 }, (_, i) => (i + 1) / nSec).map((f) => {
      const pt = pointAtProgress(this._outline, this._startProgress + f);
      if (!pt) return null;
      const [sx, sy] = this._toScreen(pt.x, pt.z);
      const tl = Math.hypot(pt.tx, pt.tz) || 1;
      return { x: sx, y: sy, tx: pt.tx / tl, ty: pt.tz / tl };
    }).filter(Boolean);
  }

  /** Screen-space Path2D (or point list) for sector k of the lap. */
  _sectorStroke(ctx, k) {
    if (!this._cumFrac) return;
    const m = this._outline.length;
    const nSec = this._sectorCount || 3;
    const from = ((this._startProgress + k / nSec) % 1 + 1) % 1;
    const span = 1 / nSec;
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

    if (this._outline.length >= 2) this._drawTrack(ctx, unit);
    this._drawCars(ctx, unit);
    if (this._showNorth) this._drawNorth(ctx, unit);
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
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2, (leader ? 3.8 : 3) * unit), 0, Math.PI * 2);
      ctx.fillStyle = typeof p.color === 'string' && p.color
        ? p.color
        : (leader ? '#ffffff' : '#c9ccd1');
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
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
    }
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
    // Small arrowhead above the letter, pointing up (north).
    ctx.beginPath();
    ctx.moveTo(x, y - 9 * unit);
    ctx.lineTo(x - 3 * unit, y - 4.5 * unit);
    ctx.lineTo(x + 3 * unit, y - 4.5 * unit);
    ctx.closePath();
    ctx.fill();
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
