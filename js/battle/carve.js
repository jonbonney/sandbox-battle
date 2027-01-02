import * as THREE from "three";
import { PIECE_SIZE as P } from "../build/bucket.js?v=pk107";

// Packed sand pieces become voxel grids at the start of the round.
// Holes are subtracted from the grid and the mesh is rebuilt from it, so the
// geometry, shadows, bullet hits and footing all follow the real shape.
const VOXEL = 0.0035;
const PAD = 3;
const STEP_UP = 0.006;

const FOOT_STEP = (Math.PI * 2) / P.footCount;
const FOOT_LOW = P.towerHeight - 0.002;
const FOOT_HIGH = FOOT_LOW + P.footHeight;
const FOOT_IN = P.footOuter - P.footDepth;

// A cone frustum standing on y = 0, with a skirt down to -drop.
function frustum(r, y, bottom, top, height, drop) {
  const skirt = drop || 0;
  const slope = (bottom - top) / height;
  const yy = Math.max(-skirt, Math.min(height, y));
  const side = (r - (bottom - slope * yy)) / Math.sqrt(1 + slope * slope);
  return Math.max(side, -skirt - y, y - height);
}

// Wall lathe: vertical skirt, slight taper, then a quarter-round top.
function wallDistance(x, y, z) {
  const r = Math.hypot(x, z);
  const drop = P.baseDrop;
  const fillet = P.wallFillet;
  const taperH = P.wallHeight - fillet;
  const inner = P.wallTop - fillet;
  const yy = Math.max(-drop, Math.min(P.wallHeight, y));
  let radius;
  let slope = 0;
  if (yy <= 0) radius = P.wallRadius;
  else if (yy <= taperH) {
    slope = (P.wallRadius - P.wallTop) / taperH;
    radius = P.wallRadius - slope * yy;
  } else {
    const dy = yy - taperH;
    radius = inner + Math.sqrt(Math.max(0, fillet * fillet - dy * dy));
    slope = dy / Math.max(1e-6, radius - inner);
  }
  const side = (r - radius) / Math.sqrt(1 + slope * slope);
  return Math.max(side, -drop - y, y - P.wallHeight);
}

// Signed distance (negative inside) for each packed piece in its own frame,
// matching the meshes the bucket stamps.
const SHAPES = {
  tower: {
    halfX: P.towerRadius + (P.towerRadius - P.towerTop) * (P.baseDrop / P.towerHeight),
    halfZ: P.towerRadius + (P.towerRadius - P.towerTop) * (P.baseDrop / P.towerHeight),
    height: FOOT_HIGH,
    drop: P.baseDrop,
    distance: function (x, y, z) {
      const r = Math.hypot(x, z);
      const body = frustum(r, y, P.towerRadius, P.towerTop, P.towerHeight, P.baseDrop);
      const angle = Math.atan2(-z, x);
      const offset = angle - Math.round(angle / FOOT_STEP) * FOOT_STEP;
      const foot = Math.max(FOOT_IN - r, r - P.footOuter, (Math.abs(offset) - P.footArc / 2) * r, FOOT_LOW - y, y - FOOT_HIGH);
      return Math.min(body, foot);
    }
  },
  wall: {
    halfX: P.wallRadius,
    halfZ: P.wallRadius,
    height: P.wallHeight,
    drop: P.baseDrop,
    distance: wallDistance
  },
  ramp: {
    halfX: P.rampWidth / 2,
    halfZ: P.rampLength / 2,
    height: P.wallHeight,
    distance: function (x, y, z) {
      const top = P.wallHeight * (z / P.rampLength + 0.5);
      const slope = 1 / Math.hypot(1, P.wallHeight / P.rampLength);
      return Math.max(Math.abs(x) - P.rampWidth / 2, Math.abs(z) - P.rampLength / 2, -y, (y - top) * slope);
    }
  }
};

export const CARVABLE = { tower: true, wall: true, ramp: true };

function createGrid(shape) {
  const nx = Math.ceil((shape.halfX * 2) / VOXEL) + PAD * 2 + 1;
  const ny = Math.ceil((shape.height + (shape.drop || 0)) / VOXEL) + PAD * 2 + 1;
  const nz = Math.ceil((shape.halfZ * 2) / VOXEL) + PAD * 2 + 1;
  const grid = {
    nx: nx, ny: ny, nz: nz,
    x0: -shape.halfX - PAD * VOXEL,
    y0: -(shape.drop || 0) - PAD * VOXEL,
    z0: -shape.halfZ - PAD * VOXEL,
    data: new Float32Array(nx * ny * nz)
  };
  let n = 0;
  for (let k = 0; k < nz; k++) {
    const z = grid.z0 + k * VOXEL;
    for (let j = 0; j < ny; j++) {
      const y = grid.y0 + j * VOXEL;
      for (let i = 0; i < nx; i++) {
        grid.data[n++] = shape.distance(grid.x0 + i * VOXEL, y, z);
      }
    }
  }
  return grid;
}

// Subtracts a sphere (in the grid's frame). Returns whether it touched any sand.
function carveGrid(grid, cx, cy, cz, radius) {
  const reach = radius + VOXEL * 2;
  const i0 = Math.max(0, Math.floor((cx - reach - grid.x0) / VOXEL));
  const i1 = Math.min(grid.nx - 1, Math.ceil((cx + reach - grid.x0) / VOXEL));
  const j0 = Math.max(0, Math.floor((cy - reach - grid.y0) / VOXEL));
  const j1 = Math.min(grid.ny - 1, Math.ceil((cy + reach - grid.y0) / VOXEL));
  const k0 = Math.max(0, Math.floor((cz - reach - grid.z0) / VOXEL));
  const k1 = Math.min(grid.nz - 1, Math.ceil((cz + reach - grid.z0) / VOXEL));
  let touched = false;
  for (let k = k0; k <= k1; k++) {
    const dz = grid.z0 + k * VOXEL - cz;
    for (let j = j0; j <= j1; j++) {
      const dy = grid.y0 + j * VOXEL - cy;
      let n = i0 + grid.nx * (j + grid.ny * k);
      for (let i = i0; i <= i1; i++, n++) {
        const dx = grid.x0 + i * VOXEL - cx;
        const hole = radius - Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (hole > grid.data[n]) {
          if (grid.data[n] < 0) touched = true;
          grid.data[n] = hole;
        }
      }
    }
  }
  return touched;
}

// Sand less than five cells thick can't hold itself up, except resting on the
// ground. Cells within REACH steps of sturdy sand still stand, which keeps the
// edges and corners of untouched sand.
const REACH = 6;

// Removes sand that no longer connects to the piece's base through sturdy sand,
// along with slivers too narrow to stand. Returns the loose sand as
// { x, y, z, count } in the grid's frame (its centre and cell count), or null.
function dropLoose(grid) {
  const nx = grid.nx;
  const ny = grid.ny;
  const nz = grid.nz;
  const d = grid.data;
  const size = nx * ny * nz;
  if (!grid.reached) {
    grid.reached = new Uint8Array(size);
    grid.queue = new Int32Array(size);
  }
  const reached = grid.reached;
  const queue = grid.queue;
  const sy = nx;
  const sz = nx * ny;
  // Solid cells two steps from any air: reached briefly holds "one step" first.
  function surrounded(n, inside) {
    const i = n % nx;
    const j = Math.floor(n / sy) % ny;
    const k = Math.floor(n / sz);
    if (i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1) return false;
    return inside(n - 1) && inside(n + 1) && inside(n - sy) && inside(n + sy) && inside(n - sz) && inside(n + sz);
  }
  const solid = function (m) { return d[m] < 0; };
  const deep = function (m) { return reached[m] > 0; };
  reached.fill(0);
  for (let n = 0; n < size; n++) {
    if (d[n] < 0 && surrounded(n, solid)) reached[n] = 1;
  }
  const core = grid.core || (grid.core = new Uint8Array(size));
  for (let n = 0; n < size; n++) core[n] = reached[n] && surrounded(n, deep) ? 1 : 0;
  reached.fill(0);
  let head = 0;
  let tail = 0;
  const low = PAD + REACH;
  function sturdy(n) {
    return core[n] === 1 || Math.floor(n / sy) % ny <= low;
  }
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j <= PAD + 1; j++) {
      let n = nx * (j + ny * k);
      for (let i = 0; i < nx; i++, n++) {
        if (d[n] < 0) {
          reached[n] = 1;
          queue[tail++] = n;
        }
      }
    }
  }
  // First spread through sturdy sand only, then let each cell that stands reach
  // REACH steps into the thinner sand around it (reached holds steps + 1).
  let pass = 0;
  let mark = 1;
  function visit(m) {
    if (reached[m] || d[m] >= 0 || (pass === 0 && !sturdy(m))) return;
    reached[m] = mark;
    queue[tail++] = m;
  }
  for (; pass < 2; pass++) {
    head = 0;
    while (head < tail) {
      const n = queue[head++];
      if (pass === 1) {
        if (reached[n] > REACH) continue;
        mark = reached[n] + 1;
      }
      const i = n % nx;
      const j = Math.floor(n / sy) % ny;
      const k = Math.floor(n / sz);
      if (i > 0) visit(n - 1);
      if (i < nx - 1) visit(n + 1);
      if (j > 0) visit(n - sy);
      if (j < ny - 1) visit(n + sy);
      if (k > 0) visit(n - sz);
      if (k < nz - 1) visit(n + sz);
    }
  }
  let count = 0;
  let sx = 0;
  let sumY = 0;
  let sumZ = 0;
  for (let n = 0; n < size; n++) {
    if (d[n] >= 0 || reached[n]) continue;
    d[n] = VOXEL;
    count++;
    sx += n % nx;
    sumY += Math.floor(n / sy) % ny;
    sumZ += Math.floor(n / sz);
  }
  if (!count) return null;
  return {
    x: grid.x0 + (sx / count) * VOXEL,
    y: grid.y0 + (sumY / count) * VOXEL,
    z: grid.z0 + (sumZ / count) * VOXEL,
    count: count
  };
}

function sampleGrid(grid, gx, gy, gz) {
  const fx = Math.max(0, Math.min(grid.nx - 1.001, gx));
  const fy = Math.max(0, Math.min(grid.ny - 1.001, gy));
  const fz = Math.max(0, Math.min(grid.nz - 1.001, gz));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  const sx = 1;
  const sy = grid.nx;
  const sz = grid.nx * grid.ny;
  const n = i + sy * j + sz * k;
  const d = grid.data;
  const c00 = d[n] + (d[n + sx] - d[n]) * tx;
  const c10 = d[n + sy] + (d[n + sy + sx] - d[n + sy]) * tx;
  const c01 = d[n + sz] + (d[n + sz + sx] - d[n + sz]) * tx;
  const c11 = d[n + sz + sy] + (d[n + sz + sy + sx] - d[n + sz + sy]) * tx;
  const c0 = c00 + (c10 - c00) * ty;
  const c1 = c01 + (c11 - c01) * ty;
  return c0 + (c1 - c0) * tz;
}

const CORNERS = [];
for (let c = 0; c < 8; c++) CORNERS.push([c & 1, (c >> 1) & 1, (c >> 2) & 1]);
const EDGES = [];
for (let a = 0; a < 8; a++) {
  for (let bit = 1; bit < 8; bit <<= 1) {
    if (!(a & bit)) EDGES.push([a, a | bit]);
  }
}

// Surface nets: one vertex per cell the surface passes through, placed at the
// average of its edge crossings, joined into quads across every crossed edge.
function meshGrid(grid) {
  const nx = grid.nx;
  const ny = grid.ny;
  const nz = grid.nz;
  const d = grid.data;
  const strides = [1, nx, nx * ny];
  const offsets = CORNERS.map(function (c) { return c[0] + nx * (c[1] + ny * c[2]); });
  const cellVertex = new Int32Array(nx * ny * nz);
  const positions = [];
  const normals = [];
  const indices = [];
  const g = new Float32Array(8);
  let count = 0;

  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const n = i + nx * (j + ny * k);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          g[c] = d[n + offsets[c]];
          if (g[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let vx = 0;
        let vy = 0;
        let vz = 0;
        let crossings = 0;
        for (let e = 0; e < 12; e++) {
          const a = EDGES[e][0];
          const b = EDGES[e][1];
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const t = g[a] / (g[a] - g[b]);
          const ca = CORNERS[a];
          const cb = CORNERS[b];
          vx += ca[0] + (cb[0] - ca[0]) * t;
          vy += ca[1] + (cb[1] - ca[1]) * t;
          vz += ca[2] + (cb[2] - ca[2]) * t;
          crossings++;
        }
        const gx = i + vx / crossings;
        const gy = j + vy / crossings;
        const gz = k + vz / crossings;
        positions.push(grid.x0 + gx * VOXEL, grid.y0 + gy * VOXEL, grid.z0 + gz * VOXEL);
        const nxv = sampleGrid(grid, gx + 0.5, gy, gz) - sampleGrid(grid, gx - 0.5, gy, gz);
        const nyv = sampleGrid(grid, gx, gy + 0.5, gz) - sampleGrid(grid, gx, gy - 0.5, gz);
        const nzv = sampleGrid(grid, gx, gy, gz + 0.5) - sampleGrid(grid, gx, gy, gz - 0.5);
        const len = Math.hypot(nxv, nyv, nzv) || 1;
        normals.push(nxv / len, nyv / len, nzv / len);
        cellVertex[n] = count++;

        // Quads across the three edges leaving this cell's lowest corner.
        const coords = [i, j, k];
        for (let axis = 0; axis < 3; axis++) {
          const inside = mask & 1;
          if (inside === ((mask >> (1 << axis)) & 1)) continue;
          const u = (axis + 1) % 3;
          const v = (axis + 2) % 3;
          if (coords[u] === 0 || coords[v] === 0) continue;
          const du = strides[u];
          const dv = strides[v];
          const a = cellVertex[n];
          const b = cellVertex[n - du];
          const c = cellVertex[n - du - dv];
          const e = cellVertex[n - dv];
          if (inside) indices.push(a, b, c, a, c, e);
          else indices.push(a, c, b, a, e, c);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

// Ground under (lx, lz) in the grid's frame for something at height fromY:
// if sand fills that height it is a wall, so report the top of it; otherwise
// report the first floor below. -Infinity where there is no sand at all.
function surfaceAt(grid, lx, lz, fromY) {
  const gx = (lx - grid.x0) / VOXEL;
  const gz = (lz - grid.z0) / VOXEL;
  if (gx < 0 || gz < 0 || gx > grid.nx - 1 || gz > grid.nz - 1) return -Infinity;
  const top = grid.ny - 1;
  const start = Math.max(0, Math.min(top, (fromY + STEP_UP - grid.y0) / VOXEL));
  const at = function (j) { return sampleGrid(grid, gx, j, gz); };
  const cross = function (j0, j1) {
    const a = at(j0);
    const b = at(j1);
    const t = a === b ? 0 : a / (a - b);
    return grid.y0 + (j0 + (j1 - j0) * t) * VOXEL;
  };
  if (at(start) < 0) {
    for (let j = Math.ceil(start); j <= top; j++) {
      if (at(j) >= 0) return cross(j - 1, j);
    }
    return grid.y0 + top * VOXEL;
  }
  for (let j = Math.floor(start); j >= 0; j--) {
    if (at(j) < 0) return cross(j, j + 1);
  }
  return -Infinity;
}

// Coarse occupancy, merged into as few boxes as the remaining sand allows.
// Ragdolls use these only after a piece has been carved.
const COLLIDE_CELL = 0.024;

function collisionBoxes(grid) {
  const x1 = grid.x0 + (grid.nx - 1) * VOXEL;
  const y1 = grid.y0 + (grid.ny - 1) * VOXEL;
  const z1 = grid.z0 + (grid.nz - 1) * VOXEL;
  const nx = Math.max(1, Math.ceil((x1 - grid.x0) / COLLIDE_CELL));
  const ny = Math.max(1, Math.ceil((y1 - grid.y0) / COLLIDE_CELL));
  const nz = Math.max(1, Math.ceil((z1 - grid.z0) / COLLIDE_CELL));
  const occ = new Uint8Array(nx * ny * nz);
  const strideY = grid.nx;
  const strideZ = grid.nx * grid.ny;
  for (let k = 0; k < grid.nz; k++) {
    for (let j = 0; j < grid.ny; j++) {
      for (let i = 0; i < grid.nx; i++) {
        if (grid.data[i + strideY * j + strideZ * k] >= 0) continue;
        const cx = Math.min(nx - 1, Math.floor((grid.x0 + i * VOXEL - grid.x0) / COLLIDE_CELL));
        const cy = Math.min(ny - 1, Math.floor((grid.y0 + j * VOXEL - grid.y0) / COLLIDE_CELL));
        const cz = Math.min(nz - 1, Math.floor((grid.z0 + k * VOXEL - grid.z0) / COLLIDE_CELL));
        occ[cx + nx * (cy + ny * cz)] = 1;
      }
    }
  }

  const seen = new Uint8Array(occ.length);
  const boxes = [];
  function filled(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return false;
    const n = x + nx * (y + ny * z);
    return occ[n] && !seen[n];
  }
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        if (!filled(x, y, z)) continue;
        let x2 = x;
        while (filled(x2 + 1, y, z)) x2++;
        let y2 = y;
        growY: while (y2 + 1 < ny) {
          for (let xx = x; xx <= x2; xx++) if (!filled(xx, y2 + 1, z)) break growY;
          y2++;
        }
        let z2 = z;
        growZ: while (z2 + 1 < nz) {
          for (let yy = y; yy <= y2; yy++) {
            for (let xx = x; xx <= x2; xx++) if (!filled(xx, yy, z2 + 1)) break growZ;
          }
          z2++;
        }
        for (let zz = z; zz <= z2; zz++) {
          for (let yy = y; yy <= y2; yy++) {
            for (let xx = x; xx <= x2; xx++) seen[xx + nx * (yy + ny * zz)] = 1;
          }
        }
        const bx0 = grid.x0 + x * COLLIDE_CELL;
        const by0 = grid.y0 + y * COLLIDE_CELL;
        const bz0 = grid.z0 + z * COLLIDE_CELL;
        const bx1 = Math.min(x1, grid.x0 + (x2 + 1) * COLLIDE_CELL);
        const by1 = Math.min(y1, grid.y0 + (y2 + 1) * COLLIDE_CELL);
        const bz1 = Math.min(z1, grid.z0 + (z2 + 1) * COLLIDE_CELL);
        boxes.push({
          x: (bx0 + bx1) / 2,
          y: (by0 + by1) / 2,
          z: (bz0 + bz1) / 2,
          hx: (bx1 - bx0) / 2,
          hy: (by1 - by0) / 2,
          hz: (bz1 - bz0) / 2
        });
      }
    }
  }
  return boxes;
}

// Whether any sand fills the span between two heights at (lx, lz).
function solidBetween(grid, lx, lz, y0, y1) {
  const gx = (lx - grid.x0) / VOXEL;
  const gz = (lz - grid.z0) / VOXEL;
  if (gx < 0 || gz < 0 || gx > grid.nx - 1 || gz > grid.nz - 1) return false;
  const j0 = Math.max(0, Math.floor((y0 - grid.y0) / VOXEL));
  const j1 = Math.min(grid.ny - 1, Math.ceil((y1 - grid.y0) / VOXEL));
  for (let j = j0; j <= j1; j++) {
    if (sampleGrid(grid, gx, j, gz) < 0) return true;
  }
  return false;
}

export function createCarver(options) {
  const group = options.group;
  const terrain = options.terrain;
  const local = new THREE.Vector3();
  const states = new Map();
  // Pieces whose mesh is behind their grid; rebuilt once per frame by flush().
  const dirty = new Set();

  function convert(object) {
    const record = object.userData.record;
    const grid = createGrid(SHAPES[record.type]);
    const material = object.children[0] && object.children[0].material;
    // The originals share geometry with every other piece, so they are only removed.
    const originals = object.children.slice();
    originals.forEach(function (child) { object.remove(child); });
    const mesh = new THREE.Mesh(meshGrid(grid), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
    const state = { grid: grid, mesh: mesh, originals: originals, record: record, carved: false };
    states.set(object, state);
    terrain.useGrid(record, {
      baseY: object.position.y,
      carved: false,
      boxes: null,
      surface: function (lx, lz, fromY) { return surfaceAt(grid, lx, lz, fromY); },
      solid: function (lx, lz, y0, y1) { return solidBetween(grid, lx, lz, y0, y1); }
    });
    return state;
  }

  // Rebuilds every packed piece from its voxel grid so the first hit only
  // cuts a hole instead of swapping the whole mesh.
  function bake() {
    group.children.forEach(function (object) {
      const record = object.userData.record;
      if (!record || !CARVABLE[record.type] || states.has(object)) return;
      const state = convert(object);
      if (!dropLoose(state.grid)) return;
      state.mesh.geometry.dispose();
      state.mesh.geometry = meshGrid(state.grid);
    });
  }

  // Blows a sphere out of every packed piece it reaches. Returns whether any sand was removed.
  function carve(center, radius) {
    let hit = false;
    group.children.forEach(function (object) {
      const record = object.userData.record;
      if (!record || !CARVABLE[record.type]) return;
      object.updateWorldMatrix(true, false);
      object.worldToLocal(local.copy(center));
      const shape = SHAPES[record.type];
      const ox = Math.max(0, Math.abs(local.x) - shape.halfX);
      const oz = Math.max(0, Math.abs(local.z) - shape.halfZ);
      const drop = shape.drop || 0;
      const oy = Math.max(0, -drop - local.y, local.y - shape.height);
      if (ox * ox + oy * oy + oz * oz > radius * radius) return;
      const state = states.get(object) || convert(object);
      if (!carveGrid(state.grid, local.x, local.y, local.z, radius)) return;
      hit = true;
      state.carved = true;
      dirty.add(state);
    });
    return hit;
  }

  // Rebuilds the pieces carved since last time, dropping any sand left hanging.
  // Returns the chunks that fell, as { point (world), count (cells) }.
  function flush() {
    const fallen = [];
    dirty.forEach(function (state) {
      const loose = dropLoose(state.grid);
      if (loose) {
        state.mesh.parent.updateWorldMatrix(true, false);
        const point = state.mesh.parent.localToWorld(new THREE.Vector3(loose.x, loose.y, loose.z));
        fallen.push({ point: point, count: loose.count });
      }
      state.mesh.geometry.dispose();
      state.mesh.geometry = meshGrid(state.grid);
      if (state.carved && (state.record.type === "tower" || state.record.type === "wall")) {
        terrain.setCastleCollision(state.record, collisionBoxes(state.grid));
      }
    });
    dirty.clear();
    return fallen;
  }

  function dispose() {
    dirty.clear();
    states.forEach(function (state) { state.mesh.geometry.dispose(); });
    states.clear();
  }

  // Put every carved piece back to the stamped mesh, then bake again so the
  // second half starts on the same voxel shape as the first.
  function reset() {
    dirty.clear();
    states.forEach(function (state, object) {
      object.remove(state.mesh);
      state.mesh.geometry.dispose();
      state.originals.forEach(function (child) { object.add(child); });
      const record = object.userData.record;
      if (record && terrain.clearGrid) terrain.clearGrid(record);
    });
    states.clear();
    bake();
  }

  return { bake: bake, carve: carve, flush: flush, reset: reset, dispose: dispose };
}
