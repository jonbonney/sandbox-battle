import * as THREE from "three";

const DECK_Y = 1.5;
const HALF = 0.72;
const POST = 0.09;
const EAVE_Y = 2.55;
const RIDGE_Y = 3.12;
const BEAM_Y = 2.3;
const BEAM_REACH = 2.7;
const SLIDE_LENGTH = 2.8;
const SLIDE_RUNOUT = 0.35;
const SLIDE_END_Y = 0.32;
const TEXTURE_METERS = 0.7;

function canvasTexture(size, draw) {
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

// Cedar boards with the grain running along u.
function cedarTexture() {
  return canvasTexture(256, function (ctx, size) {
    ctx.fillStyle = "#b9824f";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 46; i++) {
      const y = Math.random() * size;
      ctx.strokeStyle = Math.random() > 0.5 ? "rgba(120, 70, 34, 0.18)" : "rgba(236, 190, 140, 0.16)";
      ctx.lineWidth = 0.8 + Math.random() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + (Math.random() - 0.5) * 10, size * 0.66, y + (Math.random() - 0.5) * 10, size, y);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = "rgba(96, 54, 24, 0.35)";
      ctx.beginPath();
      ctx.ellipse(x, y, 5 + Math.random() * 4, 2 + Math.random() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function canvasStripes() {
  const texture = canvasTexture(128, function (ctx, size) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#2f8a4a" : "#f4efe0";
      ctx.fillRect((i * size) / 4, 0, size / 4, size);
    }
  });
  return texture;
}

// A box whose texture is laid out in meters, with the grain along the board's long side.
function boardGeometry(w, h, d) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const shiftU = Math.random();
  const shiftV = Math.random();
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
      const long = swap ? dv : du;
      const short = swap ? du : dv;
      uv.setXY(i, shiftU + (u * long) / TEXTURE_METERS, shiftV + (v * short) / TEXTURE_METERS);
    }
  }
  return geometry;
}

// A round rung with the cedar grain running along its length.
function rungGeometry(radius, length) {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 10);
  const uv = geometry.attributes.uv;
  const around = Math.PI * 2 * radius;
  const shiftU = Math.random();
  const shiftV = Math.random();
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, shiftU + (v * length) / TEXTURE_METERS, shiftV + (u * around) / TEXTURE_METERS);
  }
  return geometry;
}

// A U-shaped plastic chute that follows a smooth drop from the deck to the yard.
function slideGeometry() {
  const profile = [
    [-0.29, 0.17], [-0.27, 0.03], [-0.22, 0], [0.22, 0], [0.27, 0.03], [0.29, 0.17]
  ];
  const samples = 48;
  const points = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const s = t * t * (3 - 2 * t);
    points.push([t * SLIDE_LENGTH, SLIDE_END_Y + (DECK_Y - SLIDE_END_Y) * (1 - s)]);
  }
  points.push([SLIDE_LENGTH + SLIDE_RUNOUT, SLIDE_END_Y]);
  const positions = [];
  const indices = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const len = Math.hypot(tx, ty);
    const nx = -ty / len;
    const ny = tx / len;
    for (let k = 0; k < profile.length; k++) {
      positions.push(points[i][0] + nx * profile[k][1], points[i][1] + ny * profile[k][1], profile[k][0]);
    }
    if (i > 0) {
      for (let k = 0; k < profile.length - 1; k++) {
        const p = (i - 1) * profile.length + k;
        const q = p + profile.length;
        indices.push(p, q, p + 1, p + 1, q, q + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addPlayfort(scene, position) {
  const fort = new THREE.Group();
  fort.position.set(position.x, 0, position.z);
  fort.rotation.y = position.yaw || 0;

  const woodMap = cedarTexture();
  const wood = new THREE.MeshStandardMaterial({ map: woodMap, roughness: 0.85, metalness: 0 });
  const stripeMap = canvasStripes();
  stripeMap.repeat.set(3, 1);
  const canvasMaterial = new THREE.MeshStandardMaterial({ map: stripeMap, roughness: 0.9, side: THREE.DoubleSide });
  const slidePlastic = new THREE.MeshStandardMaterial({ color: "#3aa655", roughness: 0.35, metalness: 0, side: THREE.DoubleSide });
  const yellow = new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.4 });
  const red = new THREE.MeshStandardMaterial({ color: "#d9443a", roughness: 0.6, side: THREE.DoubleSide });
  const chain = new THREE.MeshStandardMaterial({ color: "#8d949a", roughness: 0.4, metalness: 0.7 });
  const materials = [wood, canvasMaterial, slidePlastic, yellow, red, chain];
  const textures = [woodMap, stripeMap];

  function add(mesh, parent) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (parent || fort).add(mesh);
    return mesh;
  }

  function board(w, h, d, x, y, z, parent) {
    const mesh = add(new THREE.Mesh(boardGeometry(w, h, d), wood), parent);
    mesh.position.set(x, y, z);
    return mesh;
  }

  // A board stretched between two points, for braces, ladder rails, and swing legs.
  function strut(from, to, w, d, parent) {
    const a = new THREE.Vector3().fromArray(from);
    const b = new THREE.Vector3().fromArray(to);
    const length = a.distanceTo(b);
    const mesh = add(new THREE.Mesh(boardGeometry(w, length, d), wood), parent);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
  }

  // Corner posts run from the ground up to the roof.
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    board(POST, EAVE_Y, POST, c[0] * HALF, EAVE_Y / 2, c[1] * HALF);
  });

  // Rim joists and deck boards.
  const span = HALF * 2 + POST;
  board(span, 0.14, 0.04, 0, DECK_Y - 0.085, HALF + POST / 2 + 0.02);
  board(span, 0.14, 0.04, 0, DECK_Y - 0.085, -HALF - POST / 2 - 0.02);
  board(0.04, 0.14, span, HALF + POST / 2 + 0.02, DECK_Y - 0.085, 0);
  board(0.04, 0.14, span, -HALF - POST / 2 - 0.02, DECK_Y - 0.085, 0);
  const deckBoards = 11;
  const boardWidth = span / deckBoards;
  for (let i = 0; i < deckBoards; i++) {
    board(span + 0.06, 0.03, boardWidth - 0.012, 0, DECK_Y, -span / 2 + boardWidth * (i + 0.5));
  }

  // Knee braces under the deck.
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) {
    strut([c[0] * HALF, DECK_Y - 0.55, c[1] * (HALF - 0.04)], [c[0] * (HALF - 0.5), DECK_Y - 0.1, c[1] * (HALF - 0.04)], 0.06, 0.035);
  });

  // Railings: top and bottom rails with balusters. The right side stays open for the
  // slide and the front has a gap for the ladder.
  function railing(side, from, to) {
    const along = side === "x" ? [1, 0] : [0, 1];
    const fixed = side === "x" ? [0, 1] : [1, 0];
    return function (offset) {
      const length = to - from;
      const mid = (from + to) / 2;
      const cx = along[0] * mid + fixed[0] * offset;
      const cz = along[1] * mid + fixed[1] * offset;
      const w = side === "x" ? length : 0.05;
      const d = side === "x" ? 0.05 : length;
      board(w, 0.07, d, cx, DECK_Y + 0.78, cz);
      board(w, 0.05, d, cx, DECK_Y + 0.1, cz);
      const count = Math.round(length / 0.11);
      for (let i = 0; i < count; i++) {
        const t = from + (length * (i + 0.5)) / count;
        board(side === "x" ? 0.045 : 0.022, 0.66, side === "x" ? 0.022 : 0.045, along[0] * t + fixed[0] * offset, DECK_Y + 0.44, along[1] * t + fixed[1] * offset);
      }
    };
  }
  railing("x", -HALF + POST / 2, HALF - POST / 2)(-HALF);
  railing("z", -HALF + POST / 2, HALF - POST / 2)(-HALF);
  railing("x", -HALF + POST / 2, -0.24)(HALF);
  railing("x", 0.24, HALF - POST / 2)(HALF);

  // A yellow steering wheel inside the fort, on an axle through the railing into the
  // crossbar that carries the swing beam.
  const wheel = add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 28), yellow));
  wheel.position.set(-HALF + 0.07, BEAM_Y - 0.12, 0);
  wheel.rotation.y = Math.PI / 2;
  for (let i = 0; i < 3; i++) {
    const spoke = add(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 8), yellow), wheel);
    spoke.rotation.z = (i * Math.PI) / 3;
  }
  const hub = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 14), yellow), wheel);
  hub.rotation.x = Math.PI / 2;
  const axleStart = -HALF + 0.07;
  const axleEnd = -HALF - 0.045;
  const axle = add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, axleStart - axleEnd, 10), yellow));
  axle.rotation.z = Math.PI / 2;
  axle.position.set((axleStart + axleEnd) / 2, BEAM_Y - 0.12, 0);

  // Ladder down the front.
  const ladderFoot = HALF + 0.62;
  [-0.22, 0.22].forEach(function (x) {
    strut([x, 0, ladderFoot], [x, DECK_Y + 0.02, HALF + 0.08], 0.045, 0.09);
  });
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const rung = add(new THREE.Mesh(rungGeometry(0.018, 0.46), wood));
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, DECK_Y * t, ladderFoot + (HALF + 0.08 - ladderFoot) * t);
  }

  // Frame and striped canvas roof, peaked along x.
  board(span, 0.09, 0.05, 0, EAVE_Y - 0.05, HALF);
  board(span, 0.09, 0.05, 0, EAVE_Y - 0.05, -HALF);
  board(0.05, 0.09, span, HALF, EAVE_Y - 0.05, 0);
  board(0.05, 0.09, span, -HALF, EAVE_Y - 0.05, 0);
  const eaveZ = HALF + 0.16;
  const slope = Math.hypot(eaveZ, RIDGE_Y - EAVE_Y);
  const pitch = Math.atan2(RIDGE_Y - EAVE_Y, eaveZ);
  [-1, 1].forEach(function (s) {
    const panel = add(new THREE.Mesh(new THREE.PlaneGeometry(span + 0.24, slope), canvasMaterial));
    panel.position.set(0, (EAVE_Y + RIDGE_Y) / 2 + 0.03, (s * eaveZ) / 2);
    panel.rotation.x = s * (pitch - Math.PI / 2);
    strut([-HALF, EAVE_Y, s * HALF], [-HALF, RIDGE_Y, 0], 0.05, 0.05);
    strut([HALF, EAVE_Y, s * HALF], [HALF, RIDGE_Y, 0], 0.05, 0.05);
  });
  board(span + 0.2, 0.07, 0.05, 0, RIDGE_Y, 0);

  // Flag on top of the roof.
  const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), wood));
  pole.position.set(-HALF, RIDGE_Y + 0.3, 0);
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0);
  flagShape.lineTo(0.32, -0.09);
  flagShape.lineTo(0, -0.18);
  const flag = add(new THREE.Mesh(new THREE.ShapeGeometry(flagShape), red));
  flag.position.set(-HALF + 0.012, RIDGE_Y + 0.58, 0);

  // Wavy green slide off the right side.
  const slide = add(new THREE.Mesh(slideGeometry(), slidePlastic));
  slide.position.set(HALF + POST / 2 + 0.04, 0, 0);
  [-0.24, 0.24].forEach(function (z) {
    board(0.06, SLIDE_END_Y, 0.06, HALF + SLIDE_LENGTH + 0.1, SLIDE_END_Y / 2, z);
    const grip = add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 16, Math.PI), yellow));
    grip.position.set(HALF + 0.02, DECK_Y + 0.12, z + Math.sign(z) * 0.06);
  });

  // Swing beam off the left side, carried by an A-frame at the far end.
  const beamEnd = -HALF - BEAM_REACH;
  board(0.06, 0.12, span, -HALF - 0.075, BEAM_Y - 0.12, 0);
  board(BEAM_REACH + 0.15, 0.14, 0.09, -HALF - BEAM_REACH / 2, BEAM_Y, 0);
  [-1, 1].forEach(function (s) {
    strut([beamEnd, BEAM_Y, 0], [beamEnd, 0, s * 1.0], 0.09, 0.09);
  });
  board(0.05, 0.08, 1.3, beamEnd, 0.9, 0);

  const swings = [];
  [-HALF - 0.85, -HALF - 1.85].forEach(function (x, i) {
    const swing = new THREE.Group();
    swing.position.set(x, BEAM_Y - 0.07, 0);
    fort.add(swing);
    const drop = BEAM_Y - 0.07 - 0.45;
    [-0.22, 0.22].forEach(function (dx) {
      const link = add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, drop, 6), chain), swing);
      link.position.set(dx, -drop / 2, 0);
    });
    const seat = add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.15), yellow), swing);
    seat.position.y = -drop;
    swings.push({ group: swing, phase: i * 2.1 });
  });

  scene.add(fort);

  return {
    update(elapsed) {
      swings.forEach(function (s) {
        s.group.rotation.x = 0.05 * Math.sin(elapsed * 1.6 + s.phase);
      });
    },
    dispose() {
      scene.remove(fort);
      fort.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
      });
      materials.forEach(function (m) { m.dispose(); });
      textures.forEach(function (t) { t.dispose(); });
    }
  };
}
