import * as THREE from "three";
import { stickGeometry, woodGrain, STICK_WIDTH, STICK_THICKNESS } from "./fence.js?v=mp12";

// Outer width of the square hut, how tall its walls stand above the sand, and
// the pitched roof on top (ridge runs along local x, the door faces +z).
export const HUT = {
  size: 0.1,
  wall: 0.058,
  rise: 0.034,
  overhang: 0.008,
  door: 0.03,
  doorHeight: 0.05,
  thickness: STICK_THICKNESS
};

const HALF = HUT.size / 2;
const PER_WALL = 10;
const TINTS = ["#f4bd7d", "#ebb074", "#ffd096", "#f6c182"];
const RAIL = "#ca854b";
const ROOF_TINTS = ["#e9a868", "#f0b676", "#dc9a5c"];

export function createHutModel(inset) {
  const stickHeight = HUT.wall + inset;
  const geometry = stickGeometry(stickHeight);
  const material = new THREE.MeshStandardMaterial({ map: woodGrain(), roughness: 0.86 });
  const previewMaterial = material.clone();
  previewMaterial.setValues({ transparent: true, opacity: 0.55, depthWrite: false });

  const sticks = [];
  const stick = new THREE.Object3D();
  const basis = new THREE.Matrix4();
  const scale = new THREE.Matrix4();

  function addStick(color) {
    stick.updateMatrix();
    sticks.push({ matrix: stick.matrix.clone(), color: new THREE.Color(color) });
  }

  // Four walls of upright sticks, each turned so its flat face looks outward.
  const sides = [
    { nx: 0, nz: 1, door: true },
    { nx: 0, nz: -1 },
    { nx: 1, nz: 0 },
    { nx: -1, nz: 0 }
  ];
  sides.forEach(function (side, s) {
    const yaw = Math.atan2(side.nx, side.nz);
    const tx = side.nz;
    const tz = -side.nx;
    const depth = HALF - HUT.thickness / 2 - (side.nx ? HUT.thickness : 0);
    const pitch = HUT.size / PER_WALL;
    for (let i = 0; i < PER_WALL; i++) {
      const along = (i + 0.5) * pitch - HALF;
      if (side.door && Math.abs(along) < HUT.door / 2) continue;
      // Side walls rise into the gable under the roof's slope.
      const gable = side.nx ? HUT.rise * (1 - Math.abs(along) / HALF) : 0;
      const height = stickHeight + gable + HUT.wall * 0.025 * Math.sin(i * 2.5 + s);
      stick.position.set(side.nx * depth + tx * along, height / 2, side.nz * depth + tz * along);
      stick.rotation.set(0, yaw, 0.02 * Math.sin(i * 4 + s * 2));
      stick.scale.set(1, height / stickHeight, 1);
      addStick(TINTS[(i + s) % TINTS.length]);
    }

    // Cross rails on the inside face, split around the door.
    const inner = depth - HUT.thickness;
    const end = HALF - HUT.thickness * 2.5;
    const spans = side.door
      ? [[-end, -HUT.door / 2], [HUT.door / 2, end]]
      : [[-end, end]];
    for (let row = 0; row < 2; row++) {
      const y = inset + HUT.wall * (0.26 + row * 0.46);
      spans.forEach(function (span) {
        const mid = (span[0] + span[1]) / 2;
        const length = span[1] - span[0];
        stick.position.set(side.nx * inner + tx * mid, y, side.nz * inner + tz * mid);
        stick.rotation.set(0, yaw, Math.PI / 2);
        stick.scale.set(0.83, length / stickHeight, 1);
        addStick(RAIL);
      });
    }

    if (side.door) {
      stick.position.set(0, inset + HUT.doorHeight, side.nz * (depth + HUT.thickness));
      stick.rotation.set(0, yaw, Math.PI / 2);
      stick.scale.set(0.9, (HUT.door + STICK_WIDTH * 2) / stickHeight, 1);
      addStick(RAIL);
    }
  });

  // Roof: rows of sticks lying along the ridge on both slopes, laid from the
  // eaves up so each row overlaps the one below like shingles.
  const roofLength = HUT.size + HUT.overhang * 2;
  const run = HALF + HUT.overhang;
  const eaveDrop = HUT.overhang * (HUT.rise / HALF);
  const ridgeY = inset + HUT.wall + HUT.rise;
  const slopeLength = Math.hypot(run, HUT.rise + eaveDrop);
  const rows = Math.ceil(slopeLength / (STICK_WIDTH * 0.9));
  const along = new THREE.Vector3(1, 0, 0);
  const width = new THREE.Vector3();
  const normal = new THREE.Vector3();
  [1, -1].forEach(function (side) {
    width.set(0, -(HUT.rise + eaveDrop), side * run).normalize();
    normal.crossVectors(width, along);
    if (normal.y < 0) {
      width.negate();
      normal.negate();
    }
    basis.makeBasis(width, along, normal);
    for (let r = 0; r < rows; r++) {
      const t = (r + 0.5) / rows;
      const z = side * run * (1 - t);
      const y = ridgeY - (HUT.rise + eaveDrop) * (1 - t) + HUT.thickness * (0.6 + 0.4 * (r % 2));
      const m = new THREE.Matrix4().copy(basis);
      scale.makeScale(1, roofLength / stickHeight, 1);
      m.multiply(scale);
      m.setPosition(0.0015 * Math.sin(r * 3 + side), y, z);
      sticks.push({ matrix: m, color: new THREE.Color(ROOF_TINTS[(r + (side > 0 ? 0 : 1)) % ROOF_TINTS.length]) });
    }
  });
  stick.position.set(0, ridgeY + HUT.thickness * 1.6, 0);
  stick.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  stick.scale.set(0.9, roofLength / stickHeight, 1);
  addStick(RAIL);

  const template = new THREE.InstancedMesh(geometry, material, sticks.length);
  sticks.forEach(function (entry, i) {
    template.setMatrixAt(i, entry.matrix);
    template.setColorAt(i, entry.color);
  });
  template.computeBoundingSphere();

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
