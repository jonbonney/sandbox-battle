import * as THREE from "three";

export const FENCE_LENGTH = 0.096;
export const FENCE_DEPTH = 0.005;

const SPANS = 1;
const PICKETS = 7;
const WIDTH = 0.0094;
const THICKNESS = FENCE_DEPTH / 2;

export const STICK_WIDTH = WIDTH;
export const STICK_THICKNESS = THICKNESS;

export function stickGeometry(height) {
  const bevel = 0.0004;
  const radius = WIDTH / 2 - bevel;
  const end = (height - WIDTH) / 2;
  const shape = new THREE.Shape();
  shape.absarc(0, end, radius, 0, Math.PI, false);
  shape.absarc(0, -end, radius, Math.PI, 2 * Math.PI, false);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: THICKNESS - 2 * bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 5
  });
  geometry.translate(0, 0, -THICKNESS / 2 + bevel);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / WIDTH + 0.5, position.getY(i) / height + 0.5);
  }
  return geometry;
}

export function woodGrain() {
  const width = 64;
  const height = 128;
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grain = x + 1.5 * Math.sin(y * 0.046 + x * 0.08);
      const shade = 240 + 8 * Math.sin(grain * 0.52) + 5 * Math.sin(grain * 1.78);
      pixels.set([shade, shade, shade, 255], (y * width + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function createFenceModel(visibleHeight, inset) {
  const stickHeight = visibleHeight + inset;
  const geometry = stickGeometry(stickHeight);
  const material = new THREE.MeshStandardMaterial({ map: woodGrain(), roughness: 0.86 });
  const previewMaterial = material.clone();
  previewMaterial.setValues({ transparent: true, opacity: 0.55, depthWrite: false });

  // One draw call per segment. Rotating the sticks also turns their wood grain.
  const template = new THREE.InstancedMesh(geometry, material, PICKETS + 2 * SPANS);
  const stick = new THREE.Object3D();
  const tints = ["#f4bd7d", "#ebb074", "#ffd096", "#f6c182"];
  for (let i = 0; i < PICKETS; i++) {
    const height = stickHeight + visibleHeight * 0.03 * Math.sin(i * 2.5);
    stick.position.set(((i + 0.5) / PICKETS - 0.5) * FENCE_LENGTH, height / 2, -THICKNESS / 2);
    stick.rotation.z = 0.025 * Math.sin(i * 4);
    stick.scale.set(1, height / stickHeight, 1);
    stick.updateMatrix();
    template.setMatrixAt(i, stick.matrix);
    template.setColorAt(i, new THREE.Color(tints[i % tints.length]));
  }
  const span = FENCE_LENGTH / SPANS;
  stick.rotation.z = Math.PI / 2;
  stick.scale.set(0.83, span / stickHeight, 1);
  for (let i = 0; i < SPANS; i++) {
    const x = (i + 0.5) * span - FENCE_LENGTH / 2;
    for (let row = 0; row < 2; row++) {
      const index = PICKETS + 2 * i + row;
      stick.position.set(x, inset + visibleHeight * (0.26 + row * 0.46), THICKNESS / 2);
      stick.updateMatrix();
      template.setMatrixAt(index, stick.matrix);
      template.setColorAt(index, new THREE.Color("#ca854b"));
    }
  }

  return {
    material,
    previewMaterial,
    create(wood, shadow) {
      const mesh = template.clone();
      mesh.material = wood;
      mesh.castShadow = mesh.receiveShadow = shadow;
      return mesh;
    },
    dispose() {
      geometry.dispose();
      material.map.dispose();
      material.dispose();
      previewMaterial.dispose();
    }
  };
}
