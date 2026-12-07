// Per-circuit time-of-day sky dome (golden, dusk, bluehour, noon, overcast, night),
// low directional sun (8-15 deg), warm/teal rim pair, horizon-tinted exp2 fog, and sun projection helper.
import * as THREE from 'three';

export const CIRCUIT_TOD = {
  ironworks: 'golden',
  saltbowl: 'noon',
  redclay: 'golden',
  dockyard: 'dusk',
  millstone: 'bluehour',
  foundry: 'dusk',
  kestrel: 'overcast',
  basalt: 'bluehour',
};

export function buildGoldenHourSky(scene, liveMode = false) {
  scene.background = new THREE.Color(0x1f4570);
  // Linear horizon-only fog: zero pale haze veil on near/mid road, smooth atmospheric depth only toward horizon
  scene.fog = new THREE.Fog(0xe2a86b, 130, 560);

  const skyGeo = new THREE.SphereGeometry(900, liveMode ? 16 : 32, liveMode ? 10 : 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x1a4475) },
      uMid: { value: new THREE.Color(0x4a7ea6) },
      uHorizon: { value: new THREE.Color(0xffbd64) },
      uGround: { value: new THREE.Color(0x6b5c4e) },
      uSunDir: { value: new THREE.Vector3(-0.60, 0.21, 0.77).normalize() },
      uSunColor: { value: new THREE.Color(0xffe6a8) },
      uSunStrength: { value: 1.15 },
      uStarStrength: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      uniform float uStarStrength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col;
        if (h < 0.0) {
          col = mix(uHorizon, uGround, clamp(-h * 4.5, 0.0, 1.0));
        } else if (h < 0.20) {
          col = mix(uHorizon, uMid, smoothstep(0.0, 0.20, h));
        } else {
          col = mix(uMid, uZenith, smoothstep(0.20, 0.72, h));
        }
        // Subtle atmospheric horizon glow band & crisp low sun corona (fast integer powers)
        float sunAmt = max(dot(d, uSunDir), 0.0);
        float s2 = sunAmt * sunAmt;
        float s4 = s2 * s2;
        float s8 = s4 * s4;
        float s16 = s8 * s8;
        float s42 = s16 * s16 * s8 * s2;
        col += uSunColor * s8 * 0.42 * uSunStrength;
        col += uSunColor * s42 * 0.85 * uSunStrength;
        col += vec3(1.0, 0.96, 0.85) * smoothstep(0.996, 0.9992, sunAmt) * 1.65 * uSunStrength;
        // High wisps / subtle cloud bands for horizon drama
        float band = sin(d.x * 9.0 + d.z * 6.0) * cos(d.z * 11.0 - d.x * 5.0);
        float cloudMask = smoothstep(0.06, 0.28, h) * (1.0 - smoothstep(0.28, 0.62, h));
        col += mix(uMid, uHorizon, 0.55) * smoothstep(0.25, 0.85, band) * cloudMask * 0.14;
        if (uStarStrength > 0.01 && h > 0.14) {
          vec2 g = floor(vec2(atan(d.z, d.x) * 46.0, h * 92.0));
          float rnd = fract(sin(dot(g, vec2(127.1, 311.7))) * 43758.5453);
          float star = step(0.986, rnd) * smoothstep(0.14, 0.42, h);
          col += vec3(0.92, 0.96, 1.0) * star * uStarStrength;
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = 999; // Draw sky after opaque road/terrain/cars for early-Z fragment rejection
  scene.add(skyDome);

  const sun = new THREE.DirectionalLight(0xffcf82, 2.95);
  sun.position.set(-140, 72, 130);
  scene.add(sun);

  const hemi = new THREE.HemisphereLight(0x9ed4fa, 0x6a5e52, 2.05);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight(0xa8c2dc, 0.95);
  rim.position.set(140, 56, -145);
  scene.add(rim);

  return { skyDome, skyMat, sun, hemi, rim, tod: 'golden', sunElev: 0.21 };
}

const DEFAULT_SKY_TINT = {
  background: 0x1e4a78,
  fog: 0xd99e6c,
  zenith: 0x164172,
  mid: 0x3b76a3,
  horizon: 0xffba5c,
  ground: 0x625648,
  sunColor: 0xffe49e,
  sunLight: 0xffd084,
  hemiSky: 0x8ccaf5,
  hemiGround: 0x685b4c,
  rimLight: 0xa8c2dc,
};

const TOD_PRESETS = {
  golden: {
    zenith: 0x164276,
    mid: 0x3a76a6,
    horizon: 0xffb858,
    fog: 0xd89f6b,
    sunColor: 0xffe6a0,
    sunLight: 0xffcf7e,
    hemiSky: 0x8dcdf8,
    hemiGround: 0x665848,
    rimLight: 0xa8c2dc,
    fogNear: 135,
    fogFar: 580,
    sunElev: 0.19,
    sunIntensity: 2.85,
    hemiIntensity: 1.65,
    rimIntensity: 0.85,
    sunStrength: 1.25,
    starStrength: 0.0,
    flareColor: 0xffc870,
  },
  dusk: {
    background: 0x162448,
    fog: 0x58496a,
    zenith: 0x122248,
    mid: 0x2b3a67,
    horizon: 0xf47f3a,
    ground: 0x2b2938,
    sunColor: 0xffa64d,
    sunLight: 0xffb347,
    hemiSky: 0x6ba2e6,
    hemiGround: 0x484452,
    rimLight: 0x9cb8d6,
    fogNear: 120,
    fogFar: 520,
    sunElev: 0.14,
    sunIntensity: 2.85,
    hemiIntensity: 1.58,
    rimIntensity: 1.05,
    sunStrength: 1.05,
    starStrength: 0.42,
    flareColor: 0xff9e44,
  },
  bluehour: {
    background: 0x0e2340,
    fog: 0x2f5470,
    zenith: 0x0c2142,
    mid: 0x1c4f74,
    horizon: 0x68a8be,
    ground: 0x222c38,
    sunColor: 0xffa852,
    sunLight: 0xffa84c,
    hemiSky: 0x64b6e0,
    hemiGround: 0x3a4654,
    rimLight: 0xff8f38,
    fogNear: 115,
    fogFar: 490,
    sunElev: 0.15,
    sunIntensity: 2.65,
    hemiIntensity: 1.62,
    rimIntensity: 2.25,
    sunStrength: 0.88,
    starStrength: 0.30,
    flareColor: 0xffa24c,
  },
  night: {
    background: 0x0d1832,
    fog: 0x233458,
    zenith: 0x0a132a,
    mid: 0x1c2f56,
    horizon: 0x3b5888,
    ground: 0x1e2534,
    sunColor: 0xffd27a,
    sunLight: 0xffcb78,
    hemiSky: 0x76a8e8,
    hemiGround: 0x464e60,
    rimLight: 0x90b2d8,
    fogNear: 125,
    fogFar: 500,
    sunElev: 0.22,
    sunIntensity: 2.60,
    hemiIntensity: 1.62,
    rimIntensity: 1.05,
    sunStrength: 0.55,
    starStrength: 0.85,
    flareColor: 0xffc872,
  },
  noon: {
    background: 0x2878c8,
    fog: 0x9ac0de,
    zenith: 0x1e66bc,
    mid: 0x5ca4e2,
    horizon: 0xdcebf8,
    ground: 0x7c826e,
    sunColor: 0xfff8dc,
    sunLight: 0xfff0cc,
    hemiSky: 0xb8e0ff,
    hemiGround: 0x7a7666,
    rimLight: 0xffb454,
    fogNear: 165,
    fogFar: 660,
    sunElev: 0.44,
    sunIntensity: 2.95,
    hemiIntensity: 1.78,
    rimIntensity: 1.45,
    sunStrength: 1.05,
    starStrength: 0.0,
    flareColor: 0xffe8b0,
  },
  overcast: {
    background: 0x425a70,
    fog: 0x8ea4b4,
    zenith: 0x3b5268,
    mid: 0x6b8498,
    horizon: 0xbcccd8,
    ground: 0x4d545a,
    sunColor: 0xffd6a2,
    sunLight: 0xffe4be,
    hemiSky: 0x9ec0d8,
    hemiGround: 0x5a626a,
    rimLight: 0xff9a44,
    fogNear: 110,
    fogFar: 460,
    sunElev: 0.24,
    sunIntensity: 2.25,
    hemiIntensity: 1.88,
    rimIntensity: 1.65,
    sunStrength: 0.45,
    starStrength: 0.0,
    flareColor: 0xffd6a0,
  },
};

export function applySkyTint(skyCtx, scene, skyTint = null, tod = 'golden') {
  if (!skyCtx) return;
  const todKey = TOD_PRESETS[tod] ? tod : 'golden';
  const preset = TOD_PRESETS[todKey];
  // Blend circuit accent slightly into golden, keep preset warm/cool balance dominant
  const t = todKey === 'golden'
    ? { ...DEFAULT_SKY_TINT, ...(skyTint || {}), zenith: preset.zenith, mid: preset.mid, horizon: preset.horizon, fog: preset.fog }
    : { ...DEFAULT_SKY_TINT, ...preset };

  scene.background.setHex(t.background ?? t.zenith);
  if (scene.fog) {
    scene.fog.color.setHex(t.fog);
    scene.fog.near = preset.fogNear ?? 130;
    scene.fog.far = preset.fogFar ?? 560;
  }
  const u = skyCtx.skyMat.uniforms;
  u.uZenith.value.setHex(t.zenith);
  u.uMid.value.setHex(t.mid);
  u.uHorizon.value.setHex(t.horizon);
  u.uGround.value.setHex(t.ground);
  u.uSunColor.value.setHex(t.sunColor);
  u.uSunStrength.value = preset.sunStrength;
  u.uStarStrength.value = preset.starStrength;
  skyCtx.sun.color.setHex(t.sunLight);
  skyCtx.sun.intensity = preset.sunIntensity;
  skyCtx.hemi.color.setHex(t.hemiSky);
  skyCtx.hemi.groundColor.setHex(t.hemiGround);
  skyCtx.hemi.intensity = preset.hemiIntensity * 1.28;
  skyCtx.rim.color.setHex(t.rimLight);
  skyCtx.rim.intensity = preset.rimIntensity * 1.08;
  skyCtx.tod = todKey;
  skyCtx.sunElev = preset.sunElev;
  skyCtx.flareColor = preset.flareColor || 0xffcc78;
}

export function setSunAzimuth(skyCtx, azimuthRad, elevOverride = null) {
  if (!skyCtx) return;
  const elev = elevOverride !== null ? elevOverride : (skyCtx.sunElev || 0.19);
  const cosE = Math.cos(elev);
  const dx = Math.sin(azimuthRad) * cosE;
  const dy = Math.sin(elev);
  const dz = Math.cos(azimuthRad) * cosE;
  skyCtx.skyMat.uniforms.uSunDir.value.set(dx, dy, dz).normalize();
  skyCtx.sun.position.set(dx * 220, Math.max(48, dy * 220 + 26), dz * 220);
  skyCtx.rim.position.set(-dx * 165, 68, -dz * 165);
}

const _sunV = new THREE.Vector3();
export function projectSunUv(skyCtx, camera) {
  if (!skyCtx || !camera) return { visible: false, x: 0.5, y: 0.8 };
  const dir = skyCtx.skyMat.uniforms.uSunDir.value;
  _sunV.copy(camera.position).addScaledVector(dir, 500).project(camera);
  const visible = _sunV.z >= -1 && _sunV.z <= 1 && _sunV.x >= -1.25 && _sunV.x <= 1.25 && _sunV.y >= -0.2 && _sunV.y <= 1.25;
  return { visible, x: _sunV.x * 0.5 + 0.5, y: _sunV.y * 0.5 + 0.5 };
}
