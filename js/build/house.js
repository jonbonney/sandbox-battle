import * as THREE from "three";

// The back of the house sits on the camera side of the sandbox, facing it across
// a concrete patio.
export const HOUSE = {
  wallZ: 5.4,
  halfWidth: 6.5,
  depth: 9,
  floorY: 0.5,
  storyY: 3.4,
  eaveY: 6.3,
  pitch: 0.5,
  overhang: 0.5,
  patio: { x0: -4, x1: 2.4, z0: 2.2, z1: 5.4, top: 0.1 },
  wing: { x0: 2.4, x1: 6.5, depth: 1.0, pitch: 0.75 },
  bay: { width: 1.6, projection: 0.55 },
  step: { x0: -0.5, x1: 1.7, z0: 4.95, z1: 5.4, top: 0.3 },
  door: { x: 0.6, width: 1.8, height: 2.1 }
};

const JOINT = 1.6;

// Ground height of the house and patio, for Battle's terrain. Returns -Infinity off them.
export function houseHeight(x, z) {
  if (Math.abs(x) <= HOUSE.halfWidth && z >= HOUSE.wallZ && z <= HOUSE.wallZ + HOUSE.depth) {
    const fromWall = Math.min(z - HOUSE.wallZ, HOUSE.wallZ + HOUSE.depth - z);
    return HOUSE.eaveY + fromWall * HOUSE.pitch + 0.1;
  }
  const w = HOUSE.wing;
  if (x >= w.x0 && x <= w.x1) {
    const wingFront = HOUSE.wallZ - w.depth;
    if (z >= wingFront && z <= HOUSE.wallZ) return HOUSE.eaveY + 0.1;
    const fromCenter = Math.abs(x - (w.x0 + w.x1) / 2);
    const out = wingFront - z;
    if (out >= 0 && out <= HOUSE.bay.projection && fromCenter <= HOUSE.bay.width / 2 + HOUSE.bay.projection - out) return 2.9;
  }
  const s = HOUSE.step;
  if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) return s.top;
  const p = HOUSE.patio;
  if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) return p.top;
  return -Infinity;
}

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

function speckle(ctx, size, count, colors, max) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    const r = Math.random() * max;
    ctx.fillRect(Math.random() * size, Math.random() * size, r, r);
  }
}

// One concrete slab between control joints.
function concreteTexture(joints) {
  return canvasTexture(256, function (ctx, size) {
    ctx.fillStyle = "#c9c5bc";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(90,84,76,0.05)";
      ctx.beginPath();
      ctx.ellipse(Math.random() * size, Math.random() * size, 20 + Math.random() * 40, 12 + Math.random() * 30, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    speckle(ctx, size, 2600, ["rgba(70,66,60,0.22)", "rgba(255,255,255,0.25)", "rgba(120,112,100,0.2)"], 1.6);
    if (joints) {
      ctx.fillStyle = "rgba(70,64,58,0.55)";
      ctx.fillRect(0, 0, size, 2);
      ctx.fillRect(0, 0, 2, size);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(0, 2, size, 1);
      ctx.fillRect(2, 0, 1, size);
    }
  });
}

// Lap siding: four boards per tile, each with a shadow line under its lip.
function sidingTexture() {
  return canvasTexture(256, function (ctx, size) {
    const board = size / 4;
    for (let i = 0; i < 4; i++) {
      const y = i * board;
      const g = ctx.createLinearGradient(0, y, 0, y + board);
      g.addColorStop(0, "#aebfc6");
      g.addColorStop(0.85, "#c3d1d6");
      g.addColorStop(1, "#ccd9dd");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, size, board);
      ctx.fillStyle = "rgba(40,56,64,0.35)";
      ctx.fillRect(0, y, size, 3);
    }
    speckle(ctx, size, 500, ["rgba(255,255,255,0.12)", "rgba(60,80,90,0.08)"], 2);
  });
}

function shingleTexture() {
  return canvasTexture(256, function (ctx, size) {
    ctx.fillStyle = "#4a4c52";
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const h = size / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (size / 12);
      for (let c = -1; c < 7; c++) {
        const shade = 60 + Math.floor(Math.random() * 22);
        ctx.fillStyle = "rgb(" + shade + "," + (shade + 2) + "," + (shade + 8) + ")";
        ctx.fillRect(offset + (c * size) / 6 + 1, r * h + 1, size / 6 - 2, h - 2);
      }
      ctx.fillStyle = "rgba(20,20,24,0.55)";
      ctx.fillRect(0, r * h + h - 3, size, 3);
    }
    speckle(ctx, size, 1800, ["rgba(255,255,255,0.08)", "rgba(0,0,0,0.12)"], 1.5);
  });
}

// Box with its texture laid out in meters on every face.
function worldBox(w, h, d, tile) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, (uv.getX(i) * faces[f][0]) / tile, (uv.getY(i) * faces[f][1]) / tile);
    }
  }
  return geometry;
}

export function addHouse(scene) {
  const house = new THREE.Group();
  const textures = [];
  function keep(texture) {
    textures.push(texture);
    return texture;
  }

  const slabMap = keep(concreteTexture(true));
  const plainConcrete = keep(concreteTexture(false));
  const slab = new THREE.MeshStandardMaterial({ map: slabMap, roughness: 0.95 });
  const concrete = new THREE.MeshStandardMaterial({ map: plainConcrete, color: "#d8d4cc", roughness: 0.95 });
  const siding = new THREE.MeshStandardMaterial({ map: keep(sidingTexture()), roughness: 0.8 });
  const shingles = new THREE.MeshStandardMaterial({ map: keep(shingleTexture()), roughness: 0.95 });
  const trim = new THREE.MeshStandardMaterial({ color: "#f6f4ee", roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: "#6f8f9e", roughness: 0.06, metalness: 0.9, envMapIntensity: 2.6 });
  const dark = new THREE.MeshStandardMaterial({ color: "#2a2a2c", roughness: 0.6, metalness: 0.3 });
  const lamp = new THREE.MeshStandardMaterial({ color: "#fff2c4", emissive: "#ffd98a", emissiveIntensity: 0.7 });
  const mat = new THREE.MeshStandardMaterial({ color: "#6b4a32", roughness: 1 });
  const pot = new THREE.MeshStandardMaterial({ color: "#b8603a", roughness: 0.85 });
  const shrub = new THREE.MeshStandardMaterial({ color: "#4f8a3c", roughness: 0.9 });
  const materials = [slab, concrete, siding, shingles, trim, glass, dark, lamp, mat, pot, shrub];

  function box(material, w, h, d, x, y, z, tile, parent) {
    const geometry = tile ? worldBox(w, h, d, tile) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    (parent || house).add(mesh);
    return mesh;
  }

  // A trimmed window with muntins, set into a wall whose face is at `z` and faces -z.
  function windowAt(x, bottom, z, w, h, parent) {
    const y = bottom + h / 2;
    box(dark, w, h, 0.05, x, y, z + 0.02, 0, parent);
    box(glass, w - 0.06, h - 0.06, 0.02, x, y, z - 0.02, 0, parent);
    box(trim, 0.04, h, 0.04, x, y, z - 0.03, 0, parent);
    box(trim, w, 0.04, 0.04, x, y, z - 0.03, 0, parent);
    box(trim, w + 0.24, 0.12, 0.07, x, y + h / 2 + 0.06, z - 0.03, 0, parent);
    box(trim, 0.12, h, 0.07, x - w / 2 - 0.06, y, z - 0.03, 0, parent);
    box(trim, 0.12, h, 0.07, x + w / 2 + 0.06, y, z - 0.03, 0, parent);
    box(trim, w + 0.3, 0.06, 0.14, x, y - h / 2 - 0.03, z - 0.06, 0, parent);
  }

  function gableGeometryFor(width, rise) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, rise);
    const geometry = new THREE.ShapeGeometry(shape);
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.6, uv.getY(i) / 0.6);
    return geometry;
  }

  const W = HOUSE.halfWidth * 2;
  const front = HOUSE.wallZ;
  const midZ = front + HOUSE.depth / 2;

  // Patio slab, with joints every JOINT meters lined up with its corner.
  const p = HOUSE.patio;
  const patio = box(slab, p.x1 - p.x0, p.top, p.z1 - p.z0, (p.x0 + p.x1) / 2, p.top / 2, (p.z0 + p.z1) / 2, JOINT);
  patio.castShadow = true;

  // Step up to the sliding door.
  const s = HOUSE.step;
  box(concrete, s.x1 - s.x0, s.top, s.z1 - s.z0, (s.x0 + s.x1) / 2, s.top / 2, (s.z0 + s.z1) / 2, 0.8);

  // Foundation, sided walls, and gable ends.
  box(concrete, W + 0.04, HOUSE.floorY, HOUSE.depth + 0.04, 0, HOUSE.floorY / 2, midZ, 0.8);
  const wallH = HOUSE.eaveY - HOUSE.floorY;
  box(siding, W, wallH, HOUSE.depth, 0, HOUSE.floorY + wallH / 2, midZ, 0.6);
  const rise = (HOUSE.depth / 2) * HOUSE.pitch;
  const gableGeometry = gableGeometryFor(HOUSE.depth, rise);
  [-1, 1].forEach(function (side) {
    const mesh = new THREE.Mesh(gableGeometry, siding);
    mesh.position.set(side * HOUSE.halfWidth, HOUSE.eaveY, midZ);
    mesh.rotation.y = side * Math.PI / 2;
    house.add(mesh);
  });

  // Roof: two shingled planes meeting at a ridge along the length of the house.
  const run = HOUSE.depth / 2 + HOUSE.overhang;
  const slope = run * Math.hypot(1, HOUSE.pitch);
  const angle = Math.atan(HOUSE.pitch);
  [-1, 1].forEach(function (side) {
    const roof = box(shingles, W + 0.6, 0.08, slope, 0, 0, 0, 1.2);
    roof.position.set(0, HOUSE.eaveY - HOUSE.overhang * HOUSE.pitch + (run * HOUSE.pitch) / 2 + 0.06, midZ + (side * run) / 2);
    roof.rotation.x = side * angle;
  });
  box(dark, W + 0.6, 0.07, 0.16, 0, HOUSE.eaveY + rise + 0.1, midZ);

  // Fascia and gutter along the back eave, with a downspout at the corner.
  const eaveZ = front - HOUSE.overhang;
  const eaveY = HOUSE.eaveY - HOUSE.overhang * HOUSE.pitch;
  box(trim, W + 0.6, 0.2, 0.04, 0, eaveY - 0.02, eaveZ);
  box(trim, W + 0.6, 0.1, 0.11, 0, eaveY - 0.07, eaveZ - 0.07);
  const spoutX = HOUSE.wing.x0 - 0.14;
  box(trim, 0.08, 0.08, HOUSE.overhang, spoutX, eaveY - 0.12, front - HOUSE.overhang / 2);
  box(trim, 0.08, eaveY - 0.15, 0.07, spoutX, (eaveY - 0.15) / 2, front - 0.06);
  box(trim, 0.08, 0.06, 0.3, spoutX, 0.04, front - 0.2);
  box(trim, 0.12, wallH + HOUSE.floorY, 0.12, -HOUSE.halfWidth, (wallH + HOUSE.floorY) / 2, front - 0.02);

  // Trim band where the second floor starts.
  box(trim, W + 0.04, 0.16, 0.06, 0, HOUSE.storyY, front - 0.02);

  // Sliding glass door.
  const d = HOUSE.door;
  const doorY = HOUSE.floorY;
  box(dark, d.width, d.height, 0.05, d.x, doorY + d.height / 2, front + 0.02);
  box(glass, d.width - 0.1, d.height - 0.1, 0.02, d.x, doorY + d.height / 2, front - 0.02);
  box(trim, d.width + 0.2, 0.12, 0.08, d.x, doorY + d.height + 0.06, front - 0.03);
  box(trim, 0.1, d.height, 0.08, d.x - d.width / 2 - 0.05, doorY + d.height / 2, front - 0.03);
  box(trim, 0.1, d.height, 0.08, d.x + d.width / 2 + 0.05, doorY + d.height / 2, front - 0.03);
  box(trim, 0.06, d.height - 0.06, 0.07, d.x, doorY + d.height / 2, front - 0.04);
  box(trim, d.width, 0.06, 0.07, d.x, doorY + 0.03, front - 0.04);
  box(dark, 0.025, 0.22, 0.03, d.x - 0.08, doorY + 1.0, front - 0.08);

  [[-4.6, 1.45], [-2.4, 1.45], [-4.6, HOUSE.storyY + 0.85], [-1.8, HOUSE.storyY + 0.85], [1.0, HOUSE.storyY + 0.85]].forEach(function (spot) {
    windowAt(spot[0], spot[1], front, 1.2, 1.3);
  });

  // Two-story wing that steps out toward the yard, with its own front gable.
  const wing = HOUSE.wing;
  const wingW = wing.x1 - wing.x0;
  const wingX = (wing.x0 + wing.x1) / 2;
  const wingFront = front - wing.depth;
  const wingBack = front;
  const wingRise = (wingW / 2) * wing.pitch;
  box(concrete, wingW + 0.04, HOUSE.floorY, wingBack - wingFront + 0.02, wingX, HOUSE.floorY / 2, (wingFront + wingBack) / 2, 0.8);
  box(siding, wingW, wallH, wingBack - wingFront, wingX, HOUSE.floorY + wallH / 2, (wingFront + wingBack) / 2, 0.6);
  const wingGable = new THREE.Mesh(gableGeometryFor(wingW, wingRise), siding);
  wingGable.position.set(wingX, HOUSE.eaveY, wingFront);
  wingGable.rotation.y = Math.PI;
  house.add(wingGable);

  const wingOverhang = 0.35;
  const wingRun = wingW / 2 + wingOverhang;
  const wingSlope = wingRun * Math.hypot(1, wing.pitch);
  const wingAngle = Math.atan(wing.pitch);
  const roofZ0 = wingFront - wingOverhang;
  const roofZ1 = front + (wingRise + 0.3) / HOUSE.pitch;
  const wingEaveY = HOUSE.eaveY - wingOverhang * wing.pitch;
  [-1, 1].forEach(function (side) {
    const roof = box(shingles, wingSlope, 0.08, roofZ1 - roofZ0, 0, 0, 0, 1.2);
    roof.position.set(wingX + (side * wingRun) / 2, wingEaveY + (wingRun * wing.pitch) / 2 + 0.06, (roofZ0 + roofZ1) / 2);
    roof.rotation.z = -side * wingAngle;
    const rake = box(trim, wingSlope, 0.2, 0.05, 0, 0, 0);
    rake.position.set(wingX + (side * wingRun) / 2, wingEaveY + (wingRun * wing.pitch) / 2 - 0.04, roofZ0 + 0.02);
    rake.rotation.z = -side * wingAngle;
    const sideX = wingX + side * (wingW / 2 + wingOverhang);
    const runStart = roofZ0 + 0.06;
    const runLength = front - HOUSE.overhang - 0.05 - runStart;
    box(trim, 0.04, 0.2, runLength, sideX, wingEaveY - 0.02, runStart + runLength / 2);
    box(trim, 0.11, 0.1, runLength, sideX + side * 0.07, wingEaveY - 0.07, runStart + runLength / 2);
  });
  box(dark, 0.16, 0.07, roofZ1 - roofZ0, wingX, HOUSE.eaveY + wingRise + 0.12, (roofZ0 + roofZ1) / 2);

  // Gable vent, frieze, story band, and corner boards on the wing.
  box(trim, 0.62, 0.78, 0.05, wingX, HOUSE.eaveY + wingRise * 0.42, wingFront - 0.03);
  for (let i = 0; i < 5; i++) {
    box(dark, 0.48, 0.035, 0.03, wingX, HOUSE.eaveY + wingRise * 0.42 - 0.26 + i * 0.13, wingFront - 0.06);
  }
  box(trim, wingW + 0.04, 0.2, 0.06, wingX, HOUSE.eaveY - 0.11, wingFront - 0.032);
  box(trim, wingW + 0.04, 0.16, 0.06, wingX, HOUSE.storyY, wingFront - 0.032);
  [wing.x0, wing.x1].forEach(function (x) {
    box(trim, 0.12, HOUSE.eaveY - 0.006, 0.12, x, (HOUSE.eaveY - 0.006) / 2, wingFront - 0.02);
  });
  windowAt(wingX - 1.0, HOUSE.storyY + 0.85, wingFront, 1.2, 1.3);
  windowAt(wingX + 1.0, HOUSE.storyY + 0.85, wingFront, 1.2, 1.3);

  // Angled bay window on the wing's ground floor.
  const bay = HOUSE.bay;
  const sideWidth = bay.projection * Math.SQRT2;
  const segments = [
    { width: bay.width, x: wingX, z: wingFront - bay.projection, yaw: 0 },
    { width: sideWidth, x: wingX - bay.width / 2 - bay.projection / 2, z: wingFront - bay.projection / 2, yaw: Math.PI / 4 },
    { width: sideWidth, x: wingX + bay.width / 2 + bay.projection / 2, z: wingFront - bay.projection / 2, yaw: -Math.PI / 4 }
  ];
  const sillY = 1.0;
  const headY = 2.65;
  segments.forEach(function (seg) {
    const g = new THREE.Group();
    g.position.set(seg.x, 0, seg.z);
    g.rotation.y = seg.yaw;
    house.add(g);
    box(concrete, seg.width + 0.04, HOUSE.floorY, 0.12, 0, HOUSE.floorY / 2, 0.02, 0.8, g);
    box(siding, seg.width, sillY - HOUSE.floorY, 0.1, 0, (HOUSE.floorY + sillY) / 2, 0, 0.6, g);
    box(siding, seg.width, 0.2, 0.1, 0, headY + 0.1, 0, 0.6, g);
    windowAt(0, sillY + 0.08, -0.03, seg.width - 0.3, headY - sillY - 0.22, g);
    box(trim, seg.width + 0.06, 0.12, 0.08, 0, headY + 0.2, -0.04, 0, g);
    const cap = box(shingles, seg.width + 0.16, 0.06, 0.8, 0, 0, 0, 1.2, g);
    cap.position.set(0, headY + 0.26 + 0.4 * Math.tan(0.5), 0.32);
    cap.rotation.x = -0.5;
    cap.castShadow = true;
  });
  [-1, 1].forEach(function (side) {
    box(trim, 0.12, headY + 0.17 - HOUSE.floorY, 0.12, wingX + side * bay.width / 2, (headY + 0.17 + HOUSE.floorY) / 2, wingFront - bay.projection - 0.015);
  });

  // Porch light beside the door.
  box(dark, 0.16, 0.26, 0.1, d.x - d.width / 2 - 0.32, doorY + 1.85, front - 0.05);
  box(lamp, 0.11, 0.18, 0.06, d.x - d.width / 2 - 0.32, doorY + 1.85, front - 0.09);

  // Doormat and a potted shrub.
  box(mat, 1.0, 0.015, 0.55, d.x, HOUSE.patio.top + 0.008, s.z0 - 0.35);
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 18), pot);
  planter.position.set(s.x1 + 0.25, HOUSE.patio.top + 0.18, front - 0.35);
  const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), shrub);
  bush.position.set(s.x1 + 0.25, HOUSE.patio.top + 0.5, front - 0.35);
  bush.scale.set(1, 0.85, 1);
  [planter, bush].forEach(function (m) {
    m.castShadow = true;
    m.receiveShadow = true;
    house.add(m);
  });

  scene.add(house);

  return {
    dispose() {
      scene.remove(house);
      house.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
      });
      materials.forEach(function (m) { m.dispose(); });
      textures.forEach(function (t) { t.dispose(); });
    }
  };
}
