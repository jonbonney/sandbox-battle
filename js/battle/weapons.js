import * as THREE from "three";
import { SANDBOX } from "../build/sandbox.js?v=flag4";
import { createSounds } from "./sounds.js?v=mp31";
import { createViewModels } from "./viewmodels.js?v=arsenal16";
import { FLAG_HOLD } from "./flag-hold.js?v=flag4";
import { createEffects } from "./effects.js?v=mp31";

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
  { id: "bat", name: "Bat", melee: true, interval: 0.7, dig: 0.011 }
];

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
  let current = 0;
  let pending = 0;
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

  const muzzleLight = new THREE.PointLight("#ffcf7a", 0, 0.5, 2);
  scene.add(muzzleLight);

  const rocketBody = new THREE.CylinderGeometry(0.0016, 0.0016, 0.009, 10);
  const rocketNose = new THREE.ConeGeometry(0.0016, 0.004, 10);
  rocketNose.translate(0, 0.0065, 0);
  const rocketPaint = new THREE.MeshStandardMaterial({ color: "#56702c", roughness: 0.5 });
  const rocketTip = new THREE.MeshStandardMaterial({ color: "#d8392b", roughness: 0.45 });
  const rockets = [];

  function weapon() {
    return WEAPONS[current];
  }

  function report() {
    const w = weapon();
    const a = ammo[current];
    onAmmo({ name: w.name, melee: !!w.melee, mag: a.mag, magSize: w.magSize || 0, reserve: a.reserve, reloading: reloading > 0 });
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
        sounds.clank();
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
    sounds.explode(Math.max(0.15, Math.min(1, 0.4 / (distance + 0.1))));
    if (distance < 0.4) {
      const shake = (0.4 - distance) * 0.06;
      player.kick((Math.random() - 0.3) * shake, (Math.random() - 0.5) * shake);
    }
  }

  // A chunk of sand that lost its support crumbling away.
  function crumble(point, cells) {
    const puffs = Math.min(40, 6 + Math.round(cells / 30));
    effects.impact(point, up, sandColor, puffs, 0.6 + Math.min(1, cells / 800));
    sounds.thunk(loudness(point) * 0.6);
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
      sounds.thunk();
      player.kick(0.01, -0.012);
      return;
    }
  }

  function fire() {
    const w = weapon();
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
    if (w.melee) {
      sounds.swing(volume);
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
      const color = e[3] === 2 ? bugColor : w.id === "ray" ? rayColor : surfaceColor(end);
      effects.impact(end, n, color, w.id === "shotgun" ? 4 : 8, 0.7);
    });
    if (w.id === "mg") sounds.shot(volume);
    else if (w.id === "shotgun") sounds.shotgun(volume);
    else if (w.id === "rocket") sounds.launch(volume);
    else if (w.id === "ray") sounds.ray(volume);
  }

  function reload() {
    const w = weapon();
    const a = ammo[current];
    if (w.melee || switching > 0 || reloading > 0 || a.mag >= w.magSize || a.reserve <= 0) return;
    reloading = w.reload;
    pumpTime = 0;
    if (w.id === "ray") sounds.charge(w.reload);
    else sounds.reload(w.reload);
    report();
  }

  function finishReload() {
    const w = weapon();
    const a = ammo[current];
    const take = Math.min(w.magSize - a.mag, a.reserve);
    a.mag += take;
    a.reserve -= take;
    reloading = 0;
    report();
  }

  function select(index) {
    if (index < 0 || index >= WEAPONS.length) return;
    if (index === (switching > 0 ? pending : current)) return;
    pending = index;
    if (switching <= 0) switching = SWITCH_TIME;
    reloading = 0;
    swingTime = -1;
    onSelect(index);
  }

  function showModel() {
    WEAPONS.forEach(function (w, i) {
      view.models[w.id].group.visible = !holding && i === current;
    });
    view.flag.group.visible = holding;
  }

  // Pick up a flag of this color, or put it down again with no color.
  function holdFlag(color) {
    holding = !!color;
    if (holding) {
      view.flag.clothMat.color.set(color);
      reloading = 0;
      triggerHeld = false;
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
    if (!enabled || event.button !== 0) return;
    sounds.unlock();
    triggerHeld = true;
    const w = weapon();
    if (!w.melee && ammo[current].mag === 0 && reloading <= 0 && switching <= 0) {
      sounds.click();
      reload();
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) triggerHeld = false;
  }

  function onKeyDown(event) {
    if (!enabled || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      reload();
      return;
    }
    const slot = Number(event.key);
    if (slot >= 1 && slot <= WEAPONS.length) {
      event.preventDefault();
      select(slot - 1);
    }
  }

  function onWheel(event) {
    if (!enabled || !event.deltaY) return;
    const from = switching > 0 ? pending : current;
    const step = event.deltaY > 0 ? 1 : -1;
    select((from + step + WEAPONS.length) % WEAPONS.length);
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

    view.rig.position.set(
      model.base.x + swayX + runTuck * 0.03,
      model.base.y - swayY - dip - runTuck * 0.03 - lower * 0.35,
      model.base.z + recoil * (w.id === "rocket" ? 0.1 : 0.05)
    );
    view.rig.rotation.set(recoil * 0.08 - tilt * 0.3 - lower * 0.5, runTuck * 0.35, tilt);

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
      if (switching <= 0) switching = 0;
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
    if (reloading <= 0 && enabled && !w.melee && ammo[current].mag === 0 && ammo[current].reserve > 0
        && cooldown <= 0 && switching <= 0) {
      triggerHeld = false;
      reload();
    }
    if (reloading > 0) {
      reloading -= dt;
      if (reloading <= 0) finishReload();
    } else if (enabled && triggerHeld && cooldown <= 0 && switching <= 0) {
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
    effects.update(dt);
    recoil = Math.max(0, recoil - dt * (w.id === "mg" ? 4.5 : 3));
    flashTime = Math.max(0, flashTime - dt);
    muzzleLight.color.set(w.id === "ray" ? "#6dfff0" : "#ffcf7a");
    muzzleLight.intensity = flashTime > 0 ? (w.id === "shotgun" || w.id === "rocket" ? 0.008 : 0.004) : 0;
    muzzleLight.position.copy(camera.position);
    animate(dt);
  }

  function render(renderer) {
    view.camera.aspect = camera.aspect;
    view.camera.updateProjectionMatrix();
    renderer.clearDepth();
    renderer.render(view.scene, view.camera);
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) triggerHeld = false;
  }

  function dispose() {
    window.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mouseup", onMouseUp);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("wheel", onWheel);
    rockets.forEach(function (r) {
      scene.remove(r.mesh);
    });
    rocketBody.dispose();
    rocketNose.dispose();
    rocketPaint.dispose();
    rocketTip.dispose();
    view.dispose();
    effects.dispose();
    if (ownSounds) sounds.dispose();
  }

  // Top the reserves back up to what each weapon starts with.
  function refill() {
    WEAPONS.forEach(function (w, i) {
      if (!w.melee) ammo[i].reserve = Math.max(ammo[i].reserve, w.reserve);
    });
    report();
  }

  // Back to a fresh loadout: every magazine full and the reserves topped up.
  function rearm() {
    WEAPONS.forEach(function (w, i) {
      if (w.melee) return;
      ammo[i].mag = w.magSize;
      ammo[i].reserve = Math.max(ammo[i].reserve, w.reserve);
    });
    reloading = 0;
    cooldown = 0;
    report();
  }

  showModel();
  report();
  onSelect(current);

  return {
    update: update, render: render, setEnabled: setEnabled, dispose: dispose, refill: refill, rearm: rearm, holdFlag: holdFlag,
    blastEffects: blastEffects, remoteShot: remoteShot, crumble: crumble
  };
}
