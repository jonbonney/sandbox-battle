import * as THREE from "three";
import { SANDBOX } from "../build/sandbox.js?v=flag29";
import { stereoPan } from "./sounds.js?v=foot12";

// Insect types. Sizes are toy scale: a worker ant is a bit shorter than the soldier is tall.
export const INSECTS = {
  ant: { name: "Ant", hp: 3, speed: 0.07, climb: 0.05, damage: 6, bite: 0.9, scale: 1, body: "#2b1a12", legs: "#1a100a" },
  fireAnt: { name: "Fire ant", hp: 3, speed: 0.11, climb: 0.075, damage: 5, bite: 0.7, scale: 0.9, body: "#a3301a", legs: "#5c180c" },
  soldierAnt: { name: "Soldier ant", hp: 12, speed: 0.05, climb: 0.035, damage: 14, bite: 1.2, scale: 1.7, body: "#3a2315", legs: "#22150c" },
  // The shell soaks up hits until it breaks off. Shots from behind or below it go straight through.
  beetle: { name: "Beetle", model: "beetle", hp: 8, armor: 12, speed: 0.032, climb: 0.022, damage: 10, bite: 1.2, scale: 1.3, body: "#8a4a22", legs: "#1b130c", shell: "#1f4a35" },
  // Walks for a while, then curls up and rolls, sometimes charging straight at the soldier.
  rolyPoly: {
    name: "Roly poly", plural: "Roly polies", model: "rolyPoly", hp: 6, speed: 0.04, climb: 0.03, damage: 6, bite: 1.0, scale: 1.2,
    rollSpeed: 0.075, chargeSpeed: 0.34, chargeDamage: 20, body: "#6f7378", legs: "#3a3c40", shell: "#4d5157"
  }
};

const HALF_LENGTH = 0.017;
const BITE_RANGE = 0.03;
const SEPARATION = 0.026;
const TURN_RATE = 5;
const PITCH_RATE = 9;
const MAX_ALIVE = 22;
const CORPSE_TIME = 4;
// In model units: hits on the hitbox below this height are under the shell.
const SHELL_LINE = 0.0045;
const DEBRIS_TIME = 3.5;
const BALL_R = 0.0075;
const WINDUP_TIME = 0.75;
// Long enough that a charge from the farthest start distance carries past the soldier.
const CHARGE_TIME = 1.6;
// Share of bugs that prefer the flag over the soldier.
const FLAG_SHARE = 0.5;
// A bug sticks with its preferred target until it's this many times farther than the other one.
const PREFERENCE = 2;

const UP = new THREE.Vector3(0, 1, 0);

export const INSECT_IDS = Object.keys(INSECTS);
// How often the co-op host sends bug snapshots; guests blend across one interval.
export const SNAPSHOT_RATE = 1 / 15;

const DEAD = 1;
const SHELLED = 2;
const FLASHING = 4;
const LUNGING = 8;

// The bugs, and what they're after. `targets` returns the soldiers they can go
// for: [{ id, x, y, z }] (feet positions), fetched once per update. In co-op,
// guests make the bugs with `puppet`: no AI, they follow the host's snapshots,
// and hits are reported through `onHit` / `onBlast` for the host to apply.
export function createInsects(options) {
  const scene = options.scene;
  const terrain = options.terrain;
  const sounds = options.sounds;
  const getTargets = options.targets;
  // Where the local soldier is, for how loud a squish sounds.
  const listener = options.listener;
  const camera = options.camera;
  const puppet = !!options.puppet;
  const onHit = options.onHit || function () {};
  const onBlast = options.onBlast || function () {};
  const onBite = options.onBite || function () {};
  const onKill = options.onKill || function () {};
  // { position, standing } for the flag the bugs raid, or null for none.
  const flag = options.flag || null;
  const aim = { x: 0, y: 0, z: 0, flag: false, id: null };
  let crowd = [];
  let nextId = 1;
  const byId = new Map();

  // The nearest soldier to a bug, or null if every soldier is down.
  function nearest(insect) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < crowd.length; i++) {
      const p = crowd[i];
      const d = Math.hypot(p.x - insect.x, p.y - insect.y, p.z - insect.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // Where this bug is heading: its preferred target (the flag for raiders, else
  // the nearest soldier) unless that's more than PREFERENCE times as far as the
  // other. Points are at bite height.
  function targetOf(insect) {
    const p = nearest(insect);
    const standing = flag && flag.standing;
    let raid = false;
    if (standing && p) {
      const f = flag.position;
      const toPlayer = Math.hypot(p.x - insect.x, p.y - insect.y, p.z - insect.z);
      const toFlag = Math.hypot(f.x - insect.x, f.y - insect.y, f.z - insect.z);
      raid = insect.raider ? toFlag <= toPlayer * PREFERENCE : toPlayer > toFlag * PREFERENCE;
    } else if (standing) {
      raid = true;
    }
    if (raid) {
      aim.x = flag.position.x;
      aim.y = flag.position.y + 0.008;
      aim.z = flag.position.z;
      aim.id = null;
    } else if (p) {
      aim.x = p.x;
      aim.y = p.y + 0.02;
      aim.z = p.z;
      aim.id = p.id;
    } else {
      // Nobody left to chase: mill about where it is.
      aim.x = insect.x + Math.sin(insect.yaw) * 0.05;
      aim.y = insect.y + 1;
      aim.z = insect.z + Math.cos(insect.yaw) * 0.05;
      aim.id = null;
    }
    aim.flag = !!raid;
    return aim;
  }

  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 6);
  rod.translate(0, 0.5, 0);
  const hitGeo = new THREE.BoxGeometry(0.016, 0.014, 0.036);
  hitGeo.translate(0, 0.007, 0);
  const beetleHitGeo = new THREE.BoxGeometry(0.02, 0.014, 0.034);
  beetleHitGeo.translate(0, 0.007, 0);
  const rolyHitGeo = new THREE.BoxGeometry(0.017, 0.015, 0.03);
  rolyHitGeo.translate(0, 0.0075, 0);
  const eyeMat = new THREE.MeshStandardMaterial({ color: "#080605", roughness: 0.2, metalness: 0.2 });
  const scratched = new THREE.Color("#8f9a7c");

  const insects = [];
  const hitboxes = [];
  const debris = [];
  const raycaster = new THREE.Raycaster();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const localPoint = new THREE.Vector3();
  const localDir = new THREE.Vector3();
  const inverse = new THREE.Quaternion();

  function blob(parent, material, x, y, z, sx, sy, sz, shadow) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = !!shadow;
    parent.add(mesh);
    return mesh;
  }

  function segment(parent, material, from, to, radius) {
    a.fromArray(from);
    b.fromArray(to);
    const mesh = new THREE.Mesh(rod, material);
    mesh.position.copy(a);
    mesh.scale.set(radius, a.distanceTo(b), radius);
    mesh.quaternion.setFromUnitVectors(UP, b.sub(a).normalize());
    parent.add(mesh);
    return mesh;
  }

  // An ant built facing +z, centered on its middle, with its feet at y = 0.
  function buildAnt(type) {
    const group = new THREE.Group();
    group.rotation.order = "YXZ";
    const bodyMat = new THREE.MeshStandardMaterial({ color: type.body, roughness: 0.32, metalness: 0.15 });
    const legMat = new THREE.MeshStandardMaterial({ color: type.legs, roughness: 0.5, metalness: 0.1 });

    const body = new THREE.Group();
    group.add(body);
    blob(body, bodyMat, 0, 0.0068, -0.0095, 0.0052, 0.0046, 0.0082, true);
    blob(body, bodyMat, 0, 0.0058, -0.0018, 0.0017, 0.0017, 0.0017);
    blob(body, bodyMat, 0, 0.0062, 0.0025, 0.003, 0.0032, 0.0058, true);
    const head = new THREE.Group();
    head.position.set(0, 0.007, 0.0105);
    body.add(head);
    blob(head, bodyMat, 0, 0, 0, 0.0042, 0.0038, 0.0043, true);
    blob(head, eyeMat, 0.0034, 0.0009, 0.0012, 0.0012, 0.0012, 0.0012);
    blob(head, eyeMat, -0.0034, 0.0009, 0.0012, 0.0012, 0.0012, 0.0012);
    [-1, 1].forEach(function (s) {
      segment(head, legMat, [s * 0.0016, -0.0012, 0.0033], [s * 0.0006, -0.0016, 0.0063], 0.0006);
    });
    const antennae = addAntennae(head, legMat, 1);
    const legs = addLegs(body, legMat, [0.0055, 0.0025, -0.0005], 0.0018, 1);

    const hitbox = new THREE.Mesh(hitGeo);
    hitbox.visible = false;
    group.add(hitbox);
    group.scale.setScalar(type.scale);
    return { group: group, body: body, head: head, legs: legs, antennae: antennae, hitbox: hitbox, materials: [bodyMat, legMat], shell: [] };
  }

  function addAntennae(head, legMat, size) {
    const antennae = [];
    [-1, 1].forEach(function (s) {
      const antenna = new THREE.Group();
      antenna.position.set(s * 0.0015, 0.0028 * size, 0.0023 * size);
      head.add(antenna);
      segment(antenna, legMat, [0, 0, 0], [s * 0.003 * size, 0.0037 * size, 0.0017 * size], 0.00045);
      segment(antenna, legMat, [s * 0.003 * size, 0.0037 * size, 0.0017 * size], [s * 0.0045 * size, 0.0027 * size, 0.0077 * size], 0.00045);
      antennae.push(antenna);
    });
    return antennae;
  }

  // Tripod gait: front and rear legs on one side move with the middle leg on the other.
  function addLegs(body, legMat, rows, hipX, reach, kneeY) {
    const legs = [];
    rows.forEach(function (z, row) {
      const spread = [0.004, 0, -0.0045][row];
      [-1, 1].forEach(function (s) {
        const hip = new THREE.Group();
        hip.position.set(s * hipX, 0.0052, z);
        body.add(hip);
        const knee = [s * 0.0065 * reach, kneeY === undefined ? 0.0035 : kneeY, spread];
        segment(hip, legMat, [0, 0, 0], knee, 0.0005);
        segment(hip, legMat, knee, [s * 0.0105 * reach, -0.0052, spread * 1.6], 0.00042);
        legs.push({ hip: hip, side: s, phase: (row % 2 === 0) === (s > 0) ? 0 : Math.PI });
      });
    });
    return legs;
  }

  // A pill bug facing +z: a walking body of overlapping plates, plus a ball it curls into.
  function buildRolyPoly(type) {
    const group = new THREE.Group();
    group.rotation.order = "YXZ";
    const shellMat = new THREE.MeshStandardMaterial({ color: type.body, roughness: 0.42, metalness: 0.12 });
    const bandMat = new THREE.MeshStandardMaterial({ color: type.shell, roughness: 0.5, metalness: 0.1 });
    const legMat = new THREE.MeshStandardMaterial({ color: type.legs, roughness: 0.6, metalness: 0.05 });

    const body = new THREE.Group();
    group.add(body);
    for (let i = 0; i < 7; i++) {
      const t = (i - 3) / 3.6;
      const z = 0.0105 - i * 0.0034;
      const w = 0.0064 * (1 - t * t * 0.4);
      const h = 0.0044 * (1 - t * t * 0.3);
      blob(body, shellMat, 0, 0.0052, z, w, h, 0.0024, true);
      blob(body, bandMat, 0, 0.0053, z - 0.0017, w * 1.02, h * 1.02, 0.0006);
    }
    [-1, 1].forEach(function (s) {
      blob(body, bandMat, s * 0.0022, 0.0022, -0.0128, 0.0011, 0.0008, 0.0022);
    });
    const head = new THREE.Group();
    head.position.set(0, 0.0042, 0.0135);
    body.add(head);
    blob(head, bandMat, 0, 0, 0, 0.0034, 0.0022, 0.0022, true);
    blob(head, eyeMat, 0.0027, 0.0006, 0.0006, 0.0008, 0.0008, 0.0008);
    blob(head, eyeMat, -0.0027, 0.0006, 0.0006, 0.0008, 0.0008, 0.0008);
    const antennae = addAntennae(head, legMat, 0.9);
    const legs = addLegs(body, legMat, [0.007, 0.0015, -0.004], 0.0034, 0.6, -0.002);

    const ball = new THREE.Group();
    ball.position.y = BALL_R;
    group.add(ball);
    blob(ball, shellMat, 0, 0, 0, BALL_R, BALL_R, BALL_R, true);
    for (let i = 0; i < 6; i++) {
      const seam = blob(ball, bandMat, 0, 0, 0, BALL_R * 1.015, BALL_R * 1.015, 0.0005);
      seam.rotation.x = (i / 6) * Math.PI;
    }
    ball.scale.setScalar(0.001);

    const hitbox = new THREE.Mesh(rolyHitGeo);
    hitbox.visible = false;
    group.add(hitbox);
    group.scale.setScalar(type.scale);
    return {
      group: group, body: body, head: head, legs: legs, antennae: antennae, hitbox: hitbox,
      materials: [shellMat, bandMat, legMat], shell: [], ball: ball
    };
  }

  // A broad, low beetle facing +z. The two wing cases are the armor and can fly off.
  function buildBeetle(type) {
    const group = new THREE.Group();
    group.rotation.order = "YXZ";
    const bodyMat = new THREE.MeshStandardMaterial({ color: type.body, roughness: 0.55, metalness: 0.05 });
    const legMat = new THREE.MeshStandardMaterial({ color: type.legs, roughness: 0.45, metalness: 0.15 });
    const shellMat = new THREE.MeshStandardMaterial({ color: type.shell, roughness: 0.22, metalness: 0.55 });

    const body = new THREE.Group();
    group.add(body);
    blob(body, bodyMat, 0, 0.0064, -0.0045, 0.0062, 0.0036, 0.0098, true);
    for (let i = 0; i < 4; i++) {
      blob(body, bodyMat, 0, 0.0058 - i * 0.0003, -0.0005 - i * 0.004, 0.0058 - i * 0.0006, 0.0006, 0.0016);
    }
    blob(body, shellMat, 0, 0.0074, 0.0072, 0.0058, 0.0038, 0.0042, true);
    const head = new THREE.Group();
    head.position.set(0, 0.0064, 0.0118);
    body.add(head);
    blob(head, shellMat, 0, 0, 0, 0.0034, 0.0027, 0.003, true);
    blob(head, eyeMat, 0.0028, 0.0006, 0.001, 0.001, 0.001, 0.001);
    blob(head, eyeMat, -0.0028, 0.0006, 0.001, 0.001, 0.001, 0.001);
    segment(head, shellMat, [0, 0.0012, 0.0022], [0, 0.0058, 0.0052], 0.0009);
    [-1, 1].forEach(function (s) {
      segment(head, legMat, [s * 0.0013, -0.0012, 0.0026], [s * 0.0004, -0.0014, 0.0048], 0.0006);
    });
    const antennae = addAntennae(head, legMat, 0.7);
    const legs = addLegs(body, legMat, [0.0065, 0.002, -0.0025], 0.0028, 1.05);

    const shell = [];
    [-1, 1].forEach(function (s) {
      const half = new THREE.Group();
      half.position.set(s * 0.0031, 0.0084, -0.0042);
      half.rotation.z = -s * 0.12;
      body.add(half);
      blob(half, shellMat, 0, 0, 0, 0.0036, 0.0042, 0.0104, true);
      blob(half, shellMat, -s * 0.0029, 0.0028, 0, 0.0007, 0.0012, 0.0098);
      shell.push(half);
    });

    const hitbox = new THREE.Mesh(beetleHitGeo);
    hitbox.visible = false;
    group.add(hitbox);
    group.scale.setScalar(type.scale);
    return {
      group: group, body: body, head: head, legs: legs, antennae: antennae, hitbox: hitbox,
      materials: [bodyMat, legMat, shellMat], shell: shell, shellMat: shellMat, shellColor: new THREE.Color(type.shell)
    };
  }

  // In the grass just outside the sandbox wall.
  function spawnPoint() {
    const angle = Math.random() * Math.PI * 2;
    const out = 0.08 + Math.random() * 0.25;
    const rx = SANDBOX.width / 2 + SANDBOX.wall + out;
    const rz = SANDBOX.depth / 2 + SANDBOX.wall + out;
    return { x: Math.cos(angle) * rx, z: Math.sin(angle) * rz };
  }

  // `at` ({ id, x, y, z, yaw }) places a co-op guest's copy of a host bug.
  function spawn(typeId, at) {
    const type = INSECTS[typeId];
    const model = type.model === "beetle" ? buildBeetle(type) : type.model === "rolyPoly" ? buildRolyPoly(type) : buildAnt(type);
    const start = at || spawnPoint();
    const toward = at ? null : nearest(start);
    const insect = Object.assign(model, {
      id: at ? at.id : nextId++,
      type: type,
      typeId: typeId,
      x: start.x,
      z: start.z,
      y: at ? at.y : terrain.heightAt(start.x, start.z),
      yaw: at ? at.yaw : toward ? Math.atan2(toward.x - start.x, toward.z - start.z) : Math.atan2(-start.x, -start.z),
      pitch: 0,
      roll: 0,
      wall: 0,
      mode: "walk",
      hp: type.hp,
      armor: type.armor || 0,
      biteTimer: type.bite * 0.5,
      lunge: 0,
      flash: 0,
      gait: Math.random() * 10,
      wiggle: Math.random() * 10,
      dead: false,
      deadTime: 0,
      fall: 0,
      pose: "walk",
      poseTimer: 2 + Math.random() * 3,
      curl: 0,
      chargeCooldown: 2,
      chargeHit: false,
      raider: !!flag && Math.random() < FLAG_SHARE
    });
    model.hitbox.userData.insect = insect;
    hitboxes.push(model.hitbox);
    insects.push(insect);
    byId.set(insect.id, insect);
    scene.add(model.group);
    place(insect);
    return insect;
  }

  function aliveCount() {
    let n = 0;
    for (let i = 0; i < insects.length; i++) if (!insects[i].dead) n++;
    return n;
  }

  function removeHitbox(insect) {
    const i = hitboxes.indexOf(insect.hitbox);
    if (i >= 0) hitboxes.splice(i, 1);
  }

  function kill(insect) {
    insect.dead = true;
    insect.deadTime = 0;
    insect.fall = 0;
    // Drop off the wall rather than lying half inside it once the body goes flat.
    // Climbing, the wall is ahead; coming down, it is behind.
    if (insect.mode === "climb" || insect.mode === "descend") {
      const clear = (HALF_LENGTH + 0.003) * insect.type.scale * (insect.mode === "climb" ? -1 : 1);
      insect.x += Math.sin(insect.yaw) * clear;
      insect.z += Math.cos(insect.yaw) * clear;
    }
    insect.mode = "walk";
    removeHitbox(insect);
    sounds.squish(Math.max(0.25, Math.min(1, 0.15 / (distanceToListener(insect) + 0.05))), stereoPan(insect.x, insect.z, camera));
    if (!puppet) onKill(insect.typeId);
  }

  function distanceToListener(insect) {
    const p = listener;
    return Math.hypot(insect.x - p.x, insect.y - p.y, insect.z - p.z);
  }

  // Whether the shell takes a hit at `point` travelling along `direction`.
  // Shots that land below the shell line or come from behind get past it.
  function shellBlocks(insect, point, direction) {
    if (insect.armor <= 0) return false;
    if (!point) return true;
    localPoint.copy(point);
    insect.group.worldToLocal(localPoint);
    if (localPoint.y < SHELL_LINE) return false;
    if (direction) {
      inverse.copy(insect.group.quaternion).invert();
      localDir.copy(direction).normalize().applyQuaternion(inverse);
      if (localDir.z > 0.45) return false;
    }
    return true;
  }

  function breakShell(insect) {
    insect.armor = 0;
    sounds.crack(stereoPan(insect.x, insect.z, camera));
    insect.shell.forEach(function (half, i) {
      scene.attach(half);
      const side = i === 0 ? -1 : 1;
      const sx = Math.cos(insect.yaw) * side;
      const sz = -Math.sin(insect.yaw) * side;
      debris.push({
        object: half,
        vx: sx * (0.12 + Math.random() * 0.08),
        vy: 0.3 + Math.random() * 0.15,
        vz: sz * (0.12 + Math.random() * 0.08),
        spin: (Math.random() - 0.5) * 18,
        age: 0,
        resting: false
      });
    });
    insect.shell = [];
  }

  // Knockback only on open ground: shoving a bug on a wall, or into one,
  // would put it over the wall top and it would snap up there.
  function push(insect, amount, direction) {
    if (!direction || insect.mode !== "walk") return;
    const len = Math.hypot(direction.x, direction.z) || 1;
    const shove = 0.003 * amount / insect.type.scale;
    const nx = insect.x + (direction.x / len) * shove;
    const nz = insect.z + (direction.z / len) * shove;
    if (terrain.heightAt(nx, nz, insect.y) > insect.y + 0.008 * insect.type.scale) return;
    insect.x = nx;
    insect.z = nz;
  }

  // Returns "armor", "break", "hit" or "kill" so the weapon can show the right effect.
  // A piercing hit goes straight through any shell.
  function damage(insect, amount, direction, point, pierce) {
    if (insect.dead) return "none";
    if (puppet) {
      // The host decides what the hit did; guess the effect to show meanwhile.
      onHit(insect.id, amount, direction, point, !!pierce);
      const blocked = !pierce && shellBlocks(insect, point, direction);
      if (!blocked) insect.flash = 0.12;
      return blocked ? "armor" : "hit";
    }
    push(insect, amount * 0.6, direction);
    if (!pierce && shellBlocks(insect, point, direction)) {
      insect.armor -= amount;
      const worn = 1 - Math.max(0, insect.armor) / insect.type.armor;
      insect.shellMat.color.lerpColors(insect.shellColor, scratched, worn * 0.7);
      if (insect.armor > 0) return "armor";
      breakShell(insect);
      return "break";
    }
    insect.hp -= amount;
    insect.flash = 0.12;
    if (insect.hp > 0) return "hit";
    kill(insect);
    return "kill";
  }

  function center(insect, out) {
    const s = insect.type.scale;
    return out.set(insect.x, insect.y + 0.007 * s + insect.wall * Math.abs(Math.sin(insect.pitch)) * HALF_LENGTH * s, insect.z);
  }

  function blast(point, radius, amount) {
    if (puppet) {
      onBlast(point, radius, amount);
      return;
    }
    const c = new THREE.Vector3();
    const away = new THREE.Vector3();
    insects.slice().forEach(function (insect) {
      if (insect.dead) return;
      const d = center(insect, c).distanceTo(point);
      if (d > radius) return;
      away.copy(c).sub(point);
      const hit = amount * (1 - (d / radius) * 0.6);
      if (insect.armor > 0) {
        // The shell takes the brunt but some of the blast gets through.
        damage(insect, hit, away, null);
        insect.hp -= hit * 0.4;
        insect.flash = 0.12;
        if (insect.hp <= 0) kill(insect);
      } else {
        damage(insect, hit, away, c);
      }
    });
  }

  function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const piece = debris[i];
      const o = piece.object;
      piece.age += dt;
      if (!piece.resting) {
        piece.vy -= 2.5 * dt;
        o.position.x += piece.vx * dt;
        o.position.y += piece.vy * dt;
        o.position.z += piece.vz * dt;
        o.rotation.x += piece.spin * dt;
        o.rotation.z += piece.spin * 0.6 * dt;
        const ground = terrain.heightAt(o.position.x, o.position.z, o.position.y) + 0.003;
        if (o.position.y <= ground && piece.vy < 0) {
          o.position.y = ground;
          piece.resting = true;
        }
      }
      if (piece.age > DEBRIS_TIME - 0.6) o.position.y -= dt * 0.01;
      if (piece.age >= DEBRIS_TIME) {
        scene.remove(o);
        debris.splice(i, 1);
      }
    }
  }

  function hitTest(origin, direction, far) {
    if (!hitboxes.length) return null;
    raycaster.set(origin, direction);
    raycaster.far = far;
    const hits = raycaster.intersectObjects(hitboxes, false);
    if (!hits.length) return null;
    return { point: hits[0].point, distance: hits[0].distance, insect: hits[0].object.userData.insect };
  }

  function place(insect) {
    const s = insect.type.scale;
    if (insect.ball) {
      const c = insect.curl;
      insect.body.scale.setScalar(Math.max(0.001, 1 - c));
      insect.ball.scale.setScalar(Math.max(0.001, c));
    }
    const lift = insect.wall * Math.abs(Math.sin(insect.pitch)) * HALF_LENGTH * s;
    insect.group.rotation.set(insect.pitch, insect.yaw, insect.roll);
    insect.group.position.set(insect.x, insect.y + lift, insect.z);
    if (!insect.dead) {
      // Hover a touch off the surface, along the body's own up direction.
      a.set(0, 1, 0).applyQuaternion(insect.group.quaternion);
      insect.group.position.addScaledVector(a, (1 - insect.wall) * 0.0015 * s);
    }
    insect.group.updateMatrixWorld(true);
  }

  function turnToward(insect, target, dt) {
    let diff = target - insect.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    insect.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, diff));
  }

  function animate(insect, dt, moved) {
    insect.gait += moved * 900 / insect.type.scale;
    insect.wiggle += dt;
    const stride = moved > 0 ? 0.45 : 0;
    insect.legs.forEach(function (leg) {
      const t = insect.gait + leg.phase;
      leg.hip.rotation.y = Math.sin(t) * stride;
      leg.hip.rotation.z = leg.side * Math.max(0, Math.cos(t)) * stride * 0.5;
    });
    insect.antennae.forEach(function (antenna, i) {
      antenna.rotation.x = Math.sin(insect.wiggle * 7 + i * 1.7) * 0.25;
      antenna.rotation.y = Math.sin(insect.wiggle * 5.3 + i) * 0.2;
    });
    const lunge = insect.lunge > 0 ? Math.sin((1 - insect.lunge / 0.25) * Math.PI) : 0;
    insect.head.rotation.x = lunge * 0.5;
    insect.body.position.z = lunge * 0.004;
    const glow = insect.flash > 0 ? insect.flash / 0.12 : 0;
    insect.materials.forEach(function (m) {
      m.emissive.setRGB(glow * 0.7, glow * 0.7, glow * 0.55);
    });
  }

  // The tilt of the ground under a bug's body. Samples across a ledge (the wall it
  // just climbed, or a drop it is stepping off) count as level, so a bug at the edge
  // of a wall lies flat instead of tipping up against it.
  function groundUnder(insect) {
    const s = insect.type.scale;
    const span = HALF_LENGTH * s * 0.8;
    const fx = Math.sin(insect.yaw);
    const fz = Math.cos(insect.yaw);
    const ground = terrain.heightAt(insect.x, insect.z, insect.y);
    const ledge = 0.02 * s;
    function sample(dx, dz) {
      const h = terrain.heightAt(insect.x + dx, insect.z + dz, insect.y);
      return Math.abs(h - ground) > ledge ? ground : h;
    }
    const front = sample(fx * span, fz * span);
    const back = sample(-fx * span, -fz * span);
    const right = sample(fz * span * 0.6, -fx * span * 0.6);
    const left = sample(-fz * span * 0.6, fx * span * 0.6);
    return {
      ground: ground,
      pitch: -Math.atan2(front - back, span * 2),
      roll: Math.atan2(right - left, span * 1.2),
      // In a dip the ends of a tilted body would sink, so rest on the higher of the samples.
      rest: Math.max((front + back) / 2, (left + right) / 2)
    };
  }

  function updateCorpse(insect, dt) {
    insect.deadTime += dt;
    const s = insect.type.scale;
    const under = groundUnder(insect);
    const ground = under.ground;
    const pitch = under.pitch;
    const roll = under.roll;
    insect.pitch += (pitch - insect.pitch) * Math.min(1, dt * PITCH_RATE);
    // Roly polies curl up when they die; everything else ends up on its back.
    const flip = insect.ball ? 0 : Math.PI;
    insect.roll += (flip + roll - insect.roll) * Math.min(1, dt * 10);
    insect.wall += (0 - insect.wall) * Math.min(1, dt * PITCH_RATE);
    if (insect.ball) insect.curl += (1 - insect.curl) * Math.min(1, dt * 12);
    // On its back, the body hangs below the feet plane.
    const sink = Math.max(0, insect.deadTime - (CORPSE_TIME - 1)) * 0.02;
    const lying = insect.ball ? 0 : insect.shell.length ? 0.0135 : 0.012;
    const rest = ground + lying * s - sink;
    if (insect.y > rest) {
      insect.fall += 2.5 * dt;
      insect.y = Math.max(rest, insect.y - insect.fall * dt);
    } else {
      insect.fall = 0;
      insect.y = rest;
    }
    insect.flash = Math.max(0, insect.flash - dt);
    animate(insect, dt, 0);
    insect.legs.forEach(function (leg) {
      leg.hip.rotation.y = Math.sin(insect.deadTime * 40 + leg.phase) * Math.max(0, 0.4 - insect.deadTime);
      leg.hip.rotation.z = -leg.side * 0.6;
    });
    place(insect);
    if (insect.deadTime >= CORPSE_TIME) {
      scene.remove(insect.group);
      insect.materials.forEach(function (m) { m.dispose(); });
      insects.splice(insects.indexOf(insect), 1);
      byId.delete(insect.id);
    }
  }

  // Rolls the ball along `yaw`. Returns false if a step too tall to roll up is in the way.
  function rollAlong(insect, speed, dt) {
    const s = insect.type.scale;
    const r = BALL_R * s;
    const fx = Math.sin(insect.yaw);
    const fz = Math.cos(insect.yaw);
    const ahead = terrain.heightAt(insect.x + fx * (r + 0.003), insect.z + fz * (r + 0.003), insect.y);
    if (ahead > insect.y + 0.008 * s) return false;
    const step = speed * dt;
    insect.x += fx * step;
    insect.z += fz * step;
    const ground = terrain.heightAt(insect.x, insect.z, insect.y);
    if (ground >= insect.y) {
      insect.y = ground;
      insect.fall = 0;
    } else {
      insect.fall += 2.5 * dt;
      insect.y = Math.max(ground, insect.y - insect.fall * dt);
    }
    insect.ball.rotation.x += step / r;
    return true;
  }

  function uncurl(insect) {
    insect.pose = "walk";
    insect.poseTimer = 2.5 + Math.random() * 3;
  }

  // Roly poly moods on top of the shared walking code. Returns true when it
  // handled this frame itself (curled up), false to walk like the others.
  function updateRolyPoly(insect, dt) {
    const type = insect.type;
    const s = type.scale;
    const p = nearest(insect) || { id: null, x: insect.x, y: insect.y + 1, z: insect.z };
    insect.curl += ((insect.pose === "walk" ? 0 : 1) - insect.curl) * Math.min(1, dt * 12);
    insect.chargeCooldown -= dt;
    insect.poseTimer -= dt;

    if (insect.pose === "walk") {
      if (insect.poseTimer <= 0 && insect.mode === "walk") {
        insect.pose = "ball";
        insect.poseTimer = 2.5 + Math.random() * 2.5;
      } else {
        return false;
      }
    }

    insect.flash = Math.max(0, insect.flash - dt);
    insect.lunge = 0;
    insect.pitch += (0 - insect.pitch) * Math.min(1, dt * PITCH_RATE);
    insect.roll += (0 - insect.roll) * Math.min(1, dt * PITCH_RATE);
    insect.wall += (0 - insect.wall) * Math.min(1, dt * PITCH_RATE);
    const goal = targetOf(insect);
    const gx = goal.x - insect.x;
    const gz = goal.z - insect.z;
    const dx = p.x - insect.x;
    const dz = p.z - insect.z;
    const flat = Math.hypot(dx, dz);
    const level = Math.abs(p.y - insect.y) < 0.03;

    if (insect.pose === "ball") {
      turnToward(insect, Math.atan2(gx, gz), dt);
      if (!goal.flag && insect.chargeCooldown <= 0 && level && flat > 0.1 && flat < 0.4) {
        insect.pose = "windup";
        insect.poseTimer = WINDUP_TIME;
        sounds.rev(stereoPan(insect.x, insect.z, camera));
      } else if (Math.hypot(gx, gz) < 0.05 || insect.poseTimer <= 0 || !rollAlong(insect, type.rollSpeed, dt)) {
        // Close enough to bite, bored of rolling, or a wall to climb: back on its legs.
        uncurl(insect);
      }
    } else if (insect.pose === "windup") {
      // Spinning in place, lining up on the soldier.
      insect.yaw = Math.atan2(dx, dz);
      insect.ball.rotation.x += dt * 45 * (1 - insect.poseTimer / WINDUP_TIME);
      if (insect.poseTimer <= 0) {
        insect.pose = "charge";
        insect.poseTimer = CHARGE_TIME;
        insect.chargeHit = false;
      }
    } else if (insect.pose === "charge") {
      const r = BALL_R * s;
      if (!rollAlong(insect, type.chargeSpeed, dt)) {
        sounds.thunk(1, stereoPan(insect.x, insect.z, camera));
        insect.pose = "stunned";
        insect.poseTimer = 1.2;
      } else if (!insect.chargeHit) {
        const reach = Math.hypot(dx, insect.y + r - (p.y + 0.02), dz);
        if (reach < r + 0.014) {
          insect.chargeHit = true;
          onBite(type.chargeDamage, insect, "player", p.id, true);
        }
      }
      if (insect.pose === "charge" && insect.poseTimer <= 0) {
        insect.pose = "stunned";
        insect.poseTimer = 0.6;
      }
    } else if (insect.pose === "stunned") {
      insect.ball.rotation.z = Math.sin(insect.poseTimer * 30) * 0.15 * insect.poseTimer;
      if (insect.poseTimer <= 0) {
        insect.ball.rotation.z = 0;
        insect.chargeCooldown = 3.5 + Math.random() * 3;
        uncurl(insect);
      }
    }

    animate(insect, dt, 0);
    place(insect);
    return true;
  }

  function updateInsect(insect, dt) {
    if (insect.ball && updateRolyPoly(insect, dt)) return;
    const type = insect.type;
    const s = type.scale;
    const p = targetOf(insect);
    insect.flash = Math.max(0, insect.flash - dt);
    insect.lunge = Math.max(0, insect.lunge - dt);

    let tx = p.x - insect.x;
    let tz = p.z - insect.z;
    const flat = Math.hypot(tx, tz) || 1;
    tx /= flat;
    tz /= flat;
    for (let i = 0; i < insects.length; i++) {
      const other = insects[i];
      if (other === insect || other.dead) continue;
      const dx = insect.x - other.x;
      const dz = insect.z - other.z;
      const d = Math.hypot(dx, dz);
      const room = SEPARATION * (s + other.type.scale) * 0.5;
      if (d > 0 && d < room) {
        tx += (dx / d) * (room - d) / room * 1.5;
        tz += (dz / d) * (room - d) / room * 1.5;
      }
    }
    if (insect.mode === "walk") turnToward(insect, Math.atan2(tx, tz), dt);

    const fx = Math.sin(insect.yaw);
    const fz = Math.cos(insect.yaw);
    const headX = insect.x + fx * HALF_LENGTH * s;
    const headZ = insect.z + fz * HALF_LENGTH * s;
    const reach = Math.hypot(headX - p.x, insect.y + 0.007 * s - p.y, headZ - p.z);
    let moved = 0;
    let targetPitch = 0;
    let targetRoll = 0;
    let slopeCos = 1;
    let rest = 0;

    if (insect.mode === "walk") {
      const ground = groundUnder(insect);
      targetPitch = ground.pitch;
      targetRoll = ground.roll;
      slopeCos = Math.max(0.5, Math.cos(ground.pitch));
      rest = ground.rest;
    }

    if (insect.mode === "walk" && reach < BITE_RANGE * s) {
      insect.biteTimer -= dt;
      if (insect.biteTimer <= 0) {
        insect.biteTimer = type.bite;
        insect.lunge = 0.25;
        sounds.bite(stereoPan(insect.x, insect.z, camera));
        onBite(type.damage, insect, p.flag ? "flag" : "player", p.id, false);
      }
    } else if (insect.mode === "walk") {
      insect.biteTimer = Math.min(insect.biteTimer, type.bite * 0.6);
      const ahead = HALF_LENGTH * s + 0.004;
      const aheadH = terrain.heightAt(insect.x + fx * ahead, insect.z + fz * ahead, insect.y);
      // Only near-vertical steps need a wall climb; anything gentler is walked up.
      if (aheadH > insect.y + 0.03 * s) {
        insect.mode = "climb";
      } else {
        const step = type.speed * dt * slopeCos;
        const nx = insect.x + fx * step;
        const nz = insect.z + fz * step;
        const ground = terrain.heightAt(nx, nz, insect.y);
        insect.x = nx;
        insect.z = nz;
        moved = step;
        // Capped so a ledge just behind the ant (like the wall it came down) doesn't pull it back up.
        const target = ground + Math.max(0, Math.min(rest - ground, 0.004 * s));
        if (ground < insect.y - 0.01 * s) insect.mode = "descend";
        else if (target > insect.y) insect.y = target;
        else insect.y += (target - insect.y) * Math.min(1, dt * 25);
      }
    }

    if (insect.mode === "climb") {
      targetPitch = -Math.PI / 2;
      const ahead = HALF_LENGTH * s + 0.004;
      const top = terrain.heightAt(insect.x + fx * ahead, insect.z + fz * ahead, insect.y);
      insect.y += type.climb * dt;
      moved = type.climb * dt;
      if (insect.y >= top) {
        insect.y = top;
        insect.x += fx * ahead;
        insect.z += fz * ahead;
        insect.mode = "walk";
      }
    } else if (insect.mode === "descend") {
      targetPitch = Math.PI / 2;
      const ground = terrain.heightAt(insect.x, insect.z, insect.y);
      insect.y -= type.climb * 1.6 * dt;
      moved = type.climb * 1.6 * dt;
      if (insect.y <= ground) {
        insect.y = ground;
        insect.mode = "walk";
      }
    }

    insect.pitch += (targetPitch - insect.pitch) * Math.min(1, dt * PITCH_RATE);
    insect.roll += (targetRoll - insect.roll) * Math.min(1, dt * PITCH_RATE);
    insect.wall += ((insect.mode === "walk" ? 0 : 1) - insect.wall) * Math.min(1, dt * PITCH_RATE);
    animate(insect, dt, moved);
    place(insect);
  }

  function update(dt) {
    if (!puppet) crowd = getTargets ? getTargets() : [];
    updateDebris(dt);
    for (let i = insects.length - 1; i >= 0; i--) {
      const insect = insects[i];
      if (insect.dead) updateCorpse(insect, dt);
      else if (puppet) updatePuppet(insect, dt);
      else updateInsect(insect, dt);
    }
  }

  const round = (v, k) => Math.round(v * k) / k;

  // Co-op host: every bug, compact enough to send ~15 times a second.
  // [id, type, x, y, z, yaw, pitch, roll, wall, curl, 0, flags]
  function snapshot() {
    return insects.map(function (insect) {
      let flags = 0;
      if (insect.dead) flags |= DEAD;
      if (insect.armor > 0) flags |= SHELLED;
      if (insect.flash > 0) flags |= FLASHING;
      if (insect.lunge > 0) flags |= LUNGING;
      return [
        insect.id, INSECT_IDS.indexOf(insect.typeId),
        round(insect.x, 1e4), round(insect.y, 1e4), round(insect.z, 1e4),
        round(insect.yaw, 1e3), round(insect.pitch, 1e3), round(insect.roll, 1e3),
        round(insect.wall, 1e2), round(insect.curl, 1e2),
        0,
        flags
      ];
    });
  }

  // Co-op guest: follow the host's latest snapshot.
  function applySnapshot(rows) {
    const seen = new Set();
    rows.forEach(function (row) {
      const id = row[0];
      seen.add(id);
      let insect = byId.get(id);
      if (!insect) {
        // A bug that died before we ever saw it isn't worth showing.
        if (row[11] & DEAD) return;
        insect = spawn(INSECT_IDS[row[1]], { id: id, x: row[2], y: row[3], z: row[4], yaw: row[5] });
        insect.pitch = row[6];
        insect.roll = row[7];
        insect.target = row;
      }
      if (insect.dead) return;
      insect.from = [insect.x, insect.y, insect.z, insect.yaw, insect.pitch, insect.roll, insect.wall, insect.curl];
      insect.target = row;
      insect.blend = 0;
      const flags = row[11];
      if (!(flags & SHELLED) && insect.armor > 0 && insect.shell) breakShell(insect);
      if (flags & FLASHING) insect.flash = Math.max(insect.flash, 0.08);
      if ((flags & LUNGING) && insect.lunge <= 0) insect.lunge = 0.25;
      if (flags & DEAD) kill(insect);
    });
    // Gone from the host without dying here: its corpse already finished there.
    insects.slice().forEach(function (insect) {
      if (!seen.has(insect.id) && !insect.dead) kill(insect);
    });
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    return a + d * t;
  }

  function updatePuppet(insect, dt) {
    const to = insect.target;
    const from = insect.from;
    insect.flash = Math.max(0, insect.flash - dt);
    insect.lunge = Math.max(0, insect.lunge - dt);
    if (!to) return;
    let moved = 0;
    if (from) {
      insect.blend = Math.min(1, insect.blend + dt / SNAPSHOT_RATE);
      const t = insect.blend;
      const x = from[0] + (to[2] - from[0]) * t;
      const y = from[1] + (to[3] - from[1]) * t;
      const z = from[2] + (to[4] - from[2]) * t;
      moved = Math.hypot(x - insect.x, y - insect.y, z - insect.z);
      insect.x = x;
      insect.y = y;
      insect.z = z;
      insect.yaw = lerpAngle(from[3], to[5], t);
      insect.pitch = lerpAngle(from[4], to[6], t);
      insect.roll = lerpAngle(from[5], to[7], t);
      insect.wall = from[6] + (to[8] - from[6]) * t;
      insect.curl = from[7] + (to[9] - from[7]) * t;
      if (insect.ball && insect.curl > 0.5) insect.ball.rotation.x += moved / (BALL_R * insect.type.scale);
    }
    // Curled up, the legs are tucked away; rolling shows on the ball instead.
    animate(insect, dt, insect.curl > 0.5 ? 0 : moved);
    place(insect);
  }

  // Co-op host: a hit a guest landed on bug `id`.
  function hitById(id, amount, direction, point, pierce) {
    const insect = byId.get(id);
    if (!insect) return "none";
    return damage(insect, amount, direction, point, pierce);
  }

  function clear() {
    insects.slice().forEach(function (insect) {
      scene.remove(insect.group);
      insect.materials.forEach(function (m) { m.dispose(); });
    });
    debris.forEach(function (piece) { scene.remove(piece.object); });
    debris.length = 0;
    insects.length = 0;
    hitboxes.length = 0;
    byId.clear();
  }

  function dispose() {
    clear();
    sphere.dispose();
    rod.dispose();
    hitGeo.dispose();
    beetleHitGeo.dispose();
    rolyHitGeo.dispose();
    eyeMat.dispose();
  }

  return {
    spawn: spawn,
    update: update,
    aliveCount: aliveCount,
    canSpawn: function () { return aliveCount() < MAX_ALIVE; },
    // World-space center of one bug, or null once it has died.
    centerOf: function (insect) {
      return insect && !insect.dead ? center(insect, new THREE.Vector3()) : null;
    },
    // World-space centers of the living bugs.
    living: function () {
      return insects.filter(function (insect) { return !insect.dead; }).map(function (insect) {
        return center(insect, new THREE.Vector3());
      });
    },
    hitTest: hitTest,
    damage: damage,
    blast: blast,
    snapshot: snapshot,
    applySnapshot: applySnapshot,
    hitById: hitById,
    find: function (id) { return byId.get(id) || null; },
    clear: clear,
    dispose: dispose
  };
}
