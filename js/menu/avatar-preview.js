import * as THREE from "three";
import { npcParts, createWornHat } from "../build/npc.js?v=look65";
import { createViewModels } from "../battle/viewmodels.js?v=arsenal21";
import { loadModel } from "../models.js?v=gltf1";
import { drawToon } from "../build/toon.js?v=toon17";

// The player's explorer on a stand: turning slowly, or at rest facing `rest`
// (radians; negative turns toward screen left). Drag to spin either way.
// In a co-op room the squad stands in a wedge behind the first figure (you),
// each with its own idle.
const TURN_SPEED = 0.45;
// Facing the camera, a figure's right shoulder is toward screen left (-x):
// second behind your right, third behind your left, fourth behind the second's right.
const FORMATION = [
  { x: 0, z: 0 },
  { x: -50, z: -40 },
  { x: 50, z: -40 },
  { x: -100, z: -80 }
];
const BASE_DISTANCE = 310;
// Arms pivot at the shoulders; facing the camera, the right arm is at -x.
const SHOULDER_R = new THREE.Vector3(-17, 55, 0);
const SHOULDER_L = new THREE.Vector3(17, 55, 0);
const HIP_Y = 28;
const HIP_X = 9;
const WALK_SPEED = 0.14;
const MOVING = 0.02;
// Battle clips the character preview can play. Speeds match the soldier.
export const PREVIEW_ANIMS = [
  { id: "idle", label: "Idle" },
  { id: "walk", label: "Walk" },
  { id: "run", label: "Run" },
  { id: "back", label: "Walk back" },
  { id: "left", label: "Strafe left" },
  { id: "right", label: "Strafe right" },
  { id: "diagFL", label: "Forward left" },
  { id: "diagFR", label: "Forward right" },
  { id: "diagBL", label: "Back left" },
  { id: "diagBR", label: "Back right" },
  { id: "crouch", label: "Crouch" },
  { id: "crouchWalk", label: "Crouch walk" },
  { id: "jump", label: "Jump" },
  { id: "reload", label: "Reload" }
];
const CLIPS = {
  idle: {},
  walk: { speed: WALK_SPEED, fwd: WALK_SPEED },
  run: { speed: 0.25, fwd: 0.25, run: 1 },
  back: { speed: WALK_SPEED, fwd: -WALK_SPEED },
  left: { speed: WALK_SPEED, side: -WALK_SPEED },
  right: { speed: WALK_SPEED, side: WALK_SPEED },
  diagFL: { speed: WALK_SPEED, fwd: WALK_SPEED * 0.707, side: -WALK_SPEED * 0.707 },
  diagFR: { speed: WALK_SPEED, fwd: WALK_SPEED * 0.707, side: WALK_SPEED * 0.707 },
  diagBL: { speed: WALK_SPEED, fwd: -WALK_SPEED * 0.707, side: -WALK_SPEED * 0.707 },
  diagBR: { speed: WALK_SPEED, fwd: -WALK_SPEED * 0.707, side: WALK_SPEED * 0.707 },
  crouch: { crouch: 1 },
  crouchWalk: { speed: 0.07, fwd: 0.07, crouch: 1 },
  jump: { jump: 1 },
  reload: { reload: 1 }
};
const HAND = new THREE.Vector3(-4, -20, 2);
const ITEM_SCALE = 90;
// How each item is carried: arm angles (YXZ) for the right arm, and either a
// left-arm reach toward a point along the item (in its own units) or fixed angles.
const CARRY = {
  mg: { right: [0.85, -1.3, 0.1], grip: -0.24 },
  shotgun: { right: [0.85, -1.3, 0.1], grip: -0.32 },
  ray: { right: [0.75, -1.35, 0.1], grip: -0.12 },
  rocket: { right: [0.2, -1.75, -0.25], grip: -0.25 },
  bat: { right: [0, -0.95, -0.15], left: [0, 0.05, -0.12] }
};
export function startAvatarPreview(host, look, options) {
  const opts = options || {};
  const canvas = document.createElement("canvas");
  canvas.className = "avatar-preview";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: !!opts.preserveDrawingBuffer
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff4dc", "#3b4a2c", 1.6));
  const key = new THREE.DirectionalLight("#fff1d6", 2.6);
  key.position.set(60, 140, 120);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 1024);
  key.shadow.camera.left = -150;
  key.shadow.camera.right = 150;
  key.shadow.camera.bottom = -150;
  key.shadow.camera.top = 150;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#9fd2ff", 1.4);
  rim.position.set(-90, 80, -110);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 260),
    new THREE.ShadowMaterial({ opacity: 0.35 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 2000);
  const anchor = typeof opts.anchor === "number" ? opts.anchor : 0.5;
  let centerX = 0;

  const geometry = new THREE.SphereGeometry(1, 24, 18);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55 });
  const items = createViewModels();
  let figures = [];

  // Everything above the collar turns with the head, pivoting at the neck.
  const NECK_Y = 60;
  const isHead = (p) => p[2] >= 64;
  const isArm = (p) => p[2] > 26 && p[2] < 64 && Math.abs(p[1]) >= 15;
  const isLeg = (p) => p[2] <= 26 && p[1] !== 0;
  const isPelvis = (p) => p[2] > 26 && p[2] < 38 && Math.abs(p[1]) < 12;
  const isEye = (p) => p[2] === 75 && p[5] === 3;
  const isShine = (p) => p[0] === "#fff8ed";

  const part = new THREE.Object3D();
  const toNeck = new THREE.Matrix4().makeTranslation(0, -NECK_Y, 0);
  const fromNeck = new THREE.Matrix4().makeTranslation(0, NECK_Y, 0);
  const toShoulderR = new THREE.Matrix4().makeTranslation(-SHOULDER_R.x, -SHOULDER_R.y, -SHOULDER_R.z);
  const toShoulderL = new THREE.Matrix4().makeTranslation(-SHOULDER_L.x, -SHOULDER_L.y, -SHOULDER_L.z);
  const toHipL = new THREE.Matrix4().makeTranslation(HIP_X, -HIP_Y, 0);
  const toHipR = new THREE.Matrix4().makeTranslation(-HIP_X, -HIP_Y, 0);
  const toTorso = new THREE.Matrix4().makeTranslation(0, -HIP_Y, 0);
  const turn = new THREE.Matrix4();
  const tilt = new THREE.Euler(0, 0, 0, "YXZ");
  const m = new THREE.Matrix4();
  const between = (a, b) => a + Math.random() * (b - a);
  const side = () => (Math.random() < 0.5 ? -1 : 1);
  // An item modelled pointing down -z with +y up, turned to point along the
  // arm (-y) with its top toward the arm's front (+z).
  const gripTurn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 1, 0)
  ));
  const down = new THREE.Vector3(0, -1, 0);
  const reach = new THREE.Vector3();

  function placePart(fig, i, closed) {
    const p = fig.parts[i];
    const squash = isEye(p) ? 1 - 0.88 * closed : isShine(p) ? 1 - closed : 1;
    part.position.set(p[1], p[2], p[3]);
    part.scale.set(p[4] * (isShine(p) ? squash : 1), p[5] * squash, p[6]);
    part.rotation.set(0, 0, p[7] || 0);
    part.updateMatrix();
    fig.hips.updateMatrix();
    fig.torso.updateMatrix();
    fig.legL.updateMatrix();
    fig.legR.updateMatrix();
    fig.armR.updateMatrix();
    fig.armL.updateMatrix();
    fig.headPivot.updateMatrix();
    const upper = m.multiplyMatrices(fig.hips.matrix, fig.torso.matrix);
    let placed = part.matrix;
    if (isHead(p)) placed = upper.clone().multiply(fig.headPivot.matrix).multiply(toNeck).multiply(part.matrix);
    else if (isArm(p) && p[1] < 0) placed = upper.clone().multiply(fig.armR.matrix).multiply(toShoulderR).multiply(part.matrix);
    else if (isArm(p)) placed = upper.clone().multiply(fig.armL.matrix).multiply(toShoulderL).multiply(part.matrix);
    else if (isLeg(p) && p[1] < 0) placed = fig.hips.matrix.clone().multiply(fig.legL.matrix).multiply(toHipL).multiply(part.matrix);
    else if (isLeg(p)) placed = fig.hips.matrix.clone().multiply(fig.legR.matrix).multiply(toHipR).multiply(part.matrix);
    else if (isPelvis(p)) placed = fig.hips.matrix.clone().multiply(toTorso).multiply(part.matrix);
    else placed = upper.clone().multiply(toTorso).multiply(part.matrix);
    fig.mesh.setMatrixAt(i, placed);
  }

  function arm(parent, shoulder) {
    const pivot = new THREE.Object3D();
    pivot.position.set(shoulder.x, shoulder.y - HIP_Y, shoulder.z);
    pivot.rotation.order = "YXZ";
    parent.add(pivot);
    pivot.updateMatrix();
    return pivot;
  }

  // Swaps the item in the right hand; the flash marker stays hidden.
  function setItem(fig, id) {
    if (fig.imported || fig.itemId === id) return;
    if (fig.item) fig.armR.remove(fig.item);
    fig.item = null;
    fig.itemId = id;
    const model = items.models[id];
    if (!model) return;
    const holder = new THREE.Group();
    holder.position.copy(HAND);
    holder.quaternion.copy(gripTurn);
    holder.scale.setScalar(ITEM_SCALE);
    const copy = model.group.clone();
    copy.visible = true;
    copy.traverse(function (node) {
      if (node.isMesh && node.material.blending === THREE.AdditiveBlending) node.visible = false;
      else if (node.isMesh) node.castShadow = true;
    });
    holder.add(copy);
    fig.armR.add(holder);
    fig.item = holder;
  }

  // Arms for this frame: the right carries the item with a slow breathing sway,
  // the left reaches for its grip.
  function poseArms(fig, t) {
    const carry = CARRY[fig.itemId];
    const breathe = Math.sin(t * 1.6 + fig.phase) * 0.03;
    const dip = anim.reload ? 0.45 : 0;
    if (!carry) {
      fig.armR.rotation.set(0, 0, 0);
      fig.armL.rotation.set(0, 0, 0);
    } else {
      fig.armR.rotation.set(carry.right[1] + breathe + dip, carry.right[0], carry.right[2]);
      fig.armR.updateMatrix();
      if (carry.left) {
        fig.armL.rotation.set(carry.left[1] - breathe + dip * 0.4, carry.left[0], carry.left[2]);
      } else {
        fig.hips.updateMatrix();
        fig.torso.updateMatrix();
        fig.item.updateMatrix();
        const armWorld = new THREE.Matrix4().multiplyMatrices(fig.hips.matrix, fig.torso.matrix).multiply(fig.armR.matrix);
        reach.set(0, 0, carry.grip).applyMatrix4(fig.item.matrix).applyMatrix4(armWorld);
        const parentInv = new THREE.Matrix4().multiplyMatrices(fig.hips.matrix, fig.torso.matrix).invert();
        reach.applyMatrix4(parentInv).sub(new THREE.Vector3(SHOULDER_L.x, SHOULDER_L.y - HIP_Y, SHOULDER_L.z)).normalize();
        fig.armL.quaternion.setFromUnitVectors(down, reach);
      }
    }
    fig.armR.updateMatrix();
    fig.armL.updateMatrix();
  }

  function ease(current, target, rate, dt) {
    return current + (target - current) * Math.min(1, dt * rate);
  }

  // Same limb poses the battle soldier uses, driven by the selected clip.
  function stepAnim(dt) {
    const clip = CLIPS[anim.name] || CLIPS.idle;
    const hop = clip.jump ? Math.max(0, Math.sin(anim.clock * 3.2)) : 0;
    anim.clock += dt;
    anim.crouch = ease(anim.crouch, clip.crouch ? 1 : 0, 12, dt);
    anim.run = ease(anim.run, clip.run ? 1 : 0, 8, dt);
    anim.air = ease(anim.air, hop > 0.2 ? 1 : 0, 14, dt);
    anim.reload = !!clip.reload;
    anim.hop = hop * 18;
    const fwd = clip.fwd || 0;
    const side = clip.side || 0;
    const speed = clip.speed || 0;
    const pace = Math.hypot(fwd, side);
    const travel = pace > MOVING ? pace : speed;
    const dir = pace > MOVING ? 1 / pace : 0;
    const across = side * dir;
    let sideW = Math.abs(across);
    const fwdW = Math.max(0, fwd * dir);
    const backW = Math.max(0, -fwd * dir);
    const blend = fwdW + backW + sideW;
    if (blend > 0) sideW /= blend;
    if (anim.air < 0.5) anim.stride += travel * dt * ((anim.run > 0.5 ? 70 : 90) + sideW * 110) / (1 + anim.crouch * 0.5);
  }

  function poseBody(fig) {
    const clip = CLIPS[anim.name] || CLIPS.idle;
    const fwd = clip.fwd || 0;
    const side = clip.side || 0;
    const speed = clip.speed || 0;
    const pace = Math.hypot(fwd, side);
    const moving = speed > MOVING ? Math.min(1.6, speed / WALK_SPEED) : 0;
    const travel = pace > MOVING ? pace : speed;
    const dir = pace > MOVING ? 1 / pace : 0;
    const ahead = fwd * dir;
    const across = side * dir;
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
    const sideSign = across < 0 ? -1 : 1;
    const ground = 1 - anim.air;
    const amp = Math.min(1, moving) * (0.55 + anim.run * 0.35) * (1 - anim.crouch * 0.4) * ground;
    const swing = Math.sin(anim.stride) * amp;
    const crouch = anim.crouch;
    const gait = anim.run * fwdW;
    const along = fwdW + backW;
    const diagonal = Math.min(1, 2 * Math.min(along, sideW));
    const pureSide = sideW * (1 - diagonal);
    const parallel = 1 - pureSide;
    const bob = pureSide > 0.5 ? 0 : (moving ? Math.abs(Math.cos(anim.stride)) * (1.2 + gait * 1.5) * ground : 0);
    const parallelTurn = -sideSign * sideW * 1.45 * ground * (1 - crouch * 0.45);
    // Strafe holds the hips at 45 degrees for the whole clip.
    const hipTurn = pureSide > 0.5 ? -sideSign * (Math.PI / 4) * ground : parallelTurn;
    fig.hips.rotation.y = hipTurn;
    fig.hips.position.y = HIP_Y - crouch * 11 + bob;
    fig.torso.rotation.x = crouch * 0.35 + gait * 0.25 * ground - backW * 0.04 * ground + anim.air * 0.12;
    fig.torso.rotation.y = -hipTurn;
    const squat = 1 - crouch * 0.4 - anim.air * 0.15;
    fig.legL.scale.y = fig.legR.scale.y = squat;
    const walkAmp = Math.min(1, moving) * (0.55 + sideW * 0.18) * (1 - anim.crouch * 0.4) * ground;
    const walkSwing = Math.sin(anim.stride) * walkAmp;
    // Back diagonals step a little farther than a straight backpedal. The back
    // and side terms otherwise cancel, which kept the stride short.
    const backDiag = backW > 0.2 && sideW > 0.2;
    const backGain = 0.9;
    const parallelL = backDiag ? -walkSwing * 1.08 : fwdW * swing - backW * walkSwing * backGain + sideW * walkSwing * parallel;
    const parallelR = backDiag ? walkSwing * 1.08 : -fwdW * swing + backW * walkSwing * backGain - sideW * walkSwing * parallel;
    const sideAmp = Math.min(1, moving) * ground * pureSide;
    // Pendulum from the hip: out from standing, back through standing, then cross, then out again.
    const phase = Math.sin(anim.stride);
    const outward = Math.max(0, phase) * 0.42 * sideAmp;
    const crossed = Math.max(0, -phase) * 0.92 * sideAmp;
    const face = pureSide > 0.5 ? -hipTurn : 0;
    fig.legL.position.set(-HIP_X, 0, 0);
    fig.legR.position.set(HIP_X, 0, 0);
    fig.legL.rotation.set(
      parallelL * parallel - crouch * 0.25 - anim.air * 0.55 - crossed * 0.22,
      face,
      crouch * -0.3 - anim.air * 0.08 - outward + crossed
    );
    fig.legR.rotation.set(
      parallelR * parallel - crouch * 0.25 + anim.air * 0.3 + crossed * 0.18,
      face,
      crouch * 0.3 + anim.air * 0.08 + outward - crossed
    );
    fig.hop = anim.hop || 0;
  }

  function placeFigure(fig, closed) {
    for (let i = 0; i < fig.parts.length; i++) placePart(fig, i, closed || 0);
    fig.mesh.instanceMatrix.needsUpdate = true;
  }

  const PREVIEW_HEIGHT = 78;
  let loadSerial = 0;

  function clipNamed(clips, name) {
    const want = name.toLowerCase();
    return clips.find(function (clip) { return clip.name.toLowerCase() === want; })
      || clips.find(function (clip) { return clip.name.toLowerCase().indexOf(want) >= 0; });
  }

  function fitImported(root) {
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.001);
    root.scale.setScalar(PREVIEW_HEIGHT / height);
    box.setFromObject(root);
    root.position.y -= box.min.y;
    root.position.x -= (box.min.x + box.max.x) / 2;
    root.position.z -= (box.min.z + box.max.z) / 2;
  }

  function makeImportedFigure(figLook, born) {
    const group = new THREE.Group();
    scene.add(group);
    const fig = {
      key: lookKey(figLook),
      imported: true,
      body: figLook.body,
      parts: [],
      mesh: { dispose: function () {} },
      group: group,
      mixer: null,
      model: null,
      loadId: ++loadSerial,
      hop: 0,
      x: 0,
      z: 0,
      born: born,
      phase: Math.random() * Math.PI * 2
    };
    loadModel("models/characters/" + figLook.body + ".gltf").then(function (model) {
      if (fig.loadId < 0 || figures.indexOf(fig) < 0) return;
      fitImported(model.scene);
      group.add(model.scene);
      fig.model = model.scene;
      const mixer = new THREE.AnimationMixer(model.scene);
      const idle = clipNamed(model.animations, "Idle") || model.animations[0];
      if (idle) mixer.clipAction(idle).play();
      fig.mixer = mixer;
    }).catch(function (err) {
      console.warn(err);
    });
    return fig;
  }

  function makeFigure(figLook, born) {
    if (figLook && figLook.body && figLook.body !== "classic") return makeImportedFigure(figLook, born);
    const parts = npcParts(figLook);
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    mesh.castShadow = true;
    const group = new THREE.Group();
    group.add(mesh);
    scene.add(group);
    const hips = new THREE.Object3D();
    hips.position.set(0, HIP_Y, 0);
    group.add(hips);
    const torso = new THREE.Object3D();
    hips.add(torso);
    const legL = new THREE.Object3D();
    legL.position.set(-HIP_X, 0, 0);
    legL.rotation.order = "YXZ";
    hips.add(legL);
    const legR = new THREE.Object3D();
    legR.position.set(HIP_X, 0, 0);
    legR.rotation.order = "YXZ";
    hips.add(legR);
    const headPivot = new THREE.Object3D();
    headPivot.position.set(0, NECK_Y - HIP_Y, 0);
    headPivot.rotation.order = "YXZ";
    torso.add(headPivot);
    const hat = createWornHat(figLook);
    if (hat) {
      hat.position.y = -NECK_Y;
      headPivot.add(hat);
    }
    const fig = {
      key: lookKey(figLook),
      parts: parts,
      mesh: mesh,
      group: group,
      hips: hips,
      torso: torso,
      legL: legL,
      legR: legR,
      headPivot: headPivot,
      hat: hat,
      armR: arm(torso, SHOULDER_R),
      armL: arm(torso, SHOULDER_L),
      item: null,
      itemId: "",
      head: new THREE.Matrix4(),
      x: 0,
      z: 0,
      born: born,
      phase: Math.random() * Math.PI * 2,
      idle: {
        yaw: 0, roll: 0, nod: 0,
        target: { yaw: 0, roll: 0, nod: 0 },
        queue: [],
        nextLook: between(0.6, 2),
        blinks: [],
        nextBlink: between(0.8, 2.6)
      }
    };
    const c = new THREE.Color();
    parts.forEach(function (p, i) {
      placePart(fig, i, 0);
      mesh.setColorAt(i, c.set(p[0]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    return fig;
  }

  // Colors only, so picking another gun swaps it in hand instead of a new figure popping in.
  function lookKey(figLook) {
    const colors = Object.assign({}, figLook);
    delete colors.gun;
    return JSON.stringify(colors);
  }

  function dropFigure(fig) {
    scene.remove(fig.group);
    fig.loadId = -1;
    if (fig.mixer) fig.mixer.stopAllAction();
    if (!fig.imported) {
      fig.mesh.dispose();
      if (fig.hat) fig.hat.userData.dispose();
    }
    if (fig.tag) fig.tag.remove();
  }

  // A name plate under the figure's feet, with an optional badge ("Host", "You").
  function setTag(fig, name, badge) {
    if (!name) {
      if (fig.tag) fig.tag.remove();
      fig.tag = null;
      return;
    }
    if (!fig.tag) {
      fig.tag = document.createElement("div");
      fig.tag.className = "avatar-tag";
      host.appendChild(fig.tag);
    }
    fig.tag.textContent = "";
    const label = document.createElement("span");
    label.className = "avatar-tag-name";
    label.textContent = name;
    fig.tag.appendChild(label);
    if (badge) {
      const chip = document.createElement("span");
      chip.className = "avatar-tag-badge";
      chip.textContent = badge;
      fig.tag.appendChild(chip);
    }
  }

  // Each entry is a look, or { look, name, badge } for a labeled figure.
  // Keeps figures whose look is unchanged, so a friend joining doesn't
  // restart everyone else's idle; anyone new pops in.
  function setLooks(list) {
    const now = performance.now() / 1000;
    const keep = figures.slice();
    const entries = list.map(function (item) { return item && item.look ? item : { look: item }; });
    const next = entries.map(function (entry, i) {
      const k = lookKey(entry.look);
      const at = keep.findIndex(function (f) { return f.key === k; });
      if (at >= 0) return keep.splice(at, 1)[0];
      // A customization replaces the figure already in this slot. Keep it full
      // size. Only a newly added figure pops in.
      const replacing = figures[i] && keep.indexOf(figures[i]) >= 0;
      return makeFigure(entry.look, figures.length && !replacing ? now : -1);
    });
    keep.forEach(dropFigure);
    figures = next;
    figures.forEach(function (fig, i) {
      const spot = FORMATION[i % FORMATION.length];
      fig.x = spot.x;
      fig.z = spot.z;
      if (fig.born === now) fig.group.position.set(fig.x, 0, fig.z);
      setItem(fig, entries[i].look.gun || "");
      setTag(fig, entries[i].name, entries[i].badge);
    });
  }

  const feet = new THREE.Vector3();
  function placeTags(width, height) {
    figures.forEach(function (fig) {
      if (!fig.tag) return;
      feet.set(fig.group.position.x, 0, fig.group.position.z).project(camera);
      fig.tag.style.transform = "translate(" + ((feet.x + 1) / 2 * width).toFixed(1) + "px," + ((1 - feet.y) / 2 * height + 14).toFixed(1) + "px) translateX(-50%)";
      fig.tag.style.zIndex = String(100 + Math.round(fig.z));
    });
  }

  function setLook(next) {
    setLooks([next]);
  }
  setLooks([look]);

  // Idle: the head drifts between a few poses and the eyes blink, each on
  // its own loose random schedule so it never settles into a loop.
  function planLook(idle, t) {
    const r = Math.random();
    const s = side();
    if (r < 0.35) {
      idle.queue = [{ at: t, yaw: s * between(0.22, 0.45), roll: 0, nod: between(-0.04, 0.05) }];
    } else if (r < 0.55) {
      idle.queue = [{ at: t, yaw: 0, roll: 0, nod: 0 }];
    } else if (r < 0.78) {
      idle.queue = [{ at: t, yaw: s * between(0.08, 0.18), roll: -s * between(0.1, 0.16), nod: 0.04 }];
    } else {
      // A look around: one way, then the other, then back.
      idle.queue = [
        { at: t, yaw: s * 0.4, roll: 0, nod: 0 },
        { at: t + 0.9, yaw: -s * 0.4, roll: 0, nod: 0 },
        { at: t + 1.9, yaw: 0, roll: 0, nod: 0 }
      ];
    }
    idle.nextLook = t + between(1.8, 4.2) + (idle.queue.length > 1 ? 2 : 0);
  }

  function planBlink(idle, t) {
    const r = Math.random();
    if (r < 0.6) idle.blinks.push({ at: t, dur: 0.15 });
    else if (r < 0.85) idle.blinks.push({ at: t, dur: 0.12 }, { at: t + 0.24, dur: 0.12 });
    else idle.blinks.push({ at: t, dur: 0.42 });
    idle.nextBlink = t + between(1.8, 5);
  }

  function blinkAmount(idle, t) {
    let closed = 0;
    idle.blinks = idle.blinks.filter(function (b) { return t < b.at + b.dur; });
    idle.blinks.forEach(function (b) {
      const u = (t - b.at) / b.dur;
      if (u > 0) closed = Math.max(closed, Math.sin(Math.PI * u));
    });
    return closed;
  }

  function animateIdle(fig, t, dt) {
    const idle = fig.idle;
    if (t >= idle.nextLook) planLook(idle, t);
    while (idle.queue.length && t >= idle.queue[0].at) idle.target = idle.queue.shift();
    if (t >= idle.nextBlink) planBlink(idle, t);
    const ease = Math.min(1, dt * 3.5);
    idle.yaw += (idle.target.yaw - idle.yaw) * ease;
    idle.roll += (idle.target.roll - idle.roll) * ease;
    idle.nod += (idle.target.nod - idle.nod) * ease;

    tilt.set(idle.nod, idle.yaw, idle.roll);
    turn.makeRotationFromEuler(tilt);
    fig.head.multiplyMatrices(fromNeck, turn).multiply(toNeck);
    fig.headPivot.rotation.set(idle.nod, idle.yaw, idle.roll);
    fig.closed = blinkAmount(idle, t);
  }

  function popScale(fig, t) {
    if (fig.born < 0) return 1;
    const u = Math.min(1, (t - fig.born) / 0.45);
    const c = 1.7;
    return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
  }

  const anim = { name: "idle", stride: 0, crouch: 0, run: 0, air: 0, reload: false, clock: 0 };

  function setAnimation(name) {
    anim.name = CLIPS[name] ? name : "idle";
    anim.stride = 0;
    return anim.name;
  }

  let spin = opts.spin !== false;
  let rest = opts.rest || 0;
  let settling = !spin;
  let angle = spin ? 0.5 : rest;
  let dragging = null;
  const drag = opts.drag !== false;

  function setSpin(on, restAngle) {
    spin = on;
    if (typeof restAngle === "number") rest = restAngle;
    settling = !on;
  }

  if (drag) {
    canvas.addEventListener("pointerdown", function (event) {
      settling = false;
      dragging = { x: event.clientX, angle: angle };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", function (event) {
      if (!dragging) return;
      angle = dragging.angle + (event.clientX - dragging.x) * 0.012;
    });
    function release() {
      dragging = null;
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.round(width * renderer.getPixelRatio()) || canvas.height !== Math.round(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
  }

  let frame = 0;
  let last = performance.now();
  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    const t = now / 1000;
    last = now;
    if (!dragging && spin) {
      angle += TURN_SPEED * dt;
    } else if (!dragging && settling) {
      // Ease back to the rest pose the short way round.
      const off = Math.atan2(Math.sin(rest - angle), Math.cos(rest - angle));
      angle += off * Math.min(1, dt * 6);
      if (Math.abs(off) < 0.001) settling = false;
    }
    resize();
    const glide = Math.min(1, dt * 5);
    const crowd = figures.length > 1;
    stepAnim(dt);
    figures.forEach(function (fig) {
      fig.group.position.x += (fig.x - fig.group.position.x) * glide;
      fig.group.position.z += (fig.z - fig.group.position.z) * glide;
      // The ones off to the side turn a little toward the middle.
      fig.group.rotation.y = angle - (crowd ? fig.x * 0.003 : 0);
      fig.group.scale.setScalar(popScale(fig, t));
      if (fig.imported) {
        fig.group.position.y = 0;
        if (fig.mixer) fig.mixer.update(dt);
        return;
      }
      poseBody(fig);
      const idleBob = anim.name === "idle" ? Math.sin(t / 0.9 + fig.phase) * 0.8 : 0;
      fig.group.position.y = idleBob + (fig.hop || 0);
      animateIdle(fig, t, dt);
      poseArms(fig, t);
      placeFigure(fig, fig.closed);
    });
    // The camera never backs up, so nobody shrinks as the squad grows.
    // Centered on the group, which leans left once a fourth joins.
    const xs = figures.map(function (fig) { return fig.x; });
    const middle = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2;
    centerX += (middle - centerX) * Math.min(1, dt * 4);
    // A full-screen canvas can keep the figure on a screen third by looking beside it.
    const visibleH = 2 * BASE_DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const shift = (anchor - 0.5) * visibleH * camera.aspect;
    camera.position.set(centerX - shift, 66, BASE_DISTANCE);
    camera.lookAt(centerX - shift, 48, 0);
    drawToon(renderer, scene, camera);
    placeTags(canvas.clientWidth, canvas.clientHeight);
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    draw(now);
  }
  frame = requestAnimationFrame(tick);

  return {
    setLook: setLook,
    setLooks: setLooks,
    render: function () { draw(performance.now()); },
    setSpin: setSpin,
    setAnimation: setAnimation,
    animation: function () { return anim.name; },
    animations: PREVIEW_ANIMS,
    stop: function () {
      cancelAnimationFrame(frame);
      figures.forEach(dropFigure);
      geometry.dispose();
      material.dispose();
      items.dispose();
      floor.geometry.dispose();
      floor.material.dispose();
      renderer.dispose();
      canvas.remove();
    }
  };
}
