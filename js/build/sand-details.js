import * as THREE from "three";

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

export function addSandDetails(sand, heightAt) {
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
  function place(mesh, index, x, z, yaw, size, tint) {
    transform.position.set(x, heightAt(x, z), z);
    transform.rotation.y = yaw;
    transform.scale.setScalar(size);
    if (mesh === pebbles) transform.scale.set(size, size * 0.54, size * 0.79);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, color.set(tint));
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
    sand.add(mesh);
  }
}
