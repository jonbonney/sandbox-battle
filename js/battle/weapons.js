import * as THREE from "three";
import { SANDBOX } from "../build/sandbox.js?v=flag57";
import { drawToon } from "../build/toon.js?v=toon17";
import { createSounds, stereoPan } from "./sounds.js?v=foot12";
import { createViewModels } from "./viewmodels.js?v=arsenal21";
import { FLAG_HOLD } from "./flag-hold.js?v=flag7";
import { createEffects } from "./effects.js?v=mp32";

const RANGE = 14;
const SWITCH_TIME = 0.32;
const ROCKET_SPEED = 1.4;
const ROCKET_LIFE = 8;
const BAT_REACH = 0.04;
const BAT_SWING = 0.62;

function ease(t) {
  return t * t * (3 - 2 * t);
}

function linear(t) {
  return t;
}

function easeIn(t) {
  return t * t;
}

function easeOut(t) {
  return 1 - (1 - t) * (1 - t);
}

function round(v) {
  return Math.round(v * 10000) / 10000;
}

// Bat swing keyframes: where the bat's tip points in view space, plus the hands' offset.
// Raise over the right shoulder, chop down to a dead stop in front of the chest,
// rebound a little off the impact, then lift back to rest. No follow-through.
function swingKey(at, dir, x, y, z, roll, curve) {
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dir[0], dir[1], dir[2]).normalize());
  return { at: at, quat: quat, x: x, y: y, z: z, roll: roll, curve: curve };
}

const SWING_KEYS = [
  swingKey(0, [0.3, 0.94, 0.14], 0, 0, 0, 0, linear),
  swingKey(0.3, [0.45, 0.8, 0.4], 0.04, 0.1, 0.06, 0.12, ease),
  swingKey(0.42, [-0.35, -0.05, -1], -0.22, 0.1, -0.08, -0.08, easeIn),
  swingKey(0.52, [-0.3, 0.12, -1], -0.2, 0.11, -0.05, -0.05, easeOut),
  swingKey(1, [0.3, 0.94, 0.14], 0, 0, 0, 0, ease)
];
const BAT_WHOOSH_AT = BAT_SWING * 0.3;
const BAT_HIT_AT = BAT_SWING * 0.42;

// dig: radius of packed sand each hit knocks out (the rocket blows a full crater instead).
export const WEAPONS = [
  { id: "mg", name: "Machine gun", magSize: 30, reserve: 90, interval: 0.095, reload: 1.7, auto: true, spread: 0.006, kick: 0.0055, dig: 0.007 },
  { id: "shotgun", name: "Shotgun", magSize: 6, reserve: 24, interval: 0.8, reload: 2.2, spread: 0.07, pellets: 9, kick: 0.03, dig: 0.0055 },
  { id: "rocket", name: "Rocket launcher", magSize: 1, reserve: 6, interval: 0.6, reload: 2.4, kick: 0.02 },
  { id: "ray", name: "Ray gun", magSize: 20, reserve: Infinity, interval: 0.2, reload: 1.4, auto: true, spread: 0.002, kick: 0.003, dig: 0.008 },
  { id: "bat", name: "Bat", melee: true, interval: 0.7, dig: 0.011 },
  { id: "medkit", name: "Medkit", heal: true, interval: 1, amount: 20 },
  { id: "frag", name: "Frag grenade", magSize: 1, reserve: 2, interval: 0.7, reload: 0.55, thrown: true, kick: 0.012 },
  { id: "smoke", name: "Smoke grenade", magSize: 1, reserve: 2, interval: 0.7, reload: 0.55, thrown: true, kick: 0.008 }
];
const THROW_SPEED = 0.64;
const THROW_LIFT = 0.42;
const NADE_GRAVITY = 1.1;
const FRAG_FUSE = 2.3;
const SMOKE_FUSE = 1.45;
const FRAG_RADIUS = 0.085;
const SMOKE_RADIUS = 0.099;
const SMOKE_LIFE = 60;
const HEAL_TIME = 1;

export function createArsenal(options) {
  const camera = options.camera;
  const scene = options.scene;
  const targets = options.targets;
  const player = options.player;
  const onAmmo = options.onAmmo || function () {};
  const onSelect = options.onSelect || function () {};
  const enemies = options.enemies || null;
  // Blows a hole at a rocket impact; returns true if it cut into packed sand.
  const carve = options.carve || function () { return false; };
  const craterRadius = options.craterRadius || 0;
  // Knocks a small hole where a shot or swing hits; returns true if it cut into packed sand.
  const digSand = options.dig || function () { return false; };

  function dig(point, radius) {
    if (!digSand(point, radius)) return false;
    effects.clearMarks(point, radius * 1.3);
    return true;
  }
  // Each shot or swing, and each blast that didn't dig a crater, for teammates to see.
  const onShot = options.onShot || function () {};
  const onBoom = options.onBoom || function () {};
  const onSmoke = options.onSmoke || function () {};
  const splashSelf = options.splashSelf || function () {};
  // Teammate under the crosshair, or null to heal yourself.
  const healTarget = options.healTarget || function () { return null; };
  const onHeal = options.onHeal || function () {};
  const onHealProgress = options.onHealProgress || function () {};
  const onReloadProgress = options.onReloadProgress || function () {};

  const view = createViewModels();
  const effects = createEffects(scene);
  const ownSounds = !options.sounds;
  const sounds = options.sounds || createSounds();
  const bugColor = new THREE.Color("#a8b83c");
  const shellColor = new THREE.Color("#fff0c2");
  const raycaster = new THREE.Raycaster();
  const aim = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  const target = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const sandColor = new THREE.Color("#f0cf94");
  const woodColor = new THREE.Color("#c99358");
  const grassColor = new THREE.Color("#6c9a45");
  const rayColor = new THREE.Color("#6dfff0");

  const ammo = WEAPONS.map(function (w) {
    return { mag: w.magSize || 0, reserve: w.reserve || 0 };
  });
  const kit = [];
  function setKit(ids) {
    const next = (ids && ids.length ? ids : ["mg", "shotgun", "bat", "medkit", "frag"]).map(function (id) {
      return WEAPONS.findIndex(function (w) { return w.id === id; });
    }).filter(function (index) { return index >= 0; });
    kit.length = 0;
    (next.length ? next : [0]).forEach(function (index) { kit.push(index); });
  }
  setKit(options.kit);
  function allowed(index) {
    return kit.indexOf(index) >= 0;
  }
  let current = kit[0];
  let pending = current;
  let switching = 0;
  let reloading = 0;
  let cooldown = 0;
  let triggerHeld = false;
  let enabled = false;
  // A flag in both hands: the weapon is put away and the pole is held up instead.
  let holding = false;
  let holdTime = 0;
  let recoil = 0;
  let flashTime = 0;
  let pumpTime = 0;
  let swingTime = -1;
  let swingHit = false;
  let swingWhoosh = false;
  let healing = false;
  let healTime = 0;
  let healWho = null;
  // Grenades start on the current overhand toss. Underhand is half strength.
  let overhand = true;

  const muzzleLight = new THREE.PointLight("#ffcf7a", 0, 0.5, 2);
  scene.add(muzzleLight);

  const rocketBody = new THREE.CylinderGeometry(0.0016, 0.0016, 0.009, 10);
  const rocketNose = new THREE.ConeGeometry(0.0016, 0.004, 10);
  rocketNose.translate(0, 0.0065, 0);
  const rocketPaint = new THREE.MeshStandardMaterial({ color: "#56702c", roughness: 0.5 });
  const rocketTip = new THREE.MeshStandardMaterial({ color: "#d8392b", roughness: 0.45 });
  const rockets = [];
  const grenades = [];
  const clouds = [];
  const nadeGeo = new THREE.SphereGeometry(0.0042, 12, 10);
  const fragMat = new THREE.MeshStandardMaterial({ color: "#3f4a28", roughness: 0.55 });
  const smokeMat = new THREE.MeshStandardMaterial({ color: "#8d9398", roughness: 0.5 });
  const cloudMat = new THREE.MeshLambertMaterial({ color: "#d5d8dc", transparent: true, opacity: 0.55, depthWrite: false });
  const veil = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#c8ccd0", transparent: true, opacity: 0, side: THREE.BackSide, depthWrite: false })
  );
  veil.visible = false;
  veil.renderOrder = 2;
  veil.userData.outlineOccluder = true;
  scene.add(veil);
  const ARC_BEADS = 36;
  const ARC_START = 0.2;
  const ARC_NEAR = 0.05;
  const beadGeo = new THREE.SphereGeometry(0.0042, 10, 8);
  const endGeo = new THREE.SphereGeometry(0.008, 12, 10);
  const beadMat = new THREE.MeshBasicMaterial({ color: "#ffe27a" });
  const arcBeads = [];
  for (let i = 0; i < ARC_BEADS; i++) {
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.visible = false;
    bead.frustumCulled = false;
    bead.renderOrder = 3;
    scene.add(bead);
    arcBeads.push(bead);
  }
  const arcEnd = new THREE.Mesh(endGeo, beadMat);
  arcEnd.visible = false;
  arcEnd.frustumCulled = false;
  arcEnd.renderOrder = 3;
  scene.add(arcEnd);

  function weapon() {
    return WEAPONS[current];
  }

  function report() {
    const w = weapon();
    const a = ammo[current];
    onAmmo({ name: w.name, melee: !!w.melee || !!w.heal, heal: !!w.heal, thrown: !!w.thrown, overhand: overhand, mag: a.mag, magSize: w.magSize || 0, reserve: a.reserve, reloading: reloading > 0 });
  }

  function setRunBlocked(blocked) {
    if (player.setRunBlocked) player.setRunBlocked(blocked);
  }

  function cancelHeal() {
    if (!healing && healTime <= 0) {
      onHealProgress(null);
      setRunBlocked(false);
      return;
    }
    healing = false;
    healTime = 0;
    healWho = null;
    onHealProgress(null);
    setRunBlocked(false);
  }

  function beginHeal() {
    healing = true;
    healTime = 0;
    healWho = healTarget();
    onHealProgress(0);
    setRunBlocked(true);
  }

  // Shift turns 1–5 into symbols, so read the digit key itself.
  function weaponSlot(event) {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code || "");
    if (digit) return Number(digit[1]);
    const shifted = { "!": 1, "@": 2, "#": 3, "$": 4, "%": 5, "^": 6, "&": 7, "*": 8 };
    if (shifted[event.key]) return shifted[event.key];
    const slot = Number(event.key);
    return slot >= 1 ? slot : 0;
  }

  function isShown(object) {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false;
    }
    return true;
  }

  // Nearest thing along the ray: the world, or an insect (returned with `insect` set).
  function cast(origin, direction, far) {
    raycaster.set(origin, direction);
    raycaster.far = far;
    let found = null;
    const hits = raycaster.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      if (isShown(hits[i].object)) {
        found = hits[i];
        break;
      }
    }
    if (enemies) {
      const bug = enemies.hitTest(origin, direction, far);
      if (bug && (!found || bug.distance < found.distance)) return bug;
    }
    return found;
  }

  let lastClank = 0;

  // Ichor for soft hits, sparks and a clank when a shell soaks it up.
  function hitBug(hit, direction, amount, puffs, speed, pierce) {
    const result = enemies.damage(hit.insect, amount, direction, hit.point, pierce);
    normal.copy(direction).negate();
    if (result === "armor" || result === "break") {
      effects.impact(hit.point, normal, shellColor, Math.ceil(puffs * 0.6), (speed || 0.8) * 1.4);
      const now = performance.now();
      if (result === "armor" && now - lastClank > 45) {
        lastClank = now;
        sounds.clank(stereoPan(hit.point.x, hit.point.z, camera));
      }
    } else {
      effects.impact(hit.point, normal, hit.insect.color || bugColor, puffs, speed || 0.8);
    }
  }

  function hitNormal(hit, direction) {
    normal.set(0, 1, 0);
    if (hit.insect) normal.copy(direction).negate();
    else if (hit.face) normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    if (normal.dot(direction) > 0) normal.negate();
    return normal;
  }

  function surfaceColor(point) {
    const inBox = Math.abs(point.x) <= SANDBOX.width / 2 && Math.abs(point.z) <= SANDBOX.depth / 2;
    if (inBox && point.y > SANDBOX.sandY - 0.02) return sandColor;
    if (point.y < 0.002) return grassColor;
    return woodColor;
  }

  function spreadDir(spread) {
    camera.getWorldDirection(aim);
    aim.x += (Math.random() - 0.5) * spread;
    aim.y += (Math.random() - 0.5) * spread;
    aim.z += (Math.random() - 0.5) * spread;
    return aim.normalize();
  }

  // Where a shot ended, as [x, y, z, what]: 0 nothing, 1 the world, 2 a bug.
  function shotEnd(point, what) {
    return [round(point.x), round(point.y), round(point.z), what];
  }

  function bullet(spread, puffCount, markSize, power) {
    const dir = spreadDir(spread);
    const hit = cast(camera.position, dir, RANGE);
    if (!hit) return shotEnd(target.copy(camera.position).addScaledVector(dir, RANGE), 0);
    if (hit.insect) {
      hitBug(hit, dir, power, puffCount);
      return shotEnd(hit.point, 2);
    }
    const n = hitNormal(hit, dir);
    if (!dig(hit.point, weapon().dig)) effects.mark(hit.point, n, markSize);
    effects.impact(hit.point, n, surfaceColor(hit.point), puffCount);
    return shotEnd(hit.point, 1);
  }

  // The muzzle sits low and right, so aim projectiles at whatever the crosshair is on.
  function aimFromMuzzle() {
    camera.localToWorld(muzzle.set(0.007, -0.007, -0.02));
    const dir = spreadDir(weapon().spread || 0);
    const hit = cast(camera.position, dir, RANGE);
    if (hit) target.copy(hit.point);
    else target.copy(camera.position).addScaledVector(dir, RANGE);
    return hit;
  }

  function fireRocket() {
    aimFromMuzzle();
    const dir = target.clone().sub(muzzle).normalize();
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(rocketBody, rocketPaint);
    const nose = new THREE.Mesh(rocketNose, rocketTip);
    body.castShadow = nose.castShadow = true;
    mesh.add(body, nose);
    mesh.position.copy(muzzle);
    mesh.quaternion.setFromUnitVectors(up, dir);
    scene.add(mesh);
    rockets.push({ mesh: mesh, dir: dir, life: ROCKET_LIFE, smoke: 0 });
    sounds.launch();
    return shotEnd(target, 0);
  }

  function explode(point, n, onBug) {
    const holed = carve(point);
    blastEffects(point, n, holed);
    if (!holed) onBoom(point, n);
    if (!holed && !onBug) effects.mark(point, n, 7);
    if (enemies) enemies.blast(point, 0.09, 9);
  }

  // The flash, crater cleanup, boom and camera shake of a blast, with no damage:
  // also used for a teammate's rocket.
  function blastEffects(point, n, holed) {
    effects.explode(point, n || up, surfaceColor(point));
    if (holed) effects.clearMarks(point, craterRadius);
    const distance = point.distanceTo(camera.position);
    sounds.explode(Math.max(0.15, Math.min(1, 0.4 / (distance + 0.1))), stereoPan(point.x, point.z, camera));
    if (distance < 0.4) {
      const shake = (0.4 - distance) * 0.06;
      player.kick((Math.random() - 0.3) * shake, (Math.random() - 0.5) * shake);
    }
  }

  // A chunk of sand that lost its support crumbling away.
  function crumble(point, cells) {
    const puffs = Math.min(40, 6 + Math.round(cells / 30));
    effects.impact(point, up, sandColor, puffs, 0.6 + Math.min(1, cells / 800));
    sounds.thunk(loudness(point) * 0.6, stereoPan(point.x, point.z, camera));
  }

  function updateRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      const step = ROCKET_SPEED * dt;
      // A teammate's rocket just flies to where theirs hit; their blast arrives separately.
      const hit = r.ghost ? null : cast(r.mesh.position, r.dir, step);
      r.life -= dt;
      if (hit || r.life <= 0) {
        if (hit) explode(hit.point.clone(), hitNormal(hit, r.dir).clone(), !!hit.insect);
        scene.remove(r.mesh);
        rockets.splice(i, 1);
        continue;
      }
      r.mesh.position.addScaledVector(r.dir, step);
      r.smoke -= dt;
      if (r.smoke <= 0) {
        r.smoke = 0.012;
        effects.smoke(target.copy(r.mesh.position).addScaledVector(r.dir, -0.006));
      }
    }
  }

  function fireRay() {
    const hit = aimFromMuzzle();
    effects.beam(muzzle, target);
    if (hit && hit.insect) {
      hitBug(hit, aim, 2, 8, 0, true);
    } else if (hit) {
      const n = hitNormal(hit, aim);
      if (!dig(hit.point, weapon().dig)) effects.mark(hit.point, n, 0.9);
      effects.impact(hit.point, n, rayColor, 6, 0.7);
    }
    sounds.ray();
    return shotEnd(target, hit ? (hit.insect ? 2 : 1) : 0);
  }

  function swingHitCheck() {
    camera.getWorldDirection(aim);
    const side = new THREE.Vector3().crossVectors(aim, up).normalize();
    for (let i = 0; i < 5; i++) {
      const dir = aim.clone().addScaledVector(side, (i - 2) * 0.22).normalize();
      const hit = cast(camera.position, dir, BAT_REACH);
      if (!hit) continue;
      const n = hitNormal(hit, dir);
      if (hit.insect) {
        hitBug(hit, dir, 4, 14, 1.2);
      } else {
        dig(hit.point, weapon().dig);
        effects.impact(hit.point, n, surfaceColor(hit.point), 12, 1.2);
      }
      sounds.thunk(1, stereoPan(hit.point.x, hit.point.z, camera));
      player.kick(0.01, -0.012);
      return;
    }
  }

  function throwNade(kind, origin, vel, ghost) {
    const mesh = new THREE.Mesh(nadeGeo, kind === "smoke" ? smokeMat : fragMat);
    mesh.castShadow = true;
    mesh.position.copy(origin);
    scene.add(mesh);
    grenades.push({
      kind: kind,
      mesh: mesh,
      pos: origin.clone(),
      vel: vel.clone(),
      fuse: kind === "smoke" ? SMOKE_FUSE : FRAG_FUSE,
      ghost: !!ghost
    });
  }

  function stepFlight(pos, vel, dt) {
    vel.y -= NADE_GRAVITY * dt;
    const step = vel.clone().multiplyScalar(dt);
    const dist = step.length();
    if (dist < 1e-6) return;
    const dir = step.multiplyScalar(1 / dist);
    const hit = cast(pos, dir, dist + 0.003);
    if (hit && !hit.insect && hit.distance <= dist + 0.002) {
      const n = hitNormal(hit, dir).clone();
      pos.copy(hit.point).addScaledVector(n, 0.0035);
      const into = vel.dot(n);
      if (into < 0) vel.addScaledVector(n, -1.45 * into);
      vel.multiplyScalar(0.52);
    } else {
      pos.addScaledVector(vel, dt);
    }
  }

  function bounceNade(nade, dt) {
    stepFlight(nade.pos, nade.vel, dt);
    nade.mesh.position.copy(nade.pos);
    nade.mesh.rotation.x += dt * 9;
    nade.mesh.rotation.z += dt * 6;
  }

  function throwAim() {
    camera.getWorldDirection(aim);
    const origin = camera.position.clone().addScaledVector(aim, 0.028);
    origin.y -= 0.006;
    const strength = overhand ? 1 : 0.5;
    const vel = aim.clone().multiplyScalar(THROW_SPEED * strength);
    vel.y += THROW_LIFT * strength;
    return { origin: origin, vel: vel };
  }

  function showArc() {
    const w = weapon();
    const ready = enabled && w.thrown && !holding && switching <= 0 && ammo[current].mag > 0;
    if (!ready) {
      arcBeads.forEach(function (bead) { bead.visible = false; });
      arcEnd.visible = false;
      return;
    }
    beadMat.color.set(w.id === "smoke" ? "#f4fbff" : "#ffd23a");
    const shot = throwAim();
    const origin = shot.origin;
    const vel = shot.vel;
    const span = 1.8;
    const samples = ARC_BEADS * 2;
    const path = [];
    let farthest = 0;
    for (let i = 1; i <= samples; i++) {
      const t = (i / samples) * span;
      const x = origin.x + vel.x * t;
      const y = origin.y + vel.y * t - 0.5 * NADE_GRAVITY * t * t;
      const z = origin.z + vel.z * t;
      if (i > 2 && y < origin.y - 0.03 && vel.y - NADE_GRAVITY * t < 0) break;
      const away = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
      if (away > farthest) farthest = away;
      if (away < ARC_NEAR) continue;
      path.push(x, y, z, away);
    }
    // A half-strength toss can land before it clears the usual start gap, so draw that shorter arc.
    const startAt = farthest >= ARC_START ? ARC_START : ARC_NEAR;
    const visible = [];
    for (let i = 0; i < path.length; i += 4) {
      if (path[i + 3] >= startAt) visible.push(i);
    }
    // Short tosses pack many beads into a small stretch, so thin them into separated dots.
    const gap = startAt < ARC_START ? 0.012 : 0;
    let lastX = 0;
    let lastY = 0;
    let lastZ = 0;
    let shown = 0;
    let endX = origin.x;
    let endY = origin.y;
    let endZ = origin.z;
    for (let n = 0; n < visible.length && shown < ARC_BEADS; n++) {
      const i = visible[n];
      const last = n === visible.length - 1;
      if (shown > 0 && !last && gap > 0) {
        const dx = path[i] - lastX;
        const dy = path[i + 1] - lastY;
        const dz = path[i + 2] - lastZ;
        if (dx * dx + dy * dy + dz * dz < gap * gap) continue;
      }
      const bead = arcBeads[shown];
      bead.position.set(path[i], path[i + 1], path[i + 2]);
      bead.scale.setScalar(Math.max(0.18, Math.min(1, path[i + 3] / ARC_START)));
      bead.visible = true;
      lastX = path[i];
      lastY = path[i + 1];
      lastZ = path[i + 2];
      endX = path[i];
      endY = path[i + 1];
      endZ = path[i + 2];
      shown += 1;
    }
    for (let i = shown; i < ARC_BEADS; i++) arcBeads[i].visible = false;
    arcEnd.position.set(endX, endY, endZ);
    const endAway = Math.hypot(endX - camera.position.x, endY - camera.position.y, endZ - camera.position.z);
    arcEnd.scale.setScalar(Math.max(0.18, Math.min(1, endAway / ARC_START)));
    arcEnd.visible = shown > 0;
  }

  function groundUnder(point) {
    const origin = point.clone();
    origin.y += 0.08;
    const hit = cast(origin, new THREE.Vector3(0, -1, 0), 1.2);
    if (hit && !hit.insect) return hit.point.y;
    return Math.min(point.y, 0);
  }

  function popSmoke(point, announce) {
    const ground = groundUnder(point);
    const group = new THREE.Group();
    const ball = 0.05016;
    // A tight round cloud. The lowest puffs sit in the ground.
    for (let i = 0; i < 36; i++) {
      const puff = new THREE.Mesh(nadeGeo, cloudMat.clone());
      const y = 1 - (i / 35) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.399;
      const scale = (7 + (i % 3)) * 1.32;
      const puffR = 0.0042 * scale;
      puff.position.set(Math.cos(a) * ring * ball, ball + y * ball - puffR * 0.35, Math.sin(a) * ring * ball);
      puff.scale.setScalar(scale);
      puff.material.opacity = 0.92;
      puff.frustumCulled = false;
      group.add(puff);
    }
    group.position.set(point.x, ground, point.z);
    group.frustumCulled = false;
    group.userData.outlineOccluder = true;
    scene.add(group);
    clouds.push({ group: group, life: SMOKE_LIFE, point: new THREE.Vector3(point.x, ground + ball, point.z) });
    sounds.thunk(loudness(point) * 0.5, stereoPan(point.x, point.z, camera));
    if (announce) onSmoke(point);
  }

  function blastFrag(point) {
    const holed = carve(point);
    const n = new THREE.Vector3(0, 1, 0);
    blastEffects(point, n, holed);
    if (!holed) onBoom(point, n);
    if (enemies) enemies.blast(point, FRAG_RADIUS, 8);
    const reach = camera.position.distanceTo(point);
    if (reach <= FRAG_RADIUS) {
      const falloff = 1 - (reach / FRAG_RADIUS) * 0.6;
      const away = camera.position.clone().sub(point);
      if (away.lengthSq() < 1e-8) away.set(0, 1, 0);
      else away.normalize();
      splashSelf(8 * falloff, { x: away.x * 0.34, y: away.y * 0.34 + 0.16, z: away.z * 0.34 });
    }
  }

  function updateGrenades(dt) {
    for (let i = grenades.length - 1; i >= 0; i--) {
      const nade = grenades[i];
      bounceNade(nade, dt);
      nade.fuse -= dt;
      if (nade.fuse > 0) continue;
      scene.remove(nade.mesh);
      grenades.splice(i, 1);
      if (nade.ghost) continue;
      if (nade.kind === "smoke") popSmoke(nade.pos, true);
      else blastFrag(nade.pos);
    }
    let inside = 0;
    for (let i = clouds.length - 1; i >= 0; i--) {
      const cloud = clouds[i];
      cloud.life -= dt;
      const fade = Math.max(0, Math.min(1, cloud.life / 3));
      cloud.group.children.forEach(function (puff) {
        puff.material.opacity = 0.92 * fade;
      });
      // Thin smoke no longer hides the sand, so outlines can come back.
      cloud.group.userData.outlineOccluder = fade > 0.35;
      const d = camera.position.distanceTo(cloud.point);
      if (d < SMOKE_RADIUS) inside = Math.max(inside, (1 - d / SMOKE_RADIUS) * fade);
      if (cloud.life > 0) continue;
      cloud.group.children.forEach(function (puff) { puff.material.dispose(); });
      scene.remove(cloud.group);
      clouds.splice(i, 1);
    }
    veil.position.copy(camera.position);
    veil.material.opacity = inside * 0.9;
    veil.visible = inside > 0.02;
    sortSmoke();
  }

  // Transparent puffs have to draw back to front, or they pop as the camera moves.
  const smokeOrder = [];
  const smokeAt = new THREE.Vector3();
  function sortSmoke() {
    smokeOrder.length = 0;
    clouds.forEach(function (cloud) {
      cloud.group.updateMatrixWorld(true);
      cloud.group.children.forEach(function (puff) {
        puff.getWorldPosition(smokeAt);
        smokeOrder.push({ puff: puff, d: smokeAt.distanceToSquared(camera.position) });
      });
    });
    smokeOrder.sort(function (a, b) { return b.d - a.d; });
    smokeOrder.forEach(function (item, i) { item.puff.renderOrder = i; });
    veil.renderOrder = smokeOrder.length + 1;
  }

  function fireThrow() {
    const shot = throwAim();
    const origin = shot.origin;
    const vel = shot.vel;
    throwNade(weapon().id, origin, vel, false);
    sounds.swing();
    return [Math.round(vel.x * 10000) / 10000, Math.round(vel.y * 10000) / 10000, Math.round(vel.z * 10000) / 10000, 0];
  }

  function fire() {
    const w = weapon();
    if (w.heal) return;
    cooldown = w.interval;
    if (w.melee) {
      swingTime = 0;
      swingHit = false;
      swingWhoosh = false;
      onShot({ w: current, e: [] });
      return;
    }
    ammo[current].mag -= 1;
    recoil = Math.min(1, recoil + (w.id === "mg" ? 0.55 : 1));
    flashTime = w.id === "ray" ? 0.07 : 0.05;
    player.kick(w.kick + Math.random() * w.kick * 0.5, (Math.random() - 0.5) * w.kick * 0.7);
    const ends = [];
    if (w.id === "mg") {
      sounds.shot();
      ends.push(bullet(w.spread * (1 + recoil), 9, 1, 1));
    } else if (w.id === "shotgun") {
      sounds.shotgun();
      for (let i = 0; i < w.pellets; i++) ends.push(bullet(w.spread, 4, 0.8, 1));
      if (ammo[current].mag > 0) {
        pumpTime = 0.55;
        sounds.pump(0.3);
      }
    } else if (w.id === "rocket") {
      ends.push(fireRocket());
    } else if (w.id === "ray") {
      ends.push(fireRay());
    } else if (w.thrown) {
      ends.push(fireThrow());
    }
    onShot({ w: current, e: ends });
    report();
  }

  // How loud something at this point is for us.
  function loudness(point) {
    return Math.max(0.12, Math.min(1, 0.3 / (point.distanceTo(camera.position) + 0.1)));
  }

  // A teammate's shot or swing, drawn from their muzzle: tracers, beams, rockets and
  // puffs where it landed, with no damage (whoever fired already dealt it).
  function remoteShot(shot, from) {
    const w = WEAPONS[shot.w];
    if (!w || !from) return;
    const volume = loudness(from);
    const pan = stereoPan(from.x, from.z, camera);
    if (w.heal) return;
    if (w.melee) {
      sounds.swing(volume, pan);
      return;
    }
    if (w.thrown) {
      const vel = shot.e && shot.e[0];
      if (!vel) return;
      throwNade(w.id, from, new THREE.Vector3(vel[0], vel[1], vel[2]), true);
      sounds.swing(volume, pan);
      return;
    }
    (shot.e || []).forEach(function (e) {
      const end = new THREE.Vector3(e[0], e[1], e[2]);
      const dir = end.clone().sub(from).normalize();
      if (w.id === "rocket") {
        const mesh = new THREE.Group();
        mesh.add(new THREE.Mesh(rocketBody, rocketPaint), new THREE.Mesh(rocketNose, rocketTip));
        mesh.position.copy(from);
        mesh.quaternion.setFromUnitVectors(up, dir);
        scene.add(mesh);
        rockets.push({ mesh: mesh, dir: dir, life: from.distanceTo(end) / ROCKET_SPEED, smoke: 0, ghost: true });
        return;
      }
      if (w.id === "ray") effects.beam(from, end);
      else effects.tracer(from, end);
      if (!e[3]) return;
      const n = normal.copy(dir).negate();
      const body = e[3] === 2 && enemies && enemies.colorAt ? enemies.colorAt(end) : null;
      const color = body || (e[3] === 2 ? bugColor : w.id === "ray" ? rayColor : surfaceColor(end));
      effects.impact(end, n, color, w.id === "shotgun" ? 4 : 8, 0.7);
    });
    if (w.id === "mg") sounds.shot(volume, pan);
    else if (w.id === "shotgun") sounds.shotgun(volume, pan);
    else if (w.id === "rocket") sounds.launch(volume, pan);
    else if (w.id === "ray") sounds.ray(volume, pan);
  }

  function reload() {
    const w = weapon();
    const a = ammo[current];
    if (w.melee || w.heal || switching > 0 || reloading > 0 || a.mag >= w.magSize || a.reserve <= 0) return;
    reloading = w.reload;
    pumpTime = 0;
    if (w.id === "ray") sounds.charge(w.reload);
    else sounds.reload(w.reload);
    onReloadProgress(0);
    report();
  }

  function finishReload() {
    const w = weapon();
    const a = ammo[current];
    const take = Math.min(w.magSize - a.mag, a.reserve);
    a.mag += take;
    a.reserve -= take;
    reloading = 0;
    onReloadProgress(null);
    report();
  }

  function select(index) {
    if (!allowed(index)) return;
    if (index === (switching > 0 ? pending : current)) return;
    pending = index;
    // The gun swaps at the midpoint. A later pick has to start the swap again,
    // or the hotbar moves on while the weapon in hand stays put.
    if (switching <= 0 || switching <= SWITCH_TIME / 2) switching = SWITCH_TIME;
    reloading = 0;
    onReloadProgress(null);
    swingTime = -1;
    cancelHeal();
    onSelect(index);
  }

  function showModel() {
    WEAPONS.forEach(function (w, i) {
      view.models[w.id].group.visible = !holding && i === current && allowed(i);
    });
    view.flag.group.visible = holding;
  }

  // Pick up a flag of this color, or put it down again with no color.
  function holdFlag(color) {
    holding = !!color;
    if (holding) {
      view.flag.clothMat.color.set(color);
      reloading = 0;
      onReloadProgress(null);
      triggerHeld = false;
      cancelHeal();
      applyFlagHold();
      view.rig.position.copy(view.flag.base);
      view.rig.rotation.set(0, 0, 0);
    }
    showModel();
  }

  function waveFlag() {
    const flag = view.flag;
    const pos = flag.cloth.geometry.attributes.position;
    const rest = flag.rest;
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3];
      pos.array[i * 3 + 2] = Math.sin(holdTime * 7 - x * 180) * 0.003 * (x / flag.clothW);
    }
    pos.needsUpdate = true;
    flag.cloth.geometry.computeVertexNormals();
  }

  function onMouseDown(event) {
    if (!enabled) return;
    if (event.button === 2) {
      if (weapon().thrown && switching <= 0 && !holding) {
        event.preventDefault();
        overhand = !overhand;
        report();
      }
      return;
    }
    if (event.button !== 0) return;
    sounds.unlock();
    triggerHeld = true;
    const w = weapon();
    if (w.heal && switching <= 0) {
      beginHeal();
      return;
    }
    if (!w.melee && !w.heal && ammo[current].mag === 0 && reloading <= 0 && switching <= 0) {
      sounds.click();
      reload();
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) {
      triggerHeld = false;
      cancelHeal();
    }
  }

  function onKeyDown(event) {
    if (!enabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      reload();
      return;
    }
    const slot = weaponSlot(event);
    if (slot >= 1 && slot <= kit.length) {
      event.preventDefault();
      select(kit[slot - 1]);
    }
  }

  function onWheel(event) {
    if (!enabled || !event.deltaY) return;
    const from = switching > 0 ? pending : current;
    const at = Math.max(0, kit.indexOf(from));
    const step = event.deltaY > 0 ? 1 : -1;
    select(kit[(at + step + kit.length) % kit.length]);
  }

  window.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("wheel", onWheel);

  function applyFlagHold() {
    const flag = view.flag;
    flag.base.set(FLAG_HOLD.x, FLAG_HOLD.y, FLAG_HOLD.z);
    flag.group.rotation.set(FLAG_HOLD.rotX, FLAG_HOLD.rotY, FLAG_HOLD.rotZ);
    flag.group.scale.setScalar(FLAG_HOLD.scale);
    flag.cloth.rotation.y = FLAG_HOLD.clothYaw;
  }

  function animate(dt) {
    if (holding) {
      holdTime += dt;
      applyFlagHold();
      const motion = player.state();
      const pace = motion.moving && motion.grounded ? (motion.running ? 1.6 : 1) : 0;
      const base = view.flag.base;
      view.rig.position.set(
        base.x + Math.cos(motion.bob * 0.5) * 0.01 * pace,
        base.y - Math.abs(Math.sin(motion.bob * 0.5)) * 0.012 * pace,
        base.z
      );
      view.rig.rotation.set(0, 0, 0);
      waveFlag();
      return;
    }
    const w = weapon();
    const model = view.models[w.id];
    const motion = player.state();
    const pace = motion.moving && motion.grounded ? (motion.running ? 1.6 : 1) : 0;
    const swayX = Math.cos(motion.bob * 0.5) * 0.008 * pace;
    const swayY = Math.abs(Math.sin(motion.bob * 0.5)) * 0.008 * pace;
    const runTuck = motion.running ? 1 : 0;

    let lower = 0;
    if (switching > 0) {
      const t = switching / SWITCH_TIME;
      lower = ease(t > 0.5 ? (1 - t) * 2 : t * 2);
    }

    let dip = 0;
    let tilt = 0;
    const r = reloading > 0 ? 1 - reloading / w.reload : -1;
    if (r >= 0) {
      const curve = Math.sin(Math.min(1, r) * Math.PI);
      dip = curve * 0.1;
      tilt = curve * (w.id === "rocket" ? 0.25 : 0.6);
    }

    if (model.moving) {
      model.moving.position.copy(model.home);
      if (w.id === "mg" && r > 0.15 && r < 0.62) {
        model.moving.position.y -= Math.sin(((r - 0.15) / 0.47) * Math.PI) * 0.25;
      } else if (w.id === "shotgun") {
        const pump = pumpTime > 0 ? Math.sin((1 - pumpTime / 0.55) * Math.PI) : 0;
        const shell = r >= 0 ? Math.abs(Math.sin(r * Math.PI * 3)) * 0.6 : 0;
        model.moving.position.z += Math.max(pump, shell) * 0.12;
      } else if (w.id === "rocket") {
        model.rocket.visible = ammo[current].mag > 0 || r >= 0;
        if (r >= 0) {
          const rise = 1 - Math.pow(1 - Math.min(1, r / 0.25), 3);
          const seat = ease(Math.min(1, Math.max(0, (r - 0.27) / 0.12)));
          model.moving.position.y -= (1 - rise) * 0.12;
          model.moving.position.z -= (1 - seat) * 0.3;
        }
      } else if (w.id === "ray" && r > 0.1 && r < 0.8) {
        model.moving.position.z += Math.sin(((r - 0.1) / 0.7) * Math.PI) * 0.2;
      }
    }
    if (model.nade) model.nade.visible = ammo[current].mag > 0 || reloading > 0;

    view.rig.position.set(
      model.base.x + swayX + runTuck * 0.03,
      model.base.y - swayY - dip - runTuck * 0.03 - lower * 0.35,
      model.base.z + recoil * (w.id === "rocket" ? 0.1 : 0.05)
    );
    view.rig.rotation.set(recoil * 0.08 - tilt * 0.3 - lower * 0.5, runTuck * 0.35, tilt);

    if (w.id === "medkit" && healing) {
      view.rig.position.y -= Math.sin(Math.min(1, healTime / HEAL_TIME) * Math.PI) * 0.03;
    }

    if (w.id === "bat") {
      const p = swingTime >= 0 ? Math.min(1, swingTime / BAT_SWING) : 0;
      let k = 1;
      while (k < SWING_KEYS.length - 1 && SWING_KEYS[k].at < p) k++;
      const a = SWING_KEYS[k - 1];
      const b = SWING_KEYS[k];
      const t = b.curve((p - a.at) / (b.at - a.at));
      model.stick.quaternion.slerpQuaternions(a.quat, b.quat, t);
      view.rig.position.x += a.x + (b.x - a.x) * t;
      view.rig.position.y += a.y + (b.y - a.y) * t;
      view.rig.position.z += a.z + (b.z - a.z) * t;
      view.rig.rotation.set(-lower * 0.5, 0, a.roll + (b.roll - a.roll) * t);
    }

    if (model.flash) {
      model.flash.visible = flashTime > 0;
      model.flash.rotation.z = Math.random() * Math.PI;
    }
    if (model.tip) model.tip.scale.setScalar(1 + 0.15 * Math.sin(performance.now() * 0.012) + (flashTime > 0 ? 0.5 : 0));
  }

  function update(dt) {
    cooldown = Math.max(0, cooldown - dt);
    pumpTime = Math.max(0, pumpTime - dt);

    if (switching > 0) {
      const before = switching;
      switching -= dt;
      if (before > SWITCH_TIME / 2 && switching <= SWITCH_TIME / 2) {
        current = pending;
        recoil = 0;
        showModel();
        report();
      }
      if (switching <= 0) {
        switching = 0;
        if (current !== pending) {
          current = pending;
          recoil = 0;
          showModel();
          report();
        }
      }
    }

    if (swingTime >= 0) {
      swingTime += dt;
      if (!swingWhoosh && swingTime >= BAT_WHOOSH_AT) {
        swingWhoosh = true;
        sounds.swing();
      }
      if (!swingHit && swingTime >= BAT_HIT_AT) {
        swingHit = true;
        swingHitCheck();
      }
      if (swingTime >= BAT_SWING) swingTime = -1;
    }

    const w = weapon();
    if (reloading <= 0 && enabled && !w.melee && !w.heal && ammo[current].mag === 0 && ammo[current].reserve > 0
        && cooldown <= 0 && switching <= 0) {
      triggerHeld = false;
      reload();
    }
    if (w.heal && enabled && triggerHeld && switching <= 0 && !holding && !healing) beginHeal();
    if (w.heal && healing) {
      if (!enabled || !triggerHeld || switching > 0 || holding) cancelHeal();
      else if (healWho && healTarget() !== healWho) cancelHeal();
      else {
        healTime += dt;
        onHealProgress(Math.min(1, healTime / HEAL_TIME));
        if (healTime >= HEAL_TIME) {
          onHeal(healWho);
          if (triggerHeld && enabled) beginHeal();
          else cancelHeal();
        }
      }
    }
    if (reloading > 0) {
      reloading -= dt;
      if (reloading <= 0) finishReload();
      else onReloadProgress(Math.min(1, 1 - reloading / w.reload));
    } else if (enabled && triggerHeld && cooldown <= 0 && switching <= 0 && !w.heal) {
      if (w.melee || ammo[current].mag > 0) {
        fire();
        if (!w.auto && !w.melee) triggerHeld = false;
      } else {
        triggerHeld = false;
        sounds.click();
        reload();
      }
    }

    updateRockets(dt);
    updateGrenades(dt);
    effects.update(dt);
    recoil = Math.max(0, recoil - dt * (w.id === "mg" ? 4.5 : 3));
    flashTime = Math.max(0, flashTime - dt);
    muzzleLight.color.set(w.id === "ray" ? "#6dfff0" : "#ffcf7a");
    muzzleLight.intensity = flashTime > 0 ? (w.id === "shotgun" || w.id === "rocket" ? 0.008 : 0.004) : 0;
    muzzleLight.position.copy(camera.position);
    showArc();
    animate(dt);
  }

  function render(renderer) {
    view.camera.aspect = camera.aspect;
    view.camera.updateProjectionMatrix();
    renderer.clearDepth();
    drawToon(renderer, view.scene, view.camera);
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) {
      triggerHeld = false;
      cancelHeal();
    }
  }

  function dispose() {
    window.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mouseup", onMouseUp);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("wheel", onWheel);
    rockets.forEach(function (r) {
      scene.remove(r.mesh);
    });
    grenades.forEach(function (nade) { scene.remove(nade.mesh); });
    clouds.forEach(function (cloud) {
      cloud.group.children.forEach(function (puff) { puff.material.dispose(); });
      scene.remove(cloud.group);
    });
    scene.remove(veil);
    arcBeads.forEach(function (bead) { scene.remove(bead); });
    scene.remove(arcEnd);
    beadGeo.dispose();
    endGeo.dispose();
    beadMat.dispose();
    nadeGeo.dispose();
    fragMat.dispose();
    smokeMat.dispose();
    cloudMat.dispose();
    veil.geometry.dispose();
    veil.material.dispose();
    rocketBody.dispose();
    rocketNose.dispose();
    rocketPaint.dispose();
    rocketTip.dispose();
    view.dispose();
    effects.dispose();
    if (ownSounds) sounds.dispose();
  }

  // Top the reserves back up to what each kit weapon starts with.
  function refill() {
    kit.forEach(function (i) {
      const w = WEAPONS[i];
      if (!w.melee && !w.heal) ammo[i].reserve = Math.max(ammo[i].reserve, w.reserve);
    });
    report();
  }

  function applyKit(ids) {
    setKit(ids);
    reloading = 0;
    onReloadProgress(null);
    switching = 0;
    cooldown = 0;
    current = kit[0];
    pending = current;
    showModel();
    rearm();
    onSelect(current);
  }

  // Back to a fresh kit: every magazine full and the reserves topped up.
  function rearm() {
    kit.forEach(function (i) {
      const w = WEAPONS[i];
      if (w.melee || w.heal) return;
      ammo[i].mag = w.magSize;
      ammo[i].reserve = Math.max(ammo[i].reserve, w.reserve);
    });
    reloading = 0;
    onReloadProgress(null);
    cooldown = 0;
    report();
  }

  showModel();
  report();
  onSelect(current);

  return {
    update: update, render: render, setEnabled: setEnabled, dispose: dispose, refill: refill, rearm: rearm, setKit: applyKit, holdFlag: holdFlag,
    blastEffects: blastEffects, remoteShot: remoteShot, crumble: crumble,
    remoteSmoke: function (point) { popSmoke(point, false); },
    smokeClouds: function () {
      return clouds.map(function (cloud) {
        return { x: cloud.point.x, y: cloud.point.y, z: cloud.point.z, r: SMOKE_RADIUS };
      });
    },
    // Halftime: drop leftover shots, grenades, smoke, and bullet marks.
    clearField: function () {
      rockets.forEach(function (rocket) { scene.remove(rocket.mesh); });
      rockets.length = 0;
      grenades.forEach(function (nade) { scene.remove(nade.mesh); });
      grenades.length = 0;
      clouds.forEach(function (cloud) {
        cloud.group.children.forEach(function (puff) { puff.material.dispose(); });
        scene.remove(cloud.group);
      });
      clouds.length = 0;
      effects.clearAllMarks();
    }
  };
}
