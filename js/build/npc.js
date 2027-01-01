import * as THREE from "three";

export const NPC_SHIRT = "#18a89f";

function shade(hex, delta) {
  const n = parseInt(String(hex).replace("#", ""), 16);
  if (!Number.isFinite(n)) return hex;
  const ch = (shift) => Math.max(0, Math.min(255, ((n >> shift) & 255) + delta));
  return "#" + [ch(16), ch(8), ch(0)].map(function (v) { return v.toString(16).padStart(2, "0"); }).join("");
}

// A little toy explorer in 100 units, from the soles to the cap button, as
// ellipsoids: [color, x, y, z, radiusX, radiusY, radiusZ, tilt]. Faces +z.
// A look ({ shirt, pants, cap, shoes, pack, skin, hair, hat }) recolors the parts it names.
// hat is "cap", "bucket" (a plastic pail worn upside down), "cowboy", "alien", or "crown".
export function npcParts(look) {
  look = look || {};
  const skin = look.skin || "#ffba85";
  const hair = look.hair || "#542f28";
  const shirt = look.shirt || NPC_SHIRT;
  const cap = look.cap || "#ef4933";
  const shoes = look.shoes || cap;
  const navy = look.pants || "#254567";
  const eyes = "#542f28";
  const parts = [
    // Color, center, radii, optional tilt.
    [look.pack || "#efa32b", 0, 44, -12, 15, 17, 8],
    [navy, 0, 31, 0, 15, 8, 11],
    [shirt, 0, 46, 0, 17, 19, 13],
    [hair, 0, 76, -4, 22, 20, 19],
    [skin, 0, 74, 2, 21, 17, 18]
  ];
  // The normal hair sits behind the forehead. Alien eyes and the crown use the
  // same extra hair ellipsoids to fill that hairline without covering the face.
  if (look.hat === "alien" || look.hat === "crown") {
    parts.push(
      [hair, 0, 87.6, 1.2, 19.2, 8.4, 15.2],
      [hair, -13.8, 81.5, -0.6, 8.6, 9.2, 12.4],
      [hair, 13.8, 81.5, -0.6, 8.6, 9.2, 12.4]
    );
  }
  parts.push([eyes, 0, 68, 18.8, 2.5, 1, 1]);
  for (const side of [-1, 1]) {
    parts.push(
      ["#fff4dc", side * 9, 3, 3, 8, 3, 12],
      [shoes, side * 9, 7, 3, 8, 5, 12],
      [navy, side * 9, 20, 0, 7, 15, 8],
      [skin, side * 21, 36, 1, 5, 10, 5, side * 0.2],
      [shirt, side * 17, 49, 0, 7, 10, 8, side * 0.4],
      [skin, side * 20, 73, 0, 3.5, 5, 4],
      [eyes, side * 8, 75, 18.5, 2, 3, 1.5],
      ["#fff8ed", side * 8 - 0.5, 76, 19.8, 0.6, 0.7, 0.5]
    );
  }
  return parts;
}

// A baseball cap: closed crown, bill, and button, in the same 100-unit figure space as npcParts.
// The crown's underside sits on the bill so the cap never hangs below the brim.
function capCrownGeometry() {
  const segs = 36;
  const rows = 12;
  const rimY = 84.3;
  const height = 14.5;
  const rx = 21.4;
  const rz = 21;
  const cz = -1;
  const positions = [];
  const indices = [];
  const stride = segs + 1;

  function point(row, seg) {
    const t = row / rows;
    const a = (seg / segs) * Math.PI * 2;
    const dome = Math.cos(t * Math.PI * 0.5);
    const lift = Math.sin(t * Math.PI * 0.5);
    const scale = 0.16 + 0.84 * Math.pow(dome, 0.68);
    return [Math.sin(a) * rx * scale, rimY + height * lift, cz + Math.cos(a) * rz * scale];
  }

  for (let row = 0; row <= rows; row++) {
    for (let seg = 0; seg <= segs; seg++) {
      const p = point(row, seg === segs ? 0 : seg);
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let seg = 0; seg < segs; seg++) {
      const a = row * stride + seg;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  const topCenter = positions.length / 3;
  positions.push(0, rimY + height, cz);
  const topRing = rows * stride;
  for (let seg = 0; seg < segs; seg++) {
    indices.push(topCenter, topRing + seg, topRing + seg + 1);
  }

  const botCenter = positions.length / 3;
  positions.push(0, rimY, cz);
  for (let seg = 0; seg < segs; seg++) {
    indices.push(botCenter, seg + 1, seg);
  }

  return cowboyGeometry(positions, indices);
}

// Rounded top from the old ellipsoid bill, with a flat underside.
function capBillGeometry() {
  const segs = 32;
  const rings = 8;
  const rx = 20.5;
  const ry = 2.5;
  const rz = 14;
  const cy = 86;
  const cz = 16;
  const botY = cy - ry;
  const positions = [];
  const indices = [];
  const stride = segs + 1;

  function topPoint(ring, seg) {
    const t = ring / rings;
    const theta = t * Math.PI * 0.5;
    const a = (seg / segs) * Math.PI * 2;
    const r = Math.sin(theta);
    return [Math.sin(a) * rx * r, cy + Math.cos(theta) * ry, cz + Math.cos(a) * rz * r];
  }

  positions.push(0, cy + ry, cz);
  for (let ring = 1; ring <= rings; ring++) {
    for (let seg = 0; seg <= segs; seg++) {
      positions.push.apply(positions, topPoint(ring, seg === segs ? 0 : seg));
    }
  }
  for (let seg = 0; seg < segs; seg++) {
    indices.push(0, 1 + seg, 1 + seg + 1);
  }
  for (let ring = 1; ring < rings; ring++) {
    for (let seg = 0; seg < segs; seg++) {
      const a = 1 + (ring - 1) * stride + seg;
      const b = 1 + ring * stride + seg;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const botCenter = positions.length / 3;
  positions.push(0, botY, cz);
  const botRing = positions.length / 3;
  for (let seg = 0; seg <= segs; seg++) {
    const a = (seg / segs) * Math.PI * 2;
    positions.push(Math.sin(a) * rx, botY, cz + Math.cos(a) * rz);
  }
  for (let seg = 0; seg < segs; seg++) {
    indices.push(botCenter, botRing + seg + 1, botRing + seg);
  }

  const eqRing = 1 + (rings - 1) * stride;
  for (let seg = 0; seg < segs; seg++) {
    const t0 = eqRing + seg;
    const t1 = eqRing + seg + 1;
    const b0 = botRing + seg;
    const b1 = botRing + seg + 1;
    indices.push(t0, b0, t1, t1, b0, b1);
  }

  return cowboyGeometry(positions, indices);
}

export function createCapHat(look, preview) {
  look = look || {};
  if (look.hat && look.hat !== "cap") return null;
  const color = look.cap || "#ef4933";
  const group = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: color, roughness: 0.62 });
  const under = new THREE.MeshStandardMaterial({ color: shade(color, -28), roughness: 0.7 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: "#ffbb44", roughness: 0.4 });
  if (preview) {
    [cloth, under, buttonMat].forEach(function (mat) {
      mat.transparent = true;
      mat.opacity = preview.opacity == null ? 0.6 : preview.opacity;
      mat.depthWrite = false;
    });
  }

  const crown = new THREE.Mesh(capCrownGeometry(), cloth);
  const lining = new THREE.Mesh(new THREE.CircleGeometry(1, 36), under);
  lining.rotation.x = Math.PI / 2;
  lining.scale.set(20.6, 20.2, 1);
  lining.position.set(0, 84.22, -1);
  const bill = new THREE.Mesh(capBillGeometry(), cloth);
  const button = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), buttonMat);
  button.scale.set(3, 2, 3);
  button.position.set(0, 98, -1);

  group.add(crown, lining, bill, button);
  group.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  group.userData.dispose = function () {
    group.traverse(function (node) {
      if (node.isMesh) node.geometry.dispose();
    });
    cloth.dispose();
    under.dispose();
    buttonMat.dispose();
  };
  return group;
}

// A plastic sand pail worn upside down, in the same 100-unit figure space as npcParts.
export function createBucketHat(look) {
  look = look || {};
  if (look.hat !== "bucket") return null;
  const color = look.cap || "#ef4933";
  const group = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({ color: color, roughness: 0.34, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: shade(color, -36), roughness: 0.4 });
  const metal = new THREE.MeshStandardMaterial({ color: "#d7dbe1", roughness: 0.26, metalness: 0.7 });

  // Wider at the opening, which sits on the head, and narrower at the closed bottom.
  // Wide enough that the unchanged hair stays inside the pail.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(20.2, 23.6, 22, 28, 1, false), plastic);
  body.position.set(0, 94.2, 0);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(23.7, 1.55, 8, 28), rimMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.set(0, 83.3, 0);
  const band = new THREE.Mesh(new THREE.TorusGeometry(22, 0.55, 6, 28), rimMat);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 94.2, 0);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(20.3, 20.3, 2.1, 28), plastic);
  bottom.position.set(0, 105.1, 0);
  // Bail hangs from the rim and passes under the chin.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(23.7, 1.05, 8, 28, Math.PI), metal);
  handle.rotation.order = "ZYX";
  handle.rotation.z = Math.PI;
  handle.rotation.x = -0.58;
  handle.position.set(0, 83.3, 0);

  // Sit a little lower and farther back, and tip the closed end toward the back of the head.
  const worn = new THREE.Group();
  worn.position.set(0, 84, -5);
  worn.rotation.x = -0.32;
  const local = new THREE.Group();
  local.position.set(0, -89, 0);
  local.add(body, lip, band, bottom, handle);
  worn.add(local);
  group.add(worn);
  group.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  group.userData.dispose = function () {
    group.traverse(function (node) {
      if (node.isMesh) node.geometry.dispose();
    });
    plastic.dispose();
    rimMat.dispose();
    metal.dispose();
  };
  return group;
}

function cowboyGeometry(positions, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function brimSmooth(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Closed brim: flat through the middle, then the sides roll up and stay out like a cowboy hat.
function cowboyBrimGeometry() {
  const segs = 64;
  const rings = 18;
  const radiusX = 34.2;
  const radiusZ = 30.2;
  const thick = 1.7;
  const curlStart = 0.62;
  const maxTurn = 1.12;
  const positions = [];
  const indices = [];
  const stride = segs + 1;

  function ringPoint(ring, seg, under) {
    const reach = ring / rings;
    const a = (seg / segs) * Math.PI * 2;
    const nx = Math.sin(a);
    const nz = Math.cos(a);
    const ox = nx * radiusX;
    const oz = nz * radiusZ;
    const rad = Math.hypot(ox, oz) || 1;
    const dirx = ox / rad;
    const dirz = oz / rad;
    const side = brimSmooth(0.42, 0.88, Math.abs(nx));
    let dist = rad * reach;
    let y = 0;
    let phi = 0;
    if (reach > curlStart && side > 0) {
      const u = (reach - curlStart) / (1 - curlStart);
      const radius = (rad * (1 - curlStart)) / maxTurn;
      const turn = u * maxTurn;
      const rolled = rad * curlStart + radius * Math.sin(turn);
      const rise = radius * (1 - Math.cos(turn));
      dist += (rolled - dist) * side;
      y = rise * side;
      phi = turn * side;
    }
    const nxN = -dirx * Math.sin(phi);
    const nyN = Math.cos(phi);
    const nzN = -dirz * Math.sin(phi);
    const pull = under ? thick : 0;
    return [dirx * dist - nxN * pull, y - nyN * pull, dirz * dist - nzN * pull];
  }

  for (let under = 0; under < 2; under++) {
    for (let ring = 0; ring <= rings; ring++) {
      for (let seg = 0; seg <= segs; seg++) {
        positions.push.apply(positions, ringPoint(ring, seg === segs ? 0 : seg, under));
      }
    }
  }

  const topCount = (rings + 1) * stride;
  for (let ring = 0; ring < rings; ring++) {
    for (let seg = 0; seg < segs; seg++) {
      const a = ring * stride + seg;
      const b = a + stride;
      // Top faces up, underside faces down.
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      const c = topCount + a;
      const d = topCount + b;
      indices.push(c, d, c + 1, c + 1, d, d + 1);
    }
  }

  const outerTop = rings * stride;
  const outerBot = topCount + rings * stride;
  for (let seg = 0; seg < segs; seg++) {
    const t0 = outerTop + seg;
    const t1 = outerTop + seg + 1;
    const b0 = outerBot + seg;
    const b1 = outerBot + seg + 1;
    indices.push(t0, b0, t1, t1, b0, b1);
  }

  // Curling can tip a face over. Keep the top facing up and the underside facing down.
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i + 1] * 3);
    c.fromArray(positions, indices[i + 2] * 3);
    normal.crossVectors(b.sub(a), c.sub(a));
    const under = indices[i] >= topCount || indices[i + 1] >= topCount || indices[i + 2] >= topCount;
    const wall = (indices[i] >= outerTop && indices[i] < topCount) || (indices[i] >= outerBot);
    if (wall) continue;
    if ((!under && normal.y < 0) || (under && normal.y > 0)) {
      const swap = indices[i + 1];
      indices[i + 1] = indices[i + 2];
      indices[i + 2] = swap;
    }
  }

  return cowboyGeometry(positions, indices);
}

// Tall cattleman crown: closed shell, pinched front, center crease.
function cowboyCrownGeometry() {
  const segs = 40;
  const rows = 12;
  const height = 17.6;
  const positions = [];
  const indices = [];
  const stride = segs + 1;

  function point(row, seg) {
    const t = row / rows;
    const a = (seg / segs) * Math.PI * 2;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    const pinch = Math.max(0, (t - 0.4) / 0.6);
    const frontPinch = Math.pow(Math.max(0, cz), 1.2) * Math.pow(Math.abs(sx), 1.4) * pinch;
    const rx = (19.2 - 1.9 * t) * (1 - 0.14 * frontPinch);
    const rz = 18.2 - 1.3 * t;
    const x = sx * rx;
    const z = cz * rz;
    const crease = Math.max(0, (t - 0.62) / 0.38);
    const ax = Math.abs(x);
    const groove = 3.1 * Math.max(0, 1 - ax / 5.2);
    const corner = 1.3 * Math.pow(Math.min(1, ax / Math.max(rx, 1)), 2.2);
    const y = t * height - crease * crease * (groove + corner);
    return [x, y, z];
  }

  for (let row = 0; row <= rows; row++) {
    for (let seg = 0; seg <= segs; seg++) {
      const p = point(row, seg === segs ? 0 : seg);
      positions.push(p[0], p[1], p[2]);
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let seg = 0; seg < segs; seg++) {
      const a = row * stride + seg;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  const topCenter = positions.length / 3;
  positions.push(0, height - 3.3, 0);
  const topRing = rows * stride;
  for (let seg = 0; seg < segs; seg++) {
    indices.push(topCenter, topRing + seg, topRing + seg + 1);
  }

  const botCenter = positions.length / 3;
  positions.push(0, 0, 0);
  for (let seg = 0; seg < segs; seg++) {
    indices.push(botCenter, seg, seg + 1);
  }

  return cowboyGeometry(positions, indices);
}

// A felt cowboy hat: solid crown, side-curled brim, and a darker band.
export function createCowboyHat(look) {
  look = look || {};
  if (look.hat !== "cowboy") return null;
  const color = look.cap || "#ef4933";
  const group = new THREE.Group();
  const felt = new THREE.MeshStandardMaterial({ color: color, roughness: 0.78, side: THREE.FrontSide });
  const bandMat = new THREE.MeshStandardMaterial({ color: shade(color, -52), roughness: 0.5 });

  const brim = new THREE.Mesh(cowboyBrimGeometry(), felt);
  brim.position.set(0, 85.4, -1.2);
  const crown = new THREE.Mesh(cowboyCrownGeometry(), felt);
  crown.position.set(0, 84.9, -1.2);
  const band = new THREE.Mesh(new THREE.TorusGeometry(19.2, 1.4, 10, 36), bandMat);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 86.8, -1.2);
  band.scale.z = 0.96;

  group.add(brim, crown, band);
  group.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  group.userData.dispose = function () {
    group.traverse(function (node) {
      if (node.isMesh) node.geometry.dispose();
    });
    felt.dispose();
    bandMat.dispose();
  };
  return group;
}

// Three green alien eye stalks rooted in the normal hair. The eyes use the hat color.
export function createAlienHat(look) {
  look = look || {};
  if (look.hat !== "alien") return null;
  const group = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: "#3dcc4e", roughness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: look.cap || "#ef4933", roughness: 0.32 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: "#1a1d22", roughness: 0.4 });
  const glintMat = new THREE.MeshStandardMaterial({ color: "#fff8ed", roughness: 0.25 });

  const hairCenter = new THREE.Vector3(0, 76, -4);
  function hairSurface(x, z) {
    const nx = x / 22;
    const nz = (z + 4) / 19;
    const lift = Math.sqrt(Math.max(0.08, 1 - nx * nx - nz * nz));
    return new THREE.Vector3(x, 76 + 20 * lift, z);
  }

  const stalks = [
    { x: -7.2, z: -1.0, tipX: -10.2, tipY: 104.2, tipZ: 2.2 },
    { x: 0, z: -1.2, tipX: 0, tipY: 107.4, tipZ: 2.6 },
    { x: 7.2, z: -1.0, tipX: 10.2, tipY: 104.2, tipZ: 2.2 }
  ];
  stalks.forEach(function (stalk) {
    const surface = hairSurface(stalk.x, stalk.z);
    const root = surface.clone().lerp(hairCenter, 0.28);
    const tip = new THREE.Vector3(stalk.tipX, stalk.tipY, stalk.tipZ);
    const rise = surface.clone().sub(hairCenter).normalize().multiplyScalar(4.5);
    const control = surface.clone().add(rise).lerp(tip, 0.22);
    const curve = new THREE.QuadraticBezierCurve3(root, control, tip);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 1.2, 8, false), green);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(3.3, 16, 12), eyeMat);
    eye.position.copy(tip);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 10), pupilMat);
    pupil.position.set(stalk.tipX, stalk.tipY - 0.15, stalk.tipZ + 2.35);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), glintMat);
    glint.position.set(stalk.tipX - 0.9, stalk.tipY + 0.9, stalk.tipZ + 2.5);
    group.add(tube, eye, pupil, glint);
  });

  group.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  group.userData.dispose = function () {
    group.traverse(function (node) {
      if (node.isMesh) node.geometry.dispose();
    });
    green.dispose();
    eyeMat.dispose();
    pupilMat.dispose();
    glintMat.dispose();
  };
  return group;
}

// A gold crown. The front jewel uses the hat color.
export function createCrownHat(look) {
  look = look || {};
  if (look.hat !== "crown") return null;
  const group = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: "#e0b033", roughness: 0.3, metalness: 0.74 });
  const jewelMat = new THREE.MeshStandardMaterial({ color: look.cap || "#ef4933", roughness: 0.18, metalness: 0.22, flatShading: true });

  const crownY = 89.2;
  const band = new THREE.Mesh(new THREE.TorusGeometry(20.4, 1.65, 10, 36), gold);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, crownY, -2.4);

  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const x = Math.sin(angle) * 19.6;
    const z = -2.4 + Math.cos(angle) * 18.2;
    const tall = i === 0 ? 9.2 : 7.2;
    const point = new THREE.Mesh(new THREE.ConeGeometry(2.35, tall, 8), gold);
    point.position.set(x, crownY + tall * 0.5, z);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.35, 10, 8), gold);
    tip.position.set(x, crownY + tall, z);
    group.add(point, tip);
  }

  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(3.35, 0), jewelMat);
  jewel.scale.set(0.9, 1.18, 0.62);
  // Keep the diamond set into the front of the band, slightly raised.
  jewel.position.set(0, crownY + 0.75, 19.25);
  group.add(band, jewel);

  group.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  group.userData.dispose = function () {
    group.traverse(function (node) {
      if (node.isMesh) node.geometry.dispose();
    });
    gold.dispose();
    jewelMat.dispose();
  };
  return group;
}

export function createWornHat(look) {
  return createBucketHat(look) || createCowboyHat(look) || createAlienHat(look) || createCrownHat(look) || createCapHat(look);
}

export function createNpcModel(height) {
  // Each part is an ellipsoid so the entire figure can share one draw call.
  const parts = npcParts();
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  const previewMaterial = material.clone();
  previewMaterial.setValues({ transparent: true, opacity: 0.6, depthWrite: false });
  const template = new THREE.InstancedMesh(geometry, material, parts.length);
  const part = new THREE.Object3D();
  parts.forEach(([color, x, y, z, rx, ry, rz, tilt = 0], i) => {
    part.position.set(x, y, z);
    part.scale.set(rx, ry, rz);
    part.rotation.z = tilt;
    part.updateMatrix();
    template.setMatrixAt(i, part.matrix);
    template.setColorAt(i, new THREE.Color(color));
  });
  template.scale.setScalar(height / 100);

  return {
    material,
    previewMaterial,
    create(finish, shadow) {
      const figure = template.clone();
      figure.material = finish;
      figure.castShadow = figure.receiveShadow = shadow;
      const hat = createCapHat({ hat: "cap" }, finish && finish.transparent ? finish : null);
      hat.scale.setScalar(height / 100);
      hat.traverse(function (node) {
        if (!node.isMesh) return;
        node.castShadow = node.receiveShadow = shadow;
      });
      const group = new THREE.Group();
      group.add(figure, hat);
      group.dispose = function () {
        figure.dispose();
        hat.userData.dispose();
      };
      return group;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      previewMaterial.dispose();
    }
  };
}
