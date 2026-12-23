import * as THREE from "three";

export const NPC_SHIRT = "#18a89f";

// A little toy explorer in 100 units, from the soles to the cap button, as
// ellipsoids: [color, x, y, z, radiusX, radiusY, radiusZ, tilt]. Faces +z.
// A look ({ shirt, pants, cap, pack, skin, hair }) recolors the parts it names.
export function npcParts(look) {
  look = look || {};
  const skin = look.skin || "#ffba85";
  const hair = look.hair || "#542f28";
  const shirt = look.shirt || NPC_SHIRT;
  const cap = look.cap || "#ef4933";
  const navy = look.pants || "#254567";
  const eyes = "#542f28";
  const parts = [
    // Color, center, radii, optional tilt.
    [look.pack || "#efa32b", 0, 44, -12, 15, 17, 8],
    [navy, 0, 31, 0, 15, 8, 11],
    [shirt, 0, 46, 0, 17, 19, 13],
    ["#ffd15a", 0, 59, 0, 14, 4, 13],
    [hair, 0, 76, -4, 22, 20, 19],
    [skin, 0, 74, 2, 21, 17, 18],
    [cap, 0, 85, -1, 23, 14, 21],
    [cap, 0, 86, 16, 22, 2.5, 14],
    ["#ffbb44", 0, 98, -1, 3, 2, 3],
    [eyes, 0, 68, 18.8, 2.5, 1, 1]
  ];
  for (const side of [-1, 1]) {
    parts.push(
      ["#fff4dc", side * 9, 3, 3, 8, 3, 12],
      [cap, side * 9, 7, 3, 8, 5, 12],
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
      return figure;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      previewMaterial.dispose();
    }
  };
}
