import * as THREE from "three";

const MAP_SIZE = 256;
const GRAIN_SCALE = 4;

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function fade(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const a = hash(x0, y0);
  const b = hash(x0 + 1, y0);
  const c = hash(x0, y0 + 1);
  const d = hash(x0 + 1, y0 + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(x, y) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 5; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function wrapSample(data, size, x, y) {
  const ix = (x + size) % size;
  const iy = (y + size) % size;
  return data[iy * size + ix];
}

function makeTexture(data, size, format, wrap) {
  const texture = new THREE.DataTexture(data, size, size, format);
  texture.wrapS = texture.wrapT = wrap;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createSandMaps() {
  const size = MAP_SIZE;
  const height = new Float32Array(size * size);
  const patches = new Uint8Array(size * size);
  const normal = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      // One broad wash across the whole sandbox, independent of the repeating grains.
      patches[i] = Math.round(fbm(8 * x / size, 8 * y / size) * 255);
      height[i] = hash(x, y);
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const h = height[i];
      const dx = wrapSample(height, size, x + 1, y) - wrapSample(height, size, x - 1, y);
      const dy = wrapSample(height, size, x, y + 1) - wrapSample(height, size, x, y - 1);
      const len = Math.hypot(dx, dy, 1);
      normal[i * 4] = Math.round((1 - dx / len) * 127.5);
      normal[i * 4 + 1] = Math.round((1 - dy / len) * 127.5);
      normal[i * 4 + 2] = Math.round((1 + 1 / len) * 127.5);
      // Reuse the grain height for subtle color and roughness variation.
      normal[i * 4 + 3] = Math.round(h * 255);
    }
  }

  return {
    map: makeTexture(patches, size, THREE.RedFormat, THREE.ClampToEdgeWrapping),
    normalMap: makeTexture(normal, size, THREE.RGBAFormat, THREE.RepeatWrapping)
  };
}

// The look of the two kinds of sand: loose (the bed and hills) and packed (the
// stamped pieces). The debug panel (` key) edits these live; tweaks are kept in
// the browser until reset.
const TUNING_KEY = "sandbox-battle.sand-tuning2";
export const SAND_DEFAULTS = {
  loose: { color: "#ffe4ae", roughness: 0.96, normal: 0.12, grainScale: GRAIN_SCALE, grainTint: 0.075, grainRough: 0.05, wash: 1, rim: 1, detailFar: 1.65, baseShade: 0, pattern: 0.15, drift: 0.06, patternScale: 16, rippleFreq: 6.7, warp: 0.46, warpScale: 2, bandWarp: 2, bandSoft: 0.2, grain: 0.3, grainFreq: 30, angle: 0 },
  packed: { color: "#f2d096", roughness: 0.86, normal: 0.075, grainScale: GRAIN_SCALE, grainTint: 0.045, grainRough: 0.05, wash: 1, rim: 1, detailFar: 1.65, baseShade: 1 }
};

function loadTuning() {
  const tuning = JSON.parse(JSON.stringify(SAND_DEFAULTS));
  try {
    const saved = JSON.parse(localStorage.getItem(TUNING_KEY) || "null");
    if (saved) {
      Object.keys(tuning).forEach(function (kind) {
        Object.keys(tuning[kind]).forEach(function (key) {
          const value = saved[kind] && saved[kind][key];
          if (typeof value === typeof tuning[kind][key]) tuning[kind][key] = value;
        });
      });
    }
  } catch (err) {
    // Unreadable or blocked storage: start from the defaults.
  }
  return tuning;
}

const tuning = loadTuning();
const tuned = { loose: new Set(), packed: new Set() };
// Shared by every material of a kind, so one change shows on all of them.
const sandTime = { value: 0 };
const uniforms = {
  loose: makeUniforms(tuning.loose, false),
  packed: makeUniforms(tuning.packed, true)
};

function makeUniforms(t, packed) {
  const shared = {
    uSandScale: { value: t.grainScale },
    uGrainTint: { value: t.grainTint },
    uGrainRough: { value: t.grainRough },
    uWash: { value: t.wash },
    uRim: { value: t.rim },
    uDetailFar: { value: t.detailFar },
    uBaseShade: { value: t.baseShade }
  };
  if (packed) return shared;
  shared.uSandPattern = { value: t.pattern };
  shared.uSandDrift = { value: t.drift };
  shared.uPatternScale = { value: t.patternScale };
  shared.uRippleFreq = { value: t.rippleFreq };
  shared.uWarp = { value: t.warp };
  shared.uWarpScale = { value: t.warpScale };
  shared.uBandWarp = { value: t.bandWarp };
  shared.uBandSoft = { value: t.bandSoft };
  shared.uSandGrain = { value: t.grain };
  shared.uGrainFreq = { value: t.grainFreq };
  shared.uRippleAngle = { value: t.angle * Math.PI / 180 };
  shared.uSandTime = sandTime;
  return shared;
}

export function updateSandTime(elapsed) {
  sandTime.value = elapsed;
}

function applyTuning(kind, material) {
  const t = tuning[kind];
  material.color.set(t.color);
  material.roughness = t.roughness;
  material.normalScale.setScalar(t.normal);
}

export function getSandTuning() {
  return JSON.parse(JSON.stringify(tuning));
}

export function setSandTuning(kind, key, value) {
  const t = tuning[kind];
  if (!t || !(key in t)) return;
  t[key] = value;
  const u = uniforms[kind];
  u.uSandScale.value = t.grainScale;
  u.uGrainTint.value = t.grainTint;
  u.uGrainRough.value = t.grainRough;
  u.uWash.value = t.wash;
  u.uRim.value = t.rim;
  u.uDetailFar.value = t.detailFar;
  u.uBaseShade.value = t.baseShade;
  if (u.uSandPattern) {
    u.uSandPattern.value = t.pattern;
    u.uSandDrift.value = t.drift;
    u.uPatternScale.value = t.patternScale;
    u.uRippleFreq.value = t.rippleFreq;
    u.uWarp.value = t.warp;
    u.uWarpScale.value = t.warpScale;
    u.uBandWarp.value = t.bandWarp;
    u.uBandSoft.value = t.bandSoft;
    u.uSandGrain.value = t.grain;
    u.uGrainFreq.value = t.grainFreq;
    u.uRippleAngle.value = t.angle * Math.PI / 180;
  }
  tuned[kind].forEach(function (material) { applyTuning(kind, material); });
  try {
    localStorage.setItem(TUNING_KEY, JSON.stringify(tuning));
  } catch (err) {
    // Not saved; still applies for now.
  }
}

export function resetSandTuning() {
  Object.keys(SAND_DEFAULTS).forEach(function (kind) {
    Object.keys(SAND_DEFAULTS[kind]).forEach(function (key) {
      setSandTuning(kind, key, SAND_DEFAULTS[kind][key]);
    });
  });
  try {
    localStorage.removeItem(TUNING_KEY);
  } catch (err) {
    // Nothing to clear.
  }
}

function installSandShader(material, packed, sandY) {
  const shared = uniforms[packed ? "packed" : "loose"];
  material.onBeforeCompile = function (shader) {
    Object.assign(shader.uniforms, shared);
    shader.uniforms.uSandY = { value: sandY };
    shader.uniforms.uPacked = { value: packed };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSandWorldPos;")
      .replace("#include <worldpos_vertex>", `
        #include <worldpos_vertex>
        vSandWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);
    const rippleUniforms = packed ? "" : `
        uniform float uSandPattern;
        uniform float uSandDrift;
        uniform float uPatternScale;
        uniform float uRippleFreq;
        uniform float uWarp;
        uniform float uWarpScale;
        uniform float uBandWarp;
        uniform float uBandSoft;
        uniform float uSandGrain;
        uniform float uGrainFreq;
        uniform float uRippleAngle;
        uniform float uSandTime;
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.zyx + 31.32);
          return fract((p.x + p.y) * p.z);
        }
        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          vec3 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), u.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), u.x), u.y),
            mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), u.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), u.x), u.y),
            u.z);
        }
        float fbm3(vec3 p, int oct) {
          float s = 0.0;
          float a = 0.5;
          for (int i = 0; i < 8; i++) {
            if (i >= oct) break;
            s += a * noise3(p);
            p = p * 2.03 + vec3(1.7, 9.2, 3.1);
            a *= 0.5;
          }
          return s;
        }
    `;
    const rippleShade = packed ? "" : `
        // Procedural sand, using the demo wood shader's warped bands and grain.
        vec3 sandP = vSandWorldPos * uPatternScale;
        float warp = fbm3(sandP * uWarpScale, 3);
        vec2 warped = sandP.xz + vec2(warp, fbm3(sandP * uWarpScale + vec3(3.1, 1.7, 0.4), 3)) * uWarp;
        vec2 dir = -vec2(cos(uRippleAngle), sin(uRippleAngle));
        float bands = dot(warped, dir) * uRippleFreq + fbm3(sandP * 3.0, 3) * uBandWarp;
        float ring = fract(bands - uSandTime * uSandDrift);
        float sandGrain = noise3(sandP * uGrainFreq);
        float soft = max(uBandSoft, 0.02);
        float shade = smoothstep(0.5 - soft, 0.5 + soft, ring) * (1.0 - uSandGrain + uSandGrain * sandGrain);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.06, 1.02, 0.94), vec3(0.78, 0.70, 0.54), shade), uSandPattern);
    `;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `
        #include <common>
        varying vec3 vSandWorldPos;
        uniform float uSandScale;
        uniform float uSandY;
        uniform bool uPacked;
        uniform float uGrainTint;
        uniform float uGrainRough;
        uniform float uWash;
        uniform float uRim;
        uniform float uDetailFar;
        uniform float uBaseShade;
        ${rippleUniforms}
      `)
      .replace("#include <map_fragment>", `
        // Keep the wash continuous where the loose bed meets a hill.
        vec2 washUV = vSandWorldPos.xz * 0.32 + 0.5;
        float wash = texture2D(map, washUV).r - 0.5;
        diffuseColor.rgb *= 1.0 + wash * uWash * vec3(0.19, 0.30, 0.42);
        // Darker, damper sand where a piece meets the bed.
        float rise = smoothstep(uSandY, uSandY + 0.045, vSandWorldPos.y);
        diffuseColor.rgb *= mix(vec3(1.0) - uBaseShade * vec3(0.10, 0.15, 0.20), vec3(1.0), rise);
        ${rippleShade}
      `)
      .replace("#include <normal_fragment_maps>", `
        // Keep the mesh's smooth lighting. Project only the fine detail onto each axis.
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        vec3 weights = n * n;
        weights *= weights;
        weights /= dot(weights, vec3(1.0));
        vec3 p = vSandWorldPos * uSandScale;
        vec4 tx = texture2D(normalMap, p.zy);
        vec4 ty = texture2D(normalMap, p.xz);
        vec4 tz = texture2D(normalMap, p.xy);
        float detail = 1.0 - smoothstep(0.35, max(0.36, uDetailFar), length(vViewPosition));
        float grain = (dot(vec3(tx.a, ty.a, tz.a), weights) - 0.5) * detail;
        diffuseColor.rgb *= 1.0 + grain * uGrainTint;
        roughnessFactor += grain * uGrainRough;

        vec2 dx = (tx.rg * 2.0 - 1.0) * normalScale;
        vec2 dy = (ty.rg * 2.0 - 1.0) * normalScale;
        vec2 dz = (tz.rg * 2.0 - 1.0) * normalScale;
        vec3 slope = weights.x * vec3(0.0, dx.y, dx.x)
                   + weights.y * vec3(dy.x, 0.0, dy.y)
                   + weights.z * vec3(dz.xy, 0.0);
        normal = transformDirection(n + slope * detail, viewMatrix);
      `)
      .replace("#include <opaque_fragment>", `
        float rim = 1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
        outgoingLight += vec3(0.085, 0.057, 0.028) * rim * rim * uRim;
        #include <opaque_fragment>
      `);
  };
}

export function createSandMaterial(maps, options) {
  const settings = options || {};
  const packed = !!settings.packed;
  const kind = packed ? "packed" : "loose";
  const material = new THREE.MeshStandardMaterial({
    toneMapped: false,
    map: maps.map,
    normalMap: maps.normalMap,
    metalness: 0,
    vertexColors: !!settings.vertexColors,
    transparent: !!settings.transparent,
    opacity: settings.opacity == null ? 1 : settings.opacity,
    depthWrite: settings.depthWrite !== false
  });
  applyTuning(kind, material);
  material.userData.looseSand = !packed;
  material.customProgramCacheKey = function () { return packed ? "sand-packed3" : "sand-wood-loose4"; };
  installSandShader(material, packed, settings.sandY == null ? 0.16 : settings.sandY);
  tuned[kind].add(material);
  material.addEventListener("dispose", function () { tuned[kind].delete(material); });
  return material;
}

export function createSkyEnvironment(renderer) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, "#86c9f1");
  gradient.addColorStop(0.42, "#fff1de");
  gradient.addColorStop(0.62, "#ffdfb5");
  gradient.addColorStop(1, "#efba87");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);
  const sun = ctx.createRadialGradient(390, 48, 4, 390, 48, 70);
  sun.addColorStop(0, "rgba(255, 244, 210, 0.95)");
  sun.addColorStop(1, "rgba(255, 244, 210, 0)");
  ctx.fillStyle = sun;
  ctx.fillRect(300, 0, 180, 130);
  const sky = new THREE.CanvasTexture(canvas);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromEquirectangular(sky);
  pmrem.dispose();
  sky.dispose();
  return target;
}

export function refreshSandContact(sand, pieces) {
  const position = sand.geometry.getAttribute("position");
  let color = sand.geometry.getAttribute("color");
  if (!color) {
    color = new THREE.Float32BufferAttribute(position.count * 3, 3);
    sand.geometry.setAttribute("color", color);
  }
  const footprints = pieces.filter(piece => piece.type !== "hill").map(piece => ({
    x: piece.x, z: piece.z,
    radius: piece.type === "tower" ? 0.138 : 0.082,
    ramp: piece.type === "ramp",
    cos: Math.cos(piece.yaw || 0), sin: Math.sin(piece.yaw || 0)
  }));
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    let contact = 0;
    for (const piece of footprints) {
      const dx = x - piece.x;
      const dz = z - piece.z;
      if (Math.abs(dx) > 0.22 || Math.abs(dz) > 0.22) continue;
      // A circular halo shows through beside the rectangular slope of a ramp.
      const edge = piece.ramp
        ? Math.max(Math.abs(dx * piece.cos - dz * piece.sin) - 0.08,
                   Math.abs(dx * piece.sin + dz * piece.cos) - 0.14)
        : Math.hypot(dx, dz) - piece.radius;
      if (edge < 0.045) {
        const ring = 1 - THREE.MathUtils.smoothstep(edge, -0.015, 0.045);
        contact = Math.max(contact, ring);
      }
    }
    color.setXYZ(i, 1 - contact * 0.11, 1 - contact * 0.17, 1 - contact * 0.22);
  }
  color.needsUpdate = true;
}
