import * as THREE from "three";
import { npcParts, createWornHat } from "../build/npc.js?v=look53";
import { cleanLook } from "../look.js?v=look8";
import { PIECE_SIZE } from "../build/bucket.js?v=pk20";
import { createViewModels } from "./viewmodels.js?v=arsenal16";
import { createFlagModel } from "./flag.js?v=pk20";

// Teammates drawn a little in the past so their 20 Hz poses blend smoothly.
const DELAY = 110;
const KEEP = 1000;
const TAG_HEIGHT = PIECE_SIZE.figureHeight * 1.25;
// The figure is modelled 100 units tall.
const UNIT = PIECE_SIZE.figureHeight / 100;
// Joints, in figure units.
const HIP_Y = 28;
const HIP_X = 9;
const SHOULDER_Y = 55;
const SHOULDER_X = 17;
const NECK_Y = 60;
// Where the right hand holds an item, from the shoulder.
const HAND = new THREE.Vector3(4, -20, 2);
const ITEM_SCALE = 90;
// Weapon slots, in the order the arsenal uses.
const ITEMS = ["mg", "shotgun", "rocket", "ray", "bat"];
// Ground speeds (world units per second) for the walk and run cycles.
const WALK_SPEED = 0.14;
const MOVING = 0.02;
// How long a muzzle flash shows, and a bat swing lasts (matches the arsenal's).
const FLASH_TIME = 0.06;
const SWING_TIME = 0.62;
// Right arm angle through a bat swing: wind up over the shoulder, chop down in
// front, rebound off the hit, then settle back to rest.
const SWING_KEYS = [[0, -0.9, 0.15], [0.3, -2.3, 0.3], [0.42, -0.15, -0.35], [0.52, -0.35, -0.3], [1, -0.9, 0.15]];

function swingPose(t) {
  let k = 1;
  while (k < SWING_KEYS.length - 1 && SWING_KEYS[k][0] < t) k++;
  const a = SWING_KEYS[k - 1];
  const b = SWING_KEYS[k];
  let f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  f = f * f * (3 - 2 * f);
  return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.35, "rgba(255,255,255,0.75)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// Which limb each ellipsoid of the explorer belongs to.
function limbOf(part) {
  const x = part[1];
  const y = part[2];
  if (y >= 62) return "head";
  if (Math.abs(x) >= 15 && y > 26 && y < 60) return x < 0 ? "armL" : "armR";
  if (y <= 26 && x !== 0) return x < 0 ? "legL" : "legR";
  return "torso";
}

const PIVOTS = {
  torso: new THREE.Vector3(0, HIP_Y, 0),
  head: new THREE.Vector3(0, NECK_Y, 0),
  armL: new THREE.Vector3(-SHOULDER_X, SHOULDER_Y, 0),
  armR: new THREE.Vector3(SHOULDER_X, SHOULDER_Y, 0),
  legL: new THREE.Vector3(-HIP_X, HIP_Y, 0),
  legR: new THREE.Vector3(HIP_X, HIP_Y, 0)
};

export function createRemotePlayers(options) {
  const scene = options.scene;
  const geometry = new THREE.SphereGeometry(1, 16, 12);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.68 });
  const viewModels = createViewModels();
  // Weapon pointing down -z with +y up, turned to point along the arm (-y)
  // with its top toward the arm's front (+z).
  const gripTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 1, 0)
  ));
  const avatars = new Map();
  const hitboxGeometry = new THREE.BoxGeometry(46, 100, 36);
  const hitboxMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const roster = new Map();
  const glow = glowTexture();
  const flashFire = new THREE.SpriteMaterial({ map: glow, color: "#ffd36a", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flashRay = new THREE.SpriteMaterial({ map: glow, color: "#6dfff0", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const FLASH_SIZE = 0.3 * ITEM_SCALE * UNIT;
  // The flag a teammate carries while picking where to plant it, full size, held
  // across the chest: right hand low, left hand high, the pole running through both.
  // Carried flags by pose code: 1 red (also the co-op flag being planted), 2 blue.
  const carriedFlags = [createFlagModel("#e5483b"), createFlagModel("#3f7de0")];
  const carriedFlag = carriedFlags[0];
  const reach = HAND.length();
  const down = new THREE.Vector3(0, -1, 0);
  const shoulderR = PIVOTS.armR.clone().sub(PIVOTS.torso);
  const shoulderL = PIVOTS.armL.clone().sub(PIVOTS.torso);
  const aimR = new THREE.Vector3(5, 10, 14).sub(shoulderR).normalize();
  const aimL = new THREE.Vector3(-4, 30, 16).sub(shoulderL).normalize();
  const holdR = new THREE.Quaternion().setFromUnitVectors(down, aimR);
  const holdL = new THREE.Quaternion().setFromUnitVectors(down, aimL);
  const handR = shoulderR.clone().addScaledVector(aimR, reach);
  const handL = shoulderL.clone().addScaledVector(aimL, reach);
  const poleDir = handL.clone().sub(handR).normalize();
  // Cloth trails out behind the carrier.
  const clothDir = new THREE.Vector3(0, 0, -1).addScaledVector(poleDir, poleDir.z).normalize();
  const poleTurn = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(clothDir, poleDir, clothDir.clone().cross(poleDir))
  );
  // Gripped a fifth of the way up, so the foot clears the ground.
  const poleFoot = handR.clone().addScaledVector(poleDir, -carriedFlag.height * 0.2 / UNIT);
  const spot = new THREE.Vector3();

  function nameTag(text, color) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const g = canvas.getContext("2d");
    g.font = "bold 30px 'Segoe UI', Arial, sans-serif";
    const width = Math.min(240, g.measureText(text).width + 28);
    g.fillStyle = "rgba(30, 20, 10, 0.65)";
    g.beginPath();
    g.roundRect((256 - width) / 2, 8, width, 48, 14);
    g.fill();
    g.fillStyle = color;
    g.fillRect((256 - width) / 2 + 10, 26, 8, 12);
    g.fillStyle = "#fff6e4";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128 + 6, 33, 200);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
    sprite.scale.set(0.056, 0.014, 1);
    sprite.renderOrder = 10;
    return sprite;
  }

  // One limb: its ellipsoids as a single instanced mesh, placed around its joint.
  function limbMesh(name, parts) {
    const mine = parts.filter(function (p) { return limbOf(p) === name; });
    const mesh = new THREE.InstancedMesh(geometry, material, mine.length);
    const pivot = PIVOTS[name];
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    mine.forEach(function (p, i) {
      o.position.set(p[1] - pivot.x, p[2] - pivot.y, p[3] - pivot.z);
      o.scale.set(p[4], p[5], p[6]);
      o.rotation.set(0, 0, p[7] || 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(p[0]));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function joint(parent, name, parts, relativeTo) {
    const group = new THREE.Group();
    group.position.copy(PIVOTS[name]).sub(relativeTo);
    group.add(limbMesh(name, parts));
    parent.add(group);
    return group;
  }

  function create(id) {
    const info = roster.get(id) || { name: "Soldier", color: "#888888" };
    // Players from before custom looks wear their slot color.
    const parts = npcParts(info.look ? cleanLook(info.look) : { shirt: info.color });
    const group = new THREE.Group();
    // Tip over first, then turn: a downed soldier lies along the way they faced.
    const body = new THREE.Group();
    body.rotation.order = "YXZ";
    group.add(body);
    const figure = new THREE.Group();
    figure.scale.setScalar(UNIT);
    // The explorer faces +z; the soldier looks down -z.
    figure.rotation.y = Math.PI;
    body.add(figure);

    const hips = new THREE.Group();
    hips.position.copy(PIVOTS.torso);
    figure.add(hips);
    const torso = new THREE.Group();
    torso.add(limbMesh("torso", parts));
    hips.add(torso);
    const head = joint(torso, "head", parts, PIVOTS.torso);
    const hat = info.look ? createWornHat(cleanLook(info.look)) : null;
    if (hat) {
      hat.position.y = -NECK_Y;
      head.add(hat);
    }
    const armL = joint(torso, "armL", parts, PIVOTS.torso);
    const armR = joint(torso, "armR", parts, PIVOTS.torso);
    const legL = joint(hips, "legL", parts, PIVOTS.torso);
    const legR = joint(hips, "legR", parts, PIVOTS.torso);

    const items = ITEMS.map(function (key) {
      const holder = new THREE.Group();
      holder.position.copy(HAND);
      holder.quaternion.copy(gripTurn);
      holder.scale.setScalar(ITEM_SCALE);
      const model = viewModels.models[key].group.clone();
      model.visible = true;
      model.traverse(function (node) {
        // The view model's flash plane only marks the muzzle; a sprite flashes instead.
        if (node.isMesh && node.material.blending === THREE.AdditiveBlending) {
          node.visible = false;
          holder.userData.muzzle = node;
        } else if (node.isMesh) {
          node.castShadow = true;
        }
      });
      holder.add(model);
      holder.visible = false;
      armR.add(holder);
      return holder;
    });
    const flagHolders = carriedFlags.map(function (model) {
      const holder = model.group.clone();
      holder.position.copy(poleFoot);
      holder.quaternion.copy(poleTurn);
      holder.scale.setScalar(1 / UNIT);
      holder.visible = false;
      torso.add(holder);
      return holder;
    });
    // What a shot at this soldier hits: a box around the figure, never drawn.
    const hitbox = new THREE.Mesh(hitboxGeometry, hitboxMaterial);
    hitbox.position.y = 50;
    hitbox.userData.id = id;
    figure.add(hitbox);

    const tag = nameTag(info.name, info.color);
    tag.position.y = TAG_HEIGHT;
    tag.visible = !info.hideTag;
    group.add(tag);
    const flash = new THREE.Sprite(flashFire);
    flash.scale.setScalar(FLASH_SIZE);
    flash.visible = false;
    group.add(flash);
    group.visible = false;
    scene.add(group);
    const avatar = {
      id: id, group: group, body: body, hips: hips, torso: torso, head: head,
      armL: armL, armR: armR, legL: legL, legR: legR, items: items, flags: flagHolders, hitbox: hitbox, tag: tag, flash: flash, hat: hat,
      samples: [], crouch: 0, down: 0, run: 0, air: 0, speed: 0, stride: 0,
      weapon: 0, flashTime: 0, kick: 0, swing: -1,
      last: null, name: info.name, color: info.color, look: JSON.stringify(info.look || null)
    };
    avatars.set(id, avatar);
    return avatar;
  }

  function remove(id) {
    const avatar = avatars.get(id);
    if (!avatar) return;
    scene.remove(avatar.group);
    avatar.group.traverse(function (node) {
      if (node.isInstancedMesh) node.dispose();
    });
    if (avatar.hat) avatar.hat.userData.dispose();
    avatar.tag.material.map.dispose();
    avatar.tag.material.dispose();
    avatars.delete(id);
  }

  // Who's in the match (everyone but us), each with hideTag to go without a name
  // over their head. Rebuilds an avatar whose name or color changed.
  function setRoster(list, selfId) {
    roster.clear();
    list.forEach(function (p) { if (p.id !== selfId) roster.set(p.id, p); });
    Array.from(avatars.keys()).forEach(function (id) {
      const info = roster.get(id);
      const avatar = avatars.get(id);
      if (!info || info.name !== avatar.name || info.color !== avatar.color || JSON.stringify(info.look || null) !== avatar.look) remove(id);
      else avatar.tag.visible = !info.hideTag;
    });
  }

  // [x, y, z, yaw, pitch, crouch, down, weapon, running, airborne, flag carried (0 none, 1 red, 2 blue)]
  function setPose(id, pose) {
    if (!roster.has(id)) return;
    const avatar = avatars.get(id) || create(id);
    const now = performance.now();
    avatar.samples.push({ time: now, pose: pose });
    while (avatar.samples.length > 2 && now - avatar.samples[0].time > KEEP) avatar.samples.shift();
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    return a + d * t;
  }

  function ease(current, target, rate, dt) {
    return current + (target - current) * Math.min(1, dt * rate);
  }

  // Limbs for this frame: a walk or run cycle scaled by ground speed, the head
  // and right arm following where they look, and a crouch that drops the hips.
  function animate(avatar, pitch, weapon, carrying, dt) {
    const air = avatar.air;
    const ground = 1 - air;
    const moving = avatar.speed > MOVING ? Math.min(1.6, avatar.speed / WALK_SPEED) : 0;
    if (air < 0.5) avatar.stride += avatar.speed * dt * (avatar.run > 0.5 ? 70 : 90) / (1 + avatar.crouch * 0.5);
    const swing = Math.sin(avatar.stride) * Math.min(1, moving) * (0.55 + avatar.run * 0.35) * (1 - avatar.crouch * 0.4) * ground;
    const crouch = avatar.crouch;
    const bob = moving ? Math.abs(Math.cos(avatar.stride)) * (1.2 + avatar.run * 1.5) * ground : 0;

    avatar.hips.position.y = HIP_Y - crouch * 11 + bob;
    avatar.torso.rotation.x = crouch * 0.35 + avatar.run * 0.25 * ground + air * 0.12;
    // Crouched: a squat, legs shortened (they have no knees) and splayed a little.
    // Airborne: legs tucked, one forward and one back, held still.
    const squat = 1 - crouch * 0.4 - air * 0.15;
    avatar.legL.scale.y = avatar.legR.scale.y = squat;
    avatar.legL.rotation.x = swing - crouch * 0.25 - air * 0.55;
    avatar.legR.rotation.x = -swing - crouch * 0.25 + air * 0.3;
    avatar.legL.rotation.z = crouch * -0.3 - air * 0.08;
    avatar.legR.rotation.z = crouch * 0.3 + air * 0.08;

    // Looking up and down: the head turns, minus any forward lean of the torso.
    const look = Math.max(-0.9, Math.min(0.9, pitch));
    avatar.head.rotation.x = -look * 0.8 - avatar.torso.rotation.x * 0.6;

    const melee = ITEMS[weapon] === "bat";
    const aim = -look - avatar.torso.rotation.x;
    if (avatar.swing >= 0) avatar.swing += dt;
    if (avatar.swing >= SWING_TIME || !melee) avatar.swing = -1;
    avatar.kick = Math.max(0, avatar.kick - dt * 5);
    avatar.flashTime = Math.max(0, avatar.flashTime - dt);
    if (carrying) {
      // Flag across the chest in both hands.
      avatar.armR.quaternion.copy(holdR);
      avatar.armL.quaternion.copy(holdL);
    } else if (melee && avatar.swing >= 0) {
      // Mid-swing: both hands on the bat, chopping down in front.
      const arm = swingPose(avatar.swing / SWING_TIME);
      avatar.armR.rotation.set(arm[0], 0, arm[1]);
      avatar.armL.rotation.set(arm[0] + 0.2, 0, 0.5);
    } else if (melee) {
      // Bat up on the shoulder, swinging a little with the stride.
      avatar.armR.rotation.set(-0.9 + swing * 0.15, 0, 0.15);
      avatar.armL.rotation.set(swing * 0.8 - air * 0.6, 0, -0.1 - air * 0.5);
    } else {
      // Gun held out front along the line of sight, steadied by the left hand,
      // kicking up a little with each shot.
      const kick = avatar.kick * (ITEMS[weapon] === "mg" ? 0.15 : 0.4);
      avatar.armR.rotation.set(-Math.PI / 2 + aim + swing * 0.05 - kick, 0, 0);
      avatar.armL.rotation.set(-1.25 + aim * 0.8 + swing * 0.05 - kick, 0, 0.55);
    }
    avatar.weapon = weapon;
    avatar.flags.forEach(function (holder, i) { holder.visible = carrying === i + 1; });
    avatar.items.forEach(function (item, i) { item.visible = !carrying && i === weapon; });
  }

  // The world position of a teammate's muzzle (or hand, for the bat).
  function muzzleOf(avatar, out, weapon) {
    const item = avatar.items[weapon === undefined ? avatar.weapon : weapon];
    const mark = item && item.userData.muzzle;
    avatar.group.updateMatrixWorld(true);
    if (mark) return mark.getWorldPosition(out);
    return avatar.armR.localToWorld(out.copy(HAND));
  }

  function update(dt) {
    const at = performance.now() - DELAY;
    avatars.forEach(function (avatar) {
      const s = avatar.samples;
      if (!s.length) return;
      let a = s[0];
      let b = s[0];
      for (let i = 0; i < s.length; i++) {
        if (s[i].time <= at) a = s[i];
        if (s[i].time >= at) { b = s[i]; break; }
        b = s[i];
      }
      const span = b.time - a.time;
      const t = span > 0 ? Math.min(1, Math.max(0, (at - a.time) / span)) : 1;
      const p = a.pose;
      const q = b.pose;
      avatar.group.visible = true;
      const x = p[0] + (q[0] - p[0]) * t;
      const y = p[1] + (q[1] - p[1]) * t;
      const z = p[2] + (q[2] - p[2]) * t;
      if (avatar.last && dt > 0) {
        const moved = Math.hypot(x - avatar.last.x, z - avatar.last.z) / dt;
        avatar.speed = ease(avatar.speed, Math.min(moved, 0.6), 10, dt);
      }
      avatar.last = { x: x, z: z };
      avatar.group.position.set(x, y, z);
      avatar.body.rotation.y = lerpAngle(p[3], q[3], t);
      avatar.crouch = ease(avatar.crouch, q[5] ? 1 : 0, 12, dt);
      avatar.run = ease(avatar.run, q[8] && !q[5] ? 1 : 0, 8, dt);
      avatar.down = ease(avatar.down, q[6] ? 1 : 0, 8, dt);
      avatar.air = ease(avatar.air, q[9] && !q[6] ? 1 : 0, 14, dt);
      animate(avatar, p[4] + (q[4] - p[4]) * t, Number.isInteger(q[7]) ? q[7] : 0, q[6] ? 0 : q[10] | 0, dt);
      avatar.body.rotation.x = -avatar.down * Math.PI / 2;
      avatar.body.position.y = avatar.down * 0.003;
      avatar.tag.position.y = TAG_HEIGHT * (1 - avatar.crouch * 0.25) * (1 - avatar.down * 0.7);
      avatar.flash.visible = avatar.flashTime > 0;
      if (avatar.flash.visible) avatar.flash.position.copy(muzzleOf(avatar, spot)).sub(avatar.group.position);
    });
  }

  // A teammate fired or swung: flash, kick or swing their avatar, and return where
  // their shot starts from (null if they aren't in view yet).
  function fired(id, shot) {
    const avatar = avatars.get(id);
    if (!avatar || !avatar.group.visible || !shot) return null;
    const key = ITEMS[shot.w];
    if (key === "bat") {
      avatar.swing = 0;
    } else if (key) {
      avatar.kick = 1;
      avatar.flashTime = FLASH_TIME;
      avatar.flash.material = key === "ray" ? flashRay : flashFire;
      avatar.flash.material.rotation = Math.random() * Math.PI;
    }
    return muzzleOf(avatar, new THREE.Vector3(), shot.w);
  }

  // The nearest soldier along a ray who's up and passes the filter (by id).
  const ray = new THREE.Raycaster();
  function hitTest(origin, direction, far, filter) {
    const boxes = [];
    avatars.forEach(function (avatar) {
      const s = avatar.samples;
      if (!avatar.group.visible || !s.length || s[s.length - 1].pose[6]) return;
      if (filter && !filter(avatar.id)) return;
      avatar.group.updateMatrixWorld(true);
      boxes.push(avatar.hitbox);
    });
    if (!boxes.length) return null;
    ray.set(origin, direction);
    ray.far = far;
    const hits = ray.intersectObjects(boxes, false);
    if (!hits.length) return null;
    return { point: hits[0].point, distance: hits[0].distance, id: hits[0].object.userData.id };
  }

  function count() {
    return avatars.size;
  }

  // Where each teammate who's still up is right now (newest pose, feet).
  function positions() {
    const out = [];
    avatars.forEach(function (avatar) {
      const s = avatar.samples;
      if (!s.length) return;
      const p = s[s.length - 1].pose;
      if (p[6]) return;
      out.push({ id: avatar.id, x: p[0], y: p[1], z: p[2] });
    });
    return out;
  }

  function dispose() {
    Array.from(avatars.keys()).forEach(remove);
    geometry.dispose();
    material.dispose();
    viewModels.dispose();
    glow.dispose();
    flashFire.dispose();
    flashRay.dispose();
    carriedFlags.forEach(function (model) {
      model.group.traverse(function (node) {
        if (node.isMesh) node.geometry.dispose();
      });
      model.materials.forEach(function (m) { m.dispose(); });
    });
    hitboxGeometry.dispose();
    hitboxMaterial.dispose();
  }

  return {
    setRoster: setRoster, setPose: setPose, update: update, fired: fired,
    count: count, positions: positions, hitTest: hitTest, dispose: dispose
  };
}
