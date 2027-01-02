import { SANDBOX, sandHeight } from "./sandbox.js?v=flag57";

// Sand mesh is PlaneGeometry(width, depth, 144, 108), rotated onto XZ.
export const SAND_COLS = 145;
export const SAND_ROWS = 109;
export const SAND_COUNT = SAND_COLS * SAND_ROWS;
export const SCULPT_MIN = -0.07;
export const SCULPT_MAX = 0.22;
export const BRUSH_RADIUS = 0.13;
export const BRUSH_MIN = 0.05;
export const BRUSH_MAX = 0.38;
export const BRUSH_STEP = 0.018;

const HALF_W = SANDBOX.width / 2;
const HALF_D = SANDBOX.depth / 2;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smooth(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function emptySandHeights() {
  return new Float32Array(SAND_COUNT);
}

export function readSandHeights(data) {
  const list = Array.isArray(data) ? data : data && Array.isArray(data.h) ? data.h : null;
  if (!list || list.length !== SAND_COUNT) return emptySandHeights();
  const heights = new Float32Array(SAND_COUNT);
  for (let i = 0; i < SAND_COUNT; i++) {
    const v = Number(list[i]);
    heights[i] = Number.isFinite(v) ? clamp(v, SCULPT_MIN, SCULPT_MAX) : 0;
  }
  return heights;
}

export function sandHasHeight(data) {
  const list = Array.isArray(data) ? data : data && Array.isArray(data.h) ? data.h : null;
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    if (Math.abs(Number(list[i]) || 0) > 0.0005) return true;
  }
  return false;
}

export function exportSandHeights(heights) {
  if (!heights) return null;
  let any = false;
  const list = new Array(heights.length);
  for (let i = 0; i < heights.length; i++) {
    const v = Math.round(heights[i] * 10000) / 10000;
    list[i] = v;
    if (Math.abs(v) > 0.0005) any = true;
  }
  return any ? list : null;
}

export function sampleSandHeights(heights, x, z) {
  if (!heights) return 0;
  const fx = clamp((x + HALF_W) / SANDBOX.width, 0, 1) * (SAND_COLS - 1);
  const fz = clamp((z + HALF_D) / SANDBOX.depth, 0, 1) * (SAND_ROWS - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(SAND_COLS - 1, x0 + 1);
  const z1 = Math.min(SAND_ROWS - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const h00 = heights[z0 * SAND_COLS + x0];
  const h10 = heights[z0 * SAND_COLS + x1];
  const h01 = heights[z1 * SAND_COLS + x0];
  const h11 = heights[z1 * SAND_COLS + x1];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

export function sandFloorHeight(heights, x, z) {
  return sandHeight(x, z) + sampleSandHeights(heights, x, z);
}

function vertexXZ(ix, iz) {
  return {
    x: -HALF_W + (ix / (SAND_COLS - 1)) * SANDBOX.width,
    z: -HALF_D + (iz / (SAND_ROWS - 1)) * SANDBOX.depth
  };
}

export function createSandSculpt(sand) {
  const geometry = sand.geometry;
  const positions = geometry.attributes.position;
  let base = geometry.userData.baseHeights;
  if (!base || base.length !== positions.count) {
    base = new Float32Array(positions.count);
    for (let i = 0; i < positions.count; i++) base[i] = sandHeight(positions.getX(i), positions.getZ(i));
    geometry.userData.baseHeights = base;
  }
  const heights = emptySandHeights();
  let revision = 0;

  function apply() {
    for (let i = 0; i < positions.count; i++) positions.setY(i, base[i] + heights[i]);
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    revision += 1;
    if (sand.userData.refreshDetails) sand.userData.refreshDetails();
    if (sand.userData.refreshWater) sand.userData.refreshWater();
  }

  function load(data) {
    const next = readSandHeights(data);
    heights.set(next);
    apply();
  }

  function restore(snapshot) {
    heights.set(snapshot);
    apply();
  }

  function snapshot() {
    return heights.slice();
  }

  function sculptAt(x, z) {
    return sampleSandHeights(heights, x, z);
  }

  function floorAt(x, z) {
    return sandFloorHeight(heights, x, z);
  }

  function brush(mode, cx, cz, amount, radius) {
    radius = Math.max(BRUSH_MIN, Math.min(BRUSH_MAX, Number.isFinite(radius) ? radius : BRUSH_RADIUS));
    const target = floorAt(cx, cz);
    const ix0 = Math.max(0, Math.floor(((cx - radius + HALF_W) / SANDBOX.width) * (SAND_COLS - 1)));
    const ix1 = Math.min(SAND_COLS - 1, Math.ceil(((cx + radius + HALF_W) / SANDBOX.width) * (SAND_COLS - 1)));
    const iz0 = Math.max(0, Math.floor(((cz - radius + HALF_D) / SANDBOX.depth) * (SAND_ROWS - 1)));
    const iz1 = Math.min(SAND_ROWS - 1, Math.ceil(((cz + radius + HALF_D) / SANDBOX.depth) * (SAND_ROWS - 1)));
    let changed = false;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const at = vertexXZ(ix, iz);
        const d = Math.hypot(at.x - cx, at.z - cz);
        if (d >= radius) continue;
        const w = smooth(1 - d / radius);
        const i = iz * SAND_COLS + ix;
        const before = heights[i];
        let next = before;
        if (mode === "raise") next = before + amount * w;
        else if (mode === "lower") next = before - amount * w;
        else if (mode === "flatten") {
          const floor = base[i] + before;
          next = before + (target - floor) * clamp(amount * w, 0, 1);
        }
        next = clamp(next, SCULPT_MIN, SCULPT_MAX);
        if (next !== before) {
          heights[i] = next;
          changed = true;
        }
      }
    }
    if (changed) apply();
    return changed;
  }

  apply();

  return {
    heights: heights,
    load: load,
    restore: restore,
    snapshot: snapshot,
    sculptAt: sculptAt,
    floorAt: floorAt,
    brush: brush,
    export: function () { return exportSandHeights(heights); },
    revision: function () { return revision; }
  };
}
