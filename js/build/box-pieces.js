import * as THREE from "three";
import { DUNGEON_TYPES, dungeonParts } from "./dungeon.js?v=pk9";
import { WESTERN_TYPES, westernParts } from "./western.js?v=pk24";
import { SPACE_TYPES, spaceParts } from "./space.js?v=pk9";
import { ARMY_TYPES, armyParts } from "./army.js?v=pk16";

// Every themed pack piece is a list of parts (see box-kit.js). This merges the
// packs and turns parts into meshes; terrain.js reads the same parts for
// collision.

export const BOX_TYPES = [].concat(DUNGEON_TYPES, WESTERN_TYPES, SPACE_TYPES, ARMY_TYPES);

const merged = {};

export function boxParts(inset) {
  if (merged[inset]) return merged[inset];
  merged[inset] = Object.assign({}, dungeonParts(inset), westernParts(inset), spaceParts(inset), armyParts(inset));
  return merged[inset];
}

// Half extents of a piece's solid parts, for settling it on uneven sand.
export function boxFootprint(type, inset) {
  let hx = 0.01;
  let hz = 0.01;
  (boxParts(inset)[type] || []).forEach(function (part) {
    if (!part.b || !part.solid) return;
    hx = Math.max(hx, Math.abs(part.b[0]), Math.abs(part.b[1]));
    hz = Math.max(hz, Math.abs(part.b[4]), Math.abs(part.b[5]));
  });
  return { hx: hx, hz: hz };
}

const COLORS = {
  stone: "#a7a9b3",
  stoneDark: "#7f828e",
  slit: "#2b2c33",
  iron: "#3c3f47",
  cloth: "#c8342b",
  gold: { color: "#e2b23c", metalness: 0.45, roughness: 0.35 },
  bone: "#ece3cf",
  wood: "#93602f",
  woodDark: "#6b4423",
  flame: { color: "#ff9a2e", emissive: "#ff7a1a", emissiveIntensity: 1.2 },
  flameCore: { color: "#fff1a8", emissive: "#ffe27a", emissiveIntensity: 1.4 },

  woodRed: "#b5532f",
  woodTan: "#d9a66b",
  roof: "#6b4a2e",
  sign: "#2f2218",
  yellow: "#f2c14e",
  glassDark: { color: "#33404a", roughness: 0.2 },
  cactus: "#4f9a3c",
  pink: "#f27fa5",
  canvas: "#efe6cf",
  hay: "#e3c25a",
  twine: "#9b7a3a",
  rock: "#a07b58",
  rockDark: "#84644a",
  adobe: "#e0c29a",
  storeBlue: "#6f8fb0",
  brick: "#9c4a35",
  shadow: { color: "#1d1712", roughness: 1 },
  lamp: { color: "#ffe6a0", emissive: "#ffcf6a", emissiveIntensity: 1.1 },

  silver: { color: "#c9d1dc", metalness: 0.55, roughness: 0.3 },
  metal: { color: "#9aa3ad", metalness: 0.5, roughness: 0.4 },
  metalDark: { color: "#4a5059", metalness: 0.4, roughness: 0.5 },
  hull: "#eef2f6",
  red: "#e5483b",
  purple: "#7c4dd6",
  alien: "#62d64f",
  alienDark: "#1f4a1a",
  moon: "#b9b4c7",
  moonDark: "#8f89a3",
  glowGreen: { color: "#9dff8a", emissive: "#5dff4a", emissiveIntensity: 1.1 },
  glowYellow: { color: "#fff1a0", emissive: "#ffe066", emissiveIntensity: 1.1 },
  glowBlue: { color: "#bff1ff", emissive: "#6fdcff", emissiveIntensity: 0.9 },
  glowPurple: { color: "#dcb8ff", emissive: "#b27cff", emissiveIntensity: 1.1 },
  glass: { color: "#8fe3ff", emissive: "#3aa9d6", emissiveIntensity: 0.25, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false },
  pod: { color: "#a6ff94", emissive: "#4fe03a", emissiveIntensity: 0.6, transparent: true, opacity: 0.72, depthWrite: false },
  beam: { color: "#b8ff9e", emissive: "#7dff6a", emissiveIntensity: 0.8, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide },

  armyGreen: "#5f7f3a",
  armyDark: "#4a6630",
  armyCanvas: "#7d8a4c",
  sandbag: "#c9b27a",
  concrete: "#8d927c",
  concreteDark: "#6f7464",
  wire: { color: "#8a8f96", metalness: 0.6, roughness: 0.4 },
  rust: { color: "#6e5a4a", metalness: 0.3, roughness: 0.7 },
  tire: "#2a2a2a",
  seat: "#4b4030",
  white: "#f4f1e8"
};

// A flat five-pointed star facing +z, one unit across.
function starGeometry() {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.2 : 0.5;
    const a = (i / 10) * Math.PI * 2;
    if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
    else star.moveTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ShapeGeometry(star);
}

function pushTri(positions, normals, a, b, c, outward) {
  let p = b;
  let q = c;
  let ux = p[0] - a[0];
  let uy = p[1] - a[1];
  let uz = p[2] - a[2];
  let vx = q[0] - a[0];
  let vy = q[1] - a[1];
  let vz = q[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  if (outward && nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) {
    p = c;
    q = b;
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  positions.push(a[0], a[1], a[2], p[0], p[1], p[2], q[0], q[1], q[2]);
  normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
}

function pushQuad(positions, normals, a, b, c, d, outward) {
  pushTri(positions, normals, a, b, c, outward);
  pushTri(positions, normals, a, c, d, outward);
}

function foundationGeometry(positions, normals) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

function slopedBoxGeometry(part) {
  const b = part.b;
  const x0 = b[0];
  const x1 = b[1];
  const y0 = b[2];
  const z0 = b[4];
  const z1 = b[5];
  const positions = [];
  const normals = [];
  function topAt(x, z) {
    if (part.hip) {
      const hip = part.hip;
      const tx = hip.ox === hip.ix ? 0 : (x - hip.ix) / (hip.ox - hip.ix);
      const tz = hip.oz === hip.iz ? 0 : (z - hip.iz) / (hip.oz - hip.iz);
      return hip.high + (hip.low - hip.high) * Math.max(tx, tz);
    }
    if (part.slope) {
      const span = z1 - z0;
      const t = span > 0 ? (z1 - z) / span : 0;
      return part.slope[0] + (part.slope[1] - part.slope[0]) * t;
    }
    const span = x1 - x0;
    const t = span > 0 ? (x1 - x) / span : 0;
    return part.slopeX[0] + (part.slopeX[1] - part.slopeX[0]) * t;
  }
  const y00 = topAt(x0, z0);
  const y10 = topAt(x1, z0);
  const y01 = topAt(x0, z1);
  const y11 = topAt(x1, z1);
  const b00 = [x0, y0, z0];
  const b10 = [x1, y0, z0];
  const b11 = [x1, y0, z1];
  const b01 = [x0, y0, z1];
  const t00 = [x0, y00, z0];
  const t10 = [x1, y10, z0];
  const t11 = [x1, y11, z1];
  const t01 = [x0, y01, z1];
  pushQuad(positions, normals, b00, b10, b11, b01, [0, -1, 0]);
  if (part.hip) {
    const hip = part.hip;
    const inner = [hip.ix, hip.high, hip.iz];
    const alongZ = [hip.ix, hip.low, hip.oz];
    const outer = [hip.ox, hip.low, hip.oz];
    const alongX = [hip.ox, hip.low, hip.iz];
    pushTri(positions, normals, inner, alongZ, outer, [0, 1, 0]);
    pushTri(positions, normals, inner, outer, alongX, [0, 1, 0]);
  } else {
    pushQuad(positions, normals, t00, t10, t11, t01, [0, 1, 0]);
  }
  if (!(part.hip && z1 === part.hip.iz)) pushQuad(positions, normals, b01, b11, t11, t01, [0, 0, 1]);
  if (!(part.hip && z0 === part.hip.iz)) pushQuad(positions, normals, b10, b00, t00, t10, [0, 0, -1]);
  if (!(part.hip && x0 === part.hip.ix)) pushQuad(positions, normals, b00, b01, t01, t00, [-1, 0, 0]);
  if (!(part.hip && x1 === part.hip.ix)) pushQuad(positions, normals, b11, b10, t10, t11, [1, 0, 0]);
  return foundationGeometry(positions, normals);
}

function geometryFor(shape, top) {
  switch (shape) {
    case "cyl": return new THREE.CylinderGeometry(0.5 * (top === undefined ? 1 : top), 0.5, 1, 20);
    case "cone": return new THREE.ConeGeometry(0.5, 1, 20);
    case "sphere": return new THREE.SphereGeometry(0.5, 18, 12);
    case "dome": return new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    case "torus": return new THREE.TorusGeometry(0.5, top === undefined ? 0.035 : top, 6, 20);
    case "prism": return new THREE.CylinderGeometry(0.5, 0.5, 1, 3);
    case "star": return starGeometry();
    default: return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function createBoxModels(inset) {
  const parts = boxParts(inset);
  const geometries = {};
  const sloped = [];
  function geometry(shape, top) {
    const key = (shape || "box") + ":" + (top === undefined ? "" : top);
    if (!geometries[key]) geometries[key] = geometryFor(shape, top);
    return geometries[key];
  }

  // Real colours, and see-through copies of them for the placement ghost.
  const palette = {};
  const ghosts = {};
  Object.keys(COLORS).forEach(function (name) {
    const spec = typeof COLORS[name] === "string" ? { color: COLORS[name] } : COLORS[name];
    palette[name] = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.55, metalness: 0.02 }, spec));
    ghosts[name] = palette[name].clone();
    ghosts[name].setValues({ transparent: true, opacity: Math.min(0.55, spec.opacity || 1), depthWrite: false });
  });
  // Stand-ins handed to create(): which set of colours to build with.
  const material = new THREE.MeshStandardMaterial();
  const previewMaterial = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.55, depthWrite: false });

  function flicker(mesh, seed) {
    const base = mesh.scale.clone();
    mesh.onBeforeRender = function () {
      const t = performance.now() / 1000;
      const k = 1 + 0.12 * Math.sin(t * 11 + seed) + 0.06 * Math.sin(t * 23 + seed * 2);
      mesh.scale.set(base.x * (1.5 - k * 0.5), base.y * k, base.z * (1.5 - k * 0.5));
      mesh.updateMatrix();
      mesh.matrixWorld.multiplyMatrices(mesh.parent.matrixWorld, mesh.matrix);
    };
  }

  function create(type, use, shadow) {
    const group = new THREE.Group();
    const list = parts[type] || [];
    list.forEach(function (part, i) {
      if (!part.m) return;
      const mat = use === material ? palette[part.m] : use === previewMaterial ? ghosts[part.m] : use;
      const shape = part.shape || "box";
      const ramp = part.b && (part.slope || part.slopeX || part.hip);
      const mesh = new THREE.Mesh(ramp ? slopedBoxGeometry(part) : geometry(shape, part.top), mat);
      if (ramp) sloped.push(mesh.geometry);
      if (part.b && !ramp) {
        const b = part.b;
        mesh.scale.set(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
        mesh.position.set((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
        if (shape === "dome") {
          mesh.scale.y *= 2;
          mesh.position.y = b[2];
        }
        if (part.turn) mesh.rotation.y = part.turn;
      } else if (!part.b) {
        mesh.scale.set(part.size[0], part.size[1], part.size[2]);
        mesh.position.set(part.at[0], part.at[1], part.at[2]);
        mesh.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
      }
      const clear = mat && mat.transparent;
      mesh.castShadow = shadow && !clear;
      mesh.receiveShadow = shadow && !clear;
      if (part.flame) flicker(mesh, i * 1.7);
      group.add(mesh);
    });
    return group;
  }

  return {
    material,
    previewMaterial,
    create,
    dispose() {
      Object.keys(geometries).forEach((k) => geometries[k].dispose());
      sloped.forEach(function (geo) { geo.dispose(); });
      Object.keys(palette).forEach(function (k) {
        palette[k].dispose();
        ghosts[k].dispose();
      });
      material.dispose();
      previewMaterial.dispose();
    }
  };
}
