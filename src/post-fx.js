// Custom Three.js r170 WebGL post-processing stack: Bloom, Depth-of-Field Bokeh, ACES 1.1, Vignette,
// Chromatic Aberration, Film Grain, Sun Flare ghosts, Edge Speed Streaks, and Panning Blur accumulation.
import * as THREE from 'three';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BLOOM_EXTRACT_FRAG = `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float soft = smoothstep(uThreshold - 0.12, uThreshold + 0.18, l);
    gl_FragColor = vec4(c * soft, 1.0);
  }
`;

const BLUR_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
    vec2 o1 = uDir * 1.384615;
    vec2 o2 = uDir * 3.230769;
    vec2 o3 = uDir * 5.200000;
    sum += (texture2D(tDiffuse, vUv + o1).rgb + texture2D(tDiffuse, vUv - o1).rgb) * 0.256216;
    sum += (texture2D(tDiffuse, vUv + o2).rgb + texture2D(tDiffuse, vUv - o2).rgb) * 0.095000;
    sum += (texture2D(tDiffuse, vUv + o3).rgb + texture2D(tDiffuse, vUv - o3).rgb) * 0.035270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tBloom;
  uniform vec2 uTexel;
  uniform float uNear;
  uniform float uFar;
  uniform float uFocusDist;
  uniform float uDofAmount;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  uniform float uChroma;
  uniform float uGrain;
  uniform float uFlash;
  uniform vec2 uSunUv;
  uniform float uFlareStrength;
  uniform vec3 uFlareColor;
  uniform float uStreakStrength;
  uniform vec4 uHeroRect; // x0, y0, x1, y1 in UV [0..1] (y=0 bottom)
  varying vec2 vUv;

  float linearDepth(vec2 uv) {
    float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
  }

  vec3 acesFilm(vec3 x) {
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  float inHeroBox(vec2 uv, float pad) {
    if (uHeroRect.z <= uHeroRect.x) return 0.0;
    float ix = smoothstep(uHeroRect.x - pad, uHeroRect.x + pad, uv.x) * (1.0 - smoothstep(uHeroRect.z - pad, uHeroRect.z + pad, uv.x));
    float iy = smoothstep(uHeroRect.y - pad, uHeroRect.y + pad, uv.y) * (1.0 - smoothstep(uHeroRect.w - pad, uHeroRect.w + pad, uv.y));
    return ix * iy;
  }

  void main() {
    vec2 centerVec = vUv - vec2(0.5);
    float distCenter = length(centerVec);
    float heroMask = inHeroBox(vUv, 0.025);

    // 1. Focus-on-hero Depth-of-Field Bokeh (blurs close foreground & far background, hero stays razor sharp)
    float coc = 0.0;
    if (uDofAmount > 0.001) {
      float d = linearDepth(vUv);
      float fgBlur = clamp((uFocusDist - 2.0 - d) / max(1.8, uFocusDist * 0.45), 0.0, 1.0);
      float bgBlur = clamp((d - (uFocusDist + 18.0)) / 95.0, 0.0, 0.72);
      coc = max(fgBlur * 1.15, bgBlur * 0.85) * uDofAmount * (1.0 - heroMask);
    }

    vec3 col;
    if (coc > 0.02) {
      float rad = coc * 5.2;
      vec2 t = uTexel * rad;
      vec3 acc = texture2D(tScene, vUv).rgb * 0.20;
      acc += texture2D(tScene, vUv + vec2( t.x,  0.0)).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2(-t.x,  0.0)).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2( 0.0,  t.y)).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2( 0.0, -t.y)).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2( t.x,  t.y) * 0.72).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2(-t.x,  t.y) * 0.72).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2( t.x, -t.y) * 0.72).rgb * 0.10;
      acc += texture2D(tScene, vUv + vec2(-t.x, -t.y) * 0.72).rgb * 0.10;
      col = acc;
    } else {
      // Subtle radial chromatic aberration at frame edges (kept clean on hero)
      float ca = uChroma * distCenter * (1.0 - heroMask * 0.85);
      vec2 caOff = centerVec * ca * 2.2;
      col.r = texture2D(tScene, vUv + caOff).r;
      col.g = texture2D(tScene, vUv).g;
      col.b = texture2D(tScene, vUv - caOff).b;
    }

    // 2. Radial speed streaks strictly at outer frame edges (never over hero car)
    if (uStreakStrength > 0.001) {
      float edgeW = smoothstep(0.28, 0.62, distCenter) * (1.0 - heroMask);
      if (edgeW > 0.01) {
        vec2 dir = normalize(centerVec + vec2(0.0001)) * uTexel * 9.0 * edgeW;
        vec3 blurS = (texture2D(tScene, vUv - dir).rgb + texture2D(tScene, vUv - dir * 2.0).rgb + texture2D(tScene, vUv - dir * 3.0).rgb) / 3.0;
        col = mix(col, blurS, edgeW * uStreakStrength);
      }
    }

    // 3. Soft additive Bloom
    col += texture2D(tBloom, vUv).rgb * uBloomStrength;

    // 4. Sun lens-flare billboards along sun-to-center axis (masked off hero car)
    if (uFlareStrength > 0.001) {
      vec2 axis = vec2(0.5) - uSunUv;
      float sunD = length((vUv - uSunUv) * vec2(1.777, 1.0));
      float glow = exp(-sunD * 5.2) * 0.55 + exp(-sunD * 18.0) * 0.45;
      float g1 = exp(-length((vUv - (uSunUv + axis * 0.52)) * vec2(1.777, 1.0)) * 14.0) * 0.24;
      float g2 = exp(-length((vUv - (uSunUv + axis * 1.15)) * vec2(1.777, 1.0)) * 18.0) * 0.18;
      float g3 = exp(-length((vUv - (uSunUv + axis * 1.55)) * vec2(1.777, 1.0)) * 22.0) * 0.14;
      float fMask = 1.0 - heroMask * 0.92;
      col += (uFlareColor * (glow + g1) + vec3(0.32, 0.85, 0.95) * (g2 + g3)) * uFlareStrength * fMask;
    }

    // 5. Photo-flash edge burst (Shot 4)
    if (uFlash > 0.001) {
      col += vec3(1.0, 0.97, 0.90) * uFlash * smoothstep(0.35, 0.88, distCenter);
    }

    // 6. ACES Filmic tone mapping + Vignette + Film grain + sRGB encode
    col = acesFilm(col * uExposure);
    float vig = 1.0 - uVignette * smoothstep(0.42, 0.96, distCenter * 1.18);
    col *= vig;
    float rnd = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    col += rnd * uGrain;
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;

const ACCUM_FRAG = `
  uniform sampler2D tDiffuse;
  uniform float uWeight;
  varying vec2 vUv;
  void main() { gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * uWeight, 1.0); }
`;

export class PostFxStack {
  constructor(renderer, width = 1280, height = 720) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    this._quadScene = new THREE.Scene();
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geo = new THREE.PlaneGeometry(2, 2);

    this.sceneRT = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthTexture: new THREE.DepthTexture(width, height),
    });
    const bw = Math.max(160, Math.round(width / 2));
    const bh = Math.max(90, Math.round(height / 2));
    this.bloomA = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.bloomB = new THREE.WebGLRenderTarget(bw, bh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.panRT = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.82 } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_EXTRACT_FRAG,
    });
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1 / bw, 0) } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
    });
    this.accumMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uWeight: { value: 0.14 } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: ACCUM_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tDepth: { value: this.sceneRT.depthTexture },
        tBloom: { value: this.bloomA.texture },
        uTexel: { value: new THREE.Vector2(1 / width, 1 / height) },
        uNear: { value: 0.3 },
        uFar: { value: 1400 },
        uFocusDist: { value: 8.0 },
        uDofAmount: { value: 0.85 },
        uBloomStrength: { value: 0.45 },
        uExposure: { value: 1.1 },
        uVignette: { value: 0.34 },
        uChroma: { value: 0.0012 },
        uGrain: { value: 0.028 },
        uFlash: { value: 0.0 },
        uSunUv: { value: new THREE.Vector2(0.5, 0.8) },
        uFlareStrength: { value: 0.0 },
        uFlareColor: { value: new THREE.Color(0xffcf82) },
        uStreakStrength: { value: 0.0 },
        uHeroRect: { value: new THREE.Vector4(0, 0, 0, 0) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
    });
    this._quad = new THREE.Mesh(geo, this.compMat);
    this._quadScene.add(this._quad);
  }

  resize(w, h) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.sceneRT.setSize(w, h);
    this.panRT.setSize(w, h);
    const bw = Math.max(160, Math.round(w / 2));
    const bh = Math.max(90, Math.round(h / 2));
    this.bloomA.setSize(bw, bh);
    this.bloomB.setSize(bw, bh);
    this.compMat.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  _runBloomAndComposite(colorTex, depthTex, camera, opts = {}) {
    const r = this.renderer;
    const bw = this.bloomA.width;
    const bh = this.bloomA.height;
    const radius = opts.bloomRadius ?? 0.6;

    this.extractMat.uniforms.tDiffuse.value = colorTex;
    this.extractMat.uniforms.uThreshold.value = opts.bloomThreshold ?? 0.82;
    this._quad.material = this.extractMat;
    r.setRenderTarget(this.bloomA);
    r.render(this._quadScene, this._quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomA.texture;
    this.blurMat.uniforms.uDir.value.set((1.65 * radius) / bw, 0);
    this._quad.material = this.blurMat;
    r.setRenderTarget(this.bloomB);
    r.render(this._quadScene, this._quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomB.texture;
    this.blurMat.uniforms.uDir.value.set(0, (1.65 * radius) / bh);
    r.setRenderTarget(this.bloomA);
    r.render(this._quadScene, this._quadCam);

    const u = this.compMat.uniforms;
    u.tScene.value = colorTex;
    u.tDepth.value = depthTex;
    u.tBloom.value = this.bloomA.texture;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uFocusDist.value = opts.focusDist ?? 8.0;
    u.uDofAmount.value = opts.dof ? (opts.dofAmount ?? 0.85) : 0.0;
    u.uBloomStrength.value = opts.bloomStrength ?? 0.45;
    u.uExposure.value = opts.exposure ?? 1.1;
    u.uVignette.value = opts.vignette ?? 0.34;
    u.uChroma.value = opts.chroma ?? 0.0012;
    u.uGrain.value = opts.grain ?? 0.028;
    u.uFlash.value = opts.flash ?? 0.0;
    u.uFlareStrength.value = opts.flareStrength ?? 0.0;
    if (opts.sunUv) u.uSunUv.value.set(opts.sunUv.x, opts.sunUv.y);
    if (opts.flareColor) u.uFlareColor.value.setHex(opts.flareColor);
    u.uStreakStrength.value = opts.streakStrength ?? 0.0;
    if (opts.heroRect) u.uHeroRect.value.set(opts.heroRect.x0, opts.heroRect.y0, opts.heroRect.x1, opts.heroRect.y1);
    else u.uHeroRect.value.set(0, 0, 0, 0);

    this._quad.material = this.compMat;
    r.setRenderTarget(opts.outputRT || null);
    if (!opts.outputRT && opts.viewport) {
      const vp = opts.viewport;
      r.setScissorTest(true);
      r.setViewport(vp.x, vp.y, vp.w, vp.h);
      r.setScissor(vp.x, vp.y, vp.w, vp.h);
    }
    r.render(this._quadScene, this._quadCam);
  }

  render(scene, camera, opts = {}) {
    const r = this.renderer;
    const prevTM = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);
    this._runBloomAndComposite(this.sceneRT.texture, this.sceneRT.depthTexture, camera, opts);
    r.toneMapping = prevTM;
  }

  renderPanning(scene, camera, panCallback, samples = 7, opts = {}) {
    const r = this.renderer;
    const prevTM = r.toneMapping;
    const prevAuto = r.autoClear;
    r.toneMapping = THREE.NoToneMapping;

    r.setRenderTarget(this.panRT);
    r.setClearColor(0x000000, 1);
    r.clear();

    const weights = [];
    let wSum = 0;
    for (let i = 0; i < samples; i++) {
      const t = samples > 1 ? (i / (samples - 1)) * 2 - 1 : 0;
      const w = 1.0 - Math.abs(t) * 0.45;
      weights.push([t, w]);
      wSum += w;
    }

    // Accumulate shifted sub-renders (world streaks, co-moving hero cars stay razor sharp!)
    for (let i = 0; i < weights.length; i++) {
      const [t, w] = weights[i];
      panCallback(t);
      r.autoClear = true;
      r.setRenderTarget(this.sceneRT);
      r.clear();
      r.render(scene, camera);

      this.accumMat.uniforms.tDiffuse.value = this.sceneRT.texture;
      this.accumMat.uniforms.uWeight.value = w / wSum;
      this._quad.material = this.accumMat;
      r.autoClear = false;
      r.setRenderTarget(this.panRT);
      r.render(this._quadScene, this._quadCam);
    }

    // Restore center pose (t = 0) and capture clean depth buffer for DOF
    panCallback(0);
    r.autoClear = true;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    this._runBloomAndComposite(this.panRT.texture, this.sceneRT.depthTexture, camera, opts);
    r.autoClear = prevAuto;
    r.toneMapping = prevTM;
  }
}
