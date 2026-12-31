// postfx.js — self-contained HDR post-processing pipeline for WEB-AC.
//
// API:
//   const post = new PostFX(renderer, { quality: 'high' | 'medium' | 'low' });
//   post.setQuality(q);                       // low => enabled=false (direct render)
//   post.setSize(width, height, pixelRatio);  // CSS size + DPR; reallocates RTs
//   post.applyOptions({ postProcessing, saturation, exposure, effectPreset,
//                       glareQuality, crepuscularRays, fxaa }); // live settings
//   post.render(scene, camera, { dt, environment, speedKmh });
//   post.dispose();
//   post.enabled                              // getter
//
// Pipeline (enabled):
//   1. scene -> RGBA16F HalfFloat RT (+ DepthTexture), linear HDR
//   2. half-res depth SSAO (20/10 samples, hemisphere kernel, adaptive radius,
//      fade) + short sun contact-shadow march (high only) + 2-pass depth-aware blur
//   3. low-res SSGI approximation: quarter/eighth-res blurred scene colour,
//      injected as bounced light modulated by AO
//   4. quarter-res screen-space god rays (radial blur of sky/far bright mask,
//      32/18 jittered steps) + additive sun glare/veil halo in composite
//   5. composite: AO + SSGI bounce + exponential height fog w/ HG sun in-scatter
//      + god rays + glare
//   6. HDR bloom: threshold+soft-knee extract, separable Gaussian (half),
//      wider quarter-res blur (high only)
//   7. ACES filmic (three fit) + linear->sRGB + CA + filmic S-curve/vibrance
//      + speed-scaled peripheral micro-blur / edge CA / velocity vignette
//      + vignette + dither -> LDR RT
//   8. sharpen + light FXAA -> screen
//
// Any WebGL2 / float-RT / shader failure self-disables and falls back to
// renderer.setRenderTarget(null); renderer.render(scene, camera).

import * as THREE from 'three';

const EMPTY_PARAMS = { dt: 0, environment: null, speedKmh: 0 };
const SSAO_MAX = 24;
const GOD_MAX = 32;
const FAIL = { postfx: 'failed' };
// Tighter HDR bloom window: emissives (brake lights, headlights, backfire
// flames) still pop while white paint/overcast sky stay clean.
const BLOOM_THRESHOLD = 1.12;
const BLOOM_KNEE = 0.32;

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
uniform vec3 uSunDirView;
uniform float uContact;
uniform float uContactDist;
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

  // Adaptive radius/bias: wider footprint and softer contacts with distance,
  // which keeps SSAO stable on far geometry without haloing near geometry.
  float depthAbs = abs(p.z);
  float depthScale = clamp(depthAbs * 0.02, 0.0, 2.5);
  float radius = uRadius * (1.0 + depthScale * 0.6);
  float bias = uBias * (1.0 + depthScale * 1.5);
  float fade = 1.0 - smoothstep(30.0, 110.0, depthAbs);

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

    float scale = mix(0.2, 1.0, t01 * t01);
    vec3 sp = p + n * bias + dir * (radius * scale);

    vec4 clip = uProj * vec4(sp, 1.0);
    if (clip.w <= 0.0) continue;
    vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;

    float sd = texture2D(tDepth, suv).x;
    float geomZ = -linDepth(sd);
    float rangeCheck = smoothstep(0.0, 1.0, radius / max(abs(p.z - geomZ), 1e-4));
    if (geomZ > sp.z + bias) occ += rangeCheck;
  }

  float ao = clamp(1.0 - occ * invSamples, 0.0, 1.0);
  ao = mix(1.0, pow(ao, uPower), fade);

  // Short screen-space contact shadow march toward the sun (high quality).
  if (uContact > 0.001 && uSunDirView.z < -0.05) {
    vec3 origin = p + n * (bias * 1.5);
    float stepLen = uContactDist / 6.0;
    float occC = 0.0;
    for (int j = 0; j < 6; j++) {
      float dist = (float(j) + 0.5) * stepLen;
      vec3 rp = origin + uSunDirView * dist;
      vec4 clip = uProj * vec4(rp, 1.0);
      if (clip.w <= 0.0) break;
      vec2 suv = clip.xy / clip.w * 0.5 + 0.5;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) break;
      float gz = -linDepth(texture2D(tDepth, suv).x);
      float diff = gz - rp.z;
      if (diff > 0.015 && diff < uContactDist * 0.75) {
        occC += 1.0 - dist / uContactDist;
      }
    }
    occC = clamp(occC / 3.0, 0.0, 1.0);
    ao *= 1.0 - occC * uContact;
  }

  gl_FragColor = vec4(vec3(ao), 1.0);
}
`;

const AO_BLUR_FRAG = /* glsl */`
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform vec2 uDirection;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;

float linDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

void main() {
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= 0.9999) {
    gl_FragColor = vec4(1.0);
    return;
  }
  float z0 = linDepth(d0);
  float tol = max(0.1, z0 * 0.03);
  float sum = 0.0;
  float wsum = 0.0;
  for (int i = -2; i <= 2; i++) {
    float fi = float(i);
    vec2 uv = vUv + uDirection * fi;
    float di = texture2D(tDepth, uv).x;
    float w = exp(-fi * fi * 0.35);
    if (di < 0.9999) {
      float zi = linDepth(di);
      w *= exp(-abs(zi - z0) / tol);
    } else {
      w *= 0.05;
    }
    sum += texture2D(tAO, uv).r * w;
    wsum += w;
  }
  gl_FragColor = vec4(vec3(sum / max(wsum, 1e-4)), 1.0);
}
`;

const SSGI_DOWN_FRAG = /* glsl */`
uniform sampler2D tScene;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 o = uTexel;
  vec3 c = texture2D(tScene, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture2D(tScene, vUv + vec2(o.x, -o.y)).rgb;
  c += texture2D(tScene, vUv + vec2(-o.x, o.y)).rgb;
  c += texture2D(tScene, vUv + vec2(o.x, o.y)).rgb;
  c *= 0.25;
  gl_FragColor = vec4(min(c, vec3(6.0)), 1.0);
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
      float bright = smoothstep(0.28, 1.8, lum);
      acc += min(c, vec3(12.0)) * (bright * w);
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
uniform sampler2D tSSGI;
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
uniform vec3 uBounceTint;
uniform float uSSGIAmount;
uniform vec2 uSunUV;
uniform vec3 uGlareColor;
uniform float uGlareStrength;
uniform float uAspect;
varying vec2 vUv;

void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;

  if (d < 0.9999) {
    float ao = texture2D(tAO, vUv).r;
    col *= mix(1.0, ao, uAOAmount);

    // SSGI approximation: blurred local radiance injected into occluded areas,
    // art-directed by uBounceTint (ground + sun mix).
    if (uSSGIAmount > 0.001) {
      vec3 bounce = min(texture2D(tSSGI, vUv).rgb, vec3(5.0));
      float occ = clamp(1.0 - ao, 0.0, 1.0);
      float mask = mix(0.15, 1.0, occ);
      col += bounce * uBounceTint * (mask * uSSGIAmount);
    }

    vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    vec3 viewPos = vp.xyz / vp.w;
    float dist = length(viewPos);
    vec3 worldPos = (uCamWorld * vec4(viewPos, 1.0)).xyz;
    vec3 toCam = worldPos - uCamPos;
    float camDist = length(toCam);
    vec3 dir = camDist > 1e-5 ? toCam / camDist : uSunDir;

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

  // Soft sun glare / veil halo around the projected sun, occluded by depth.
  if (uGlareStrength > 0.001) {
    float vis = 1.0;
    if (uSunUV.x > 0.0 && uSunUV.x < 1.0 && uSunUV.y > 0.0 && uSunUV.y < 1.0) {
      vec2 o = vec2(0.015, 0.015);
      float vs = step(0.9999, texture2D(tDepth, uSunUV).x);
      vs += step(0.9999, texture2D(tDepth, uSunUV + vec2(o.x, 0.0)).x);
      vs += step(0.9999, texture2D(tDepth, uSunUV - vec2(o.x, 0.0)).x);
      vs += step(0.9999, texture2D(tDepth, uSunUV + vec2(0.0, o.y)).x);
      vs += step(0.9999, texture2D(tDepth, uSunUV - vec2(0.0, o.y)).x);
      vis = vs / 5.0;
    }
    vec2 gd = (vUv - uSunUV) * vec2(uAspect, 1.0);
    float g2 = dot(gd, gd);
    float halo = exp(-g2 * 6.5) * 0.55 + 0.45 / (1.0 + g2 * 22.0);
    halo *= 1.0 - smoothstep(0.75, 1.7, sqrt(g2));
    col += uGlareColor * (halo * uGlareStrength * vis);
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
uniform float uCA;
uniform float uSpeedFactor;
uniform float uContrast;
uniform float uSaturation;
uniform float uVibrance;
uniform float uPreset;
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

vec3 fetchHDR(vec2 uv) {
  vec3 c = texture2D(tScene, uv).rgb;
  c += texture2D(tBloomA, uv).rgb * uBloomA;
  c += texture2D(tBloomB, uv).rgb * uBloomB;
  return c;
}

void main() {
  vec2 q = vUv - 0.5;
  float r2 = dot(q, q);
  float r = sqrt(r2);
  // High-speed treatment stays on the outer rim and is exactly zero at
  // screen centre and when uSpeedFactor is 0 (below 140 km/h).
  float speedRim = smoothstep(0.20, 0.62, r);
  float speedEdge = clamp(uSpeedFactor, 0.0, 1.0) * speedRim;

  // Edge-only chromatic aberration, sampled in linear HDR before tonemap.
  // At speed a crisp micro-fringe is added to the outer rim only.
  float caAmt = r2 * uCA + speedEdge * r2 * 0.0055;
  vec3 c;
  if (caAmt > 0.000001) {
    vec2 off = q * caAmt;
    c.r = fetchHDR(vUv + off).r;
    c.g = fetchHDR(vUv).g;
    c.b = fetchHDR(vUv - off).b;
  } else {
    c = fetchHDR(vUv);
  }

  // Ultra-subtle peripheral radial micro-blur (velocity streak feel).
  if (speedEdge > 0.001) {
    vec2 rdir = r > 1e-4 ? q / r : vec2(0.0);
    vec2 stepUv = rdir * (0.0042 * speedEdge);
    vec3 acc = c * 2.0;
    acc += fetchHDR(clamp(vUv + stepUv * 0.55, 0.0, 1.0));
    acc += fetchHDR(clamp(vUv - stepUv * 0.55, 0.0, 1.0));
    acc += fetchHDR(clamp(vUv + stepUv * 1.15, 0.0, 1.0));
    acc += fetchHDR(clamp(vUv - stepUv * 1.15, 0.0, 1.0));
    c = mix(c, acc / 6.0, clamp(speedEdge * 0.55, 0.0, 0.5));
  }

  c = acesFilmic(c);
  c = linearToSRGB(c);
  c = saturate3(c);

  // Filmic grade in display space (single sRGB encode above, none after).
  vec3 sc = c * c * (3.0 - 2.0 * c);
  c = mix(c, sc, uContrast);
  c = c * 0.99 + 0.006;

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  c = mix(vec3(l), c, 1.0 + uVibrance * (1.0 - sat));
  c = saturate3(c);

  // Colour-effect preset: 0 = default (exact existing grade), 1 = photographic,
  // 2 = natural, 3 = sepia. Applied in display space before vignette + dither.
  if (uPreset > 0.5) {
    if (uPreset < 1.5) {
      // Photographic: deeper contrast S-curve + faint warm highlight tint.
      vec3 cp = saturate3(c);
      vec3 scp = cp * cp * (3.0 - 2.0 * cp);
      c = mix(cp, scp, 0.38);
      c = saturate3((c - 0.5) * 1.07 + 0.5);
      float lh = smoothstep(0.45, 1.0, dot(c, vec3(0.2126, 0.7152, 0.0722)));
      c = saturate3(c + vec3(0.040, 0.018, -0.012) * lh);
    } else if (uPreset < 2.5) {
      // Natural: neutral, light vibrance lift.
      float ln = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(ln), c, 1.06);
      c = saturate3(c);
    } else {
      // Sepia: warm monochrome grade with gentle contrast.
      float ls = dot(c, vec3(0.2126, 0.7152, 0.0722));
      ls = clamp((ls - 0.5) * 1.05 + 0.5, 0.0, 1.0);
      c = saturate3(vec3(ls * 1.07 + 0.05, ls * 0.96 + 0.02, ls * 0.78));
    }
  }

  float vig = 1.0 - dot(q, q) * uVignette;
  vig *= 1.0 - speedEdge * 0.09; // high-speed velocity vignette (rim only)
  c *= saturate1(vig);

  float n = hash12(gl_FragCoord.xy + vec2(uTime * 13.0, uTime * 7.0));
  c += (n - 0.5) / 255.0;
  gl_FragColor = vec4(saturate3(c), 1.0);
}
`;

const FXAA_FRAG = /* glsl */`
uniform sampler2D tImage;
uniform vec2 uTexel;
uniform float uSharpen;
uniform float uFxaa;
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
  vec3 outCol = rgbM;
  if (uFxaa > 0.5) {
    outCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;
  }

  // Subtle unsharp mask on the final image.
  if (uSharpen > 0.0001) {
    vec3 nb = (
      texture2D(tImage, vUv + vec2(uTexel.x, 0.0)).rgb +
      texture2D(tImage, vUv - vec2(uTexel.x, 0.0)).rgb +
      texture2D(tImage, vUv + vec2(0.0, uTexel.y)).rgb +
      texture2D(tImage, vUv - vec2(0.0, uTexel.y)).rgb
    ) * 0.25;
    outCol += (outCol - nb) * uSharpen;
  }
  gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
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

function clampNum(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

const PRESET_INDEX = { default: 0, photographic: 1, natural: 2, sepia: 3 };
const GLARE_SCALE = { off: 0, low: 0.35, medium: 0.65, high: 1.0, veryHigh: 1.18, ultra: 1.35 };

function smoothstepJS(e0, e1, x) {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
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
    this._aspect = 1;
    this._userDisabled = false;
    this._options = {};
    this._glareScale = 1;
    this._raysEnabled = true;
    this._fxaaOn = true;
    this._lastGlare = 0;
    this._expScale = 1;
    this._satScale = 1;
    this._baseSat = 1.07;
    this._baseVibrance = 0.12;
    this._speedFactor = 0;

    this._halfW = 1;
    this._halfH = 1;
    this._quarterW = 1;
    this._quarterH = 1;
    this._ssgiW = 1;
    this._ssgiH = 1;

    this._camPos = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(0.35, 0.55, 0.45).normalize();
    this._viewSunDir = new THREE.Vector3(0, 0, -1);
    this._sunUV = new THREE.Vector2(0.5, 0.5);
    this._vA = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._vSize = new THREE.Vector2();
    this._sunColor = new THREE.Color().setRGB(1.0, 0.82, 0.62);
    this._fogColor = new THREE.Color().setRGB(0.42, 0.48, 0.56);
    this._godColor = new THREE.Color();
    this._bounceTint = new THREE.Color().setRGB(0.5, 0.48, 0.4);
    this._glareColor = new THREE.Color();
    this._warmColor = new THREE.Color();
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
    this._mAOBlur = null;
    this._mSSGI = null;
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
    return !!this._renderer && this._supported && !this._failed && !this._disposed
      && !this._userDisabled && this._quality !== 'low';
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
      uRadius: { value: 1.15 },
      uBias: { value: 0.03 },
      uPower: { value: 1.55 },
      uSamples: { value: SSAO_MAX },
      uSunDirView: { value: new THREE.Vector3(0, 0, -1) },
      uContact: { value: 0 },
      uContactDist: { value: 1.6 },
    });

    this._mAOBlur = mk(AO_BLUR_FRAG, {
      tAO: { value: null },
      tDepth: { value: null },
      uDirection: { value: new THREE.Vector2() },
      uNear: { value: 0.1 },
      uFar: { value: 1000 },
    });

    this._mSSGI = mk(SSGI_DOWN_FRAG, {
      tScene: { value: null },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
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
      tSSGI: { value: null },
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
      uAOAmount: { value: 0.72 },
      uGodColor: { value: new THREE.Color(1, 1, 1) },
      uGodStrength: { value: 0 },
      uBounceTint: { value: new THREE.Color(0.5, 0.48, 0.4) },
      uSSGIAmount: { value: 0.2 },
      uSunUV: { value: new THREE.Vector2(0.5, 0.5) },
      uGlareColor: { value: new THREE.Color(1, 0.9, 0.75) },
      uGlareStrength: { value: 0 },
      uAspect: { value: 1 },
    });

    this._mBright = mk(BRIGHT_FRAG, {
      tScene: { value: null },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
      uThreshold: { value: BLOOM_THRESHOLD },
      uKnee: { value: BLOOM_KNEE },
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
      uCA: { value: 0.0035 },
      uSpeedFactor: { value: 0 },
      uContrast: { value: 0.16 },
      uSaturation: { value: 1.07 },
      uVibrance: { value: 0.12 },
      uPreset: { value: 0.0 },
    });

    this._mFXAA = mk(FXAA_FRAG, {
      tImage: { value: null },
      uTexel: { value: new THREE.Vector2(0.001, 0.001) },
      uSharpen: { value: 0.22 },
      uFxaa: { value: 1.0 },
    });
  }

  _materialList() {
    return [this._mSSAO, this._mAOBlur, this._mSSGI, this._mBlur, this._mGod,
      this._mComposite, this._mBright, this._mTonemap, this._mFXAA];
  }

  _precompile() {
    const r = this._renderer;
    if (!r || typeof r.compile !== 'function') return;
    const mats = this._materialList();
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
    const u = this._mSSAO.uniforms;
    u.uSamples.value = high ? 20 : 8;
    u.uRadius.value = high ? 1.15 : 1.35;
    u.uPower.value = high ? 1.55 : 1.35;
    this._mGod.uniforms.uSteps.value = high ? 32 : 18;
    this._mComposite.uniforms.uAOAmount.value = high ? 0.74 : 0.66;
    this._mComposite.uniforms.uSSGIAmount.value = high ? 0.2 : 0; // perf: SSGI high-only
    this._baseSat = high ? 1.07 : 1.04;
    this._baseVibrance = high ? 0.12 : 0.06;
    if (this._mTonemap) {
      const tm = this._mTonemap.uniforms;
      tm.uCA.value = high ? 0.0035 : 0.0;
      tm.uContrast.value = high ? 0.16 : 0.1;
      tm.uSaturation.value = this._baseSat;
      tm.uVibrance.value = this._baseVibrance;
    }
    if (this._mFXAA) {
      this._mFXAA.uniforms.uSharpen.value = high ? 0.22 : 0.1;
    }
    this._applyOptionUniforms();
  }

  // Push this._options into the live uniforms on top of the quality base.
  _applyOptionUniforms() {
    const o = this._options || {};
    const satNum = Number(o.saturation);
    const expNum = Number(o.exposure);
    const satPct = clampNum(Number.isFinite(satNum) ? satNum : 100, 0, 200);
    const expPct = clampNum(Number.isFinite(expNum) ? expNum : 100, 50, 150);
    this._satScale = satPct / 100;
    this._expScale = expPct / 100;
    const preset = (typeof o.effectPreset === 'string'
      && Object.prototype.hasOwnProperty.call(PRESET_INDEX, o.effectPreset))
      ? PRESET_INDEX[o.effectPreset] : 0;
    const glare = (typeof o.glareQuality === 'string'
      && Object.prototype.hasOwnProperty.call(GLARE_SCALE, o.glareQuality))
      ? GLARE_SCALE[o.glareQuality] : 1.0;
    this._glareScale = glare;
    this._raysEnabled = o.crepuscularRays !== false;
    this._fxaaOn = o.fxaa !== false;

    if (this._mTonemap) {
      const tm = this._mTonemap.uniforms;
      tm.uSaturation.value = this._baseSat * this._satScale;
      tm.uPreset.value = preset;
      const baseExp = (this._renderer && isNum(this._renderer.toneMappingExposure))
        ? this._renderer.toneMappingExposure : 1.0;
      tm.uExposure.value = baseExp * this._expScale;
      const bloomQ = this._rt ? !!this._rt.bloomQ : this._quality === 'high';
      tm.uBloomA.value = (bloomQ ? 0.35 : 0.5) * this._glareScale;
      tm.uBloomB.value = (bloomQ ? 0.45 : 0.0) * this._glareScale;
    }
    if (this._mComposite) {
      this._mComposite.uniforms.uGlareStrength.value = this._lastGlare * this._glareScale;
      if (!this._raysEnabled) this._mComposite.uniforms.uGodStrength.value = 0;
    }
    if (this._mGod && !this._raysEnabled) this._mGod.uniforms.uStrength.value = 0;
    if (this._mFXAA) this._mFXAA.uniforms.uFxaa.value = this._fxaaOn ? 1.0 : 0.0;
  }

  /**
   * Merge defined option keys and apply them live (no pipeline rebuild):
   *   postProcessing (boolean), saturation (0..200, default 100),
   *   exposure (50..150, default 100), effectPreset
   *   ('default'|'photographic'|'natural'|'sepia'), glareQuality
   *   ('off'|'low'|'medium'|'high'|'veryHigh'|'ultra'),
   *   crepuscularRays (boolean), fxaa (boolean).
   */
  applyOptions(opts = {}) {
    const src = opts && typeof opts === 'object' ? opts : {};
    const next = { ...this._options };
    for (const k of Object.keys(src)) {
      if (src[k] !== undefined) next[k] = src[k];
    }
    if (src.postProcessing !== undefined) {
      next.postProcessing = !!src.postProcessing;
      this._userDisabled = !next.postProcessing;
    }
    if (src.saturation !== undefined) {
      const n = Number(src.saturation);
      if (Number.isFinite(n)) next.saturation = clampNum(n, 0, 200);
    }
    if (src.exposure !== undefined) {
      const n = Number(src.exposure);
      if (Number.isFinite(n)) next.exposure = clampNum(n, 50, 150);
    }
    if (src.effectPreset !== undefined) {
      const key = String(src.effectPreset);
      if (Object.prototype.hasOwnProperty.call(PRESET_INDEX, key)) next.effectPreset = key;
    }
    if (src.glareQuality !== undefined) {
      const raw = String(src.glareQuality).toLowerCase();
      const hit = Object.keys(GLARE_SCALE).find((k) => k.toLowerCase() === raw);
      if (hit) next.glareQuality = hit;
    }
    if (src.crepuscularRays !== undefined) next.crepuscularRays = !!src.crepuscularRays;
    if (src.fxaa !== undefined) next.fxaa = !!src.fxaa;
    this._options = next;
    this._applyOptionUniforms();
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
    this._applyQuality(); // keeps _options and re-applies them over new quality bases
    if (this.enabled) this._allocate();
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
    const mats = this._materialList();
    for (let i = 0; i < mats.length; i++) {
      if (mats[i] && typeof mats[i].dispose === 'function') mats[i].dispose();
    }
    this._mSSAO = this._mAOBlur = this._mSSGI = this._mBlur = this._mGod = null;
    this._mComposite = this._mBright = this._mTonemap = this._mFXAA = null;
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
    const high = this._quality === 'high';
    const sw = Math.max(1, high ? qw : (w >> 3));
    const sh = Math.max(1, high ? qh : (h >> 3));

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
        ssaoBlur2: this._mkRT(hw, hh, THREE.UnsignedByteType, false),
        ssgiA: this._mkRT(sw, sh, THREE.HalfFloatType, false),
        ssgiB: this._mkRT(sw, sh, THREE.HalfFloatType, false),
        god: this._mkRT(qw, qh, THREE.HalfFloatType, false),
        lit: this._mkRT(w, h, THREE.HalfFloatType, false),
        bright: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        blurTmp: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        bloomHalf: this._mkRT(hw, hh, THREE.HalfFloatType, false),
        bloomQTmp: null,
        bloomQ: null,
        ldr: this._mkRT(w, h, THREE.UnsignedByteType, false),
      };

      if (high) {
        rt.bloomQTmp = this._mkRT(qw, qh, THREE.HalfFloatType, false);
        rt.bloomQ = this._mkRT(qw, qh, THREE.HalfFloatType, false);
      }

      this._rt = rt;
      this._halfW = hw;
      this._halfH = hh;
      this._quarterW = qw;
      this._quarterH = qh;
      this._ssgiW = sw;
      this._ssgiH = sh;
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
    this._aspect = w / Math.max(1, h);

    const dt = isNum(params.dt) ? Math.min(Math.max(params.dt, 0), 0.1) : 0;
    this._time += dt;
    const time = this._time % 3600;
    // Optional speed cue: 0 below 140 km/h (or when omitted/non-finite),
    // ramping smoothly to 1 at 320 km/h.
    const speedKmh = isNum(params.speedKmh) ? params.speedKmh : 0;
    const speedFactor = smoothstepJS(140, 320, speedKmh);
    this._speedFactor = speedFactor;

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

    // Low-sun factor (1 at horizon/sunrise/sunset, 0 at high noon).
    const lowSun = 1 - smoothstepJS(0.06, 0.42, this._sunDir.y);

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

    // SSGI bounce tint: ground bounce mixed with sun colour, dimmed at night.
    const ground = (cur && isColorLike(cur.hemiGround)) ? cur.hemiGround : null;
    const gr = ground ? ground.r : 0.40;
    const gg = ground ? ground.g : 0.45;
    const gb = ground ? ground.b : 0.33;
    const sr = Math.min(this._sunColor.r, 1.5);
    const sg = Math.min(this._sunColor.g, 1.5);
    const sb = Math.min(this._sunColor.b, 1.5);
    const nightK = isNight ? 0.55 : 1.0;
    this._bounceTint.setRGB(
      (gr * 0.55 + sr * 0.45) * 0.9 * nightK,
      (gg * 0.55 + sg * 0.45) * 0.9 * nightK,
      (gb * 0.55 + sb * 0.45) * 0.9 * nightK
    );

    // Camera data.
    camera.getWorldPosition(this._camPos);
    this._camWorld.copy(camera.matrixWorld);
    const near = isNum(camera.near) && camera.near > 0 ? camera.near : 0.1;
    const far = isNum(camera.far) && camera.far > near ? camera.far : 4000;

    // Sun visibility for god rays + glare/veil halo.
    let godStrength = 0;
    let glareStrength = 0;
    const heavyWeather = weather === 'rain' || weather === 'overcast' || cloudOp > 0.85;
    this._vA.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    const facing = this._vA.dot(this._sunDir);
    if (!heavyWeather && discOp > 0.02 && facing > 0.0) {
      this._vB.copy(this._sunDir).multiplyScalar(1000).add(this._camPos).project(camera);
      if (isFinite(this._vB.x) && isFinite(this._vB.y) && this._vB.z < 1.5) {
        let sx = this._vB.x * 0.5 + 0.5;
        let sy = this._vB.y * 0.5 + 0.5;
        if (sx < -0.5) sx = -0.5; else if (sx > 1.5) sx = 1.5;
        if (sy < -0.5) sy = -0.5; else if (sy > 1.5) sy = 1.5;
        this._sunUV.set(sx, sy);
        if (facing > 0.03) {
          godStrength = discOp * (1 - cloudOp * 0.6) * (isNight ? 0.35 : 1.0)
            * Math.min(1, Math.max(0, (facing - 0.03) / 0.12));
          if (godStrength < 0.01) godStrength = 0;
        }
        glareStrength = discOp * (1 - cloudOp * 0.65) * (isNight ? 0.25 : 1.0)
          * smoothstepJS(0.0, 0.2, facing) * (0.7 + 0.6 * lowSun);
        if (glareStrength < 0.01) glareStrength = 0;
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

      // 2. SSAO + 2-pass depth-aware blur (half res).
      const uSSAO = this._mSSAO.uniforms;
      uSSAO.tDepth.value = rt.scene.depthTexture;
      uSSAO.uProjInv.value.copy(camera.projectionMatrixInverse);
      uSSAO.uProj.value.copy(camera.projectionMatrix);
      uSSAO.uTexel.value.set(1 / w, 1 / h);
      uSSAO.uNear.value = near;
      uSSAO.uFar.value = far;
      this._viewSunDir.copy(this._sunDir).transformDirection(camera.matrixWorldInverse);
      uSSAO.uSunDirView.value.copy(this._viewSunDir);
      const contactOn = this._quality === 'high' && !heavyWeather && !isNight
        && this._sunDir.y > 0.02 && this._viewSunDir.z < -0.05;
      uSSAO.uContact.value = contactOn ? 0.55 : 0;
      uSSAO.uContactDist.value = 1.6;
      this._pass(this._mSSAO, rt.ssao);

      const uAOB = this._mAOBlur.uniforms;
      uAOB.tAO.value = rt.ssao.texture;
      uAOB.tDepth.value = rt.scene.depthTexture;
      uAOB.uNear.value = near;
      uAOB.uFar.value = far;
      uAOB.uDirection.value.set(1 / this._halfW, 0);
      this._pass(this._mAOBlur, rt.ssaoBlur);
      uAOB.tAO.value = rt.ssaoBlur.texture;
      uAOB.uDirection.value.set(0, 1 / this._halfH);
      this._pass(this._mAOBlur, rt.ssaoBlur2);

      // 3. Screen-space god rays (quarter res). Perf: high quality only.
      if (this._quality === 'high' && this._raysEnabled && godStrength > 0.001) {
        const uGod = this._mGod.uniforms;
        uGod.tScene.value = rt.scene.texture;
        uGod.tDepth.value = rt.scene.depthTexture;
        uGod.uSunUV.value.copy(this._sunUV);
        uGod.uStrength.value = godStrength;
        uGod.uTime.value = time;
        this._pass(this._mGod, rt.god);
      }

      // 3b. SSGI approximation: blurred low-res scene colour. Perf: high only.
      const uBlur = this._mBlur.uniforms;
      if (this._quality === 'high' && rt.ssgiA && rt.ssgiB) {
        const uDown = this._mSSGI.uniforms;
        uDown.tScene.value = rt.scene.texture;
        uDown.uTexel.value.set(1 / w, 1 / h);
        this._pass(this._mSSGI, rt.ssgiA);

        const sw = this._ssgiW;
        const sh = this._ssgiH;
        uBlur.tColor.value = rt.ssgiA.texture;
        uBlur.uDirection.value.set(1 / sw, 0);
        this._pass(this._mBlur, rt.ssgiB);

        uBlur.tColor.value = rt.ssgiB.texture;
        uBlur.uDirection.value.set(0, 1 / sh);
        this._pass(this._mBlur, rt.ssgiA);

        if (this._quality === 'high') {
          uBlur.tColor.value = rt.ssgiA.texture;
          uBlur.uDirection.value.set(2 / sw, 0);
          this._pass(this._mBlur, rt.ssgiB);

          uBlur.tColor.value = rt.ssgiB.texture;
          uBlur.uDirection.value.set(0, 2 / sh);
          this._pass(this._mBlur, rt.ssgiA);
        }
      }

      // 4. Composite: AO + SSGI + height fog + sun in-scatter + god rays + glare.
      const uComp = this._mComposite.uniforms;
      uComp.tScene.value = rt.scene.texture;
      uComp.tDepth.value = rt.scene.depthTexture;
      uComp.tAO.value = rt.ssaoBlur2.texture;
      uComp.tGod.value = rt.god.texture;
      uComp.tSSGI.value = rt.ssgiA ? rt.ssgiA.texture : null;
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
      uComp.uBounceTint.value.copy(this._bounceTint);
      uComp.uAspect.value = this._aspect;
      if (this._raysEnabled && godStrength > 0.001) {
        this._godColor.copy(this._sunColor).multiplyScalar(0.8 + Math.min(sunI, 3) * 0.2);
        this._warmColor.setRGB(1.0, 0.55, 0.28);
        this._godColor.lerp(this._warmColor, lowSun * 0.35);
        this._godColor.multiplyScalar(1.0 + 0.35 * lowSun);
        uComp.uGodColor.value.copy(this._godColor);
        uComp.uGodStrength.value = 1.25 * (0.85 + 0.45 * lowSun);
      } else {
        uComp.uGodStrength.value = 0;
      }
      this._lastGlare = glareStrength;
      if (glareStrength > 0.001) {
        uComp.uSunUV.value.copy(this._sunUV);
        this._glareColor.copy(this._sunColor).multiplyScalar(0.55 + Math.min(sunI, 3) * 0.18);
        uComp.uGlareColor.value.copy(this._glareColor);
        uComp.uGlareStrength.value = glareStrength * this._glareScale;
      } else {
        uComp.uGlareStrength.value = 0;
      }
      this._pass(this._mComposite, rt.lit);

      // 5. Bloom: bright extract (half) -> separable blur (half) -> wider blur (quarter).
      const uBright = this._mBright.uniforms;
      uBright.tScene.value = rt.lit.texture;
      uBright.uTexel.value.set(1 / w, 1 / h);
      uBright.uThreshold.value = BLOOM_THRESHOLD;
      uBright.uKnee.value = BLOOM_KNEE;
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

      // 6. ACES + sRGB + CA + grade + vignette + dither -> LDR RT.
      const uTM = this._mTonemap.uniforms;
      uTM.tScene.value = rt.lit.texture;
      uTM.tBloomA.value = rt.bloomHalf.texture;
      uTM.tBloomB.value = rt.bloomQ ? rt.bloomQ.texture : rt.bloomHalf.texture;
      const expBase = isNum(r.toneMappingExposure) ? r.toneMappingExposure : 1.0;
      uTM.uExposure.value = expBase * this._expScale;
      if (rt.bloomQ) {
        uTM.uBloomA.value = 0.35 * this._glareScale;
        uTM.uBloomB.value = 0.45 * this._glareScale;
      } else {
        uTM.uBloomA.value = 0.5 * this._glareScale;
        uTM.uBloomB.value = 0;
      }
      uTM.uVignette.value = 0.5;
      uTM.uTime.value = time;
      uTM.uSpeedFactor.value = speedFactor;
      this._pass(this._mTonemap, rt.ldr);

      // 7. Sharpen + FXAA -> screen.
      const uFX = this._mFXAA.uniforms;
      uFX.tImage.value = rt.ldr.texture;
      uFX.uTexel.value.set(1 / w, 1 / h);
      uFX.uFxaa.value = this._fxaaOn ? 1.0 : 0.0;
      this._passScreen(this._mFXAA);
    } finally {
      r.autoClear = prevAutoClear;
    }
  }
}

export default PostFX;
