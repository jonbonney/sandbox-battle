import * as THREE from "three";
import { SANDBOX } from "../build/sandbox.js?v=flag52";

export const FLAG_HEALTH = 150;
const POLE_HEIGHT = 0.075;
const CLOTH_W = 0.034;
const CLOTH_H = 0.022;
const REACH = 0.5;
const MAX_TILT = 0.5;
const SHAKE_TIME = 0.35;
const FALL_TIME = 0.8;

function buildModel(clothColor, ghost) {
  const group = new THREE.Group();
  const materials = [];
  function mat(params) {
    const m = new THREE.MeshStandardMaterial(params);
    if (ghost) {
      m.transparent = true;
      m.opacity = 0.5;
      m.depthWrite = false;
    }
    materials.push(m);
    return m;
  }

  const poleMat = mat({ color: "#c9ccd2", roughness: 0.35, metalness: 0.6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0013, POLE_HEIGHT, 8), poleMat);
  pole.position.y = POLE_HEIGHT / 2;
  group.add(pole);

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 8), mat({ color: "#e2b53c", roughness: 0.3, metalness: 0.7 }));
  knob.position.y = POLE_HEIGHT;
  group.add(knob);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.003, 12), mat({ color: "#2f6b34", roughness: 0.7 }));
  base.position.y = 0.0015;
  group.add(base);

  // Cloth hangs off the pole along +x, bent by its vertices each frame to wave.
  const clothGeo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 10, 4);
  clothGeo.translate(CLOTH_W / 2, 0, 0);
  const clothMat = mat({ color: clothColor, roughness: 0.8, side: THREE.DoubleSide });
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.y = POLE_HEIGHT - CLOTH_H / 2 - 0.002;
  group.add(cloth);

  if (!ghost) {
    group.traverse(function (node) {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
  }
  return { group: group, base: base, cloth: cloth, clothMat: clothMat, materials: materials, rest: clothGeo.attributes.position.array.slice() };
}

function waveCloth(model, time, strength) {
  const pos = model.cloth.geometry.attributes.position;
  const rest = model.rest;
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3];
    pos.array[i * 3 + 2] = Math.sin(time * 6 - x * 220) * 0.0025 * (x / CLOTH_W) * strength;
  }
  pos.needsUpdate = true;
  model.cloth.geometry.computeVertexNormals();
}

// The flag on its own, as a teammate carries it before planting: the pole points up
// from its foot, with no base. Returns the group and the height of the pole.
// Standing, it keeps its base (a team flag on the ground) and can wave.
export function createFlagModel(color, standing) {
  const model = buildModel(color || "#e5483b", false);
  model.base.visible = !!standing;
  return {
    group: model.group,
    height: POLE_HEIGHT,
    materials: model.materials,
    wave: function (time) { waveCloth(model, time, 1); }
  };
}

function inSandbox(x, z) {
  return Math.abs(x) < SANDBOX.width / 2 - 0.02 && Math.abs(z) < SANDBOX.depth / 2 - 0.02;
}

export function createFlag(options) {
  const scene = options.scene;
  const terrain = options.terrain;
  const camera = options.camera;
  const targets = options.targets;

  const flag = buildModel("#e5483b", false);
  const ghost = buildModel("#e5483b", true);
  flag.group.visible = false;
  ghost.group.visible = false;
  scene.add(flag.group);
  scene.add(ghost.group);

  const ray = new THREE.Raycaster();
  ray.far = REACH;
  const center = new THREE.Vector2(0, 0);
  const normal = new THREE.Vector3();
  const okColor = new THREE.Color("#5fd36a");
  const badColor = new THREE.Color("#e5483b");
  const baseColor = new THREE.Color("#e5483b");
  const hurtColor = new THREE.Color("#ffffff");

  const state = {
    position: { x: 0, y: 0, z: 0 },
    standing: false,
    health: FLAG_HEALTH
  };
  let spot = null;
  let time = 0;
  let shake = 0;
  let fallen = 0;

  // The sand spot under the crosshair, if it's flat enough to stand a flag on.
  function aimSpot() {
    ray.setFromCamera(center, camera);
    const hits = ray.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      if (!hit.object.visible || hit.object === ghost.cloth) continue;
      if (!hit.face) return null;
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      const p = hit.point;
      if (!inSandbox(p.x, p.z)) return { x: p.x, y: p.y, z: p.z, ok: false };
      const ok = Math.acos(Math.min(1, normal.y)) < MAX_TILT;
      const y = terrain.heightAt(p.x, p.z, p.y + 0.002);
      return { x: p.x, y: Math.abs(y - p.y) < 0.01 ? y : p.y, z: p.z, ok: ok };
    }
    return null;
  }

  function wave(model, dt, strength) {
    waveCloth(model, time, strength);
  }

  // Shows the ghost flag where it would go. Returns true if that spot is allowed.
  function preview() {
    spot = aimSpot();
    ghost.group.visible = !!spot;
    if (!spot) return false;
    ghost.group.position.set(spot.x, spot.y, spot.z);
    const color = spot.ok ? okColor : badColor;
    ghost.materials.forEach(function (m) { m.color.copy(color); });
    return spot.ok;
  }

  function plant() {
    if (!spot || !spot.ok) return false;
    state.position.x = spot.x;
    state.position.y = spot.y;
    state.position.z = spot.z;
    state.standing = true;
    state.health = FLAG_HEALTH;
    ghost.group.visible = false;
    flag.group.visible = true;
    flag.group.position.set(spot.x, spot.y, spot.z);
    flag.group.rotation.set(0, camera.rotation.y + Math.PI / 2, 0);
    return true;
  }

  // Co-op guests: stand the flag where the host planted it.
  function placeAt(x, y, z, yaw, health) {
    state.position.x = x;
    state.position.y = y;
    state.position.z = z;
    state.health = health;
    state.standing = health > 0;
    if (!state.standing) fallen = FALL_TIME;
    ghost.group.visible = false;
    flag.group.visible = true;
    flag.group.position.set(x, y, z);
    flag.group.rotation.set(0, yaw, 0);
  }

  function planted() {
    return flag.group.visible;
  }

  function yaw() {
    return flag.group.rotation.y;
  }

  function hideGhost() {
    ghost.group.visible = false;
  }

  // Returns the health left; 0 means the flag just fell.
  function damage(amount) {
    if (!state.standing) return 0;
    state.health = Math.max(0, state.health - amount);
    shake = SHAKE_TIME;
    if (state.health <= 0) state.standing = false;
    return state.health;
  }

  function update(dt) {
    time += dt;
    if (ghost.group.visible) wave(ghost, dt, 1);
    if (!flag.group.visible) return;
    wave(flag, dt, state.standing ? 1 : 0.2);

    // Drop with the sand if a blast digs out the spot under it.
    const ground = terrain.heightAt(state.position.x, state.position.z, state.position.y);
    if (ground < state.position.y) state.position.y = Math.max(ground, state.position.y - dt * 0.4);
    flag.group.position.y = state.position.y;

    shake = Math.max(0, shake - dt);
    const k = shake / SHAKE_TIME;
    flag.clothMat.color.lerpColors(baseColor, hurtColor, k * 0.6);
    let tilt = Math.sin(time * 70) * 0.06 * k;
    if (!state.standing) {
      fallen = Math.min(FALL_TIME, fallen + dt);
      const t = fallen / FALL_TIME;
      tilt = t * t * (Math.PI / 2 - 0.1);
    }
    flag.group.rotation.z = tilt;
  }

  function topPoint(out) {
    return out.set(state.position.x, state.position.y + POLE_HEIGHT, state.position.z);
  }

  function dispose() {
    [flag, ghost].forEach(function (model) {
      scene.remove(model.group);
      model.group.traverse(function (node) {
        if (node.geometry) node.geometry.dispose();
      });
      model.materials.forEach(function (m) { m.dispose(); });
    });
  }

  return {
    state: state,
    preview: preview,
    plant: plant,
    placeAt: placeAt,
    planted: planted,
    yaw: yaw,
    hideGhost: hideGhost,
    damage: damage,
    update: update,
    topPoint: topPoint,
    dispose: dispose
  };
}
