import * as THREE from "three";
import { createSandMaps, createSandMaterial, createSkyEnvironment, refreshSandContact, updateSandTime } from "./sand.js?v=mp36";
import "./sand-debug.js?v=flag52";
import { addSandDetails } from "./sand-details.js?v=shell1";
import { createSandWater } from "./sand-water.js?v=water3";
import { addYardGrass } from "./grass.js?v=grass2";
import { addPlayfort } from "./playfort.js?v=mp32";
import { addPicketFence } from "./picket-fence.js?v=mp31";
import { addHouse, HOUSE } from "./house.js?v=mp31";

export const SANDBOX = {
  width: 2.4,
  depth: 1.8,
  wall: 0.08,
  wallHeight: 0.28,
  sandY: 0.16
};

function canvasTexture(draw, size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// One texture tile spans WOOD_TILE_U meters along the boards and the full wall height,
// which is two stacked boards with a seam between them.
const WOOD_TILE_U = 1.2;
const WOOD_W = 1024;
const WOOD_H = 256;

// Color and bump maps for the frame boards: wavy grain,
// darker growth bands, and a groove where the two boards meet.
function woodTextures() {
  const color = document.createElement("canvas");
  const bump = document.createElement("canvas");
  color.width = bump.width = WOOD_W;
  color.height = bump.height = WOOD_H;
  const c = color.getContext("2d");
  const b = bump.getContext("2d");
  const boardH = WOOD_H / 2;
  const tones = [["#7b4b2b", "#6f4225"], ["#6c3f22", "#62381e"]];

  b.fillStyle = "#808080";
  b.fillRect(0, 0, WOOD_W, WOOD_H);

  for (let board = 0; board < 2; board++) {
    const top = board * boardH;
    const g = c.createLinearGradient(0, top, 0, top + boardH);
    g.addColorStop(0, tones[board][0]);
    g.addColorStop(0.5, tones[board][1]);
    g.addColorStop(1, tones[board][0]);
    c.fillStyle = g;
    c.fillRect(0, top, WOOD_W, boardH);

    const waves = [0, 1, 2].map(function () {
      return { n: 1 + Math.floor(Math.random() * 3), a: 1.5 + Math.random() * 3, p: Math.random() * Math.PI * 2 };
    });
    function grainY(x, y0) {
      let y = y0;
      for (let i = 0; i < waves.length; i++) {
        y += waves[i].a * Math.sin((x / WOOD_W) * Math.PI * 2 * waves[i].n + waves[i].p + y0 * 0.05);
      }
      return y;
    }
    function strokeGrain(ctx, y0, style, width) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let x = 0; x <= WOOD_W; x += 8) {
        const y = grainY(x, y0);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    c.save();
    c.beginPath();
    c.rect(0, top, WOOD_W, boardH);
    c.clip();
    b.save();
    b.beginPath();
    b.rect(0, top, WOOD_W, boardH);
    b.clip();
    for (let y0 = top - 10; y0 < top + boardH + 10; y0 += 1.6 + Math.random() * 2.2) {
      const dark = Math.random() < 0.6;
      const a = 0.04 + Math.random() * 0.09;
      strokeGrain(c, y0, dark ? "rgba(44, 22, 10, " + a * 1.4 + ")" : "rgba(178, 124, 80, " + a + ")", 0.6 + Math.random() * 1.2);
      if (dark) strokeGrain(b, y0, "rgba(40, 40, 40, " + a * 2 + ")", 1);
    }
    for (let i = 0; i < 7; i++) {
      const y0 = top + Math.random() * boardH;
      strokeGrain(c, y0, "rgba(40, 20, 8, 0.22)", 2.5 + Math.random() * 3);
      strokeGrain(b, y0, "rgba(30, 30, 30, 0.25)", 3);
    }
    c.restore();
    b.restore();

    // Rounded board edges: a light top edge and a shadowed bottom edge.
    c.fillStyle = "rgba(196, 146, 100, 0.3)";
    c.fillRect(0, top + 1, WOOD_W, 2);
    c.fillStyle = "rgba(26, 13, 6, 0.45)";
    c.fillRect(0, top + boardH - 3, WOOD_W, 2);
  }

  // Groove between the two boards.
  c.fillStyle = "rgba(22, 10, 4, 0.85)";
  c.fillRect(0, boardH - 1, WOOD_W, 3);
  b.fillStyle = "#000000";
  b.fillRect(0, boardH - 2, WOOD_W, 4);
  b.fillRect(0, 0, WOOD_W, 1);
  b.fillRect(0, WOOD_H - 1, WOOD_W, 1);

  for (let i = 0; i < 2500; i++) {
    c.fillStyle = Math.random() > 0.5 ? "rgba(30, 15, 6, 0.1)" : "rgba(190, 140, 96, 0.07)";
    c.fillRect(Math.random() * WOOD_W, Math.random() * WOOD_H, 1 + Math.random() * 3, 1);
  }

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  [map, bumpMap].forEach(function (t) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  });
  return { map: map, bumpMap: bumpMap };
}

// Lay the wood out in meters with the grain along each board's length, starting
// each wall at a different spot in the tile so they don't match.
function woodUV(geometry, w, h, d) {
  const uv = geometry.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const shift = Math.random();
  for (let f = 0; f < 6; f++) {
    const du = faces[f][0];
    const dv = faces[f][1];
    const swap = dv > du;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      let u = uv.getX(i);
      let v = uv.getY(i);
      if (swap) {
        const t = u;
        u = v;
        v = t;
      }
      uv.setXY(i, shift + (u * Math.max(du, dv)) / WOOD_TILE_U, (v * Math.min(du, dv)) / SANDBOX.wallHeight);
    }
  }
}

function grassTexture() {
  return canvasTexture(function (ctx, size) {
    ctx.fillStyle = "#649a44";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(78, 124, 48, 0.16)" : "rgba(132, 170, 78, 0.14)";
      ctx.beginPath();
      ctx.ellipse(Math.random() * size, Math.random() * size, 6 + Math.random() * 10, 4 + Math.random() * 7, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(54, 98, 38, 0.12)" : "rgba(156, 186, 86, 0.14)";
      ctx.fillRect(Math.random() * size, Math.random() * size, 1.2, 2.6);
    }
  }, 256);
}

function skyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, "#4aa6dc");
  gradient.addColorStop(0.55, "#b7e4f4");
  gradient.addColorStop(1, "#e8f4d4");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 16, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addWall(group, material, width, depth, x, z) {
  const geometry = new THREE.BoxGeometry(width, SANDBOX.wallHeight, depth);
  woodUV(geometry, width, SANDBOX.wallHeight, depth);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, SANDBOX.wallHeight / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

const FENCE_X = 7.5;
const FENCE_BACK = -5.5;
const FENCE_END = HOUSE.wallZ + 1.1;

export function sandHeight(x, z) {
  const drift = Math.sin(x * 6.2) * Math.cos(z * 5.4);
  const ripple = Math.sin(x * 21 + z * 10 + 2 * drift);
  return drift * 0.003 + ripple * 0.0015;
}

// options.fullYard: grow grass all the way out to the fence (heavier to draw).
export function createSandboxWorld(renderer, options) {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog("#d7eef4", 10, 28);

  const hemi = new THREE.HemisphereLight("#fff9f5", "#ffdbb0", 1.0);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight("#fff3e0", 1.62);
  sun.position.set(-4.2, 6.2, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 18;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -4.8;
  sun.shadow.camera.right = sun.shadow.camera.top = 4.8;
  sun.shadow.radius = 2.4;
  sun.shadow.intensity = 0.82;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.001;
  scene.add(sun);

  const grassMap = grassTexture();
  grassMap.repeat.set(28, 28);
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ map: grassMap, roughness: 1, metalness: 0 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  const woodMaps = woodTextures();
  const wood = new THREE.MeshStandardMaterial({
    map: woodMaps.map,
    bumpMap: woodMaps.bumpMap,
    bumpScale: 1.2,
    roughness: 0.8,
    metalness: 0
  });

  const box = new THREE.Group();
  const outerW = SANDBOX.width + SANDBOX.wall * 2;
  const outerD = SANDBOX.depth + SANDBOX.wall * 2;
  addWall(box, wood, outerW, SANDBOX.wall, 0, -(SANDBOX.depth / 2 + SANDBOX.wall / 2));
  addWall(box, wood, outerW, SANDBOX.wall, 0, SANDBOX.depth / 2 + SANDBOX.wall / 2);
  addWall(box, wood, SANDBOX.wall, SANDBOX.depth, -(SANDBOX.width / 2 + SANDBOX.wall / 2), 0);
  addWall(box, wood, SANDBOX.wall, SANDBOX.depth, SANDBOX.width / 2 + SANDBOX.wall / 2, 0);

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(SANDBOX.width, 0.04, SANDBOX.depth),
    new THREE.MeshStandardMaterial({ color: "#8a5a2c", roughness: 0.9 })
  );
  floor.position.y = 0.02;
  floor.receiveShadow = true;
  box.add(floor);

  const sandMaps = createSandMaps();
  const sandGeo = new THREE.PlaneGeometry(SANDBOX.width, SANDBOX.depth, 144, 108);
  sandGeo.rotateX(-Math.PI / 2);
  const positions = sandGeo.attributes.position;
  const baseHeights = new Float32Array(positions.count);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const ripple = sandHeight(x, z);
    positions.setY(i, ripple);
    baseHeights[i] = ripple;
  }
  sandGeo.computeVertexNormals();
  sandGeo.userData.baseHeights = baseHeights;

  const sandMaterial = createSandMaterial(sandMaps, { vertexColors: true, sandY: SANDBOX.sandY });
  const pieceMaterial = createSandMaterial(sandMaps, { packed: true, sandY: SANDBOX.sandY });
  const previewMaterial = createSandMaterial(sandMaps, {
    packed: true,
    sandY: SANDBOX.sandY,
    transparent: true,
    opacity: 0.5,
    depthWrite: false
  });
  const hillMaterial = createSandMaterial(sandMaps, { sandY: SANDBOX.sandY });
  const hillPreviewMaterial = createSandMaterial(sandMaps, {
    sandY: SANDBOX.sandY,
    transparent: true,
    opacity: 0.5,
    depthWrite: false
  });

  const sand = new THREE.Mesh(sandGeo, sandMaterial);
  sand.position.y = SANDBOX.sandY;
  sand.receiveShadow = true;
  sand.castShadow = true;
  refreshSandContact(sand, []);
  box.add(sand);
  addSandDetails(sand);
  const water = createSandWater(sand);
  box.add(water.mesh);
  scene.userData.sandboxOutline = {
    hx: SANDBOX.width / 2 + SANDBOX.wall,
    hz: SANDBOX.depth / 2 + SANDBOX.wall
  };
  scene.add(box);
  const yardGrass = addYardGrass(scene, SANDBOX, [
    { x: -1.72, z: 1.42, r: 0.14 },
    { x: 3.7, z: -2.65, r: 0.32 },
    { x: 4.15, z: -2.65, r: 0.34 },
    HOUSE.patio,
    { x0: HOUSE.wing.x0 - 0.05, x1: HOUSE.wing.x1 + 0.05, z0: HOUSE.wallZ - HOUSE.wing.depth - HOUSE.bay.projection - 0.05, z1: HOUSE.wallZ },
    { x0: -HOUSE.halfWidth - 0.05, x1: HOUSE.halfWidth + 0.05, z0: HOUSE.wallZ - 0.05, z1: HOUSE.wallZ + HOUSE.depth }
  ], options && options.fullYard ? { x0: -FENCE_X + 0.08, x1: FENCE_X - 0.08, z0: FENCE_BACK + 0.08, z1: FENCE_END - 0.08 } : null);
  const playfort = addPlayfort(scene, { x: 0.4, z: -2.65 });
  const house = addHouse(scene);
  const fenceEnd = FENCE_END;
  const fence = addPicketFence(scene, [
    [-HOUSE.halfWidth, fenceEnd],
    [-FENCE_X, fenceEnd],
    [-FENCE_X, FENCE_BACK],
    [FENCE_X, FENCE_BACK],
    [FENCE_X, fenceEnd],
    [HOUSE.halfWidth, fenceEnd]
  ], [0, 0]);
  scene.children.forEach(function (child) {
    if (child !== box) child.userData.skipOutline = true;
  });

  let environmentTarget = null;
  if (renderer) {
    environmentTarget = createSkyEnvironment(renderer);
    scene.environment = environmentTarget.texture;
    scene.environmentIntensity = 0.36;
  }

  const bucket = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({ color: "#e5483b", roughness: 0.45, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 20), plastic);
  body.position.y = 0.07;
  body.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 8, 18, Math.PI), plastic);
  handle.position.y = 0.14;
  handle.rotation.x = Math.PI;
  handle.castShadow = true;
  bucket.add(body, handle);
  bucket.position.set(-1.72, 0, 1.42);
  bucket.rotation.z = 0.18;
  bucket.userData.skipOutline = true;
  scene.add(bucket);

  return {
    scene: scene,
    sand: sand,
    water: water.mesh,
    sandMaps: sandMaps,
    pieceMaterial: pieceMaterial,
    previewMaterial: previewMaterial,
    hillMaterial: hillMaterial,
    hillPreviewMaterial: hillPreviewMaterial,
    refreshSandContact: function (pieces) {
      refreshSandContact(sand, pieces || []);
    },
    update: function (elapsed) {
      updateSandTime(elapsed);
      yardGrass.update(elapsed);
      playfort.update(elapsed);
    },
    dispose: function () {
      yardGrass.dispose();
      playfort.dispose();
      house.dispose();
      fence.dispose();
      water.dispose();
      sandMaps.map.dispose();
      sandMaps.normalMap.dispose();
      sandMaterial.dispose();
      pieceMaterial.dispose();
      previewMaterial.dispose();
      hillMaterial.dispose();
      hillPreviewMaterial.dispose();
      if (environmentTarget) environmentTarget.dispose();
    }
  };
}
