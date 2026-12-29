// postfx.js — self-contained HDR post-processing pipeline for WEB-AC.
//
// API:
//   const post = new PostFX(renderer, { quality: 'high' | 'medium' | 'low' });
//   post.setQuality(q);                       // low => enabled=false (direct render)
//   post.setSize(width, height, pixelRatio);  // CSS size + DPR; reallocates RTs
//   post.render(scene, camera, { dt, environment });
//   post.dispose();
//   post.enabled                              // getter
//
// Pipeline (enabled):
//   1. scene -> RGBA16F HalfFloat RT (+ DepthTexture), linear HDR
//   2. half-res depth SSAO (12/8 samples, hash rotation) + 3x3 blur
//   3. quarter-res screen-space god rays (radial blur of far-depth bright mask)
//   4. composite: AO (0.7) + exponential height fog w/ HG sun in-scatter + god rays
//   5. HDR bloom: threshold+soft-knee extract, separable Gaussian (half),
//      wider quarter-res blur (high only)
//   6. ACES filmic (three fit) + linear->sRGB + vignette + dither -> LDR RT
//   7. light FXAA -> screen
//
// Any WebGL2 / float-RT / shader failure self-disables and falls back to
// renderer.setRenderTarget(null); renderer.render(scene, camera).

import * as THREE from 'three';

const EMPTY_PARAMS = { dt: 0, environment: null };
const SSAO_MAX = 12;
const GOD_MAX = 24;
const FAIL = { postfx: 'failed' };

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const HASH_GLSL = /* glsl */`
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`;

const SSAO_FRAG = /* glsl */`
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform mat4 uProj;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uRadius;
uniform float uBias;
uniform float uPower;
uniform int uSamples;
varying vec2 vUv;

${HASH_GLSL}

float linDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

vec3 viewFromDepth(vec2 uv, float d) {
  vec4 c = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 v = uProjInv * c;
  return v.xyz / v.w;
}

void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.9999) {
    gl_FragColor = vec4(1.0);
    return;
  }

  vec3 p = viewFromDepth(vUv, d);
  vec2 uvR = vUv + vec2(uTexel.x, 0.0);
  vec2 uvU = vUv + vec2(0.0, uTexel.y);
  vec3 pR = viewFromDepth(uvR, texture2D(tDepth, uvR).x);
  vec3 pU = viewFromDepth(uvU, texture2D(tDepth, uvU).x);

  vec3 n = cross(pR - p, pU - p);
  float nl = length(n);
  n = nl > 1e-12 ? n / nl : vec3(0.0, 0.0, 1.0);
  if (dot(n, -p) < 0.0) n = -n;

  float rnd = hash12(gl_FragCoord.xy) * 6.28318530718;
  float cs = cos(rnd);
  float sn = sin(rnd);
  vec3 up = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t = normalize(cross(up, n));
  vec3 b = cross(n, t);

  float invSamples = 1.0 / float(uSamples);
  float occ = 0.0;

  for (int i = 0; i < ${SSAO_MAX}; i++) {
    if (i >= uSamples) break;
    float fi = float(i);
    float t01 = (fi + 0.5) * invSamples;
    float ang = fi * 2.39996322973 + rnd;
    float rad = sqrt(t01);
    float sx = cos(ang) * rad;
    float sy = sin(ang) * rad;
    float sz = sqrt(max(0.0, 1.0 - sx * sx - sy * sy));
    float rx = sx * cs - sy * sn;
    float ry = sx * sn + sy * cs;
    vec3 dir = t * rx + b * ry + n * sz;

    float scale = mix(0.25, 1.0, t01);
    vec3 sp = p + dir * (uRadius * scale);

    vec4 clip = uProj * vec4(sp, 1.0);
    if (clip.w <= 0.0) continue;
    vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;

    float sd = texture2D(tDepth, suv).x;
    float geomZ = -linDepth(sd);
    float rangeCheck = smoothstep(0.0, 1.0, uRadius / max(abs(p.z - geomZ), 1e-4));
    if (geomZ > sp.z + uBias) occ += rangeCheck;
  }

  float ao = clamp(1.0 - occ * invSamples, 0.0, 1.0);
  ao = pow(ao, uPower);
  gl_FragColor = vec4(vec3(ao), 1.0);
}
`;

const AO_BLUR_FRAG = /* glsl */`
uniform sampler2D tAO;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      sum += texture2D(tAO, vUv + vec2(float(x), float(y)) * uTexel).r;
    }
  }
  gl_FragColor = vec4(vec3(sum / 9.0), 1.0);
}
`;

const GOD_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform vec2 uSunUV;
uniform int uSteps;
uniform float uStrength;
uniform float uTime;
varying vec2 vUv;

${HASH_GLSL}

void main() {
  if (uStrength <= 0.001) {
    gl_FragColor = vec4(0.0);
    return;
  }
  float jitter = hash12(gl_FragCoord.xy + vec2(uTime * 37.0, uTime * 17.0));
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  float invSteps = 1.0 / float(uSteps);

  for (int i = 0; i < ${GOD_MAX}; i++) {
    if (i >= uSteps) break;
    float t = (float(i) + jitter) * invSteps;
    vec2 p = mix(vUv, uSunUV, t);
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) continue;
    float w = 1.0 - t * 0.8;
    wsum += w;
    float d = texture2D(tDepth, p).x;
    if (d >= 0.9999) {
      vec3 c = texture2D(tScene, p).rgb;
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float bright = smoothstep(0.25, 1.5, lum);
      acc += min(c, vec3(6.0)) * (bright * w);
    }
  }
  acc /= max(wsum, 1e-4);
  gl_FragColor = vec4(acc * uStrength, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tAO;
uniform sampler2D tGod;
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform float uNear;
uniform float uFar;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunI;
uniform float uSunHaze;
uniform float uAOAmount;
uniform vec3 uGodColor;
uniform float uGodStrength;
varying vec2 vUv;

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;

  if (d < 0.9999) {
    float ao = texture2D(tAO, vUv).r;
    col *= mix(1.0, ao, uAOAmount);

    vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 viewPos = vp.xyz / vp.w;
    float dist = length(viewPos);
    vec3 worldPos = (uCamWorld * vec4(viewPos, 1.0)).xyz;
    vec3 dir = normalize(worldPos - uCamPos);

    // Exponential height fog, integrated analytically along the view ray.
    float falloff = 0.016;
    float camY = uCamPos.y;
    float fragY = worldPos.y;
    float dy = fragY - camY;
    float heightIntegral;
    if (abs(dy) < 0.001) {
      heightIntegral = exp(-falloff * camY);
    } else {
      heightIntegral = (exp(-falloff * camY) - exp(-falloff * fragY)) / (falloff * dy);
    }
    heightIntegral = clamp(heightIntegral, 0.05, 2.0);

    float tau = uFogDensity * dist * heightIntegral * 0.55;
    float fogAmt = clamp(1.0 - exp(-tau), 0.0, 0.85);

    // Henyey-Greenstein sun in-scattering.
    float cosT = dot(dir, uSunDir);
    float g = 0.62;
    float hg = (1.0 - g * g) / (12.5663706 * pow(max(1.0 + g * g - 2.0 * g * cosT, 1e-4), 1.5));
    float sunScatter = hg * uSunI * uSunHaze;

    vec3 fogCol = uFogColor * 0.9 + uSunColor * (sunScatter * 0.75);
    fogCol = min(fogCol, vec3(4.0));
    col = mix(col, fogCol, fogAmt);
  }

  if (uGodStrength > 0.001) {
    col += texture2D(tGod, vUv).rgb * uGodColor * uGodStrength;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tScene, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2(0.5, -0.5)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2(-0.5, 0.5)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  c = min(c, vec3(16.0));
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold * uKnee;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  gl_FragColor = vec4(c * contrib, 1.0);
}
`;

const BLUR_FRAG = /* glsl */`
uniform sampler2D tColor;
uniform vec2 uDirection;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(tColor, vUv).rgb;
  float wsum = 1.0;
  for (int i = 1; i <= 4; i++) {
    float fi = float(i);
    float w = exp(-fi * fi * 0.16);
    sum += (texture2D(tColor, vUv + uDirection * fi).rgb
          + texture2D(tColor, vUv - uDirection * fi).rgb) * w;
    wsum += 2.0 * w;
  }
  gl_FragColor = vec4(sum / wsum, 1.0);
}
`;

const TONEMAP_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tBloomA;
uniform sampler2D tBloomB;
uniform float uExposure;
uniform float uBloomA;
uniform float uBloomB;
uniform float uVignette;
uniform float uTime;
varying vec2 vUv;

${HASH_GLSL}

float saturate1(float a) { return clamp(a, 0.0, 1.0); }
vec3 saturate3(vec3 a) { return clamp(a, 0.0, 1.0); }

vec3 rrtAndOdtFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 acesFilmic(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3( 1.60475, -0.10208, -0.00327),
    vec3(-0.53108,  1.10813, -0.07276),
    vec3(-0.07367, -0.00605,  1.07602)
  );
  color *= uExposure / 0.6;
  color = ACESInputMat * color;
  color = rrtAndOdtFit(color);
  color = ACESOutputMat * color;
  return saturate3(color);
}

vec3 linearToSRGB(vec3 c) {
  c = max(c, vec3(0.0));
  vec3 hi = 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055;
  vec3 lo = c * 12.92;
  return mix(hi, lo, 1.0 - step(vec3(0.0031308), c));
}

void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  c += texture2D(tBloomA, vUv).rgb * uBloomA;
  c += texture2D(tBloomB, vUv).rgb * uBloomB;
  c = acesFilmic(c);
  c = linearToSRGB(c);
  c = saturate3(c);

  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * uVignette;
  c *= saturate1(vig);

  float n = hash12(gl_FragCoord.xy + vec2(uTime * 13.0, uTime * 7.0));
  c += (n - 0.5) / 255.0;
  gl_FragColor = vec4(saturate3(c), 1.0);
}
`;

const FXAA_FRAG = /* glsl */`
uniform sampler2D tImage;
uniform vec2 uTexel;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec3 rgbNW = texture2D(tImage, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 rgbNE = texture2D(tImage, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
  vec3 rgbSW = texture2D(tImage, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
  vec3 rgbSE = texture2D(tImage, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
  vec3 rgbM  = texture2D(tImage, vUv).rgb;

  float lNW = luma(rgbNW);
  float lNE = luma(rgbNE);
  float lSW = luma(rgbSW);
  float lSE = luma(rgbSE);
  float lM  = luma(rgbM);

  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));

  vec2 dir = vec2(
    -((lNW + lNE) - (lSW + lSE)),
     ((lNW + lSW) - (lNE + lSE))
  );
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * uTexel;

  vec3 rgbA = 0.5 * (
    texture2D(tImage, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture2D(tImage, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture2D(tImage, vUv + dir * -0.5).rgb +
    texture2D(tImage, vUv + dir * 0.5).rgb
  );
  float lB = luma(rgbB);
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? rgbA : rgbB, 1.0);
}
`;

function isVec3(v) {
  return !!v && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.z === 'number';
}

function isColorLike(c) {
  return !!c && typeof c.r === 'number' && typeof c.g === 'number' && typeof c.b === 'number';
}

function isNum(n) {
  return typeof n === 'number' && isFinite(n);
}

export class PostFX {
  constructor(renderer, opts) {
    this._renderer = renderer || null;
    this._gl = null;
    this._supported = false;
    this._failed = false;
    this._disposed = false;
    this._guard = false;
    this._quality = 'high';
    this._w = 1;
    this._h = 1;
    this._time = 0;
    this._rt = null;
    this._fbChecked = false;

    this._halfW = 1;
    this._halfH = 1;
    this._quarterW = 1;
    this._quarterH = 1;

    this._camPos = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(0.35, 0.55, 0.45).normalize();
    this._sunUV = new THREE.Vector2(0.5, 0.5);
    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vSize = new THREE.Vector2();
    this._sunColor = new THREE.Color().setRGB(1.0, 0.82, 0.62);
    this._fogColor = new THREE.Color().setRGB(0.42, 0.48, 0.56);
    this._godColor = new THREE.Color();
    this._camWorld = new THREE.Matrix4();

    this._prevOnShaderError = null;
    this._onShaderErrorFn = null;
    this._hasDebugHook = false;

    const q = opts && typeof opts.quality === 'string' ? opts.quality : 'high';
    this._quality = (q === 'low' || q === 'medium') ? q : 'high';

    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._fsScene = new THREE.Scene();
    this._quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this._quad.frustumCulled = false;
    this._fsScene.add(this._quad);

    this._mSSAO = null;
    this._mBlur = null;
    this._mGod = null;
    this._mComposite = null;
    this._mBright = null;
    this._mTonemap = null;
    this._mFXAA = null;

    if (this._renderer) {
      this._detectSupport();
      if (this._supported) {
        this._buildMaterials();
        this._hookShaderErrors();
        this._applyQuality();
        if (this._quality !== 'low') {
          this._precompile();
          if (this._failed) this._fail();
        }
      }
    }

    if (this._supported && this._quality !== 'low') {
      this._initialSize();
    }
  }

  get enabled() {
    return !!this._renderer && this._supported && !this._failed && !this._disposed && this._quality !== 'low';
  }

  get quality() {
    return this._quality;
  }

  // ------------------------------------------------------------- setup

  _detectSupport() {
    const r = this._renderer;
    let gl = null;
    try {
      gl = r.getContext ? r.getContext() : null;
    } catch (e) {
      gl = null;
    }
    if (!gl) return;
    this._gl = gl;

    let isGL2 = false;
    try {
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) isGL2 = true;
    } catch (e) { /* ignore */ }
    if (!isGL2 && r.capabilities && r.capabilities.isWebGL2 === true) isGL2 = true;
    if (!isGL2) return;

    let ext = null;
    try {
      ext = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    } catch (e) {
      ext = null;
    }
    if (!ext) return;

    this._supported = true;
  }

  _hookShaderErrors() {
    const r = this._renderer;
    if (!r || !r.debug || typeof r.debug !== 'object') return;
    const prev = typeof r.debug.onShaderError === 'function' ? r.debug.onShaderError : null;
    this._prevOnShaderError = prev;
    const self = this;
    this._onShaderErrorFn = function onShaderError(gl, program, vs, fs) {
      if (self._guard) self._failed = true;
      if (prev) prev.call(this, gl, program, vs, fs);
    };
    r.debug.onShaderError = this._onShaderErrorFn;
    this._hasDebugHook = true;
  }

  _buildMaterials() {
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({
      uniforms,
      vertexShader: FS_VERT,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });

    this._mSSAO = mk(SSAO_FRAG, {
      tDepth: { value: null },
      uProjInv: { value: new THREE.Matrix4() },
      uProj: { value: new THREE.Matrix4() },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
      uRadius: { value: 1.2 },
      uBias: { value: 0.03 },
      uPower: { value: 1.5 },
      uSamples: { value: SSAO_MAX },
    });

    this._mBlur = mk(BLUR_FRAG, {
      tColor: { value: null },
      uDirection: { value: new THREE.Vector2() },
    });

    this._mGod = mk(GOD_FRAG, {
      tScene: { value: null },
      tDepth: { value: null },
      uSunUV: { value: new THREE.Vector2(0.5, 0.5) },
      uSteps: { value: GOD_MAX },
      uStrength: { value: 0 },
      uTime: { value: 0 },
    });

    this._mComposite = mk(COMPOSITE_FRAG, {
      tScene: { value: null },
      tDepth: { value: null },
      tAO: { value: null },
      tGod: { value: null },
      uProjInv: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
      uFogColor: { value: new THREE.Color(0.42, 0.48, 0.56) },
      uFogDensity: { value: 0.001 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1.0, 0.82, 0.62) },
      uSunI: { value: 1 },
      uSunHaze: { value: 0.5 },
      uAOAmount: { value: 0.7 },
      uGodColor: { value: new THREE.Color(1, 1, 1) },
      uGodStrength: { value: 0 },
    });

    this._mBright = mk(BRIGHT_FRAG, {
      tScene: { value: null },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
      uThreshold: { value: 1.0 },
      uKnee: { value: 0.5 },
    });

    this._mTonemap = mk(TONEMAP_FRAG, {
      tScene: { value: null },
      tBloomA: { value: null },
      tBloomB: { value: null },
      uExposure: { value: 1.0 },
      uBloomA: { value: 0.35 },
      uBloomB: { value: 0.45 },
      uVignette: { value: 0.5 },
      uTime: { value: 0 },
    });

    this._mFXAA = mk(FXAA_FRAG, {
      tImage: { value: null },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
    });
  }

  _precompile() {
    const r = this._renderer;
    if (!r || typeof r.compile !== 'function') return;
    const mats = [this._mSSAO, this._mBlur, this._mGod, this._mComposite,
      this._mBright, this._mTonemap, this._mFXAA];
    this._guard = true;
    try {
      for (let i = 0; i < mats.length; i++) {
        if (!mats[i]) continue;
        this._quad.material = mats[i];
        r.compile(this._fsScene, this._fsCam);
      }
    } catch (e) {
      this._failed = true;
    } finally {
      this._guard = false;
    }
  }

  _applyQuality() {
    if (!this._mSSAO || !this._mGod || !this._mComposite) return;
    const high = this._quality === 'high';
    this._mSSAO.uniforms.uSamples.value = high ? 12 : 8;
    this._mSSAO.uniforms.uRadius.value = high ? 1.2 : 1.35;
    this._mGod.uniforms.uSteps.value = high ? 22 : 16;
    this._mComposite.uniforms.uAOAmount.value = 0.7;
  }

  _initialSize() {
    const r = this._renderer;
    let w = 0;
    let h = 0;
    try {
      r.getDrawingBufferSize(this._vSize);
      w = Math.floor(this._vSize.x);
      h = Math.floor(this._vSize.y);
    } catch (e) {
      w = 0;
      h = 0;
    }
    if (!(w > 0 && h > 0)) {
      try {
        r.getSize(this._vSize);
        const pr = r.getPixelRatio ? r.getPixelRatio() : 1;
        w = Math.floor(this._vSize.x * (pr > 0 ? pr : 1));
        h = Math.floor(this._vSize.y * (pr > 0 ? pr : 1));
      } catch (e) {
        w = 1;
        h = 1;
      }
    }
    if (!(w > 0 && h > 0)) {
      w = 1;
      h = 1;
    }
    this._w = w;
    this._h = h;
    this._allocate();
  }

  // ------------------------------------------------------------- API

  setQuality(q) {
    const nq = (q === 'low' || q === 'medium' || q === 'high') ? q : 'high';
    if (nq === this._quality) return;
    this._quality = nq;
    this._disposeRTs();
    if (this.enabled) {
      this._applyQuality();
      this._allocate();
    }
  }

  setSize(width, height, pixelRatio) {
    const pr = isNum(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
    const wRaw = isNum(width) && width > 0 ? width : 1;
    const hRaw = isNum(height) && height > 0 ? height : 1;
    const w = Math.max(1, Math.floor(wRaw * pr));
    const h = Math.max(1, Math.floor(hRaw * pr));
    if (w === this._w && h === this._h && (this._rt || !this.enabled)) return;
    this._w = w;
    this._h = h;
    this._disposeRTs();
    if (this.enabled) this._allocate();
  }

  render(scene, camera, params) {
    const r = this._renderer;
    if (!r) return;
    if (this._disposed) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }

    if (this.enabled && !this._rt) {
      try {
        r.getDrawingBufferSize(this._vSize);
        const w = Math.floor(this._vSize.x);
        const h = Math.floor(this._vSize.y);
        if (w > 0 && h > 0 && (w !== this._w || h !== this._h)) {
          this._w = w;
          this._h = h;
        }
      } catch (e) { /* ignore */ }
      this._allocate();
    }

    if (!this.enabled || !this._rt) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }

    const prevAutoClear = r.autoClear;
    try {
      this._renderInternal(scene, camera, params || EMPTY_PARAMS);
    } catch (err) {
      try { r.setRenderTarget(null); } catch (e) { /* ignore */ }
      this._fail();
      try {
        r.autoClear = prevAutoClear;
        r.setRenderTarget(null);
        r.render(scene, camera);
      } catch (e) { /* nothing else we can do */ }
    } finally {
      r.autoClear = prevAutoClear;
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._disposeRTs();
    const mats = [this._mSSAO, this._mBlur, this._mGod, this._mComposite,
      this._mBright, this._mTonemap, this._mFXAA];
    for (let i = 0; i < mats.length; i++) {
      if (mats[i] && typeof mats[i].dispose === 'function') mats[i].dispose();
    }
    this._mSSAO = this._mBlur = this._mGod = this._mComposite = null;
    this._mBright = this._mTonemap = this._mFXAA = null;
    if (this._quad) {
      if (this._quad.geometry) this._quad.geometry.dispose();
      if (this._fsScene) this._fsScene.remove(this._quad);
      this._quad.material = null;
      this._quad = null;
    }
    this._fsScene = null;
    this._fsCam = null;

    const r = this._renderer;
    if (this._hasDebugHook && r && r.debug && typeof r.debug === 'object') {
      if (r.debug.onShaderError === this._onShaderErrorFn) {
        r.debug.onShaderError = this._prevOnShaderError;
      }
    }
    this._hasDebugHook = false;
    this._supported = false;
  }

  // ------------------------------------------------------------- RTs

  _mkRT(w, h, type, depthBuffer) {
    return new THREE.WebGLRenderTarget(w, h, {
      type,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: !!depthBuffer,
      stencilBuffer: false,
      generateMipmaps: false,
    });
  }

  _allocate() {
    if (!this._supported || !this._renderer || this._quality === 'low') return;
    const w = Math.max(1, this._w);
    const h = Math.max(1, this._h);
    const hw = Math.max(1, w >> 1);
    const hh = Math.max(1, h >> 1);
    const qw = Math.max(1, w >> 2);
    const qh = Math.max(1, h >> 2);

    try {
      const scene = this._mkRT(w, h, THREE.HalfFloatType, true);
      const depthTex = new THREE.DepthTexture(w, h);
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      scene.depthTexture = depthTex;

      const rt = {
        scene,
        ssao: this._mkRT(hw, hh, THREE.UnsignedByteType, false),
        ssaoBlur: this._mkRT(hw, hh, THREE.UnsignedByteType, false),
        god: this._mkRT(qw, qh, THREE.HalfFloatType, false),
        lit: this._mkRT(w, h, THREE.HalfFloatType, false),
        bright: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        blurTmp: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        bloomHalf: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        bloomQTmp: null,
        bloomQ: null,
        ldr: this._mkRT(w, h, THREE.UnsignedByteType, false),
      };

      if (this._quality === 'high') {
        rt.bloomQTmp = this._mkRT(qw, qh, THREE.HalfFloatType, false);
        rt.bloomQ = this._mkRT(qw, qh, THREE.HalfFloatType, false);
      }

      this._rt = rt;
      this._halfW = hw;
      this._halfH = hh;
      this._quarterW = qw;
      this._quarterH = qh;
      this._fbChecked = false;
    } catch (e) {
      this._fail();
    }
  }

  _disposeRTs() {
    const rt = this._rt;
    if (!rt) return;
    for (const k in rt) {
      const t = rt[k];
      if (!t) continue;
      try {
        if (t.depthTexture && typeof t.depthTexture.dispose === 'function') t.depthTexture.dispose();
        if (typeof t.dispose === 'function') t.dispose();
      } catch (e) { /* ignore */ }
    }
    this._rt = null;
    this._fbChecked = false;
  }

  _fail() {
    this._failed = true;
    this._supported = false;
    this._disposeRTs();
  }

  // ------------------------------------------------------------- passes

  _pass(mat, target) {
    const r = this._renderer;
    this._quad.material = mat;
    r.setRenderTarget(target);
    this._guard = true;
    try {
      r.render(this._fsScene, this._fsCam);
    } finally {
      this._guard = false;
    }
    if (this._failed) throw FAIL;
  }

  _passScreen(mat) {
    const r = this._renderer;
    this._quad.material = mat;
    r.setRenderTarget(null);
    this._guard = true;
    try {
      r.render(this._fsScene, this._fsCam);
    } finally {
      this._guard = false;
    }
    if (this._failed) throw FAIL;
  }

  // ------------------------------------------------------------- frame

  _renderInternal(scene, camera, params) {
    const r = this._renderer;
    const gl = this._gl;
    const rt = this._rt;
    const w = this._w;
    const h = this._h;

    const dt = isNum(params.dt) ? Math.min(Math.max(params.dt, 0), 0.1) : 0;
    this._time += dt;
    const time = this._time % 3600;

    const env = params.environment || null;
    const cur = env && env._cur ? env._cur : null;

    // Sun direction.
    const sd = (cur && isVec3(cur.sunDir)) ? cur.sunDir
      : (env && isVec3(env.sunDir)) ? env.sunDir : null;
    if (sd) {
      this._sunDir.set(sd.x, sd.y, sd.z);
      if (this._sunDir.lengthSq() < 1e-8) this._sunDir.set(0.35, 0.55, 0.45);
      this._sunDir.normalize();
    } else {
      this._sunDir.set(0.35, 0.55, 0.45).normalize();
    }

    // Sun colour / intensity / sky occlusion.
    const sunC = cur && isColorLike(cur.sun) ? cur.sun : null;
    if (sunC) this._sunColor.setRGB(sunC.r, sunC.g, sunC.b);
    else this._sunColor.setRGB(1.0, 0.82, 0.62);

    const sunI = (cur && isNum(cur.sunI) && cur.sunI >= 0) ? cur.sunI : 1.0;
    const discOp = (cur && isNum(cur.discOp)) ? Math.min(Math.max(cur.discOp, 0), 1) : 0.5;
    const cloudOp = (cur && isNum(cur.cloudOp)) ? Math.min(Math.max(cur.cloudOp, 0), 1) : 0;
    const weather = (env && typeof env.weather === 'string') ? env.weather : '';
    const isNight = !!(env && env.isNight);

    // Fog.
    if (env && isColorLike(env.fogColor)) {
      this._fogColor.setRGB(env.fogColor.r, env.fogColor.g, env.fogColor.b);
    } else if (cur && isColorLike(cur.fog)) {
      this._fogColor.setRGB(cur.fog.r, cur.fog.g, cur.fog.b);
    } else {
      this._fogColor.setRGB(0.42, 0.48, 0.56);
    }
    let fogDensity = 0.001;
    if (env && isNum(env.fogDensity)) fogDensity = env.fogDensity;
    else if (cur && isNum(cur.fogDensity)) fogDensity = cur.fogDensity;
    fogDensity = Math.min(Math.max(fogDensity, 0), 0.05);

    // Camera data.
    camera.getWorldPosition(this._camPos);
    this._camWorld.copy(camera.matrixWorld);
    let near = isNum(camera.near) && camera.near > 0 ? camera.near : 0.1;
    let far = isNum(camera.far) && camera.far > near ? camera.far : 4000;

    // Sun visibility for god rays.
    let godStrength = 0;
    const heavyWeather = weather === 'rain' || weather === 'overcast' || cloudOp > 0.85;
    if (!heavyWeather && discOp > 0.02) {
      this._vA.setFromMatrixColumn(camera.matrixWorld, 2).negate();
      const facing = this._vA.dot(this._sunDir);
      if (facing > 0.03) {
        this._vB.copy(this._sunDir).multiplyScalar(1000).add(this._camPos).project(camera);
        if (isFinite(this._vB.x) && isFinite(this._vB.y) && this._vB.z < 1.5) {
          let sx = this._vB.x * 0.5 + 0.5;
          let sy = this._vB.y * 0.5 + 0.5;
          if (sx < -0.5) sx = -0.5; else if (sx > 1.5) sx = 1.5;
          if (sy < -0.5) sy = -0.5; else if (sy > 1.5) sy = 1.5;
          this._sunUV.set(sx, sy);
          godStrength = discOp * (1 - cloudOp * 0.6) * (isNight ? 0.35 : 1.0)
            * Math.min(1, Math.max(0, (facing - 0.03) / 0.12));
          if (godStrength < 0.01) godStrength = 0;
        }
      }
    }
    const sunHaze = Math.min(1, Math.max(0,
      discOp * (1 - cloudOp * 0.75) * (isNight ? 0.5 : 1.0)));

    const prevAutoClear = r.autoClear;
    r.autoClear = true;

    try {
      // 1. Scene -> linear HDR RT.
      r.setRenderTarget(rt.scene);
      if (!this._fbChecked && gl) {
        this._fbChecked = true;
        try {
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw FAIL;
        } catch (e) {
          if (e === FAIL) throw FAIL;
          // Query failure is non-fatal; let the render decide.
        }
      }
      this._guard = false;
      r.render(scene, camera);

      // 2. SSAO + blur (half res).
      const uSSAO = this._mSSAO.uniforms;
      uSSAO.tDepth.value = rt.scene.depthTexture;
      uSSAO.uProjInv.value.copy(camera.projectionMatrixInverse);
      uSSAO.uProj.value.copy(camera.projectionMatrix);
      uSSAO.uTexel.value.set(1 / w, 1 / h);
      uSSAO.uNear.value = near;
      uSSAO.uFar.value = far;
      this._pass(this._mSSAO, rt.ssao);

      const uBlur = this._mBlur.uniforms;
      uBlur.tColor.value = rt.ssao.texture;
      uBlur.uDirection.value.set(1 / this._halfW, 1 / this._halfH);
      this._pass(this._mBlur, rt.ssaoBlur);

      // 3. Screen-space god rays (quarter res).
      if (godStrength > 0.001) {
        const uGod = this._mGod.uniforms;
        uGod.tScene.value = rt.scene.texture;
        uGod.tDepth.value = rt.scene.depthTexture;
        uGod.uSunUV.value.copy(this._sunUV);
        uGod.uStrength.value = godStrength;
        uGod.uTime.value = time;
        this._pass(this._mGod, rt.god);
      }

      // 4. Composite: AO + height fog + sun in-scatter + god rays.
      const uComp = this._mComposite.uniforms;
      uComp.tScene.value = rt.scene.texture;
      uComp.tDepth.value = rt.scene.depthTexture;
      uComp.tAO.value = rt.ssaoBlur.texture;
      uComp.tGod.value = rt.god.texture;
      uComp.uProjInv.value.copy(camera.projectionMatrixInverse);
      uComp.uCamWorld.value.copy(this._camWorld);
      uComp.uCamPos.value.copy(this._camPos);
      uComp.uNear.value = near;
      uComp.uFar.value = far;
      uComp.uFogColor.value.copy(this._fogColor);
      uComp.uFogDensity.value = fogDensity;
      uComp.uSunDir.value.copy(this._sunDir);
      uComp.uSunColor.value.copy(this._sunColor);
      uComp.uSunI.value = sunI;
      uComp.uSunHaze.value = sunHaze;
      if (godStrength > 0.001) {
        this._godColor.copy(this._sunColor).multiplyScalar(0.8 + Math.min(sunI, 3) * 0.2);
        uComp.uGodColor.value.copy(this._godColor);
        uComp.uGodStrength.value = 1.25;
      } else {
        uComp.uGodStrength.value = 0;
      }
      this._pass(this._mComposite, rt.lit);

      // 5. Bloom: bright extract (half) -> separable blur (half) -> wider blur (quarter).
      const uBright = this._mBright.uniforms;
      uBright.tScene.value = rt.lit.texture;
      uBright.uTexel.value.set(1 / w, 1 / h);
      uBright.uThreshold.value = 1.0;
      uBright.uKnee.value = 0.5;
      this._pass(this._mBright, rt.bright);

      uBlur.tColor.value = rt.bright.texture;
      uBlur.uDirection.value.set(1 / this._halfW, 0);
      this._pass(this._mBlur, rt.blurTmp);

      uBlur.tColor.value = rt.blurTmp.texture;
      uBlur.uDirection.value.set(0, 1 / this._halfH);
      this._pass(this._mBlur, rt.bloomHalf);

      if (rt.bloomQ && rt.bloomQTmp) {
        uBlur.tColor.value = rt.bloomHalf.texture;
        uBlur.uDirection.value.set(0.8 / this._halfW, 0);
        this._pass(this._mBlur, rt.bloomQTmp);

        uBlur.tColor.value = rt.bloomQTmp.texture;
        uBlur.uDirection.value.set(0, 1.6 / this._quarterH);
        this._pass(this._mBlur, rt.bloomQ);
      }

      // 6. ACES + sRGB + vignette + dither -> LDR RT.
      const uTM = this._mTonemap.uniforms;
      uTM.tScene.value = rt.lit.texture;
      uTM.tBloomA.value = rt.bloomHalf.texture;
      uTM.tBloomB.value = rt.bloomQ ? rt.bloomQ.texture : rt.bloomHalf.texture;
      uTM.uExposure.value = isNum(r.toneMappingExposure) ? r.toneMappingExposure : 1.0;
      if (rt.bloomQ) {
        uTM.uBloomA.value = 0.35;
        uTM.uBloomB.value = 0.45;
      } else {
        uTM.uBloomA.value = 0.5;
        uTM.uBloomB.value = 0;
      }
      uTM.uVignette.value = 0.5;
      uTM.uTime.value = time;
      this._pass(this._mTonemap, rt.ldr);

      // 7. FXAA -> screen.
      const uFX = this._mFXAA.uniforms;
      uFX.tImage.value = rt.ldr.texture;
      uFX.uTexel.value.set(1 / w, 1 / h);
      this._passScreen(this._mFXAA);
    } finally {
      r.autoClear = prevAutoClear;
    }
  }
}

export default PostFX;
