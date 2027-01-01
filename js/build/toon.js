import * as THREE from "three";

const STORE_KEY = "sandbox-battle.toon";
const DEFAULT_INK = "#2a180c";
const INK = new THREE.Color(DEFAULT_INK);

const DEFAULT_CUT = 1;
const DEFAULT_CUT2 = 0.58;
const toonUniforms = {
  uToonOn: { value: 0 },
  uToonThree: { value: 0 },
  uToonCut: { value: DEFAULT_CUT },
  uToonCut2: { value: DEFAULT_CUT2 },
  uToonShadow: { value: 0.54 },
  uToonMid: { value: 0.88 }
};

const outlineStates = new WeakMap();
const listeners = [];

let shadingOn = false;
let threeOn = false;
let outlinesOn = false;
let outlinePlayers = false;
let outlinePieces = false;
let shadingCut = DEFAULT_CUT;
let shadingCut2 = DEFAULT_CUT2;
let outlineInk = DEFAULT_INK;
let outlineOpacity = 1;

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    shadingOn = !!data.shading;
    threeOn = !!data.three;
    outlinesOn = !!data.outlines;
    outlinePlayers = !!data.outlinePlayers;
    outlinePieces = !!data.outlinePieces;
    if (typeof data.cut === "number" && isFinite(data.cut)) shadingCut = data.cut;
    if (typeof data.cut2 === "number" && isFinite(data.cut2)) shadingCut2 = data.cut2;
    if (typeof data.ink === "string" && /^#[0-9a-fA-F]{6}$/.test(data.ink)) outlineInk = data.ink;
    if (typeof data.opacity === "number" && isFinite(data.opacity)) {
      outlineOpacity = Math.max(0, Math.min(1, data.opacity));
    }
  } catch (err) {
    shadingOn = false;
    threeOn = false;
    outlinesOn = false;
    outlinePlayers = false;
    outlinePieces = false;
  }
}

function writeStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      shading: shadingOn,
      three: threeOn,
      outlines: outlinesOn,
      outlinePlayers: outlinePlayers,
      outlinePieces: outlinePieces,
      cut: shadingCut,
      cut2: shadingCut2,
      ink: outlineInk,
      opacity: outlineOpacity
    }));
  } catch (err) {
    // Ignore private-mode storage failures.
  }
}

function notify() {
  listeners.forEach(function (fn) { fn(); });
}

readStore();
if (shadingOn && threeOn) shadingOn = false;
toonUniforms.uToonOn.value = shadingOn ? 1 : 0;
toonUniforms.uToonThree.value = threeOn ? 1 : 0;
toonUniforms.uToonCut.value = shadingCut;
toonUniforms.uToonCut2.value = shadingCut2;
INK.set(outlineInk);

export function toonShadingOn() {
  return shadingOn;
}

export function toonThreeOn() {
  return threeOn;
}

export function toonOutlinesOn() {
  return outlinesOn;
}

export function toonOutlinePlayersOn() {
  return outlinePlayers;
}

export function toonOutlinePiecesOn() {
  return outlinePieces;
}

export function toonCut() {
  return shadingCut;
}

export function toonCut2() {
  return shadingCut2;
}

export function setToonCut(value) {
  shadingCut = Math.max(0, Math.min(2.5, Number(value) || 0));
  toonUniforms.uToonCut.value = shadingCut;
  writeStore();
  notify();
}

export function setToonCut2(value) {
  shadingCut2 = Math.max(0, Math.min(2.5, Number(value) || 0));
  toonUniforms.uToonCut2.value = shadingCut2;
  writeStore();
  notify();
}

export function setToonShading(on) {
  shadingOn = !!on;
  if (shadingOn) threeOn = false;
  toonUniforms.uToonOn.value = shadingOn ? 1 : 0;
  toonUniforms.uToonThree.value = threeOn ? 1 : 0;
  writeStore();
  notify();
}

export function setToonThreeShading(on) {
  threeOn = !!on;
  if (threeOn) shadingOn = false;
  toonUniforms.uToonOn.value = shadingOn ? 1 : 0;
  toonUniforms.uToonThree.value = threeOn ? 1 : 0;
  writeStore();
  notify();
}

export function setToonOutlines(on) {
  outlinesOn = !!on;
  writeStore();
  notify();
}

export function setToonOutlinePlayers(on) {
  outlinePlayers = !!on;
  writeStore();
  notify();
}

export function setToonOutlinePieces(on) {
  outlinePieces = !!on;
  writeStore();
  notify();
}

export function toonInk() {
  return outlineInk;
}

export function setToonInk(value) {
  const next = String(value || "").toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(next)) return;
  outlineInk = next;
  INK.set(outlineInk);
  writeStore();
  notify();
}

export function toonOutlineOpacity() {
  return outlineOpacity;
}

export function setToonOutlineOpacity(value) {
  outlineOpacity = Math.max(0, Math.min(1, Number(value) || 0));
  writeStore();
  notify();
}

export function onToonChange(fn) {
  listeners.push(fn);
}

function litMaterial(material) {
  return !!(material && (
    material.isMeshStandardMaterial ||
    material.isMeshLambertMaterial ||
    material.isMeshPhongMaterial ||
    material.isMeshToonMaterial
  ));
}

function injectToon(shader) {
  shader.uniforms.uToonOn = toonUniforms.uToonOn;
  shader.uniforms.uToonThree = toonUniforms.uToonThree;
  shader.uniforms.uToonCut = toonUniforms.uToonCut;
  shader.uniforms.uToonCut2 = toonUniforms.uToonCut2;
  shader.uniforms.uToonShadow = toonUniforms.uToonShadow;
  shader.uniforms.uToonMid = toonUniforms.uToonMid;
  if (shader.fragmentShader.indexOf("uToonOn") >= 0) return;
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `
      #include <common>
      uniform float uToonOn;
      uniform float uToonThree;
      uniform float uToonCut;
      uniform float uToonCut2;
      uniform float uToonShadow;
      uniform float uToonMid;
    `)
    .replace("#include <lights_fragment_begin>", `
      // Light from the mesh normal so sand grain bumps stay out of the toon bands.
      if (uToonOn > 0.5 || uToonThree > 0.5) normal = nonPerturbedNormal;
      #include <lights_fragment_begin>
    `)
    .replace("#include <opaque_fragment>", `
      if (uToonOn > 0.5 || uToonThree > 0.5) {
        vec3 toonAlbedo = max(diffuseColor.rgb, vec3(0.001));
        float toonLit = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722))
          / max(dot(toonAlbedo, vec3(0.2126, 0.7152, 0.0722)), 0.001);
        float toonW = max(fwidth(toonLit), 0.002);
        if (uToonThree > 0.5) {
          float toonHi = max(uToonCut, uToonCut2);
          float toonLo = min(uToonCut, uToonCut2);
          float toonShade = mix(uToonShadow, uToonMid, smoothstep(toonLo - toonW, toonLo + toonW, toonLit));
          toonShade = mix(toonShade, 1.0, smoothstep(toonHi - toonW, toonHi + toonW, toonLit));
          outgoingLight = toonAlbedo * toonShade;
        } else {
          float toonBand = smoothstep(uToonCut - toonW, uToonCut + toonW, toonLit);
          outgoingLight = toonAlbedo * mix(vec3(uToonShadow), vec3(1.0), toonBand);
        }
      }
      #include <opaque_fragment>
    `);
}

function patchMaterial(material) {
  if (!litMaterial(material) || material.userData.toonPatched) return;
  material.userData.toonPatched = true;
  const prevCompile = material.onBeforeCompile;
  const prevCompileSrc = prevCompile ? prevCompile.toString() : "";
  const ownKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey")
    ? material.customProgramCacheKey
    : null;
  // Band the lighting first so later sand work can still add grain color and rim.
  material.onBeforeCompile = function (shader, renderer) {
    injectToon(shader);
    if (prevCompile) prevCompile.call(this, shader, renderer);
  };
  material.customProgramCacheKey = function () {
    const base = ownKey ? ownKey.call(this) : prevCompileSrc;
    return base + "|toon5";
  };
  material.needsUpdate = true;
}

export function prepareToon(root) {
  if (!root) return;
  root.traverse(function (node) {
    const material = node.material;
    if (!material) return;
    if (Array.isArray(material)) material.forEach(patchMaterial);
    else patchMaterial(material);
  });
}

function isLooseSand(node) {
  const material = node.material;
  if (!material) return false;
  const materials = Array.isArray(material) ? material : [material];
  return materials.some(function (entry) {
    return !!(entry && entry.userData && entry.userData.looseSand);
  });
}

function hasOutlineFlag(node, key) {
  let current = node;
  while (current) {
    if (current.userData && current.userData[key]) return true;
    current = current.parent;
  }
  return false;
}

function maskMaterial(state, node) {
  if (hasOutlineFlag(node, "outlineOccluder")) return state.occluderMask;
  if (isLooseSand(node)) return state.looseMask;
  if (outlinePlayers && hasOutlineFlag(node, "outlinePlayer")) return state.playerMask;
  if (outlinePieces && hasOutlineFlag(node, "outlinePiece")) return state.pieceMask;
  return state.otherMask;
}

function skipOutline(node) {
  // Smoke hides sand, so it has to stay in the outline depth pass.
  if (hasOutlineFlag(node, "outlineOccluder")) return false;
  let current = node;
  while (current) {
    if (current.userData && current.userData.skipOutline) return true;
    current = current.parent;
  }
  if (node.isSprite || node.isPoints || node.isLine) return true;
  const material = node.material;
  if (!material) return false;
  const materials = Array.isArray(material) ? material : [material];
  return materials.every(function (entry) {
    return entry.isSpriteMaterial || entry.isPointsMaterial || entry.isLineBasicMaterial ||
      entry.isMeshBasicMaterial || (entry.transparent && entry.depthWrite === false);
  });
}

function outlineState(renderer) {
  let state = outlineStates.get(renderer);
  if (state) return state;

  const depthTexture = new THREE.DepthTexture(1, 1);
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: depthTexture,
    depthBuffer: true
  });
  const depthMaterial = new THREE.MeshDepthMaterial();
  const maskDepth = new THREE.DepthTexture(1, 1);
  const maskTarget = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: true,
    depthTexture: maskDepth
  });
  maskTarget.texture.minFilter = THREE.NearestFilter;
  maskTarget.texture.magFilter = THREE.NearestFilter;
  const looseMask = new THREE.MeshBasicMaterial({ color: 0xff0000, toneMapped: false });
  const playerMask = new THREE.MeshBasicMaterial({ color: 0x00ff00, toneMapped: false });
  const pieceMask = new THREE.MeshBasicMaterial({ color: 0x0000ff, toneMapped: false });
  const otherMask = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const occluderMask = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, side: THREE.DoubleSide });
  const uniforms = {
    tDepth: { value: depthTexture },
    tMask: { value: maskTarget.texture },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uNear: { value: 0.05 },
    uFar: { value: 40 },
    uInvProj: { value: new THREE.Matrix4() },
    uCamWorld: { value: new THREE.Matrix4() },
    uMaskSandbox: { value: 0 },
    uLooseOnly: { value: 0 },
    uOutlinePlayers: { value: 0 },
    uOutlinePieces: { value: 0 },
    uSandboxHalf: { value: new THREE.Vector2(1.28, 0.98) },
    uInk: { value: INK },
    uInkOpacity: { value: 1 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDepth;
      uniform sampler2D tMask;
      uniform vec2 uTexel;
      uniform float uNear;
      uniform float uFar;
      uniform mat4 uInvProj;
      uniform mat4 uCamWorld;
      uniform float uMaskSandbox;
      uniform float uLooseOnly;
      uniform float uOutlinePlayers;
      uniform float uOutlinePieces;
      uniform vec2 uSandboxHalf;
      uniform vec3 uInk;
      uniform float uInkOpacity;

      vec3 maskAt(vec2 uv) {
        return texture2D(tMask, uv).rgb;
      }

      float rawDepth(vec2 uv) {
        return texture2D(tDepth, uv).x;
      }

      float viewZ(float depth) {
        float ndc = depth * 2.0 - 1.0;
        return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
      }

      vec3 viewPos(vec2 uv) {
        float depth = rawDepth(uv);
        vec4 clip = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec4 view = uInvProj * clip;
        return view.xyz / max(abs(view.w), 1e-6);
      }

      bool inSandbox(vec2 uv) {
        if (uMaskSandbox < 0.5) return true;
        if (rawDepth(uv) >= 0.9999) return false;
        vec3 world = (uCamWorld * vec4(viewPos(uv), 1.0)).xyz;
        return abs(world.x) <= uSandboxHalf.x && abs(world.z) <= uSandboxHalf.y;
      }

      bool sandboxInkable(vec2 uv) {
        if (rawDepth(uv) >= 0.9999) return false;
        vec3 mask = maskAt(uv);
        if (mask.r > 0.5) return true;
        if (uOutlinePlayers > 0.5 && mask.g > 0.5) return inSandbox(uv);
        if (uOutlinePieces > 0.5 && mask.b > 0.5) return inSandbox(uv);
        return false;
      }

      bool inkable(vec2 uv) {
        if (rawDepth(uv) >= 0.9999) return false;
        return inSandbox(uv);
      }

      float nearerJump(float z0, vec2 other) {
        float z1 = viewZ(rawDepth(other));
        // Ink only the nearer side so sand-to-sand and sand-to-object edges match.
        if (z0 > z1) return 0.0;
        return abs(z1 - z0);
      }

      float jumpToward(vec2 uv, vec2 offset) {
        vec2 other = uv + offset;
        if (!inkable(uv)) return 0.0;
        float z0 = viewZ(rawDepth(uv));
        float z1 = viewZ(rawDepth(other));
        if (!inkable(other) && rawDepth(other) < 0.9999) return 0.0;
        return abs(z1 - z0);
      }

      float sandEdgeAt(vec2 uv) {
        if (!sandboxInkable(uv)) return 0.0;
        float z0 = viewZ(rawDepth(uv));
        vec2 dx = vec2(uTexel.x, 0.0);
        vec2 dy = vec2(0.0, uTexel.y);
        float jump = 0.0;
        jump = max(jump, nearerJump(z0, uv + dx));
        jump = max(jump, nearerJump(z0, uv - dx));
        jump = max(jump, nearerJump(z0, uv + dy));
        jump = max(jump, nearerJump(z0, uv - dy));
        jump = max(jump, nearerJump(z0, uv + dx * 2.0) * 0.72);
        jump = max(jump, nearerJump(z0, uv - dx * 2.0) * 0.72);
        jump = max(jump, nearerJump(z0, uv + dy * 2.0) * 0.72);
        jump = max(jump, nearerJump(z0, uv - dy * 2.0) * 0.72);
        return smoothstep(0.010 + z0 * 0.018, 0.062 + z0 * 0.10, jump);
      }

      float edgeAt(vec2 uv) {
        if (!inkable(uv)) return 0.0;
        float z0 = viewZ(rawDepth(uv));
        vec2 dx = vec2(uTexel.x, 0.0);
        vec2 dy = vec2(0.0, uTexel.y);
        float jump = 0.0;
        jump = max(jump, jumpToward(uv, dx));
        jump = max(jump, jumpToward(uv, -dx));
        jump = max(jump, jumpToward(uv, dy));
        jump = max(jump, jumpToward(uv, -dy));
        jump = max(jump, jumpToward(uv, dx * 2.0) * 0.72);
        jump = max(jump, jumpToward(uv, -dx * 2.0) * 0.72);
        jump = max(jump, jumpToward(uv, dy * 2.0) * 0.72);
        jump = max(jump, jumpToward(uv, -dy * 2.0) * 0.72);
        float depthEdge = smoothstep(0.010 + z0 * 0.018, 0.062 + z0 * 0.10, jump);
        vec3 p = viewPos(uv);
        vec3 n = normalize(cross(viewPos(uv + dx) - p, viewPos(uv + dy) - p));
        vec3 nL = normalize(cross(p - viewPos(uv - dx), viewPos(uv + dy) - viewPos(uv - dx)));
        float normalEdge = smoothstep(0.22, 0.70, 1.0 - abs(dot(n, nL)));
        return max(depthEdge, normalEdge * 0.8);
      }

      float sandFeather(vec2 uv) {
        vec2 dx = vec2(uTexel.x, 0.0);
        vec2 dy = vec2(0.0, uTexel.y);
        float edge = sandEdgeAt(uv) * 0.28;
        edge += sandEdgeAt(uv + dx) * 0.12;
        edge += sandEdgeAt(uv - dx) * 0.12;
        edge += sandEdgeAt(uv + dy) * 0.12;
        edge += sandEdgeAt(uv - dy) * 0.12;
        edge += sandEdgeAt(uv + dx + dy) * 0.06;
        edge += sandEdgeAt(uv + dx - dy) * 0.06;
        edge += sandEdgeAt(uv - dx + dy) * 0.06;
        edge += sandEdgeAt(uv - dx - dy) * 0.06;
        return edge;
      }

      float fullFeather(vec2 uv) {
        vec2 dx = vec2(uTexel.x, 0.0);
        vec2 dy = vec2(0.0, uTexel.y);
        float edge = edgeAt(uv) * 0.28;
        edge += edgeAt(uv + dx) * 0.12;
        edge += edgeAt(uv - dx) * 0.12;
        edge += edgeAt(uv + dy) * 0.12;
        edge += edgeAt(uv - dy) * 0.12;
        edge += edgeAt(uv + dx + dy) * 0.06;
        edge += edgeAt(uv + dx - dy) * 0.06;
        edge += edgeAt(uv - dx + dy) * 0.06;
        edge += edgeAt(uv - dx - dy) * 0.06;
        return edge;
      }

      void main() {
        if (uLooseOnly > 0.5) {
          if (!sandboxInkable(vUv)) {
            gl_FragColor = vec4(0.0);
            return;
          }
          gl_FragColor = vec4(uInk, sandFeather(vUv) * uInkOpacity);
          return;
        }
        if (!inkable(vUv)) {
          gl_FragColor = vec4(0.0);
          return;
        }
        gl_FragColor = vec4(uInk, fullFeather(vUv) * uInkOpacity);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  state = {
    target: target,
    maskTarget: maskTarget,
    maskDepth: maskDepth,
    depthMaterial: depthMaterial,
    looseMask: looseMask,
    playerMask: playerMask,
    pieceMask: pieceMask,
    otherMask: otherMask,
    occluderMask: occluderMask,
    uniforms: uniforms,
    scene: scene,
    camera: camera
  };
  outlineStates.set(renderer, state);
  return state;
}

function resizeOutlineTarget(target, width, height) {
  if (target.width === width && target.height === height) return;
  target.setSize(width, height);
  if (!target.depthTexture) return;
  target.depthTexture.image.width = width;
  target.depthTexture.image.height = height;
  target.depthTexture.needsUpdate = true;
}

function drawOutlines(renderer, scene, camera) {
  const state = outlineState(renderer);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const width = Math.max(1, size.x);
  const height = Math.max(1, size.y);
  const bounds = scene.userData && scene.userData.sandboxOutline;
  if (bounds) resizeOutlineTarget(state.maskTarget, width, height);
  else resizeOutlineTarget(state.target, width, height);
  state.uniforms.uTexel.value.set(1 / width, 1 / height);
  state.uniforms.uNear.value = camera.near;
  state.uniforms.uFar.value = camera.far;
  camera.updateMatrixWorld();
  state.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
  state.uniforms.uCamWorld.value.copy(camera.matrixWorld);
  state.uniforms.uMaskSandbox.value = bounds ? 1 : 0;
  state.uniforms.uLooseOnly.value = bounds ? 1 : 0;
  state.uniforms.uOutlinePlayers.value = outlinePlayers ? 1 : 0;
  state.uniforms.uOutlinePieces.value = outlinePieces ? 1 : 0;
  state.uniforms.uInkOpacity.value = outlineOpacity;
  if (bounds) {
    state.uniforms.uSandboxHalf.value.set(bounds.hx, bounds.hz);
    state.uniforms.tDepth.value = state.maskDepth;
    state.uniforms.tMask.value = state.maskTarget.texture;
  } else {
    state.uniforms.tDepth.value = state.target.depthTexture;
  }

  const hidden = [];
  scene.traverse(function (node) {
    if (!node.visible || !skipOutline(node)) return;
    node.visible = false;
    hidden.push(node);
  });

  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  const prevOverride = scene.overrideMaterial;
  const prevShadow = renderer.shadowMap.autoUpdate;
  const prevXr = renderer.xr.enabled;
  const swapped = [];

  try {
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;

    if (bounds) {
      // One extra scene draw writes both the sand mask and the depth the outline needs.
      scene.traverse(function (node) {
        if (!node.isMesh || !node.material || !node.visible) return;
        swapped.push({ node: node, material: node.material });
        node.material = maskMaterial(state, node);
      });
      renderer.setRenderTarget(state.maskTarget);
      renderer.clear();
      renderer.render(scene, camera);
    } else {
      scene.overrideMaterial = state.depthMaterial;
      renderer.setRenderTarget(state.target);
      renderer.clear();
      renderer.render(scene, camera);
    }
  } finally {
    swapped.forEach(function (entry) { entry.node.material = entry.material; });
    scene.overrideMaterial = prevOverride;
    hidden.forEach(function (node) { node.visible = true; });
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.xr.enabled = prevXr;
    renderer.setRenderTarget(prevTarget);
  }

  renderer.autoClear = false;
  renderer.render(state.scene, state.camera);
  renderer.autoClear = prevAutoClear;
}

export function drawToon(renderer, scene, camera) {
  prepareToon(scene);
  renderer.render(scene, camera);
  if (outlinesOn) drawOutlines(renderer, scene, camera);
}
