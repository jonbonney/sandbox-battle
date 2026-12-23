import { SANDBOX, sandHeight } from "../build/sandbox.js?v=mp10";
import { PIECE_SIZE as P } from "../build/bucket.js?v=mp10";
import { houseHeight } from "../build/house.js?v=mp10";
import { bridgeSpan, bridgeDeck, bridgeSupports, bridgeLadders } from "../build/bridge.js?v=mp10";

export const YARD_LIMIT = 6;

const FENCE_HALF_DEPTH = 0.004;
const NPC_RADIUS = 0.01;
// Hut walls collide a bit thicker than the sticks so fast movers can't slip through.
const HUT_WALL_BAND = 0.006;
const STEP_UP = 0.006;
// Room under the bridge deck a soldier needs to walk beneath it.
const BRIDGE_CLEARANCE = 0.046;
const BRIDGE_PILLAR_RADIUS = 0.006;
// How far past the rungs a bridge ladder is solid: a face to climb, and a
// step with no gap back onto the deck once you're up.
const LADDER_DEPTH = 0.004;
// Ground height under any point, matching the meshes the build tools draw.
export function createTerrain(pieces) {
  const base = SANDBOX.sandY - P.sandInset;
  const halfW = SANDBOX.width / 2;
  const halfD = SANDBOX.depth / 2;
  const footStep = (Math.PI * 2) / P.footCount;
  const reach = {
    tower: P.towerRadius,
    wall: P.wallRadius,
    ramp: Math.hypot(P.rampWidth, P.rampLength) / 2,
    hill: P.hillRadius,
    fence: P.fenceLength / 2 + FENCE_HALF_DEPTH,
    npc: NPC_RADIUS,
    hut: Math.SQRT2 * (P.hut.size / 2 + P.hut.overhang),
    bridge: P.bridge.width / 2 + 0.004
  };
  const hutHalf = P.hut.size / 2;
  const hutEave = hutHalf + P.hut.overhang;

  const shapes = [];
  (pieces || []).forEach(function (piece) {
    if (!reach[piece.type]) return;
    const yaw = piece.yaw || 0;
    const shape = {
      type: piece.type,
      x: piece.x,
      z: piece.z,
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      reach: reach[piece.type],
      height: Number.isFinite(piece.height) ? piece.height : P.hillHeight,
      // Props stood on a tower, wall or hill instead of the sand.
      lift: piece.lift > 0 ? piece.lift : 0
    };
    if (piece.type === "bridge") {
      shape.span = bridgeSpan(piece);
      shape.supports = bridgeSupports(shape.span);
      shape.ladders = bridgeLadders(shape.span);
      shape.reach = Math.hypot(shape.reach, shape.span.length / 2 + P.bridge.ladderOut + LADDER_DEPTH);
    }
    shapes.push(shape);
  });

  function frustum(r, top, radius, height) {
    if (r <= top) return height;
    return height * (radius - r) / (radius - top);
  }

  // Seen from height `from`: the roof if you're up on it, the wall top where the
  // walls stand, and nothing (the sand floor) inside or through the doorway.
  function hutHeight(lx, lz, from, lift) {
    const ax = Math.abs(lx);
    const az = Math.abs(lz);
    if (ax > hutEave || az > hutEave) return -Infinity;
    const hutWallTop = SANDBOX.sandY + lift + P.hut.wall;
    const roof = hutWallTop + P.hut.rise * (1 - az / hutHalf) + P.hut.thickness;
    if (from >= roof - STEP_UP) return roof;
    if (ax > hutHalf || az > hutHalf) return -Infinity;
    // The side walls fill the gables, so they reach the roof.
    if (ax >= hutHalf - HUT_WALL_BAND) return roof;
    const inWall = az >= hutHalf - HUT_WALL_BAND;
    const doorway = lz > 0 && ax < P.hut.door / 2;
    return inWall && !doorway ? hutWallTop : -Infinity;
  }

  // Seen from height `from`: the deck if you're up on it (the handrails if you
  // walk into them), and underneath it open space except for the pillars.
  // Where the deck is too low to get under, it is solid.
  function bridgeHeight(lx, lz, from, s) {
    const b = P.bridge;
    const ax = Math.abs(lx);
    const half = s.span.length / 2;
    if (ax <= b.ladderWidth / 2 + 0.002) {
      for (let i = 0; i < s.ladders.length; i++) {
        const ladder = s.ladders[i];
        const past = (lz - ladder.z) * ladder.out;
        if (lz * ladder.out >= half && past <= LADDER_DEPTH) return SANDBOX.sandY + ladder.top;
      }
    }
    if (ax > b.width / 2 + 0.004 || Math.abs(lz) > half) return -Infinity;
    const lift = bridgeDeck(s.span, lz);
    const deck = SANDBOX.sandY + lift;
    const rail = deck + b.rail;
    if (from >= deck - STEP_UP) return ax > b.width / 2 - 0.004 ? rail : deck;
    if (lift < BRIDGE_CLEARANCE) return deck;
    for (let i = 0; i < s.supports.length; i++) {
      if (Math.hypot(ax - (b.width / 2 + 0.0015), lz - s.supports[i]) < BRIDGE_PILLAR_RADIUS) return rail;
    }
    return -Infinity;
  }

  function pieceHeight(s, dx, dz, from) {
    const r = Math.hypot(dx, dz);
    if (s.type === "tower") {
      let h = frustum(r, P.towerTop, P.towerRadius, P.towerHeight);
      if (r <= P.footOuter && r >= P.footOuter - P.footDepth) {
        const angle = Math.atan2(-dz, dx);
        const offset = angle - Math.round(angle / footStep) * footStep;
        if (Math.abs(offset) <= P.footArc / 2) h = P.towerHeight - 0.002 + P.footHeight;
      }
      return base + h;
    }
    if (s.type === "wall") return base + frustum(r, P.wallTop, P.wallRadius, P.wallHeight);
    if (s.type === "hill") return base + s.height * 0.5 * (1 + Math.cos(Math.PI * r / P.hillRadius));
    if (s.type === "npc") return SANDBOX.sandY + (s.lift || sandHeight(s.x, s.z)) + P.figureHeight;

    const lx = dx * s.cos - dz * s.sin;
    const lz = dx * s.sin + dz * s.cos;
    if (s.type === "ramp") {
      if (Math.abs(lx) > P.rampWidth / 2 || Math.abs(lz) > P.rampLength / 2) return -Infinity;
      return base + P.wallHeight * (lz / P.rampLength + 0.5);
    }
    if (s.type === "hut") return hutHeight(lx, lz, from, s.lift);
    if (s.type === "bridge") return bridgeHeight(lx, lz, from, s);
    if (Math.abs(lx) > P.fenceLength / 2 || Math.abs(lz) > FENCE_HALF_DEPTH) return -Infinity;
    return base + P.sandInset + s.lift + P.figureHeight;
  }

  // Ground under (x, z). Pass the height of whoever is asking (fromY) so that
  // blasted pieces with tunnels and overhangs report the floor at that level, or
  // the top of the sand in the way; without it, the highest surface is returned.
  function heightAt(x, z, fromY) {
    const from = fromY === undefined ? Infinity : fromY;
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (ax <= halfW && az <= halfD) {
      let h = SANDBOX.sandY + sandHeight(x, z);
      for (let i = 0; i < shapes.length; i++) {
        const s = shapes[i];
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz > s.reach * s.reach) continue;
        let top;
        if (s.grid) {
          const lx = dx * s.cos - dz * s.sin;
          const lz = dx * s.sin + dz * s.cos;
          top = s.grid.baseY + s.grid.surface(lx, lz, from - s.grid.baseY);
        } else {
          top = pieceHeight(s, dx, dz, from);
        }
        if (top > h) h = top;
      }
      return h;
    }
    if (ax <= halfW + SANDBOX.wall && az <= halfD + SANDBOX.wall) return SANDBOX.wallHeight;
    return Math.max(0, houseHeight(x, z));
  }

  // Whether nothing solid fills the space between two heights at (x, z):
  // room to stand up under a blasted overhang.
  function headroom(x, z, y0, y1) {
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (!s.grid && s.type !== "bridge" && s.type !== "hut") continue;
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz > s.reach * s.reach) continue;
      const lx = dx * s.cos - dz * s.sin;
      const lz = dx * s.sin + dz * s.cos;
      if (s.grid) {
        if (s.grid.solid(lx, lz, y0 - s.grid.baseY, y1 - s.grid.baseY)) return false;
        continue;
      }
      const ceiling = s.type === "bridge" ? bridgeUnderside(lx, lz, s) : hutCeiling(lx, lz, s.lift);
      if (ceiling > y0 && ceiling < y1) return false;
    }
    return true;
  }

  // The bottom of a bridge deck over a point, or -Infinity off the deck.
  function bridgeUnderside(lx, lz, s) {
    if (Math.abs(lx) > P.bridge.width / 2 || Math.abs(lz) > s.span.length / 2) return -Infinity;
    return SANDBOX.sandY + bridgeDeck(s.span, lz) - P.bridge.thickness;
  }

  // What's overhead inside a hut: the roof boards, and the lintel over the door.
  function hutCeiling(lx, lz, lift) {
    const ax = Math.abs(lx);
    const az = Math.abs(lz);
    if (ax > hutEave || az > hutEave) return -Infinity;
    const floor = SANDBOX.sandY + lift;
    if (lz > hutHalf - HUT_WALL_BAND && lz <= hutHalf && ax < P.hut.door / 2) return floor + P.hut.doorHeight;
    return floor + P.hut.wall + P.hut.rise * (1 - az / hutHalf);
  }

  // Switches a piece from its stamped shape to a carved voxel grid.
  function useGrid(record, grid) {
    shapes.forEach(function (s) {
      if (s.type === record.type && s.x === record.x && s.z === record.z) s.grid = grid;
    });
  }

  return { heightAt: heightAt, headroom: headroom, useGrid: useGrid };
}
