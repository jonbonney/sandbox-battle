import * as THREE from "three";

const PICKET_WIDTH = 0.085;
const PICKET_HEIGHT = 1.0;
const PICKET_THICK = 0.02;
const PICKET_SPACING = 0.15;
const POST_SIZE = 0.1;
const POST_HEIGHT = 1.12;
const POST_SPACING = 2.4;
const RAIL_HEIGHTS = [0.22, 0.78];

function picketGeometry() {
  const w = PICKET_WIDTH / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  shape.lineTo(w, PICKET_HEIGHT - 0.07);
  shape.lineTo(0, PICKET_HEIGHT);
  shape.lineTo(-w, PICKET_HEIGHT - 0.07);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: PICKET_THICK, bevelEnabled: false });
  geometry.translate(0, 0, -PICKET_THICK / 2);
  return geometry;
}

// A fence along a polyline of [x, z] corners. Pickets face outward and the posts
// and rails sit on the side toward `inside`.
export function addPicketFence(scene, corners, inside) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: "#f7f5ef", roughness: 0.7 });
  const geometries = [];

  const segments = [];
  let picketCount = 0;
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i];
    const b = corners[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    let nx = -dz / length;
    let nz = dx / length;
    const mx = (a[0] + b[0]) / 2;
    const mz = (a[1] + b[1]) / 2;
    if ((inside[0] - mx) * nx + (inside[1] - mz) * nz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const pickets = Math.floor(length / PICKET_SPACING);
    picketCount += pickets;
    segments.push({ a, dx: dx / length, dz: dz / length, length, nx, nz, pickets, yaw: Math.atan2(-dz, dx) });
  }

  const picketGeo = picketGeometry();
  geometries.push(picketGeo);
  const pickets = new THREE.InstancedMesh(picketGeo, paint, picketCount);
  pickets.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let index = 0;

  const postGeo = new THREE.BoxGeometry(POST_SIZE, POST_HEIGHT, POST_SIZE);
  const capGeo = new THREE.ConeGeometry(POST_SIZE * 0.72, 0.07, 4);
  capGeo.rotateY(Math.PI / 4);
  geometries.push(postGeo, capGeo);

  function post(x, z, yaw) {
    const mesh = new THREE.Mesh(postGeo, paint);
    mesh.position.set(x, POST_HEIGHT / 2, z);
    mesh.rotation.y = yaw;
    mesh.receiveShadow = true;
    group.add(mesh);
    const cap = new THREE.Mesh(capGeo, paint);
    cap.position.set(x, POST_HEIGHT + 0.035, z);
    cap.rotation.y = yaw;
    group.add(cap);
  }

  segments.forEach(function (s, si) {
    const railOffset = PICKET_THICK / 2 + 0.02;
    const span = s.pickets * PICKET_SPACING;
    const start = (s.length - span) / 2 + PICKET_SPACING / 2;
    for (let i = 0; i < s.pickets; i++) {
      const t = start + i * PICKET_SPACING;
      dummy.position.set(s.a[0] + s.dx * t, 0.02, s.a[1] + s.dz * t);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.updateMatrix();
      pickets.setMatrixAt(index++, dummy.matrix);
    }

    RAIL_HEIGHTS.forEach(function (y) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(s.length, 0.07, 0.035), paint);
      geometries.push(rail.geometry);
      rail.position.set(s.a[0] + (s.dx * s.length) / 2 + s.nx * railOffset, y, s.a[1] + (s.dz * s.length) / 2 + s.nz * railOffset);
      rail.rotation.y = s.yaw;
      rail.receiveShadow = true;
      group.add(rail);
    });

    const posts = Math.ceil(s.length / POST_SPACING);
    const postOffset = railOffset + 0.0175 + POST_SIZE / 2;
    for (let i = si === 0 ? 0 : 1; i <= posts; i++) {
      const t = (s.length * i) / posts;
      post(s.a[0] + s.dx * t + s.nx * postOffset, s.a[1] + s.dz * t + s.nz * postOffset, s.yaw);
    }
  });

  pickets.instanceMatrix.needsUpdate = true;
  group.add(pickets);
  scene.add(group);

  return {
    dispose() {
      scene.remove(group);
      geometries.forEach(function (g) { g.dispose(); });
      pickets.dispose();
      paint.dispose();
    }
  };
}
