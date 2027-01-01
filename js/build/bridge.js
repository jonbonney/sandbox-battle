import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { stickGeometry, woodGrain, STICK_WIDTH, STICK_THICKNESS } from "./fence.js?v=mp31";

// A footbridge spanning local z from -length/2 to +length/2. `y0` and `y1` are
// the deck top above the sand at each end, so one bridge can link a hill to a
// tower; the deck bows up gently in between. Long spans stand on pillar pairs
// that reach down into the sand.
export const BRIDGE = {
  width: 0.05,
  rise: 0.012,
  rail: 0.024,
  thickness: STICK_THICKNESS,
  minLength: 0.06,
  maxLength: 1.4,
  // Steepest climb (rise over run) a deck may take.
  maxSlope: 1,
  // Longest stretch between supports.
  span: 0.22,
  // Decks lower than this sit on the sand without pillars.
  pillarClearance: 0.03,
  // A ladder stands just past each end that's this far above the ground below it.
  ladderMin: 0.025,
  ladderOut: 0.006,
  ladderWidth: 0.026,
  rungGap: 0.011,
  // Old fixed bridges, for saves made before spans.
  legacyLength: 0.26
};

const TINTS = ["#f4bd7d", "#ebb074", "#ffd096", "#f6c182"];
const DARK = "#ca854b";
const PILLAR = "#b9773f";

// Reads a span from a saved piece, upgrading the old single-height bridges.
// `foot0` / `foot1` are the ground height above the sand just past each end,
// where the ladders stand; bridges saved before ladders don't have them yet.
export function bridgeSpan(piece) {
  const p = piece || {};
  let span;
  if (Number.isFinite(p.length) && Number.isFinite(p.y0) && Number.isFinite(p.y1)) {
    span = {
      length: Math.max(BRIDGE.minLength, Math.min(BRIDGE.maxLength, p.length)),
      y0: Math.max(0, p.y0),
      y1: Math.max(0, p.y1)
    };
  } else {
    const top = (Number.isFinite(p.height) ? p.height : 0.088) + BRIDGE.thickness;
    span = { length: BRIDGE.legacyLength, y0: top, y1: top };
  }
  if (Number.isFinite(p.foot0) && Number.isFinite(p.foot1)) {
    span.foot0 = Math.max(0, p.foot0);
    span.foot1 = Math.max(0, p.foot1);
  }
  return span;
}

// The ladders at the ends: local z of the rungs' plane, which way is outward,
// the deck height they reach and the ground they stand on (above the sand).
export function bridgeLadders(span) {
  if (!Number.isFinite(span.foot0)) return [];
  const list = [];
  const half = span.length / 2;
  [[-1, span.y0, span.foot0], [1, span.y1, span.foot1]].forEach(function (end) {
    if (end[1] - end[2] < BRIDGE.ladderMin) return;
    list.push({ z: end[0] * (half + BRIDGE.ladderOut), out: end[0], top: end[1], foot: end[2] });
  });
  return list;
}

function bridgeRise(length) {
  return Math.min(BRIDGE.rise, length * 0.04);
}

// Deck top above the sand at local z.
export function bridgeDeck(span, z) {
  const t = z / span.length + 0.5;
  return span.y0 + (span.y1 - span.y0) * t + bridgeRise(span.length) * Math.cos(Math.PI * z / span.length);
}

// Local z of each pillar pair.
export function bridgeSupports(span) {
  const count = Math.ceil(span.length / BRIDGE.span);
  const list = [];
  for (let i = 1; i < count; i++) {
    const z = (i / count - 0.5) * span.length;
    if (bridgeDeck(span, z) > BRIDGE.pillarClearance) list.push(z);
  }
  return list;
}

export function createBridgeModel(inset) {
  const geos = new Map();
  const material = new THREE.MeshStandardMaterial({ map: woodGrain(), roughness: 0.86, vertexColors: true });
  const previewMaterial = material.clone();
  previewMaterial.setValues({ transparent: true, opacity: 0.55, depthWrite: false });
  const blockedMaterial = previewMaterial.clone();
  blockedMaterial.color.set("#ff7a66");

  const xAxis = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const across = new THREE.Vector3(1, 0, 0);
  const along = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3(0, 1, 0);
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();

  function geometryFor(height) {
    const key = height.toFixed(5);
    let geo = geos.get(key);
    if (!geo) {
      geo = stickGeometry(height);
      geos.set(key, geo);
    }
    return geo;
  }

  function paint(geo, color) {
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }

  function build(span, wood) {
    const parts = [];
    const length = span.length;
    const half = length / 2;
    const deck = (z) => inset + bridgeDeck(span, z);
    const slope = (z) => (bridgeDeck(span, z + 0.0005) - bridgeDeck(span, z - 0.0005)) / 0.001;

    // One stick: long side along `long`, flat face toward `face`. Geometry is
    // built at the stick's real length so the rounded ends stay circular.
    function addStick(x, y, z, long, face, size, widthScale, tint) {
      const height = Math.max(size, STICK_WIDTH + 0.0008);
      const geo = geometryFor(height).clone();
      const color = new THREE.Color(tint);
      yAxis.copy(long).normalize();
      zAxis.copy(face).normalize();
      xAxis.crossVectors(yAxis, zAxis);
      const m = new THREE.Matrix4().makeBasis(xAxis.multiplyScalar(widthScale), yAxis.multiplyScalar(size / height), zAxis);
      m.setPosition(x, y, z);
      geo.applyMatrix4(m);
      paint(geo, color);
      parts.push(geo);
    }

    // Deck planks laid across, spaced evenly along the run.
    const count = Math.max(2, Math.round(length / (STICK_WIDTH * 1.04)));
    for (let i = 0; i < count; i++) {
      const z = ((i + 0.5) / count - 0.5) * length;
      t.set(0, slope(z), 1).normalize();
      n.set(0, t.z, -t.y);
      addStick(0.0008 * Math.sin(i * 2.3), deck(z) - BRIDGE.thickness / 2, z, across, n, BRIDGE.width + 0.006, 1, TINTS[i % TINTS.length]);
    }

    // Stringers under the deck and handrails on top, built from short straight
    // sticks that follow the deck.
    const segments = Math.max(3, Math.ceil(length / 0.045));
    const segment = length / segments;
    const sideX = BRIDGE.width / 2 - 0.004;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < segments; i++) {
        const z0 = -half + i * segment;
        const z1 = z0 + segment;
        const y0 = deck(z0);
        const y1 = deck(z1);
        t.set(0, y1 - y0, segment);
        const size = t.length() + STICK_WIDTH * 0.8;
        const ym = (y0 + y1) / 2;
        addStick(side * sideX, ym - BRIDGE.thickness - STICK_WIDTH * 0.45, (z0 + z1) / 2, t, across, size, 0.9, DARK);
        addStick(side * (BRIDGE.width / 2 + 0.0005), ym + BRIDGE.rail, (z0 + z1) / 2, t, across, size, 0.7, DARK);
      }
      const posts = Math.max(2, Math.round(length / 0.065)) + 1;
      for (let i = 0; i < posts; i++) {
        const z = (i / (posts - 1) - 0.5) * (length - 0.004);
        addStick(side * (BRIDGE.width / 2 + 0.0015), deck(z) + BRIDGE.rail / 2, z, up, across, BRIDGE.rail + STICK_WIDTH, 0.75, TINTS[(i + 2) % TINTS.length]);
      }
    }

    // Pillars: two sticks flat against each other, from twice as far below the sand up past the handrail.
    bridgeSupports(span).forEach(function (z) {
      const top = deck(z) + BRIDGE.rail + STICK_WIDTH * 0.4;
      const size = top * 2;
      const mid = top - size / 2;
      const pair = STICK_THICKNESS / 2;
      for (let side = -1; side <= 1; side += 2) {
        const x = side * (BRIDGE.width / 2 + 0.0015);
        addStick(x - pair, mid, z, up, across, size, 1, PILLAR);
        addStick(x + pair, mid, z, up, across, size, 1, PILLAR);
      }
    });

    // Ladders: two uprights from the ground to the handrail, rungs up to the deck.
    bridgeLadders(span).forEach(function (ladder) {
      const bottom = inset + ladder.foot - 0.004;
      const top = inset + ladder.top + BRIDGE.rail;
      const x = BRIDGE.ladderWidth / 2;
      for (let side = -1; side <= 1; side += 2) {
        addStick(side * x, (bottom + top) / 2, ladder.z, up, along, top - bottom, 0.8, PILLAR);
      }
      const deckTop = inset + ladder.top;
      const rungs = Math.max(1, Math.floor((deckTop - bottom - 0.006) / BRIDGE.rungGap));
      for (let i = 1; i <= rungs; i++) {
        const y = deckTop - (i - 1) * BRIDGE.rungGap - BRIDGE.thickness;
        addStick(0, y, ladder.z, across, along, BRIDGE.ladderWidth + 0.004, 0.55, TINTS[i % TINTS.length]);
      }
    });

    const geometry = mergeGeometries(parts, false);
    parts.forEach(function (geo) { geo.dispose(); });
    if (!geometry) throw new Error("bridge sticks failed to merge");
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, wood);
    mesh.dispose = function () { geometry.dispose(); };
    return mesh;
  }

  return {
    material,
    previewMaterial,
    blockedMaterial,
    create(wood, shadow, piece) {
      const mesh = build(bridgeSpan(piece), wood);
      mesh.castShadow = mesh.receiveShadow = shadow;
      return mesh;
    },
    dispose() {
      geos.forEach(function (geo) { geo.dispose(); });
      material.map.dispose();
      material.dispose();
      previewMaterial.dispose();
      blockedMaterial.dispose();
    }
  };
}
