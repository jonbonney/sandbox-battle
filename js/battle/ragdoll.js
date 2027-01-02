import * as THREE from "three";
import * as CANNON from "../../vendor/cannon-es/cannon-es.js";
import { PIECE_SIZE } from "../build/bucket.js?v=pk107";
import { SANDBOX } from "../build/sandbox.js?v=flag57";

const UNIT = PIECE_SIZE.figureHeight / 100;
// Physics runs in figure units, where the soldier is 100 units tall.
// World-scale coordinates are too small for a stable contact solver.
const SCALE = 1 / UNIT;
const GRAVITY = 1.35 * SCALE;
const STEP = 1 / 60;

const GROUP_GROUND = 1;
const GROUP_TORSO = 2;
const GROUP_HEAD = 4;
const GROUP_ARM = 8;
const GROUP_LEG = 16;

function saveRest(object) {
  return {
    parent: object.parent,
    position: object.position.clone(),
    quaternion: object.quaternion.clone(),
    scale: object.scale.clone()
  };
}

function restoreRest(object, rest) {
  rest.parent.add(object);
  object.position.copy(rest.position);
  object.quaternion.copy(rest.quaternion);
  object.scale.copy(rest.scale);
}

function makeBody(object, mass, group, mask) {
  const position = object.getWorldPosition(new THREE.Vector3());
  const quaternion = object.getWorldQuaternion(new THREE.Quaternion());
  const body = new CANNON.Body({
    mass: mass,
    position: new CANNON.Vec3(position.x * SCALE, position.y * SCALE, position.z * SCALE),
    quaternion: new CANNON.Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w),
    linearDamping: 0.18,
    angularDamping: 0.28,
    collisionFilterGroup: group,
    collisionFilterMask: mask
  });
  body.object = object;
  return body;
}

function addBox(body, hx, hy, hz, ox, oy, oz) {
  body.addShape(
    new CANNON.Box(new CANNON.Vec3(hx, hy, hz)),
    new CANNON.Vec3(ox, oy, oz)
  );
}

function addSphere(body, radius, ox, oy, oz) {
  body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(ox, oy, oz));
}

function addLimb(body, radius, length, ox, oy) {
  body.addShape(
    new CANNON.Cylinder(radius, radius, length, 8),
    new CANNON.Vec3(ox, oy, 0)
  );
  body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(ox, oy - length * 0.5, 0));
  body.addShape(new CANNON.Sphere(radius), new CANNON.Vec3(ox, oy + length * 0.5, 0));
}

function jointWorld(a, b, pivot, axisA, axisB, angle, twist) {
  const world = new CANNON.Vec3(pivot.x * SCALE, pivot.y * SCALE, pivot.z * SCALE);
  const pivotA = a.pointToLocalFrame(world);
  const pivotB = b.pointToLocalFrame(world);
  return new CANNON.ConeTwistConstraint(a, b, {
    pivotA: pivotA,
    pivotB: pivotB,
    axisA: new CANNON.Vec3(axisA[0], axisA[1], axisA[2]),
    axisB: new CANNON.Vec3(axisB[0], axisB[1], axisB[2]),
    angle: angle,
    twistAngle: twist,
    collideConnected: false,
    maxForce: 1e6
  });
}

function makeGround(terrain) {
  const span = 1.45;
  const cells = 36;
  const element = (span * 2 * SCALE) / cells;
  const data = [];
  for (let i = 0; i <= cells; i++) {
    const column = [];
    const x = -span + (span * 2 * i) / cells;
    for (let j = 0; j <= cells; j++) {
      const z = span - (span * 2 * j) / cells;
      const height = terrain ? terrain.heightAt(x, z) : 0;
      column.push(height * SCALE);
    }
    data.push(column);
  }
  const shape = new CANNON.Heightfield(data, { elementSize: element });
  const body = new CANNON.Body({
    mass: 0,
    collisionFilterGroup: GROUP_GROUND,
    collisionFilterMask: GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG
  });
  body.addShape(shape);
  // Heightfield height is local +z. Tip it so that axis becomes world +y.
  body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  body.position.set(-span * SCALE, 0, span * SCALE);
  return body;
}

function addStaticBox(world, hx, hy, hz, x, y, z) {
  const body = new CANNON.Body({
    mass: 0,
    collisionFilterGroup: GROUP_GROUND,
    collisionFilterMask: GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG
  });
  body.addShape(new CANNON.Box(new CANNON.Vec3(hx * SCALE, hy * SCALE, hz * SCALE)));
  body.position.set(x * SCALE, y * SCALE, z * SCALE);
  world.addBody(body);
}

// Wooden frame boards, plus tall walls just outside them so a launched body
// cannot drop off the map. Living soldiers use the same outer edge.
function addBounds(world) {
  const halfW = SANDBOX.width / 2;
  const halfD = SANDBOX.depth / 2;
  const wall = SANDBOX.wall;
  const frameH = SANDBOX.wallHeight;
  const frameHy = frameH / 2;
  addStaticBox(world, halfW + wall, frameHy, wall / 2, 0, frameHy, -(halfD + wall / 2));
  addStaticBox(world, halfW + wall, frameHy, wall / 2, 0, frameHy, halfD + wall / 2);
  addStaticBox(world, wall / 2, frameHy, halfD, -(halfW + wall / 2), frameHy, 0);
  addStaticBox(world, wall / 2, frameHy, halfD, halfW + wall / 2, frameHy, 0);

  const boundH = 2;
  const boundT = 0.24;
  const boundHy = boundH / 2;
  const outerX = halfW + wall;
  const outerZ = halfD + wall;
  addStaticBox(world, outerX + boundT, boundHy, boundT / 2, 0, boundHy, -(outerZ + boundT / 2));
  addStaticBox(world, outerX + boundT, boundHy, boundT / 2, 0, boundHy, outerZ + boundT / 2);
  addStaticBox(world, boundT / 2, boundHy, outerZ + boundT, -(outerX + boundT / 2), boundHy, 0);
  addStaticBox(world, boundT / 2, boundHy, outerZ + boundT, outerX + boundT / 2, boundHy, 0);
}

function addShapeBody(world, shape, x, y, z, yaw) {
  const body = new CANNON.Body({
    mass: 0,
    collisionFilterGroup: GROUP_GROUND,
    collisionFilterMask: GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG
  });
  body.addShape(shape);
  body.position.set(x * SCALE, y * SCALE, z * SCALE);
  if (yaw) body.quaternion.setFromEuler(0, yaw, 0);
  world.addBody(body);
  return body;
}

// Towers and walls are solid frustums, including the buried skirt.
// One or two cylinders per piece keeps ragdoll physics cheap.
function addCastleSolid(world, s) {
  const baseY = SANDBOX.sandY - PIECE_SIZE.sandInset + (s.lift || 0);
  if (s.type === "tower") {
    const slope = (PIECE_SIZE.towerRadius - PIECE_SIZE.towerTop) / PIECE_SIZE.towerHeight;
    const bottom = PIECE_SIZE.towerRadius + slope * PIECE_SIZE.baseDrop;
    const height = PIECE_SIZE.baseDrop + PIECE_SIZE.towerHeight;
    return addShapeBody(
      world,
      new CANNON.Cylinder(PIECE_SIZE.towerTop * SCALE, bottom * SCALE, height * SCALE, 12),
      s.x,
      baseY + (PIECE_SIZE.towerHeight - PIECE_SIZE.baseDrop) / 2,
      s.z
    );
  }
  const body = addShapeBody(
    world,
    new CANNON.Cylinder(PIECE_SIZE.wallRadius * SCALE, PIECE_SIZE.wallRadius * SCALE, PIECE_SIZE.baseDrop * SCALE, 10),
    s.x,
    baseY - PIECE_SIZE.baseDrop / 2,
    s.z
  );
  body.addShape(
    new CANNON.Cylinder(PIECE_SIZE.wallTop * SCALE, PIECE_SIZE.wallRadius * SCALE, PIECE_SIZE.wallHeight * SCALE, 10),
    new CANNON.Vec3(0, (PIECE_SIZE.baseDrop + PIECE_SIZE.wallHeight) / 2 * SCALE, 0)
  );
  return body;
}

// After a blast, one static body holds the cached merged boxes for that piece.
function addCastleBoxes(world, s) {
  const boxes = s.grid && s.grid.boxes;
  if (!boxes || !boxes.length) return null;
  const body = new CANNON.Body({
    mass: 0,
    collisionFilterGroup: GROUP_GROUND,
    collisionFilterMask: GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG
  });
  const yaw = Math.atan2(s.sin, s.cos);
  body.position.set(s.x * SCALE, s.grid.baseY * SCALE, s.z * SCALE);
  if (yaw) body.quaternion.setFromEuler(0, yaw, 0);
  boxes.forEach(function (box) {
    body.addShape(
      new CANNON.Box(new CANNON.Vec3(box.hx * SCALE, box.hy * SCALE, box.hz * SCALE)),
      new CANNON.Vec3(box.x * SCALE, box.y * SCALE, box.z * SCALE)
    );
  });
  world.addBody(body);
  return body;
}

function addCastles(world, terrain) {
  const bodies = [];
  if (!terrain || !terrain.shapes) return bodies;
  terrain.shapes.forEach(function (s) {
    if (s.type !== "tower" && s.type !== "wall") return;
    if (s.grid && s.grid.carved) {
      const body = addCastleBoxes(world, s);
      if (body) bodies.push(body);
      return;
    }
    const body = addCastleSolid(world, s);
    if (body) bodies.push(body);
  });
  return bodies;
}

function refreshCastles(rag) {
  if (!rag.terrain || rag.castleRev === rag.terrain.castleRev) return;
  rag.castles.forEach(function (body) { rag.world.removeBody(body); });
  rag.castles = addCastles(rag.world, rag.terrain);
  rag.castleRev = rag.terrain.castleRev;
}

function syncMesh(body) {
  const object = body.object;
  object.position.set(body.position.x / SCALE, body.position.y / SCALE, body.position.z / SCALE);
  object.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  object.updateMatrixWorld(true);
}

// Rigid bodies for the torso, head, arms, and legs, held together by cone-twist
// joints. The visible pieces copy those bodies, so a limb stays one solid piece.
export function startRagdoll(avatar, terrain, impulse, rest) {
  const scene = avatar.group.parent;
  if (!scene || avatar.ragdoll) return avatar.ragdoll;
  avatar.group.updateMatrixWorld(true);

  const parts = [avatar.head, avatar.armL, avatar.armR, avatar.torso, avatar.legL, avatar.legR];
  if (!rest) rest = parts.map(saveRest);
  const neckP = avatar.head.getWorldPosition(new THREE.Vector3());
  const shoulderLP = avatar.armL.getWorldPosition(new THREE.Vector3());
  const shoulderRP = avatar.armR.getWorldPosition(new THREE.Vector3());
  const hipLP = avatar.legL.getWorldPosition(new THREE.Vector3());
  const hipRP = avatar.legR.getWorldPosition(new THREE.Vector3());

  scene.attach(avatar.head);
  scene.attach(avatar.armL);
  scene.attach(avatar.armR);
  scene.attach(avatar.legL);
  scene.attach(avatar.legR);
  scene.attach(avatar.torso);
  parts.forEach(function (part) { part.userData.outlinePlayer = true; });
  avatar.flags.forEach(function (flag) { flag.visible = false; });

  // Shapes are inset from the sockets, so neighbouring pieces can collide
  // without starting the fall already buried in each other.
  const torsoMask = GROUP_GROUND | GROUP_ARM | GROUP_LEG;
  const headMask = GROUP_GROUND | GROUP_TORSO | GROUP_ARM | GROUP_LEG;
  const armMask = GROUP_GROUND | GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG;
  const legMask = GROUP_GROUND | GROUP_TORSO | GROUP_HEAD | GROUP_ARM | GROUP_LEG;

  const torso = makeBody(avatar.torso, 8, GROUP_TORSO, torsoMask);
  const head = makeBody(avatar.head, 2.2, GROUP_HEAD, headMask);
  const armL = makeBody(avatar.armL, 1.1, GROUP_ARM, armMask);
  const armR = makeBody(avatar.armR, 1.1, GROUP_ARM, armMask);
  const legL = makeBody(avatar.legL, 2, GROUP_LEG, legMask);
  const legR = makeBody(avatar.legR, 2, GROUP_LEG, legMask);

  // Torso includes the pelvis, so the hips cannot sink to the sand and stand
  // the body back up on a flat box. Limbs start below their sockets.
  addBox(torso, 15, 20, 12, 0, 16, -1);
  addSphere(head, 16, 0, 18, 1);
  addLimb(armL, 6, 14, 3.5, -16);
  addLimb(armR, 6, 14, -3.5, -16);
  addLimb(legL, 6.5, 12, 0, -19);
  addLimb(legR, 6.5, 12, 0, -19);

  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAVITY, 0) });
  world.allowSleep = true;
  world.solver.iterations = 20;
  // Low enough that planted feet slip and the stance collapses, high enough
  // that the body stops instead of skating across the sand.
  world.defaultContactMaterial.friction = 0.22;
  world.defaultContactMaterial.restitution = 0.02;
  world.addBody(makeGround(terrain));
  addBounds(world);
  const castles = addCastles(world, terrain);
  [torso, head, armL, armR, legL, legR].forEach(function (body) { world.addBody(body); });

  const up = [0, 1, 0];
  const down = [0, -1, 0];
  world.addConstraint(jointWorld(head, torso, neckP, up, up, 0.42, 0.28));
  world.addConstraint(jointWorld(armL, torso, shoulderLP, down, down, 1.05, 0.45));
  world.addConstraint(jointWorld(armR, torso, shoulderRP, down, down, 1.05, 0.45));
  world.addConstraint(jointWorld(legL, torso, hipLP, down, down, 0.9, 0.32));
  world.addConstraint(jointWorld(legR, torso, hipRP, down, down, 0.9, 0.32));

  const push = impulse || { x: 0, y: 0.04, z: 0 };
  // Spin the corpse as one piece. Each joint point must share a velocity,
  // otherwise the solver cancels the spin and the body stays on its feet.
  const horiz = Math.hypot(push.x, push.z);
  const spin = 12;
  let dirX = horiz > 0.001 ? push.x / horiz : 0;
  let dirZ = horiz > 0.001 ? push.z / horiz : -1;
  if (horiz <= 0.001) {
    // No shot direction: tip the corpse toward its back so it does not stay standing.
    const back = torso.quaternion.vmult(new CANNON.Vec3(0, 0, -1));
    const flat = Math.hypot(back.x, back.z) || 1;
    dirX = back.x / flat;
    dirZ = back.z / flat;
  }
  const omega = new CANNON.Vec3(dirZ * spin, 0, -dirX * spin);
  const linear = new CANNON.Vec3(push.x * SCALE, push.y * SCALE, push.z * SCALE);
  [torso, head, armL, armR, legL, legR].forEach(function (body) {
    const offset = body.position.vsub(torso.position);
    const swirl = omega.cross(offset);
    body.velocity.set(linear.x + swirl.x, linear.y + swirl.y, linear.z + swirl.z);
    body.angularVelocity.copy(omega);
    body.wakeUp();
  });

  const pelvis = { x: 0, y: 0, z: 0 };
  avatar.ragdoll = {
    world: world,
    bodies: [torso, head, armL, armR, legL, legR],
    rest: rest,
    parts: parts,
    pts: { pelvis: pelvis },
    accum: 0,
    terrain: terrain,
    castles: castles,
    castleRev: terrain ? terrain.castleRev : 0
  };
  syncBodies(avatar.ragdoll);
  return avatar.ragdoll;
}

function syncBodies(rag) {
  rag.bodies.forEach(syncMesh);
  const torso = rag.bodies[0];
  rag.pts.pelvis.x = torso.position.x / SCALE;
  rag.pts.pelvis.y = torso.position.y / SCALE;
  rag.pts.pelvis.z = torso.position.z / SCALE;
}

export function stepRagdoll(rag, dt) {
  if (!rag) return;
  refreshCastles(rag);
  rag.accum += Math.min(dt, 0.05);
  let steps = 0;
  while (rag.accum >= STEP && steps < 3) {
    rag.world.step(STEP);
    rag.accum -= STEP;
    steps++;
  }
  syncBodies(rag);
}

// Settled once the body is down and barely moving. The height check is loose:
// a body on the frame or a wall can sit well above the sand under its pelvis.
export function ragdollSettled(rag, terrain) {
  if (!rag || rag.stand) return false;
  const p = rag.pts.pelvis;
  const ground = terrain ? terrain.heightAt(p.x, p.z, p.y + 0.02) : 0;
  const body = rag.bodies[0];
  const vy = Math.abs(body.velocity.y) / SCALE;
  const speed = body.velocity.length() / SCALE;
  const still = vy < 0.15 && speed < 0.25;
  const asleep = body.sleepState === CANNON.Body.SLEEPING;
  return (still || asleep) && p.y <= ground + 0.22;
}

// How long a surviving soldier takes to rise from the ragdoll back to their feet.
export const STAND_TIME = 0.7;

function worldPose(object) {
  return {
    position: object.getWorldPosition(new THREE.Vector3()),
    quaternion: object.getWorldQuaternion(new THREE.Quaternion())
  };
}

// A knockdown during the stand-up blend: drop the blend and fall again from the
// pose the body is in right now, keeping the original standing rest pose.
export function resumeRagdoll(avatar, terrain, impulse) {
  const rag = avatar.ragdoll;
  if (!rag) return startRagdoll(avatar, terrain, impulse);
  if (!rag.stand) return rag;
  const rest = rag.rest;
  avatar.ragdoll = null;
  return startRagdoll(avatar, terrain, impulse, rest);
}

// Freeze the fallen pose, then blend each piece toward the standing pose sampled by `sampleStand`.
export function beginStand(avatar, sampleStand) {
  const rag = avatar.ragdoll;
  if (!rag || rag.stand) return false;
  const scene = avatar.group.parent;
  if (!scene) return false;
  const from = rag.parts.map(worldPose);
  rag.parts.forEach(function (part, i) { restoreRest(part, rag.rest[i]); });
  const to = sampleStand();
  rag.parts.forEach(function (part, i) {
    scene.attach(part);
    part.position.copy(from[i].position);
    part.quaternion.copy(from[i].quaternion);
    part.updateMatrixWorld(true);
  });
  rag.stand = { t: 0, from: from, to: to };
  return true;
}

export function stepStand(avatar, dt) {
  const rag = avatar.ragdoll;
  if (!rag || !rag.stand) return true;
  const stand = rag.stand;
  stand.t = Math.min(1, stand.t + dt / STAND_TIME);
  const k = stand.t * stand.t * (3 - 2 * stand.t);
  rag.parts.forEach(function (part, i) {
    part.position.lerpVectors(stand.from[i].position, stand.to[i].position, k);
    part.quaternion.slerpQuaternions(stand.from[i].quaternion, stand.to[i].quaternion, k);
    part.updateMatrixWorld(true);
  });
  const torso = rag.parts[3];
  rag.pts.pelvis.x = torso.position.x;
  rag.pts.pelvis.y = torso.position.y;
  rag.pts.pelvis.z = torso.position.z;
  return stand.t >= 1;
}

export function stopRagdoll(avatar) {
  const rag = avatar.ragdoll;
  if (!rag) return;
  restoreRest(avatar.torso, rag.rest[3]);
  restoreRest(avatar.head, rag.rest[0]);
  restoreRest(avatar.armL, rag.rest[1]);
  restoreRest(avatar.armR, rag.rest[2]);
  restoreRest(avatar.legL, rag.rest[4]);
  restoreRest(avatar.legR, rag.rest[5]);
  avatar.ragdoll = null;
}
