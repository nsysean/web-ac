// wetReflection.js — planar reflection for the wet asphalt (plane y = 0).
//
// Renders the scene from a virtual camera mirrored across the road plane into
// a half/quarter-res render target, then patches the track's asphalt material
// via onBeforeCompile so the fragment shader samples that target projectively
// and blends it into outgoingLight (Fresnel-weighted, map-driven distortion,
// lower roughness and darker diffuse when wet).
//
// API:
//   const wet = new WetReflection(renderer, scene, track, { quality: 'high' });
//   wet.update(camera, wetness);   // wetness 0..1, call once per frame
//   wet.active;                    // true while reflections are being rendered
//   wet.dispose();
//
// Requires track.materials.asphalt and track.roadMeshes (see buildTrack).
// Never throws on missing WebGL features / unpatched shaders: it degrades to
// a no-op (active === false) instead.

import * as THREE from 'three';

const MIN_WETNESS = 0.02;
const RECOMPILE_KEY = 'wetReflection';
const QUALITY_SCALE = { high: 0.5, medium: 0.34, low: 0.25 };

// Shader chunks: standard (MeshStandardMaterial) shader in three r188.
const VERT_PARS = `
uniform mat4 uReflMatrix;
varying vec4 vReflCoord;
`;

const VERT_PROJECT = `
	vReflCoord = uReflMatrix * modelMatrix * vec4( position, 1.0 );
`;

const FRAG_PARS = `
uniform float uWetness;
uniform sampler2D uReflMap;
varying vec4 vReflCoord;
`;

const FRAG_DARKEN = `
	diffuseColor.rgb *= mix( 1.0, 0.62, uWetness );
`;

const FRAG_ROUGHNESS = `
	roughnessFactor = mix( roughnessFactor, 0.32, uWetness );
`;

const FRAG_REFLECT = `
	if ( uWetness > 0.001 && vReflCoord.w > 0.0 ) {
		vec2 wetReflUv = vReflCoord.xy / vReflCoord.w;
		vec2 wetDistort = vec2( 0.0 );
		#ifdef USE_MAP
			vec2 wetNoiseUv = vMapUv * vec2( 5.0, 2.0 );
			float wetNoiseA = texture2D( map, wetNoiseUv ).g - 0.5;
			float wetNoiseB = texture2D( map, wetNoiseUv + vec2( 0.17, 0.31 ) ).g - 0.5;
			wetDistort = vec2( wetNoiseA, wetNoiseB ) * ( 0.014 * uWetness );
		#endif
		vec3 wetViewDir = normalize( vViewPosition );
		float wetNdotV = saturate( dot( normalize( normal ), wetViewDir ) );
		float wetFresnel = pow( 1.0 - wetNdotV, 5.0 );
		float wetGrazing = pow( 1.0 - wetNdotV, 3.0 );
		float wetAmount = uWetness * mix( 0.10, 0.80, wetGrazing ) * ( 0.35 + 0.65 * ( 0.04 + 0.96 * wetFresnel ) );
		vec3 wetReflColor = texture2D( uReflMap, wetReflUv + wetDistort ).rgb;
		outgoingLight = outgoingLight * ( 1.0 - wetAmount ) + wetReflColor * wetAmount;
	}
`;

const BIAS = new THREE.Matrix4().set(
	0.5, 0.0, 0.0, 0.5,
	0.0, 0.5, 0.0, 0.5,
	0.0, 0.0, 0.5, 0.5,
	0.0, 0.0, 0.0, 1.0,
);

function normaliseQuality(q) {
	if (q === 'low' || q === 0) return 'low';
	if (q === 'high' || q === 2) return 'high';
	if (q === 'medium' || q === 1) return 'medium';
	return 'high';
}

function replaceOnce(src, needle, replacement) {
	const i = src.indexOf(needle);
	if (i < 0) return null;
	return src.slice(0, i) + replacement + src.slice(i + needle.length);
}

/**
 * Patch a MeshStandardMaterial's shader for wet-road reflection.
 * Idempotent: patching an already-patched material reuses its uniforms.
 * Returns { uniforms, restore, owned } or null if the shader template does
 * not contain the expected anchors (caller falls back to inactive).
 */
function patchMaterial(material, uniforms) {
	if (!material || !material.isMeshStandardMaterial) return null;
	if (material.userData.__wetReflection) {
		const existing = material.userData.__wetReflection;
		return { uniforms: existing.uniforms, restore: existing.restore, owned: false };
	}

	const prevOnBeforeCompile = material.onBeforeCompile;
	const prevCacheKey = material.customProgramCacheKey;

	const onBeforeCompile = (shader) => {
		if (typeof prevOnBeforeCompile === 'function') prevOnBeforeCompile.call(material, shader);
		try {
			let vs = shader.vertexShader;
			let fs = shader.fragmentShader;
			if (!vs || !fs) return;
			if (vs.includes('varying vec4 vReflCoord')) return; // already injected

			vs = replaceOnce(vs, '#include <common>', '#include <common>\n' + VERT_PARS);
			vs = vs && replaceOnce(vs, '#include <project_vertex>', '#include <project_vertex>\n' + VERT_PROJECT);
			fs = fs && replaceOnce(fs, '#include <common>', '#include <common>\n' + FRAG_PARS);
			fs = fs && replaceOnce(fs, '#include <map_fragment>', '#include <map_fragment>\n' + FRAG_DARKEN);
			fs = fs && replaceOnce(fs, '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + FRAG_ROUGHNESS);
			fs = fs && replaceOnce(fs, '#include <opaque_fragment>', FRAG_REFLECT + '\n#include <opaque_fragment>');

			if (vs && fs) {
				shader.vertexShader = vs;
				shader.fragmentShader = fs;
				shader.uniforms.uWetness = uniforms.uWetness;
				shader.uniforms.uReflMap = uniforms.uReflMap;
				shader.uniforms.uReflMatrix = uniforms.uReflMatrix;
			}
		} catch (err) {
			if (typeof console !== 'undefined') console.warn('WetReflection: shader patch failed', err);
		}
	};

	const customProgramCacheKey = () => RECOMPILE_KEY;
	material.onBeforeCompile = onBeforeCompile;
	material.customProgramCacheKey = customProgramCacheKey;

	const restore = () => {
		if (material.onBeforeCompile === onBeforeCompile) material.onBeforeCompile = prevOnBeforeCompile;
		if (material.customProgramCacheKey === customProgramCacheKey) material.customProgramCacheKey = prevCacheKey;
		delete material.userData.__wetReflection;
		material.needsUpdate = true;
	};

	material.userData.__wetReflection = { uniforms, restore };
	return { uniforms, restore, owned: true };
}

export class WetReflection {
	/**
	 * @param {THREE.WebGLRenderer} renderer
	 * @param {THREE.Scene} scene
	 * @param {object} track buildTrack() result (needs materials.asphalt, roadMeshes)
	 * @param {{quality?: 'high'|'medium'|'low'|0|1|2}} [opts]
	 */
	constructor(renderer, scene, track, { quality = 'high' } = {}) {
		this.renderer = renderer || null;
		this.scene = scene || null;
		this.track = track || null;
		this.quality = normaliseQuality(quality);
		this._scale = QUALITY_SCALE[this.quality];

		this._disposed = false;
		this._rendering = false;
		this._failed = false;
		this._wetness = 0;

		this.material = track?.materials?.asphalt || null;
		this._roadMeshes = Array.isArray(track?.roadMeshes) ? track.roadMeshes.slice() : [];

		this._uniforms = {
			uWetness: { value: 0 },
			uReflMap: { value: null },
			uReflMatrix: { value: new THREE.Matrix4() },
		};

		this._textureMatrix = new THREE.Matrix4();
		this._virtualCamera = new THREE.PerspectiveCamera();
		this._size = new THREE.Vector2();
		this._prevViewport = new THREE.Vector4();
		this._prevScissor = new THREE.Vector4();

		// Scratch vectors (avoid per-frame allocation).
		this._vPos = new THREE.Vector3();
		this._vDir = new THREE.Vector3();
		this._vTarget = new THREE.Vector3();
		this._vUp = new THREE.Vector3();

		this._rt = null;
		this._patch = null;

		try {
			if (renderer && typeof renderer.setRenderTarget === 'function' && typeof renderer.getDrawingBufferSize === 'function') {
				this._rt = this._createTarget();
				if (this._rt) this._uniforms.uReflMap.value = this._rt.texture;
			}
		} catch (err) {
			this._rt = null;
			this._failed = true;
			if (typeof console !== 'undefined') console.warn('WetReflection: render target unavailable, disabling', err);
		}

		try {
			this._patch = patchMaterial(this.material, this._uniforms);
		} catch (err) {
			this._patch = null;
			if (typeof console !== 'undefined') console.warn('WetReflection: material patch failed', err);
		}
		if (this._patch) {
			// Compile the patched shader once on next render.
			this.material.needsUpdate = true;
		}
	}

	_createTarget() {
		const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
		const w = Math.max(64, Math.floor(Math.max(size.x, 1) * this._scale));
		const h = Math.max(64, Math.floor(Math.max(size.y, 1) * this._scale));
		const rt = new THREE.WebGLRenderTarget(w, h, {
			minFilter: THREE.LinearFilter,
			magFilter: THREE.LinearFilter,
			type: THREE.UnsignedByteType,
			depthBuffer: true,
			stencilBuffer: false,
			generateMipmaps: false,
			// Linear values are stored (render targets skip tone mapping/output
			// encoding in three); leave texture.colorSpace at its linear default.
		});
		rt.texture.name = 'WetReflection';
		rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
		return rt;
	}

	/** True while wet reflections are being rendered. */
	get active() {
		return !this._disposed && !this._failed && !!this._rt && this._wetness > MIN_WETNESS;
	}

	/**
	 * Update wetness and refresh the reflection target.
	 * @param {THREE.Camera} camera main scene camera
	 * @param {number} wetness 0 (dry) .. 1 (soaked)
	 */
	update(camera, wetness) {
		if (this._disposed) return;
		const w = Math.min(1, Math.max(0, Number(wetness) || 0));

		if (!this._rt || this._failed || !camera || w <= MIN_WETNESS) {
			this._wetness = 0;
			this._uniforms.uWetness.value = 0;
			return;
		}

		this._wetness = w;
		this._uniforms.uWetness.value = w;

		try {
			this._renderReflection(camera);
		} catch (err) {
			// WebGL context lost / disabled target: degrade to dry road.
			this._failed = true;
			this._wetness = 0;
			this._uniforms.uWetness.value = 0;
			if (typeof console !== 'undefined') console.warn('WetReflection: reflection pass failed, disabling', err);
		}
	}

	_renderReflection(camera) {
		const renderer = this.renderer;
		const scene = this.scene;
		if (!scene || this._rendering) return;

		// Keep RT size in sync with the drawing buffer.
		renderer.getDrawingBufferSize(this._size);
		const rw = Math.max(64, Math.floor(Math.max(this._size.x, 1) * this._scale));
		const rh = Math.max(64, Math.floor(Math.max(this._size.y, 1) * this._scale));
		if (this._rt.width !== rw || this._rt.height !== rh) this._rt.setSize(rw, rh);

		// --- Virtual camera mirrored across the plane y = 0 ------------------
		camera.updateMatrixWorld();
		const vc = this._virtualCamera;
		this._vPos.setFromMatrixPosition(camera.matrixWorld);
		// World-space camera forward (-Z) and up (+Y).
		this._vDir.set(0, 0, -1).transformDirection(camera.matrixWorld);
		this._vUp.set(0, 1, 0).transformDirection(camera.matrixWorld);
		this._vTarget.copy(this._vPos).add(this._vDir);

		// Reflect position, look target and up across y = 0.
		this._vPos.y = -this._vPos.y;
		this._vTarget.y = -this._vTarget.y;
		this._vUp.y = -this._vUp.y;
		if (this._vUp.lengthSq() < 1e-10) this._vUp.set(0, -1, 0);

		vc.position.copy(this._vPos);
		vc.up.copy(this._vUp);
		vc.lookAt(this._vTarget);
		vc.near = camera.near;
		vc.far = camera.far;
		if (camera.layers) vc.layers.mask = camera.layers.mask;
		vc.projectionMatrix.copy(camera.projectionMatrix);
		if (camera.projectionMatrixInverse) vc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
		vc.updateMatrixWorld(true);

		// textureMatrix = bias * projection * viewInverse  (clip -> 0..1 uv)
		this._textureMatrix.copy(BIAS);
		this._textureMatrix.multiply(vc.projectionMatrix);
		this._textureMatrix.multiply(vc.matrixWorldInverse);
		this._uniforms.uReflMatrix.value.copy(this._textureMatrix);

		// --- Hide road ribbons (they face up and are invisible from below) ---
		const savedVisibility = this._roadMeshes.map((m) => m.visible);
		for (const m of this._roadMeshes) m.visible = false;
		const prevMap = this._uniforms.uReflMap.value;
		this._uniforms.uReflMap.value = null; // avoid sampling the target while rendering into it

		// --- Save renderer state, render, restore ---------------------------
		const prevTarget = renderer.getRenderTarget();
		renderer.getViewport(this._prevViewport);
		if (typeof renderer.getScissor === 'function') renderer.getScissor(this._prevScissor);
		const prevScissorTest = typeof renderer.getScissorTest === 'function' ? renderer.getScissorTest() : false;

		this._rendering = true;
		try {
			renderer.setRenderTarget(this._rt);
			renderer.render(scene, vc);
		} finally {
			this._rendering = false;
			renderer.setRenderTarget(prevTarget);
			renderer.setViewport(this._prevViewport);
			if (typeof renderer.setScissor === 'function') renderer.setScissor(this._prevScissor);
			if (typeof renderer.setScissorTest === 'function') renderer.setScissorTest(prevScissorTest);
			this._uniforms.uReflMap.value = prevMap;
			for (let i = 0; i < this._roadMeshes.length; i++) this._roadMeshes[i].visible = savedVisibility[i];
		}
	}

	dispose() {
		if (this._disposed) return;
		this._disposed = true;
		this._wetness = 0;
		this._uniforms.uWetness.value = 0;
		this._uniforms.uReflMap.value = null;

		if (this._patch && this._patch.owned && this.material) {
			try {
				this._patch.restore();
			} catch (err) {
				if (typeof console !== 'undefined') console.warn('WetReflection: material restore failed', err);
			}
		}
		this._patch = null;

		if (this._rt) {
			try { this._rt.dispose(); } catch { /* ignore */ }
			this._rt = null;
		}
		this._roadMeshes = [];
	}
}

export default WetReflection;
