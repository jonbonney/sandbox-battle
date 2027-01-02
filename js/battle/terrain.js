import { SANDBOX, sandHeight } from "../build/sandbox.js?v=flag57";
import { PIECE_SIZE as P } from "../build/bucket.js?v=pk107";
import { readSandHeights, sampleSandHeights } from "../build/sculpt.js?v=sculpt30";
import { houseHeight } from "../build/house.js?v=mp31";
import { bridgeSpan, bridgeDeck, bridgeSupports, bridgeLadders } from "../build/bridge.js?v=bridge4";
import { boxParts as packParts } from "../build/box-pieces.js?v=pk32";
import { BUNKER } from "../build/army.js?v=pk16";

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
export function createTerrain(pieces, sand) {
  const sculpt = readSandHeights(sand);
  function floorAt(x, z) {
    return sandHeight(x, z) + sampleSandHeights(sculpt, x, z);
  }
  const base = SANDBOX.sandY - P.sandInset;
  const halfW = SANDBOX.width / 2;
  const halfD = SANDBOX.depth / 2;
  const footStep = (Math.PI * 2) / P.footCount;
  const reach = {
    tower: P.towerRadius + (P.towerRadius - P.towerTop) * (P.baseDrop / P.towerHeight),
    wall: P.wallRadius,
    ramp: Math.hypot(P.rampWidth, P.rampLength) / 2,
    hill: P.hillRadius,
    fence: P.fenceLength / 2 + FENCE_HALF_DEPTH,
    npc: NPC_RADIUS,
    hut: Math.SQRT2 * (P.hut.size / 2 + P.hut.overhang),
    bridge: P.bridge.width / 2 + 0.004
  };
  // Box-built pieces (the themed packs): their solid parts, and how far they reach.
  const boxParts = {};
  const allParts = packParts(P.sandInset);
  Object.keys(allParts).forEach(function (type) {
    const solid = allParts[type].filter(function (part) { return part.solid; });
    let r = 0;
    solid.forEach(function (part) {
      const b = part.b;
      r = Math.max(r, Math.hypot(Math.max(Math.abs(b[0]), Math.abs(b[1])), Math.max(Math.abs(b[4]), Math.abs(b[5]))));
    });
    boxParts[type] = solid;
    reach[type] = r + 0.002;
  });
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
      lift: Number.isFinite(piece.lift) ? piece.lift : 0
    };
    if (piece.type === "bridge") {
      shape.span = bridgeSpan(piece);
      shape.supports = bridgeSupports(shape.span);
      shape.ladders = bridgeLadders(shape.span);
      shape.reach = Math.hypot(shape.reach, shape.span.length / 2 + P.bridge.ladderOut + LADDER_DEPTH);
    }
    if (boxParts[piece.type]) shape.parts = boxParts[piece.type];
    shapes.push(shape);
  });

  // Highest packed-sand surface at radius r, including the buried skirt.
  function towerTopAt(r) {
    const slope = (P.towerRadius - P.towerTop) / P.towerHeight;
    const bottom = P.towerRadius + slope * P.baseDrop;
    if (r > bottom) return -Infinity;
    if (r <= P.towerTop) return P.towerHeight;
    return P.towerHeight - (r - P.towerTop) / slope;
  }

  function wallTopAt(r) {
    const fillet = P.wallFillet;
    const taperH = P.wallHeight - fillet;
    const inner = P.wallTop - fillet;
    if (r > P.wallRadius) return -Infinity;
    if (r <= inner) return P.wallHeight;
    if (r <= P.wallTop) {
      const dx = r - inner;
      return taperH + Math.sqrt(Math.max(0, fillet * fillet - dx * dx));
    }
    return taperH * (P.wallRadius - r) / (P.wallRadius - P.wallTop);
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

  function partTop(part, lx, lz) {
    const b = part.b;
    if (part.slope) {
      const span = b[5] - b[4];
      const t = span > 0 ? Math.max(0, Math.min(1, (b[5] - lz) / span)) : 0;
      return part.slope[0] + (part.slope[1] - part.slope[0]) * t;
    }
    if (part.slopeX) {
      const span = b[1] - b[0];
      const t = span > 0 ? Math.max(0, Math.min(1, (b[1] - lx) / span)) : 0;
      return part.slopeX[0] + (part.slopeX[1] - part.slopeX[0]) * t;
    }
    if (part.hip) {
      const hip = part.hip;
      const tx = hip.ox === hip.ix ? 0 : Math.max(0, Math.min(1, (lx - hip.ix) / (hip.ox - hip.ix)));
      const tz = hip.oz === hip.iz ? 0 : Math.max(0, Math.min(1, (lz - hip.iz) / (hip.oz - hip.iz)));
      return hip.high + (hip.low - hip.high) * Math.max(tx, tz);
    }
    return b[3];
  }

  // Seen from height `from`: the highest box top under the point, leaving out
  // boxes overhead (an arch, a roof) until you're up on them. Also reports
  // that part's material name for footsteps.
  function partsHit(s, lx, lz, from) {
    const base = SANDBOX.sandY - P.sandInset + s.lift;
    let h = -Infinity;
    let material = null;
    for (let i = 0; i < s.parts.length; i++) {
      const part = s.parts[i];
      const b = part.b;
      if (lx < b[0] || lx > b[1] || lz < b[4] || lz > b[5]) continue;
      const top = base + partTop(part, lx, lz);
      if (base + b[2] > from + STEP_UP && from < top - STEP_UP) continue;
      if (top > h) {
        h = top;
        material = part.m;
      }
    }
    return { h: h, material: material };
  }

  function partKind(type, material) {
    if (type === "army-sandbags" || material === "sandbag") return "sand";
    if (material === "hay" || material === "cactus" || material === "twine") return "grass";
    if (!material) {
      if (type.indexOf("western-") === 0) return "wood";
      if (type.indexOf("space-") === 0) return "metal";
      if (type.indexOf("army-") === 0 || type.indexOf("dungeon-") === 0) return "plastic";
      return "plastic";
    }
    if (material.indexOf("wood") === 0 || material === "roof" || material === "sign") return "wood";
    if (type.indexOf("dungeon-") === 0) return "plastic";
    if (material === "concrete" || material === "concreteDark" || material.indexOf("rock") === 0 || material === "brick" || material === "adobe" || material.indexOf("moon") === 0) return "stone";
    if (material.indexOf("metal") === 0 || material === "iron" || material === "silver" || material === "wire" || material === "hull" || material === "rust" || material === "gold") return "metal";
    return "plastic";
  }

  function pieceKind(s, dx, dz, from) {
    if (s.parts) {
      const lx = dx * s.cos - dz * s.sin;
      const lz = dx * s.sin + dz * s.cos;
      return partKind(s.type, partsHit(s, lx, lz, from).material);
    }
    if (s.type === "tower" || s.type === "wall" || s.type === "ramp") return "castle";
    if (s.type === "hill") return "sand";
    if (s.type === "npc") return "plastic";
    if (s.type === "hut" || s.type === "bridge" || s.type === "fence") return "stick";
    return "sand";
  }

  // The lowest box bottom overhead between two heights, if any.
  function partsBlock(s, lx, lz, y0, y1) {
    const base = SANDBOX.sandY - P.sandInset + s.lift;
    for (let i = 0; i < s.parts.length; i++) {
      const b = s.parts[i].b;
      if (lx < b[0] || lx > b[1] || lz < b[4] || lz > b[5]) continue;
      const bottom = base + b[2];
      if (bottom > y0 && bottom < y1) return true;
    }
    return false;
  }

  function pieceHeight(s, dx, dz, from) {
    const r = Math.hypot(dx, dz);
    if (s.type === "tower") {
      let h = towerTopAt(r);
      if (r <= P.footOuter && r >= P.footOuter - P.footDepth) {
        const angle = Math.atan2(-dz, dx);
        const offset = angle - Math.round(angle / footStep) * footStep;
        if (Math.abs(offset) <= P.footArc / 2) h = P.towerHeight - 0.002 + P.footHeight;
      }
      return h > -Infinity ? base + s.lift + h : -Infinity;
    }
    if (s.type === "wall") {
      const h = wallTopAt(r);
      return h > -Infinity ? base + s.lift + h : -Infinity;
    }
    if (s.type === "hill") return base + s.lift + s.height * 0.5 * (1 + Math.cos(Math.PI * r / P.hillRadius));
    if (s.type === "npc") return SANDBOX.sandY + (s.lift || floorAt(s.x, s.z)) + P.figureHeight;

    const lx = dx * s.cos - dz * s.sin;
    const lz = dx * s.sin + dz * s.cos;
    if (s.type === "ramp") {
      if (Math.abs(lx) > P.rampWidth / 2 || Math.abs(lz) > P.rampLength / 2) return -Infinity;
      return base + s.lift + P.wallHeight * (lz / P.rampLength + 0.5);
    }
    if (s.parts) return partsHit(s, lx, lz, from).h;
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
      let h = SANDBOX.sandY + floorAt(x, z);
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

  // Walkable surface under (x, z), using the same from-height rule as heightAt.
  function surfaceAt(x, z, fromY) {
    const from = fromY === undefined ? Infinity : fromY;
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (ax <= halfW && az <= halfD) {
      let h = SANDBOX.sandY + floorAt(x, z);
      let kind = "sand";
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
        if (top > h) {
          h = top;
          kind = pieceKind(s, dx, dz, from);
        }
      }
      return kind;
    }
    if (ax <= halfW + SANDBOX.wall && az <= halfD + SANDBOX.wall) return "wood";
    const house = houseHeight(x, z);
    if (house > 0 && house < 0.2) return "stone";
    if (house > 0) return "wood";
    return "grass";
  }

  // Inside a bunker, under the roof, the walls stay walls: walking into them
  // does not start a climb onto the roof.
  function canClimb(x, z, fromY) {
    const from = fromY === undefined ? Infinity : fromY;
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (s.type !== "army-bunker") continue;
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz > s.reach * s.reach) continue;
      const lx = dx * s.cos - dz * s.sin;
      const lz = dx * s.sin + dz * s.cos;
      if (Math.abs(lx) > BUNKER.hx || Math.abs(lz) > BUNKER.hz) continue;
      const roof = SANDBOX.sandY + s.lift + BUNKER.h;
      if (from < roof - STEP_UP) return false;
    }
    return true;
  }

  // Whether nothing solid fills the space between two heights at (x, z):
  // room to stand up under a blasted overhang.
  function headroom(x, z, y0, y1) {
    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (!s.grid && !s.parts && s.type !== "bridge" && s.type !== "hut") continue;
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz > s.reach * s.reach) continue;
      const lx = dx * s.cos - dz * s.sin;
      const lz = dx * s.sin + dz * s.cos;
      if (s.grid) {
        if (s.grid.solid(lx, lz, y0 - s.grid.baseY, y1 - s.grid.baseY)) return false;
        continue;
      }
      if (s.parts) {
        if (partsBlock(s, lx, lz, y0, y1)) return false;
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

  let castleRev = 0;

  // Switches a piece from its stamped shape to a carved voxel grid.
  function useGrid(record, grid) {
    shapes.forEach(function (s) {
      if (s.type === record.type && s.x === record.x && s.z === record.z) s.grid = grid;
    });
  }

  // Cached ragdoll boxes for a tower or wall after it has been blasted.
  function setCastleCollision(record, boxes) {
    shapes.forEach(function (s) {
      if (s.type !== record.type || s.x !== record.x || s.z !== record.z || !s.grid) return;
      s.grid.carved = true;
      s.grid.boxes = boxes;
    });
    castleRev++;
  }

  function clearGrid(record) {
    shapes.forEach(function (s) {
      if (s.type === record.type && s.x === record.x && s.z === record.z) delete s.grid;
    });
  }

  return {
    heightAt: heightAt,
    surfaceAt: surfaceAt,
    headroom: headroom,
    canClimb: canClimb,
    useGrid: useGrid,
    clearGrid: clearGrid,
    setCastleCollision: setCastleCollision,
    shapes: shapes,
    get castleRev() { return castleRev; }
  };
}
