import * as THREE from "three";

// Matches SANDBOX.width / depth and the sand plane divisions.
const SAND_W = 2.4;
const SAND_D = 1.8;
const SAND_COLS = 145;
const SAND_ROWS = 109;
const HALF_W = SAND_W / 2;
const HALF_D = SAND_D / 2;
const UP = new THREE.Vector3(0, 1, 0);

// A shallow fan with seven fluted ridges. Its edges sink into the sand.
function shellGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 42, 10);
  const { position, uv } = geometry.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const angle = (u - 0.5) * 2.1;
    const ridge = Math.sin(u * Math.PI * 7) ** 2;
    const radius = 0.12 + v * (0.85 + ridge * 0.06);
    const arch = Math.sin(v * Math.PI) * Math.sin(u * Math.PI);
    position.setXYZ(i, Math.sin(angle) * radius,
      arch * (0.24 + ridge * 0.08) - 0.012, 0.5 - Math.cos(angle) * radius);
    const tint = 0.72 + v * 0.2 + ridge * 0.08;
    colors.push(1, tint, tint * tint);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function meshHeight(sand, x, z) {
  const positions = sand.geometry.attributes.position;
  const fx = clamp((x + HALF_W) / SAND_W, 0, 1) * (SAND_COLS - 1);
  const fz = clamp((z + HALF_D) / SAND_D, 0, 1) * (SAND_ROWS - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(SAND_COLS - 1, x0 + 1);
  const z1 = Math.min(SAND_ROWS - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const h00 = positions.getY(z0 * SAND_COLS + x0);
  const h10 = positions.getY(z0 * SAND_COLS + x1);
  const h01 = positions.getY(z1 * SAND_COLS + x0);
  const h11 = positions.getY(z1 * SAND_COLS + x1);
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

function meshNormal(sand, x, z, out) {
  const e = 0.018;
  const dx = meshHeight(sand, x + e, z) - meshHeight(sand, x - e, z);
  const dz = meshHeight(sand, x, z + e) - meshHeight(sand, x, z - e);
  return out.set(-dx, 2 * e, -dz).normalize();
}

export function addSandDetails(sand) {
  // Fixed clusters keep the center clear and don't relocate when a build reopens.
  const clusters = [
    [-0.98, 0.69], [0.86, 0.71], [-0.72, -0.76], [1.04, -0.43],
    [-1.08, -0.21], [0.31, -0.79], [-0.36, 0.80], [1.07, 0.20]
  ];
  const stoneColors = ["#cd9980", "#ffdfad", "#edbe84", "#c4a691", "#ffe1ae", "#f3c58e"];
  const shells = new THREE.InstancedMesh(shellGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 4);
  const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1 }), clusters.length * stoneColors.length);
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  const align = new THREE.Quaternion();
  const yawTurn = new THREE.Quaternion();
  const placed = [];

  function place(mesh, index, x, z, yaw, size, tint) {
    placed.push({ mesh: mesh, index: index, x: x, z: z, yaw: yaw, size: size, tint: tint });
    seat(placed[placed.length - 1]);
    mesh.setColorAt(index, color.set(tint));
  }

  function seat(item) {
    transform.position.set(item.x, meshHeight(sand, item.x, item.z), item.z);
    meshNormal(sand, item.x, item.z, normal);
    align.setFromUnitVectors(UP, normal);
    yawTurn.setFromAxisAngle(UP, item.yaw);
    transform.quaternion.copy(align).multiply(yawTurn);
    transform.scale.setScalar(item.size);
    if (item.mesh === pebbles) transform.scale.set(item.size, item.size * 0.54, item.size * 0.79);
    transform.updateMatrix();
    item.mesh.setMatrixAt(item.index, transform.matrix);
  }

  function update() {
    placed.forEach(seat);
    shells.instanceMatrix.needsUpdate = true;
    pebbles.instanceMatrix.needsUpdate = true;
  }

  clusters.forEach(([x, z], i) => {
    if (i < shells.count) {
      place(shells, i, x, z, i * 2.4 + 0.6, 0.031 + 0.003 * i, i % 2 ? "#fff5e7" : "#ffad99");
    }
    stoneColors.forEach((tint, j) => {
      const angle = i * 1.8 + j * 2.4;
      const distance = 0.043 + j * 0.012;
      place(pebbles, i * stoneColors.length + j,
        x + distance * Math.cos(angle), z + distance * Math.sin(angle),
        angle, 0.012 - j * 0.0017, tint);
    });
  });
  for (const mesh of [shells, pebbles]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    sand.add(mesh);
  }
  sand.userData.refreshDetails = update;
  return { update: update };
}
