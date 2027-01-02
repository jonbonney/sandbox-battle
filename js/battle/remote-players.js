import * as THREE from "three";
import { npcParts, createWornHat } from "../build/npc.js?v=look65";
import { cleanLook } from "../look.js?v=look9";
import { PIECE_SIZE } from "../build/bucket.js?v=pk107";
import { createViewModels } from "./viewmodels.js?v=arsenal21";
import { createFlagModel } from "./flag.js?v=pk70";
import { startRagdoll, resumeRagdoll, stepRagdoll, stopRagdoll, ragdollSettled, beginStand, stepStand } from "./ragdoll.js?v=rag96";


// Teammates drawn a little in the past so their 20 Hz poses blend smoothly.
const DELAY = 110;
const KEEP = 1000;
// A pose jump bigger than a stride is a respawn or other teleport, not a step.
const TELEPORT = 0.35;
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
// The explorer faces +z, so its right is -x; the battle figure is turned to face -z
// and keeps that local right. Match the character preview's right-hand hold.
const HAND = new THREE.Vector3(-4, -20, 2);
const ITEM_SCALE = 90;
// Weapon slots, in the order the arsenal uses.
const ITEMS = ["mg", "shotgun", "rocket", "ray", "bat", "medkit", "frag", "smoke"];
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
  if (Math.abs(x) >= 15 && y > 26 && y < 60) return x < 0 ? "armR" : "armL";
  if (y <= 26 && x !== 0) return x < 0 ? "legL" : "legR";
  if (y > 26 && y < 38 && Math.abs(x) < 12) return "pelvis";
  return "torso";
}

const PIVOTS = {
  torso: new THREE.Vector3(0, HIP_Y, 0),
  pelvis: new THREE.Vector3(0, HIP_Y, 0),
  head: new THREE.Vector3(0, NECK_Y, 0),
  armL: new THREE.Vector3(SHOULDER_X, SHOULDER_Y, 0),
  armR: new THREE.Vector3(-SHOULDER_X, SHOULDER_Y, 0),
  legL: new THREE.Vector3(-HIP_X, HIP_Y, 0),
  legR: new THREE.Vector3(HIP_X, HIP_Y, 0)
};

export function createRemotePlayers(options) {
  const scene = options.scene;
  const terrain = options.terrain || null;
  const lookTargets = options.targets || [];
  let corpseId = null;
  const knocks = new Map();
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
  const aimR = new THREE.Vector3(-5, 10, 14).sub(shoulderR).normalize();
  const aimL = new THREE.Vector3(4, 30, 16).sub(shoulderL).normalize();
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
  // Look ray, then barrel-to-hit alignment for the third-person gun pose.
  const LOOK_FAR = 14;
  const LOOK_NEAR = 0.04;
  const LOOK_STEP = 0.01;
  const EYE = PIECE_SIZE.figureHeight * 0.86;
  const CROUCH_EYE = EYE * 0.55;
  const lookRay = new THREE.Raycaster();
  const lookOrigin = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  const lookPoint = new THREE.Vector3();
  const barrelAt = new THREE.Vector3();
  const barrelDir = new THREE.Vector3();
  const torsoQuat = new THREE.Quaternion();
  const torsoInv = new THREE.Quaternion();
  const axisX = new THREE.Vector3();
  const axisY = new THREE.Vector3();
  const axisZ = new THREE.Vector3();
  const upLocal = new THREE.Vector3();
  const aimBasis = new THREE.Matrix4();
  const supportTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0.12, -0.55));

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
    const worn = info.look ? cleanLook(info.look) : { shirt: info.color, hat: "cap", cap: info.color };
    const parts = npcParts(worn);
    const group = new THREE.Group();
    group.userData.outlinePlayer = true;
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
    const pelvis = limbMesh("pelvis", parts);
    torso.add(pelvis);
    hips.add(torso);
    const head = joint(torso, "head", parts, PIVOTS.torso);
    const hat = createWornHat(worn);
    if (hat) {
      hat.position.y = -NECK_Y;
      head.add(hat);
    }
    const armL = joint(torso, "armL", parts, PIVOTS.torso);
    const armR = joint(torso, "armR", parts, PIVOTS.torso);
    const legL = joint(hips, "legL", parts, PIVOTS.torso);
    const legR = joint(hips, "legR", parts, PIVOTS.torso);
    legL.rotation.order = "YXZ";
    legR.rotation.order = "YXZ";
    // Ragdolls detach these parts from the group, so each one keeps the player outline tag.
    [head, armL, armR, torso, legL, legR].forEach(function (part) {
      part.userData.outlinePlayer = true;
    });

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
      id: id, group: group, body: body, hips: hips, torso: torso, pelvis: pelvis, head: head,
      armL: armL, armR: armR, legL: legL, legR: legR, items: items, flags: flagHolders, hitbox: hitbox, tag: tag, flash: flash, hat: hat,
      samples: [], crouch: 0, down: 0, run: 0, air: 0, speed: 0, fwd: 0, side: 0, stride: 0,
      weapon: 0, flashTime: 0, kick: 0, swing: -1,
      aimReady: false, aimArm: new THREE.Quaternion(), aimDue: false,
      last: null, name: info.name, color: info.color, look: JSON.stringify(info.look || null),
      ragdoll: null, knock: knocks.get(id) || null, warpAt: 0
    };
    avatars.set(id, avatar);
    return avatar;
  }

  function remove(id) {
    const avatar = avatars.get(id);
    if (!avatar) return;
    stopRagdoll(avatar);
    knocks.delete(id);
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
      if (id === corpseId) return;
      const info = roster.get(id);
      const avatar = avatars.get(id);
      if (!info || info.name !== avatar.name || info.color !== avatar.color || JSON.stringify(info.look || null) !== avatar.look) remove(id);
      else avatar.tag.visible = !info.hideTag;
    });
  }

  // Our own body, shown only while we are down.
  function setCorpse(info) {
    if (corpseId && (!info || info.id !== corpseId)) {
      remove(corpseId);
      corpseId = null;
    }
    if (!info) return;
    corpseId = info.id;
    roster.set(info.id, info);
    const avatar = avatars.get(info.id) || create(info.id);
    avatar.tag.visible = false;
  }

  // Shot knockback, in world units per second, used when this soldier ragdolls.
  function setKnock(id, impulse) {
    if (!impulse) {
      knocks.delete(id);
      const avatar = avatars.get(id);
      if (avatar) avatar.knock = null;
      return;
    }
    knocks.set(id, impulse);
    const avatar = avatars.get(id);
    if (avatar) avatar.knock = impulse;
  }

  // Where a ragdoll is, and whether it has come to rest on the ground.
  function ragdollState(id) {
    const avatar = avatars.get(id);
    if (!avatar || !avatar.ragdoll) return null;
    const p = avatar.ragdoll.pts.pelvis;
    return { x: p.x, y: p.y, z: p.z, settled: ragdollSettled(avatar.ragdoll, terrain) };
  }

  // Pelvis of our fallen body, so the death camera can stay with it.
  function corpsePoint() {
    const avatar = corpseId && avatars.get(corpseId);
    if (!avatar) return null;
    if (avatar.ragdoll) {
      const p = avatar.ragdoll.pts.pelvis;
      return { x: p.x, y: p.y, z: p.z };
    }
    return { x: avatar.group.position.x, y: avatar.group.position.y + 0.02, z: avatar.group.position.z };
  }

  // Latest feet, even if that soldier is already down.
  function spotOf(id) {
    const avatar = avatars.get(id);
    if (!avatar || !avatar.samples.length) return null;
    const p = avatar.samples[avatar.samples.length - 1].pose;
    return { id: id, x: p[0], y: p[1], z: p[2], yaw: p[3], pitch: p[4], crouch: !!p[5], weapon: p[7] };
  }

  // [x, y, z, yaw, pitch, crouch, down, weapon, running, airborne, flag carried, knock x, knock y, knock z]
  function setPose(id, pose) {
    if (!roster.has(id)) return;
    const avatar = avatars.get(id) || create(id);
    const now = performance.now();
    const prev = avatar.samples.length ? avatar.samples[avatar.samples.length - 1].pose : null;
    avatar.samples.push({ time: now, pose: pose });
    while (avatar.samples.length > 2 && now - avatar.samples[0].time > KEEP) avatar.samples.shift();
    // Hide before the delayed view can slide them across to the new spot.
    if (prev && Math.hypot(pose[0] - prev[0], pose[1] - prev[1], pose[2] - prev[2]) > TELEPORT) {
      avatar.warpAt = now;
      avatar.group.visible = false;
      if (avatar.ragdoll) stopRagdoll(avatar);
      avatar.standHold = null;
    }
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
    return a + d * t;
  }

  function ease(current, target, rate, dt) {
    return current + (target - current) * Math.min(1, dt * rate);
  }

  function lookShown(object) {
    for (let node = object; node; node = node.parent) {
      if (!node.visible) return false;
    }
    return true;
  }

  // World hit along the look ray, or a far point on that ray if nothing is hit.
  function lookHit(origin, direction, far, out) {
    let dist = far;
    if (lookTargets.length) {
      lookRay.set(origin, direction);
      lookRay.far = far;
      const hits = lookRay.intersectObjects(lookTargets, true);
      for (let i = 0; i < hits.length; i++) {
        if (hits[i].distance < LOOK_NEAR) continue;
        if (lookShown(hits[i].object)) {
          dist = hits[i].distance;
          break;
        }
      }
    }
    if (terrain) {
      for (let s = LOOK_NEAR; s < dist; s += LOOK_STEP) {
        const y = origin.y + direction.y * s;
        if (y < 0 || terrain.heightAt(origin.x + direction.x * s, origin.z + direction.z * s, y) > y) {
          dist = s;
          break;
        }
      }
    }
    return out.copy(origin).addScaledVector(direction, dist);
  }

  // Point the arm so its -Y (the barrel) follows `barrelLocal` in torso space,
  // with the gun's top kept toward world up.
  function armAlong(arm, barrelLocal) {
    axisY.copy(barrelLocal).negate();
    if (axisY.lengthSq() < 1e-10) axisY.set(0, 0, -1);
    axisY.normalize();
    upLocal.set(0, 1, 0).applyQuaternion(torsoInv);
    axisZ.copy(upLocal).addScaledVector(axisY, -upLocal.dot(axisY));
    if (axisZ.lengthSq() < 1e-8) axisZ.set(0, 0, 1);
    axisZ.addScaledVector(axisY, -axisZ.dot(axisY)).normalize();
    axisX.crossVectors(axisY, axisZ).normalize();
    axisZ.crossVectors(axisX, axisY).normalize();
    aimBasis.makeBasis(axisX, axisY, axisZ);
    arm.quaternion.setFromRotationMatrix(aimBasis);
  }

  function solveGun(avatar, pitch, weapon) {
    const eyeH = EYE + (CROUCH_EYE - EYE) * avatar.crouch;
    const yaw = avatar.body.rotation.y;
    const cp = Math.cos(pitch);
    lookOrigin.set(avatar.group.position.x, avatar.group.position.y + eyeH, avatar.group.position.z);
    lookDir.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    lookHit(lookOrigin, lookDir, LOOK_FAR, lookPoint);

    avatar.armR.rotation.set(-Math.PI / 2, 0, 0);
    for (let i = 0; i < 5; i++) {
      avatar.group.updateMatrixWorld(true);
      muzzleOf(avatar, barrelAt, weapon);
      // Keep the look point in front of the muzzle so a nearby hit still
      // gives a forward barrel line back from that point.
      const ahead = spot.copy(barrelAt).sub(lookOrigin).dot(lookDir);
      const minDist = Math.max(LOOK_NEAR, ahead + 0.035);
      if (lookOrigin.distanceTo(lookPoint) < minDist || spot.copy(lookPoint).sub(barrelAt).dot(lookDir) < 0.02) {
        lookPoint.copy(lookOrigin).addScaledVector(lookDir, minDist);
      }
      barrelDir.copy(lookPoint).sub(barrelAt);
      if (barrelDir.lengthSq() < 1e-10 || barrelDir.dot(lookDir) <= 0) barrelDir.copy(lookDir);
      else barrelDir.normalize();
      avatar.torso.getWorldQuaternion(torsoQuat);
      torsoInv.copy(torsoQuat).invert();
      barrelDir.applyQuaternion(torsoInv);
      armAlong(avatar.armR, barrelDir);
    }
    avatar.group.updateMatrixWorld(true);
    muzzleOf(avatar, barrelAt, weapon);
    barrelDir.copy(lookPoint).sub(barrelAt);
    if (barrelDir.lengthSq() > 1e-10 && barrelDir.dot(lookDir) > 0) {
      barrelDir.normalize();
      avatar.torso.getWorldQuaternion(torsoQuat);
      torsoInv.copy(torsoQuat).invert();
      barrelDir.applyQuaternion(torsoInv);
      armAlong(avatar.armR, barrelDir);
    }
    avatar.aimArm.copy(avatar.armR.quaternion);
    avatar.aimReady = true;
    avatar.aimDue = false;
  }

  function aimGun(avatar, pitch, weapon, kick, dip) {
    // Solve the look ray and barrel line on the first gun hold, then only
    // when that soldier fires. Between shots the last arm angle stays put.
    if (!avatar.aimReady || avatar.aimDue) solveGun(avatar, pitch, weapon);
    else avatar.armR.quaternion.copy(avatar.aimArm);
    if (kick || dip) avatar.armR.rotateX(-kick + dip);
    avatar.armL.quaternion.copy(avatar.armR.quaternion).multiply(supportTurn);
    if (kick || dip) avatar.armL.rotateX((-kick + dip) * 0.4);
  }

  // Limbs for this frame: a walk or run cycle aimed along the way they are
  // moving, the head following where they look, the gun arm holding its last
  // shot pose, and a crouch that drops the hips.
  function animate(avatar, pitch, weapon, carrying, dt, reloading) {
    const air = avatar.air;
    const ground = 1 - air;
    const pace = Math.hypot(avatar.fwd, avatar.side);
    const moving = avatar.speed > MOVING ? Math.min(1.6, avatar.speed / WALK_SPEED) : 0;
    const travel = pace > MOVING ? pace : avatar.speed;
    // Split the step into forward, backward, and sideways, then blend them.
    const dir = pace > MOVING ? 1 / pace : 0;
    const ahead = avatar.fwd * dir;
    const across = avatar.side * dir;
    let fwdW = Math.max(0, ahead);
    let backW = Math.max(0, -ahead);
    let sideW = Math.abs(across);
    const blend = fwdW + backW + sideW;
    if (blend > 0) {
      fwdW /= blend;
      backW /= blend;
      sideW /= blend;
    } else {
      fwdW = 1;
    }
    // Sideways steps are short, so the strafe cycle turns over faster and the
    // feet stay closer to the ground they cover.
    if (air < 0.5) avatar.stride += travel * dt * ((avatar.run > 0.5 ? 70 : 90) + sideW * 110) / (1 + avatar.crouch * 0.5);
    // Positive side is the soldier's right. The figure is turned to face that way,
    // so its own right is local -x.
    const sideSign = across < 0 ? -1 : 1;
    const amp = Math.min(1, moving) * (0.55 + avatar.run * 0.35) * (1 - avatar.crouch * 0.4) * ground;
    const swing = Math.sin(avatar.stride) * amp;
    const crouch = avatar.crouch;
    // Sideways and backward stay walks, even if a forward sprint is still easing out.
    const gait = avatar.run * fwdW;
    // A pure strafe crosses the feet. A diagonal keeps the older parallel stride.
    const along = fwdW + backW;
    const diagonal = Math.min(1, 2 * Math.min(along, sideW));
    const pureSide = sideW * (1 - diagonal);
    const parallel = 1 - pureSide;
    const bob = pureSide > 0.5 ? 0 : (moving ? Math.abs(Math.cos(avatar.stride)) * (1.2 + gait * 1.5) * ground : 0);

    // Strafe holds the hips at 45 degrees. A diagonal turns them toward the
    // step. The chest stays facing forward so the gun keeps its aim.
    const parallelTurn = -sideSign * sideW * 1.45 * ground * (1 - crouch * 0.45);
    const hipTurn = pureSide > 0.5 ? -sideSign * (Math.PI / 4) * ground : parallelTurn;
    avatar.hips.rotation.y = hipTurn;
    avatar.hips.position.y = HIP_Y - crouch * 11 + bob;
    avatar.hips.position.x = 0;
    // A forward run leans in. A backpedal and a strafe stay upright, like a walk.
    avatar.torso.rotation.x = crouch * 0.35 + gait * 0.25 * ground - backW * 0.04 * ground + air * 0.12;
    avatar.torso.rotation.z = 0;
    avatar.torso.rotation.y = -hipTurn;
    // The pelvis turns with the hips. The chest stays square so the gun keeps its aim.
    avatar.pelvis.rotation.y = hipTurn;
    // Crouched: a squat, legs shortened (they have no knees) and splayed a little.
    // Airborne: legs tucked, one forward and one back, held still.
    const squat = 1 - crouch * 0.4 - air * 0.15;
    avatar.legL.scale.y = avatar.legR.scale.y = squat;
    const walkAmp = Math.min(1, moving) * (0.55 + sideW * 0.18) * (1 - avatar.crouch * 0.4) * ground;
    const walkSwing = Math.sin(avatar.stride) * walkAmp;
    // Back diagonals step a little farther than a straight backpedal. The back
    // and side terms otherwise cancel, which kept the stride short.
    const backDiag = backW > 0.2 && sideW > 0.2;
    const backGain = 0.9;
    // With the hips turned, a normal forward stride carries the soldier on a diagonal.
    const parallelL = backDiag ? -walkSwing * 1.08 : fwdW * swing - backW * walkSwing * backGain + sideW * walkSwing * parallel;
    const parallelR = backDiag ? walkSwing * 1.08 : -fwdW * swing + backW * walkSwing * backGain - sideW * walkSwing * parallel;
    const sideAmp = Math.min(1, moving) * ground * pureSide;
    // Pendulum from the hip: out from standing, back through standing, then cross, then out again.
    const phase = Math.sin(avatar.stride);
    const outward = Math.max(0, phase) * 0.42 * sideAmp;
    const crossed = Math.max(0, -phase) * 0.92 * sideAmp;
    const face = pureSide > 0.5 ? -hipTurn : 0;
    avatar.legL.position.set(-HIP_X, 0, 0);
    avatar.legR.position.set(HIP_X, 0, 0);
    avatar.legL.rotation.set(
      parallelL * parallel - crouch * 0.25 - air * 0.55 - crossed * 0.22,
      face,
      crouch * -0.3 - air * 0.08 - outward + crossed
    );
    avatar.legR.rotation.set(
      parallelR * parallel - crouch * 0.25 + air * 0.3 + crossed * 0.18,
      face,
      crouch * 0.3 + air * 0.08 + outward - crossed
    );

    // Looking up and down: the head turns, minus any forward lean of the torso.
    const look = Math.max(-0.9, Math.min(0.9, pitch));
    avatar.head.rotation.x = -look * 0.8 - avatar.torso.rotation.x * 0.6;
    avatar.head.rotation.y = 0;
    avatar.head.rotation.z = 0;

    const melee = ITEMS[weapon] === "bat";
    const kit = ITEMS[weapon] === "medkit" || ITEMS[weapon] === "frag" || ITEMS[weapon] === "smoke";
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
      avatar.armR.rotation.set(arm[0], 0, -arm[1]);
      avatar.armL.rotation.set(arm[0] + 0.2, 0, -0.5);
    } else if (melee || kit) {
      // Bat up on the shoulder, or the medkit held out in one hand.
      avatar.armR.rotation.set((kit ? -1.15 : -0.9) + swing * 0.15, 0, -0.15);
      avatar.armL.rotation.set(swing * 0.8 - air * 0.6, 0, 0.1 + air * 0.5);
    } else {
      // Ray from the eyes to the look point, then swing the right arm so the
      // barrel lies along the line from that point back to the muzzle.
      const kick = avatar.kick * (ITEMS[weapon] === "mg" ? 0.15 : 0.4);
      const dip = reloading ? 0.55 : 0;
      aimGun(avatar, pitch, weapon, kick, dip);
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
      if (avatar.warpAt) {
        if (at < avatar.warpAt) {
          avatar.group.visible = false;
          return;
        }
        while (s.length > 1 && s[0].time < avatar.warpAt) s.shift();
        avatar.warpAt = 0;
        avatar.last = null;
        avatar.speed = 0;
        avatar.fwd = 0;
        avatar.side = 0;
        if (avatar.ragdoll) stopRagdoll(avatar);
        avatar.standHold = null;
      }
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
      const face = lerpAngle(p[3], q[3], t);
      if (avatar.last && dt > 0) {
        const dx = x - avatar.last.x;
        const dz = z - avatar.last.z;
        const moved = Math.hypot(dx, dz) / dt;
        avatar.speed = ease(avatar.speed, Math.min(moved, 0.6), 10, dt);
        // Facing is -z at yaw 0, and the soldier's right is +x.
        const fx = -Math.sin(face);
        const fz = -Math.cos(face);
        const rx = Math.cos(face);
        const rz = -Math.sin(face);
        avatar.fwd = ease(avatar.fwd, Math.max(-0.6, Math.min(0.6, (dx * fx + dz * fz) / dt)), 10, dt);
        avatar.side = ease(avatar.side, Math.max(-0.6, Math.min(0.6, (dx * rx + dz * rz) / dt)), 10, dt);
      } else {
        avatar.fwd = ease(avatar.fwd, 0, 10, dt);
        avatar.side = ease(avatar.side, 0, 10, dt);
      }
      avatar.last = { x: x, z: z };
      const latestPose = s[s.length - 1].pose;
      // A new knockdown can arrive while the delayed view is still standing up.
      const downAgain = !!(latestPose && latestPose[6]);
      if (downAgain && avatar.ragdoll && avatar.ragdoll.stand) {
        const knockPose = latestPose;
        const fromPose = Number.isFinite(knockPose[11]) && Number.isFinite(knockPose[12]) && Number.isFinite(knockPose[13]);
        const knock = avatar.knock || knocks.get(avatar.id);
        resumeRagdoll(avatar, terrain, fromPose ? { x: knockPose[11], y: knockPose[12], z: knockPose[13] } : (knock || {
          x: -Math.sin(avatar.body.rotation.y) * 0.055,
          y: 0.03,
          z: -Math.cos(avatar.body.rotation.y) * 0.055
        }));
        avatar.standHold = null;
      }
      const standing = avatar.ragdoll && avatar.ragdoll.stand;
      if (avatar.standHold) {
        const delayedNear = Math.hypot(x - avatar.standHold.x, z - avatar.standHold.z) < 0.03;
        const stillThere = Math.hypot(latestPose[0] - avatar.standHold.x, latestPose[2] - avatar.standHold.z) < 0.05;
        if (delayedNear || !stillThere || downAgain) avatar.standHold = null;
      }
      const hold = standing || avatar.standHold;
      if (hold) avatar.group.position.set(hold.x, hold.y, hold.z);
      else avatar.group.position.set(x, y, z);
      avatar.body.rotation.y = hold ? hold.yaw : face;
      avatar.crouch = ease(avatar.crouch, q[5] ? 1 : 0, 12, dt);
      avatar.run = ease(avatar.run, q[8] && !q[5] ? 1 : 0, 8, dt);
      avatar.down = ease(avatar.down, q[6] || downAgain ? 1 : 0, 8, dt);
      avatar.air = ease(avatar.air, q[9] && !q[6] && !downAgain ? 1 : 0, 14, dt);
      if (q[6] || (downAgain && avatar.ragdoll)) {
        if (!avatar.ragdoll) {
          animate(avatar, p[4] + (q[4] - p[4]) * t, Number.isInteger(q[7]) ? q[7] : 0, 0, dt, !!q[15]);
          avatar.pelvis.rotation.y = 0;
          const knock = avatar.knock || knocks.get(avatar.id);
          const knockPose = downAgain ? latestPose : q;
          const fromPose = Number.isFinite(knockPose[11]) && Number.isFinite(knockPose[12]) && Number.isFinite(knockPose[13]);
          startRagdoll(avatar, terrain, fromPose ? { x: knockPose[11], y: knockPose[12], z: knockPose[13] } : (knock || {
            x: -Math.sin(avatar.body.rotation.y) * 0.055,
            y: 0.03,
            z: -Math.cos(avatar.body.rotation.y) * 0.055
          }));
        }
        if (avatar.ragdoll && !avatar.ragdoll.stand) stepRagdoll(avatar.ragdoll, dt);
        const pelvis = avatar.ragdoll.pts.pelvis;
        // The body parts leave the group while ragdolling, so pin the tag to the pelvis in group space.
        avatar.tag.position.set(pelvis.x - avatar.group.position.x, pelvis.y - avatar.group.position.y + 0.02, pelvis.z - avatar.group.position.z);
      } else {
        const pitch = p[4] + (q[4] - p[4]) * t;
        const weapon = Number.isInteger(q[7]) ? q[7] : 0;
        const carrying = q[10] | 0;
        if (avatar.ragdoll && !avatar.ragdoll.stand) {
          const pelvis = avatar.ragdoll.pts.pelvis;
          const latest = s[s.length - 1].pose;
          // A respawn jumps back to base. A rocket recovery stands up where the body landed.
          if (!latest[6] && Math.hypot(pelvis.x - latest[0], pelvis.z - latest[2]) < 0.2) {
            const ground = terrain ? terrain.heightAt(pelvis.x, pelvis.z, pelvis.y + 0.02) : latest[1];
            const yaw = latest[3];
            avatar.group.position.set(pelvis.x, ground, pelvis.z);
            avatar.body.rotation.y = yaw;
            beginStand(avatar, function () {
              animate(avatar, latest[4], Number.isInteger(latest[7]) ? latest[7] : 0, latest[10] | 0, 0);
              avatar.body.rotation.x = 0;
              avatar.body.position.y = 0;
              avatar.group.updateMatrixWorld(true);
              return [avatar.head, avatar.armL, avatar.armR, avatar.torso, avatar.legL, avatar.legR].map(function (part) {
                return {
                  position: part.getWorldPosition(new THREE.Vector3()),
                  quaternion: part.getWorldQuaternion(new THREE.Quaternion())
                };
              });
            });
            if (avatar.ragdoll && avatar.ragdoll.stand) {
              avatar.ragdoll.stand.x = pelvis.x;
              avatar.ragdoll.stand.y = ground;
              avatar.ragdoll.stand.z = pelvis.z;
              avatar.ragdoll.stand.yaw = yaw;
              avatar.standHold = avatar.ragdoll.stand;
            } else if (avatar.ragdoll) stopRagdoll(avatar);
          } else if (!latest[6]) stopRagdoll(avatar);
        }
        if (avatar.ragdoll && avatar.ragdoll.stand) {
          if (stepStand(avatar, dt)) stopRagdoll(avatar);
          const pelvis = avatar.ragdoll && avatar.ragdoll.pts.pelvis;
          if (pelvis) avatar.tag.position.set(pelvis.x - avatar.group.position.x, pelvis.y - avatar.group.position.y + 0.02, pelvis.z - avatar.group.position.z);
        } else if (avatar.ragdoll && !avatar.ragdoll.stand) {
          // Stand never started: keep the fallen pose moving instead of freezing it.
          stepRagdoll(avatar.ragdoll, dt);
        }
        if (!avatar.ragdoll) {
          avatar.knock = null;
          knocks.delete(avatar.id);
          animate(avatar, pitch, weapon, carrying, dt, !!q[15]);
          avatar.body.rotation.x = 0;
          avatar.body.position.y = 0;
          // Ragdolling parks the tag over the fallen body. Put it back over the head.
          avatar.tag.position.set(0, TAG_HEIGHT * (1 - avatar.crouch * 0.25), 0);
        }
      }
      avatar.flash.visible = avatar.flashTime > 0;
      if (avatar.flash.visible) avatar.flash.position.copy(muzzleOf(avatar, spot)).sub(avatar.group.position);
    });
  }

  // A teammate fired or swung: flash, kick or swing their avatar, and return where
  // their shot starts from (null if they aren't in view yet).
  function fired(id, shot) {
    const avatar = avatars.get(id);
    if (!avatar || !shot) return null;
    const key = ITEMS[shot.w];
    if (key === "mg" || key === "shotgun" || key === "rocket" || key === "ray") avatar.aimDue = true;
    if (!avatar.group.visible) return null;
    if (key === "bat") {
      avatar.swing = 0;
    } else if (key && key !== "medkit") {
      avatar.kick = 1;
      avatar.flashTime = FLASH_TIME;
      avatar.flash.material = key === "ray" ? flashRay : flashFire;
      avatar.flash.material.rotation = Math.random() * Math.PI;
    }
    return muzzleOf(avatar, new THREE.Vector3(), shot.w);
  }

  function latestPose(avatar) {
    const s = avatar.samples;
    return s.length ? s[s.length - 1].pose : null;
  }

  // Down, and not flagged as still alive: a corpse, which shots pass through.
  function corpsePose(pose) {
    return !!(pose && pose[6] && !pose[14]);
  }

  function ownerOf(object) {
    let found = null;
    avatars.forEach(function (avatar) {
      if (found) return;
      if (avatar.hitbox === object) found = avatar;
      if (!avatar.ragdoll) return;
      avatar.ragdoll.parts.forEach(function (part) {
        part.traverse(function (node) {
          if (node === object) found = avatar;
        });
      });
    });
    return found;
  }

  // The nearest soldier along a ray who can still be hit and passes the filter (by id).
  // Living ragdolls stay hittable; bodies that are already out do not.
  const ray = new THREE.Raycaster();
  const tint = new THREE.Color();
  const bodyMatrix = new THREE.Matrix4();
  const bodyPoint = new THREE.Vector3();

  function addBodyTargets(avatar, targets) {
    function add(node) {
      if (!node) return;
      if (node.isInstancedMesh) {
        targets.push(node);
        return;
      }
      for (let i = 0; i < node.children.length; i++) {
        if (node.children[i].isInstancedMesh) targets.push(node.children[i]);
      }
    }
    add(avatar.torso);
    add(avatar.pelvis);
    add(avatar.head);
    add(avatar.armL);
    add(avatar.armR);
    add(avatar.legL);
    add(avatar.legR);
    if (avatar.hat) targets.push(avatar.hat);
  }

  function poseBody(avatar) {
    if (avatar.ragdoll) {
      avatar.ragdoll.parts.forEach(function (part) { part.updateMatrixWorld(true); });
      return;
    }
    avatar.group.updateMatrixWorld(true);
  }

  function colorFromHit(hit) {
    if (hit.object.isInstancedMesh && hit.instanceId != null && hit.object.instanceColor) {
      hit.object.getColorAt(hit.instanceId, tint);
      return tint;
    }
    const mat = hit.object.material;
    if (mat && mat.color) {
      tint.copy(mat.color);
      return tint;
    }
    return null;
  }

  // Color of the body ellipsoid or hat the ray actually struck.
  function bodyHitColor(avatar, origin, direction, far) {
    const targets = [];
    poseBody(avatar);
    addBodyTargets(avatar, targets);
    if (!targets.length) return null;
    ray.set(origin, direction);
    ray.far = far;
    const hits = ray.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      const color = colorFromHit(hits[i]);
      if (color) return color;
    }
    return null;
  }

  // When a shot only grazes the hit box, use the nearest body part to that point.
  function nearestBodyColor(avatar, point) {
    const targets = [];
    let best = Infinity;
    let found = false;
    poseBody(avatar);
    addBodyTargets(avatar, targets);
    targets.forEach(function (node) {
      node.updateMatrixWorld(true);
      if (node.isInstancedMesh) {
        for (let i = 0; i < node.count; i++) {
          node.getMatrixAt(i, bodyMatrix);
          bodyPoint.setFromMatrixPosition(bodyMatrix).applyMatrix4(node.matrixWorld);
          const d = bodyPoint.distanceToSquared(point);
          if (d < best) {
            best = d;
            node.getColorAt(i, tint);
            found = true;
          }
        }
        return;
      }
      node.traverse(function (mesh) {
        if (!mesh.isMesh || !mesh.material || !mesh.material.color) return;
        mesh.getWorldPosition(bodyPoint);
        const d = bodyPoint.distanceToSquared(point);
        if (d < best) {
          best = d;
          tint.copy(mesh.material.color);
          found = true;
        }
      });
    });
    return found ? tint : null;
  }

  function hitTest(origin, direction, far, filter) {
    const targets = [];
    avatars.forEach(function (avatar) {
      const pose = latestPose(avatar);
      if (!avatar.group.visible || !pose || corpsePose(pose)) return;
      if (filter && !filter(avatar.id)) return;
      if (avatar.ragdoll) {
        avatar.ragdoll.parts.forEach(function (part) {
          part.updateMatrixWorld(true);
          targets.push(part);
        });
        return;
      }
      avatar.group.updateMatrixWorld(true);
      targets.push(avatar.hitbox);
    });
    if (!targets.length) return null;
    ray.set(origin, direction);
    ray.far = far;
    const hits = ray.intersectObjects(targets, true);
    for (let i = 0; i < hits.length; i++) {
      const avatar = ownerOf(hits[i].object);
      if (!avatar) continue;
      const color = bodyHitColor(avatar, origin, direction, far) || nearestBodyColor(avatar, hits[i].point);
      return { point: hits[i].point, distance: hits[i].distance, id: avatar.id, color: color ? color.clone() : null };
    }
    return null;
  }

  // Body-part color at a world point, for a shot that already landed on a soldier.
  function colorAt(point) {
    let best = null;
    let bestD = PIECE_SIZE.figureHeight * 0.85;
    avatars.forEach(function (avatar) {
      if (!avatar.group.visible) return;
      const pose = latestPose(avatar);
      if (!pose || corpsePose(pose)) return;
      let x = avatar.group.position.x;
      let y = avatar.group.position.y + PIECE_SIZE.figureHeight * 0.5;
      let z = avatar.group.position.z;
      if (avatar.ragdoll) {
        x = avatar.ragdoll.pts.pelvis.x;
        y = avatar.ragdoll.pts.pelvis.y;
        z = avatar.ragdoll.pts.pelvis.z;
      }
      const d = Math.hypot(point.x - x, point.y - y, point.z - z);
      if (d < bestD) {
        bestD = d;
        best = avatar;
      }
    });
    return best ? nearestBodyColor(best, point) : null;
  }

  function count() {
    return avatars.size;
  }

  // Where each living teammate is right now. Standing soldiers use their feet.
  // A living ragdoll uses the fallen body, with y brought back to feet height.
  function positions() {
    const out = [];
    avatars.forEach(function (avatar) {
      if (avatar.id === corpseId) return;
      const p = latestPose(avatar);
      if (!p || corpsePose(p)) return;
      if (avatar.ragdoll) {
        const pelvis = avatar.ragdoll.pts.pelvis;
        out.push({
          id: avatar.id,
          x: pelvis.x,
          y: pelvis.y - PIECE_SIZE.figureHeight / 2,
          z: pelvis.z,
          yaw: p[3],
          pitch: p[4],
          crouch: !!p[5],
          prone: true
        });
        return;
      }
      if (p[6]) return;
      out.push({ id: avatar.id, x: p[0], y: p[1], z: p[2], yaw: p[3], pitch: p[4], crouch: !!p[5] });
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
    setRoster: setRoster, setPose: setPose, setCorpse: setCorpse, setKnock: setKnock, spot: spotOf, corpsePoint: corpsePoint, ragdollState: ragdollState, update: update, fired: fired,
    count: count, positions: positions, hitTest: hitTest, colorAt: colorAt, dispose: dispose
  };
}
