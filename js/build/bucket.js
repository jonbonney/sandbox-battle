import * as THREE from "three";
import { SANDBOX, sandHeight } from "./sandbox.js?v=flag57";
import { BRUSH_RADIUS, BRUSH_MIN, BRUSH_MAX, BRUSH_STEP, createSandSculpt } from "./sculpt.js?v=sculpt30";
import { createFenceModel, FENCE_LENGTH, FENCE_DEPTH } from "./fence.js?v=mp31";
import { createNpcModel } from "./npc.js?v=rig13";
import { createHutModel, HUT } from "./hut.js?v=mp31";
import { createBridgeModel, bridgeSpan, BRIDGE } from "./bridge.js?v=bridge4";
import { createBoxModels, boxFootprint, BOX_TYPES } from "./box-pieces.js?v=pk32";

const TOWER_RADIUS = 0.138;
const TOWER_H = 0.15;
const TOWER_TOP = 0.112;
const FOOT_H = 0.04;
const FOOT_COUNT = 6;
const FOOT_BEVEL = 0.002;
const WALL_RADIUS = 0.082;
const WALL_H = 0.1;
const WALL_FILLET = 0.006;
const SAND_INSET = 0.012;
// Extra skirt below the old base so dug sand does not leave the piece hanging.
const BASE_DROP = 0.07;
const FIGURE_HEIGHT = (WALL_H - SAND_INSET) / 2;
const RAMP_W = 0.16;
const RAMP_L = 0.28;
const HILL_R = 0.3;
const HILL_H = TOWER_H + FOOT_H;
const HILL_MIN_H = 0.02;
const HILL_STEP = 0.017;
const HILL_WHEEL = 40;
const HISTORY_LIMIT = 200;
const DOWN = new THREE.Vector3(0, -1, 0);
// Below this a prop just sits on the sand ripples.
const LIFT_MIN = 0.006;
// Steeper drops than this under a prop's footprint count as an edge, not a slope.
const CLIFF_SLOPE = 1.5;

export const PIECE_SIZE = {
  sandInset: SAND_INSET,
  baseDrop: BASE_DROP,
  towerRadius: TOWER_RADIUS,
  towerTop: TOWER_TOP,
  towerHeight: TOWER_H,
  footHeight: FOOT_H,
  footCount: FOOT_COUNT,
  // The merlon bevel bulges out by FOOT_BEVEL, which lands it flush with the tower top.
  footOuter: TOWER_TOP - FOOT_BEVEL,
  footDepth: 0.028,
  footArc: (Math.PI * 2 / FOOT_COUNT) * 0.46,
  wallRadius: WALL_RADIUS,
  wallTop: WALL_RADIUS * 0.94,
  wallHeight: WALL_H,
  wallFillet: WALL_FILLET,
  rampWidth: RAMP_W,
  rampLength: RAMP_L,
  hillRadius: HILL_R,
  hillHeight: HILL_H,
  fenceLength: FENCE_LENGTH,
  fenceDepth: FENCE_DEPTH,
  hut: HUT,
  bridge: BRIDGE,
  figureHeight: FIGURE_HEIGHT
};

export function createSandTools(options) {
  const canvas = options.canvas;
  const camera = options.camera;
  const sand = options.sand;
  const fly = options.fly;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const localHit = new THREE.Vector3();
  const look = new THREE.Vector3();
  const sandPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -SANDBOX.sandY);
  const sculpt = createSandSculpt(sand);
  const brushRing = makeBrushRing();
  sand.parent.add(brushRing);
  const SCULPT_CLICK = 0.03;
  const SCULPT_HOLD = 0.16;
  const FLATTEN_CLICK = 0.85;
  const FLATTEN_HOLD = 5.2;
  const BRUSH_WHEEL = 40;
  let hillHeight = HILL_H;
  let hillWheel = 0;
  let brushRadius = BRUSH_RADIUS;
  let brushWheel = 0;
  const fence = createFenceModel(FIGURE_HEIGHT, SAND_INSET);
  const npc = createNpcModel(FIGURE_HEIGHT);
  const hut = createHutModel(SAND_INSET);
  const bridge = createBridgeModel(SAND_INSET);
  const boxModels = createBoxModels(SAND_INSET);
  let npcTurn = 0;
  let boxTurn = 0;
  let hutTurn = 0;
  let bridgeStart = null;
  let bridgeEnd = null;
  let bridgeKey = "";
  const surfaceHit = new THREE.Vector3();
  let surfaceKey = "";
  let surfaceLast = null;
  const downRay = new THREE.Raycaster();
  let liftKey = "";
  let liftLast = 0;
  let fenceYaw = 0;
  let fenceRun = null;
  const towers = new THREE.Group();
  sand.parent.add(towers);

  const sandMaterial = options.sandMaterial;
  const previewMaterial = options.previewMaterial;
  const hillMaterial = options.hillMaterial || sandMaterial;
  const hillPreviewMaterial = options.hillPreviewMaterial || previewMaterial;
  const refreshSandContact = options.refreshSandContact;

  // Skirt continues the taper below local y = 0. The turret seat stays flat at TOWER_H.
  const towerBody = createTowerGeometry();
  const footOuter = PIECE_SIZE.footOuter;
  const footGeometry = createMerlonGeometry(footOuter - 0.028, footOuter, FOOT_H, (Math.PI * 2 / FOOT_COUNT) * 0.46);
  const wallBody = createWallGeometry();
  const rampGeometry = createRampGeometry(RAMP_W, RAMP_L, WALL_H);
  const hillGeometry = createHillGeometry(HILL_R, HILL_H);
  const hillBaseGeometry = new THREE.CircleGeometry(HILL_R, 36);
  hillBaseGeometry.rotateX(Math.PI / 2);

  function createTowerGeometry() {
    const slope = (TOWER_RADIUS - TOWER_TOP) / TOWER_H;
    const bottom = TOWER_RADIUS + slope * BASE_DROP;
    const points = [
      new THREE.Vector2(0, -BASE_DROP),
      new THREE.Vector2(bottom, -BASE_DROP),
      new THREE.Vector2(bottom, -BASE_DROP),
      new THREE.Vector2(TOWER_RADIUS, 0),
      new THREE.Vector2(TOWER_TOP, TOWER_H),
      new THREE.Vector2(0, TOWER_H)
    ];
    return new THREE.LatheGeometry(points, 32);
  }

  function createWallGeometry() {
    const topRadius = WALL_RADIUS * 0.94;
    // Split the bottom cap's normals from the side so the base stays square.
    const skirt = new THREE.Vector2(WALL_RADIUS, -BASE_DROP);
    const base = new THREE.Vector2(WALL_RADIUS, 0);
    const points = [new THREE.Vector2(0, -BASE_DROP), skirt, skirt.clone(), base];
    const topSegs = 4;
    for (let i = 0; i <= topSegs; i++) {
      const a = (i / topSegs) * Math.PI * 0.5;
      points.push(new THREE.Vector2(
        topRadius - WALL_FILLET + Math.cos(a) * WALL_FILLET,
        WALL_H - WALL_FILLET + Math.sin(a) * WALL_FILLET
      ));
    }
    points.push(new THREE.Vector2(0, WALL_H));
    return new THREE.LatheGeometry(points, 28);
  }

  function createMerlonGeometry(innerR, outerR, height, arc) {
    const shape = new THREE.Shape();
    const half = arc / 2;
    const corner = 0.003;
    const outerInset = Math.min(half * 0.42, corner / Math.max(outerR, 0.001));
    const innerInset = Math.min(half * 0.42, corner / Math.max(innerR, 0.001));
    const radialInset = Math.min((outerR - innerR) * 0.28, corner);
    const outerStart = -half + outerInset;
    const outerEnd = half - outerInset;
    shape.moveTo(Math.cos(outerStart) * outerR, Math.sin(outerStart) * outerR);
    shape.absarc(0, 0, outerR, outerStart, outerEnd, false);
    shape.quadraticCurveTo(
      Math.cos(half) * outerR,
      Math.sin(half) * outerR,
      Math.cos(half) * (outerR - radialInset),
      Math.sin(half) * (outerR - radialInset)
    );
    shape.lineTo(Math.cos(half) * (innerR + radialInset), Math.sin(half) * (innerR + radialInset));
    shape.quadraticCurveTo(
      Math.cos(half) * innerR,
      Math.sin(half) * innerR,
      Math.cos(half - innerInset) * innerR,
      Math.sin(half - innerInset) * innerR
    );
    shape.absarc(0, 0, innerR, half - innerInset, -half + innerInset, true);
    shape.quadraticCurveTo(
      Math.cos(-half) * innerR,
      Math.sin(-half) * innerR,
      Math.cos(-half) * (innerR + radialInset),
      Math.sin(-half) * (innerR + radialInset)
    );
    shape.lineTo(Math.cos(-half) * (outerR - radialInset), Math.sin(-half) * (outerR - radialInset));
    shape.quadraticCurveTo(
      Math.cos(-half) * outerR,
      Math.sin(-half) * outerR,
      Math.cos(outerStart) * outerR,
      Math.sin(outerStart) * outerR
    );
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: height - FOOT_BEVEL,
      bevelEnabled: true,
      bevelThickness: FOOT_BEVEL,
      bevelSize: FOOT_BEVEL,
      bevelSegments: 3,
      curveSegments: 8
    });
    // ExtrudeGeometry bevels both ends. Flatten the lower rings into the base.
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getZ(i) < 0) positions.setZ(i, 0);
    }
    geometry.computeVertexNormals();
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }

  function createHillGeometry(radius, height) {
    const points = [];
    const rings = 22;
    for (let i = 0; i <= rings; i++) {
      const t = 1 - i / rings;
      const r = radius * t;
      const y = height * 0.5 * (1 + Math.cos(Math.PI * t));
      points.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(points, 36);
  }

  function createRampGeometry(width, length, height) {
    const hw = width / 2;
    const hl = length / 2;
    const faces = [
      [-hw, 0, -hl, hw, height, hl, hw, 0, -hl],
      [-hw, 0, -hl, -hw, height, hl, hw, height, hl],
      [-hw, height, hl, hw, 0, hl, hw, height, hl],
      [-hw, height, hl, -hw, 0, hl, hw, 0, hl],
      [-hw, 0, -hl, -hw, 0, hl, -hw, height, hl],
      [hw, 0, -hl, hw, height, hl, hw, 0, hl],
      [-hw, 0, -hl, hw, 0, hl, -hw, 0, hl],
      [-hw, 0, -hl, hw, 0, -hl, hw, 0, hl]
    ];
    const positions = [];
    faces.forEach(function (face) {
      positions.push.apply(positions, face);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  function addMesh(group, geometry, material, shadow, y) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  }

  function createTower(material, shadow) {
    const group = new THREE.Group();
    addMesh(group, towerBody, material, shadow, 0);
    for (let i = 0; i < FOOT_COUNT; i++) {
      const angle = (i / FOOT_COUNT) * Math.PI * 2;
      const foot = addMesh(group, footGeometry, material, shadow, TOWER_H - 0.002);
      foot.rotation.y = angle;
    }
    return group;
  }

  function createWall(material, shadow) {
    const group = new THREE.Group();
    addMesh(group, wallBody, material, shadow, 0);
    return group;
  }

  function createRamp(material, shadow) {
    const group = new THREE.Group();
    addMesh(group, rampGeometry, material, shadow, 0);
    return group;
  }

  function createHill(material, shadow, height) {
    const group = new THREE.Group();
    const mound = addMesh(group, hillGeometry, material, shadow, 0);
    addMesh(group, hillBaseGeometry, material, shadow, 0);
    const rise = height == null ? hillHeight : height;
    mound.scale.y = rise / HILL_H;
    return group;
  }

  function applyHillHeight(group) {
    if (group && group.children[0]) group.children[0].scale.y = hillHeight / HILL_H;
  }

  function setHillHeight(next) {
    hillHeight = Math.max(HILL_MIN_H, Math.min(HILL_H, next));
    applyHillHeight(previews.hill);
  }

  function rampYaw() {
    camera.getWorldDirection(look);
    return Math.atan2(look.x, look.z);
  }

  const tools = {
    tower: {
      label: "Tower",
      radius: TOWER_RADIUS,
      drag: 0.08,
      create: createTower
    },
    wall: {
      label: "Wall",
      radius: WALL_RADIUS,
      drag: 0.055,
      create: createWall
    },
    ramp: {
      label: "Ramp",
      radius: RAMP_L / 2,
      drag: 0.12,
      create: createRamp,
      yaw: rampYaw
    },
    hill: {
      label: "Hill",
      radius: HILL_R,
      drag: 0.12,
      create: createHill,
      material: hillMaterial,
      previewMaterial: hillPreviewMaterial
    },
    fence: {
      label: "Fence",
      prop: true,
      create: fence.create,
      material: fence.material,
      previewMaterial: fence.previewMaterial,
      yaw: () => fenceYaw
    },
    npc: {
      label: "NPC",
      prop: true,
      create: npc.create,
      material: npc.material,
      previewMaterial: npc.previewMaterial,
      yaw: () => camera.rotation.y + npcTurn
    },
    hut: {
      label: "Hut",
      // Keeps the roof (margin is 45% of this) off the wooden frame.
      radius: HUT.size * 1.3,
      prop: true,
      create: hut.create,
      material: hut.material,
      previewMaterial: hut.previewMaterial,
      // The door faces the camera unless turned with R.
      yaw: () => camera.rotation.y + hutTurn
    },
    bridge: {
      label: "Bridge",
      // Keeps the ends (margin is 45% of this) off the wooden frame.
      radius: BRIDGE.width * 1.2,
      prop: true,
      create: bridge.create,
      material: bridge.material,
      previewMaterial: bridge.previewMaterial
    },
    raise: { label: "Raise", sculpt: "raise", radius: BRUSH_RADIUS },
    lower: { label: "Lower", sculpt: "lower", radius: BRUSH_RADIUS },
    flatten: { label: "Flatten", sculpt: "flatten", radius: BRUSH_RADIUS }
  };
  // Themed pack pieces face the camera unless turned with R.
  BOX_TYPES.forEach(function (type) {
    const footprint = boxFootprint(type, SAND_INSET);
    tools[type] = {
      radius: Math.hypot(footprint.hx, footprint.hz),
      footprint: footprint,
      prop: true,
      box: true,
      create: function (material, shadow) { return boxModels.create(type, material, shadow); },
      material: boxModels.material,
      previewMaterial: boxModels.previewMaterial,
      yaw: () => camera.rotation.y + boxTurn
    };
  });

  const previews = {};
  Object.keys(tools).forEach(function (name) {
    const tool = tools[name];
    if (!tool.create) return;
    previews[name] = tool.create(tool.previewMaterial || previewMaterial, false);
    previews[name].visible = false;
    sand.parent.add(previews[name]);
  });

  let active = null;
  let painting = false;
  let lastStamp = null;
  let cursor = null;
  let paused = false;
  const pieces = [];
  const sandPieces = [];
  // Each entry is the pieces placed by one click or drag.
  const undoStack = [];
  const redoStack = [];
  let stroke = null;
  let sandStroke = null;

  function hidePreviews() {
    Object.keys(previews).forEach(function (name) {
      previews[name].visible = false;
    });
    brushRing.visible = false;
  }

  function makeBrushRing() {
    const points = [];
    const segments = 64;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(a) * BRUSH_RADIUS, 0, Math.sin(a) * BRUSH_RADIUS));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const ring = new THREE.Line(geometry, new THREE.LineBasicMaterial({
      color: "#fff4c8",
      transparent: true,
      opacity: 0.95,
      depthTest: true
    }));
    ring.visible = false;
    ring.frustumCulled = false;
    return ring;
  }

  function setBrushRadius(next) {
    brushRadius = Math.max(BRUSH_MIN, Math.min(BRUSH_MAX, next));
    const positions = brushRing.geometry.attributes.position;
    const segments = positions.count - 1;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      positions.setX(i, Math.cos(a) * brushRadius);
      positions.setZ(i, Math.sin(a) * brushRadius);
    }
    positions.needsUpdate = true;
  }

  function showBrush(hit) {
    if (!hit) {
      brushRing.visible = false;
      return;
    }
    const positions = brushRing.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = hit.x + positions.getX(i);
      const z = hit.z + positions.getZ(i);
      positions.setY(i, SANDBOX.sandY + sculpt.floorAt(x, z) + 0.003);
    }
    positions.needsUpdate = true;
    brushRing.position.set(hit.x, 0, hit.z);
    brushRing.visible = true;
  }

  function setActive(name) {
    active = name && tools[name] ? name : null;
    stopPainting();
    hidePreviews();
    canvas.classList.toggle("is-bucketing", !!active);
  }

  function toggle(name) {
    setActive(active === name ? null : name);
  }

  function placementY(type, x, z, lift) {
    // The avatar stands on the ripples; the other pieces embed in the sand.
    // Props lifted onto a tower, wall or hill embed in it the same way.
    if (type === "npc") return SANDBOX.sandY + (lift || sculpt.floorAt(x, z)) - 0.0003;
    return SANDBOX.sandY - SAND_INSET + (lift || 0);
  }

  function sandLift(type, x, z, yaw) {
    if (tools[type] && tools[type].prop) return propLift(type, x, z, yaw);
    return sculpt.sculptAt(x, z);
  }

  function restampMesh(mesh) {
    const record = mesh.userData.record;
    if (!record || record.type === "bridge") return;
    const lift = sandLift(record.type, record.x, record.z, record.yaw);
    if (lift) record.lift = lift;
    else delete record.lift;
    const offset = mesh.userData.offset || 0;
    mesh.position.y = placementY(record.type, record.x, record.z, record.lift) + offset;
  }

  function restampPieces() {
    liftKey = "";
    surfaceKey = "";
    towers.children.forEach(function (mesh) {
      const record = mesh.userData.record;
      if (record && tools[record.type] && !tools[record.type].prop) restampMesh(mesh);
    });
    sand.parent.updateMatrixWorld(true);
    towers.children.forEach(function (mesh) {
      const record = mesh.userData.record;
      if (record && tools[record.type] && tools[record.type].prop) restampMesh(mesh);
    });
  }

  function addPiece(record) {
    const tool = tools[record.type];
    if (!tool) return;
    const piece = tool.create(tool.material || sandMaterial, true, record.type === "bridge" ? record : record.height);
    // Kept tiny: the battle terrain doesn't know about it, so feet would sink.
    const offset = tool.prop ? 0 : (sandPieces.length % 8) * 0.00035;
    piece.userData.offset = offset;
    if (record.type !== "bridge" && record.lift == null) {
      const lift = sandLift(record.type, record.x, record.z, record.yaw);
      if (lift) record.lift = lift;
    }
    piece.position.set(record.x, placementY(record.type, record.x, record.z, record.lift) + offset, record.z);
    if (record.yaw) piece.rotation.y = record.yaw;
    piece.userData.record = record;
    piece.userData.outlinePiece = true;
    towers.add(piece);
    pieces.push(record);
    if (!tool.prop) {
      sandPieces.push(record);
      if (refreshSandContact) refreshSandContact(sandPieces);
    }
  }

  function removePiece(record) {
    const mesh = towers.children.find((child) => child.userData.record === record);
    if (mesh) {
      towers.remove(mesh);
      if (typeof mesh.dispose === "function") mesh.dispose();
    }
    const index = pieces.indexOf(record);
    if (index >= 0) pieces.splice(index, 1);
    const sandIndex = sandPieces.indexOf(record);
    if (sandIndex >= 0) {
      sandPieces.splice(sandIndex, 1);
      if (refreshSandContact) refreshSandContact(sandPieces);
    }
  }

  function place(record) {
    addPiece(record);
    if (stroke) stroke.push(record);
    else commit([record]);
  }

  function commit(entry) {
    if (!entry) return;
    if (Array.isArray(entry) && !entry.length) return;
    undoStack.push(entry);
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
  }

  function applyHistory(entry, redo) {
    if (entry && entry.sand) {
      sculpt.restore(redo ? entry.after : entry.before);
      restampPieces();
      return;
    }
    const records = entry;
    if (redo) records.forEach(addPiece);
    else {
      for (let i = records.length - 1; i >= 0; i--) removePiece(records[i]);
    }
  }

  function undo() {
    stopPainting();
    const entry = undoStack.pop();
    if (!entry) return false;
    applyHistory(entry, false);
    redoStack.push(entry);
    return true;
  }

  function redo() {
    stopPainting();
    const entry = redoStack.pop();
    if (!entry) return false;
    applyHistory(entry, true);
    undoStack.push(entry);
    return true;
  }

  function placeAt(x, z) {
    const record = { type: active, x: x, z: z };
    const tool = tools[active];
    if (tool.yaw) record.yaw = tool.yaw();
    if (active === "hill") record.height = hillHeight;
    const lift = sandLift(active, x, z, record.yaw);
    if (lift) record.lift = lift;
    place(record);
  }

  function capturePointer(event) {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (err) {
      // Some pointer events are already gone by the time capture runs.
    }
  }

  function pointFromCursor() {
    if (!cursor || !active || (fly && fly.isDragging())) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    pointer.x = ((cursor.x - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((cursor.y - rect.top) / rect.height) * 2 + 1;
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    if (!raycaster.ray.intersectPlane(sandPlane, localHit)) return null;
    if (!Number.isFinite(localHit.x) || !Number.isFinite(localHit.z)) return null;
    sand.worldToLocal(localHit);
    const margin = propMargin();
    const halfW = SANDBOX.width / 2 - margin;
    const halfD = SANDBOX.depth / 2 - margin;
    if (Math.abs(localHit.x) > halfW || Math.abs(localHit.z) > halfD) return null;
    return { x: localHit.x, z: localHit.z };
  }

  function showPreview(hit) {
    hidePreviews();
    if (!active || !hit) return;
    const preview = previews[active];
    const yaw = tools[active].yaw ? tools[active].yaw() : 0;
    const lift = tools[active].prop ? propLift(active, hit.x, hit.z, yaw) : 0;
    preview.visible = true;
    preview.position.set(hit.x, placementY(active, hit.x, hit.z, lift), hit.z);
    preview.rotation.y = yaw;
  }

  function propMargin() {
    return active === "npc" ? FIGURE_HEIGHT * 0.32 : (tools[active].radius || 0) * 0.45;
  }

  function stampFence(hit, force) {
    const dx = Math.cos(fenceYaw);
    const dz = -Math.sin(fenceYaw);
    const limitX = (SANDBOX.width - Math.abs(dx) * FENCE_LENGTH - Math.abs(dz) * FENCE_DEPTH) / 2;
    const limitZ = (SANDBOX.depth - Math.abs(dz) * FENCE_LENGTH - Math.abs(dx) * FENCE_DEPTH) / 2;
    const fits = (x, z) => Math.abs(x) <= limitX && Math.abs(z) <= limitZ;
    if (!fenceRun) {
      const valid = hit && fits(hit.x, hit.z);
      showPreview(valid ? hit : null);
      if (force && valid) {
        placeAt(hit.x, hit.z);
        fenceRun = { x: hit.x, z: hit.z, min: 0, max: 0 };
        hidePreviews();
      }
      return;
    }
    if (!hit) return;
    // Project the drag onto the original rail. Fill skipped slots on fast drags
    // and remember both ends so reversing the mouse never duplicates a segment.
    const run = fenceRun;
    const distance = (hit.x - run.x) * dx + (hit.z - run.z) * dz;
    const slot = Math.round(distance / FENCE_LENGTH);
    const step = slot < 0 ? -1 : 1;
    const end = step < 0 ? "min" : "max";
    while ((slot - run[end]) * step > 0) {
      const next = run[end] + step;
      const x = run.x + next * FENCE_LENGTH * dx;
      const z = run.z + next * FENCE_LENGTH * dz;
      if (!fits(x, z)) break;
      placeAt(x, z);
      run[end] = next;
    }
  }

  function sandPieceMeshes() {
    return towers.children.filter((child) => child.userData.record && !tools[child.userData.record.type].prop);
  }

  // The first surface under the cursor. Bridges land on anything; the other
  // props (`groundOnly`) land on sand, towers, walls, ramps and hills.
  function surfaceFromCursor(groundOnly, margin) {
    if (!cursor || (fly && fly.isDragging())) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    camera.updateMatrixWorld();
    // The sand mesh is costly to raycast, so only redo it when something moved.
    const key = cursor.x + "," + cursor.y + "," + camera.matrixWorld.elements.join() + "," + pieces.length + "," + sculpt.revision() + "," + groundOnly + "," + margin;
    if (key === surfaceKey) return surfaceLast;
    surfaceKey = key;
    surfaceLast = null;
    pointer.x = ((cursor.x - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((cursor.y - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const targets = [sand].concat(groundOnly ? sandPieceMeshes() : towers.children);
    const hits = raycaster.intersectObjects(targets, true);
    if (!hits.length) return null;
    surfaceHit.copy(hits[0].point);
    sand.parent.worldToLocal(surfaceHit);
    if (Math.abs(surfaceHit.x) > SANDBOX.width / 2 - margin || Math.abs(surfaceHit.z) > SANDBOX.depth / 2 - margin) return null;
    surfaceLast = { x: surfaceHit.x, y: surfaceHit.y, z: surfaceHit.z };
    return surfaceLast;
  }

  // Top of the sand or the sand pieces straight below (x, z).
  function groundAt(x, z) {
    let y = SANDBOX.sandY + sculpt.floorAt(x, z);
    surfaceHit.set(x, SANDBOX.sandY + 1, z);
    sand.parent.localToWorld(surfaceHit);
    downRay.set(surfaceHit, DOWN);
    const hits = downRay.intersectObjects(sandPieceMeshes(), true);
    if (hits.length) {
      surfaceHit.copy(hits[0].point);
      sand.parent.worldToLocal(surfaceHit);
      y = Math.max(y, surfaceHit.y);
    }
    return y;
  }

  // How far above the sand a prop stands at (x, z): on the lowest point under
  // its footprint, so it never floats off a slope. Corners hanging over a
  // cliff (a tower's edge) are left out so the prop doesn't sink into it.
  function propLift(type, x, z, yaw) {
    const key = [type, x, z, yaw, pieces.length, sculpt.revision()].join();
    if (key === liftKey) return liftLast;
    let hx = 0;
    let hz = 0;
    if (type === "fence") {
      hx = FENCE_LENGTH / 2;
      hz = FENCE_DEPTH / 2;
    } else if (type === "hut") {
      hx = hz = HUT.size / 2;
    } else if (tools[type].footprint) {
      hx = tools[type].footprint.hx;
      hz = tools[type].footprint.hz;
    }
    const c = Math.cos(yaw || 0);
    const s = Math.sin(yaw || 0);
    const center = groundAt(x, z);
    let ground = center;
    if (hx || hz) {
      const reach = Math.hypot(hx, hz);
      for (let i = 0; i < 4; i++) {
        const lx = i & 1 ? hx : -hx;
        const lz = i & 2 ? hz : -hz;
        const y = groundAt(x + lx * c + lz * s, z - lx * s + lz * c);
        if (center - y <= reach * CLIFF_SLOPE) ground = Math.min(ground, y);
      }
    }
    const lift = ground - SANDBOX.sandY;
    liftKey = key;
    liftLast = lift > LIFT_MIN ? lift : 0;
    return liftLast;
  }

  function bridgeBetween(a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    const record = {
      type: "bridge",
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      yaw: Math.atan2(dx, dz),
      length: length,
      y0: Math.max(0, a.y - SANDBOX.sandY) + 0.001,
      y1: Math.max(0, b.y - SANDBOX.sandY) + 0.001
    };
    record.ok = length >= BRIDGE.minLength && length <= BRIDGE.maxLength
      && Math.abs(record.y1 - record.y0) <= length * BRIDGE.maxSlope;
    if (record.ok) setLadderFeet(record);
    return record;
  }

  // The ground just past each end of a bridge, where its ladders stand.
  function setLadderFeet(record) {
    const span = bridgeSpan(record);
    const reach = span.length / 2 + BRIDGE.ladderOut;
    const ux = Math.sin(record.yaw || 0);
    const uz = Math.cos(record.yaw || 0);
    record.foot0 = Math.max(0, groundAt(record.x - ux * reach, record.z - uz * reach) - SANDBOX.sandY);
    record.foot1 = Math.max(0, groundAt(record.x + ux * reach, record.z + uz * reach) - SANDBOX.sandY);
  }

  function showBridge(record) {
    hidePreviews();
    if (!record) return;
    const span = bridgeSpan(record);
    const key = [span.length, span.y0, span.y1].map((v) => v.toFixed(3)).join() + record.ok;
    if (key !== bridgeKey) {
      bridgeKey = key;
      const old = previews.bridge;
      previews.bridge = bridge.create(record.ok ? bridge.previewMaterial : bridge.blockedMaterial, false, span);
      old.parent.add(previews.bridge);
      old.parent.remove(old);
      old.dispose();
    }
    const preview = previews.bridge;
    preview.visible = true;
    preview.position.set(record.x, placementY("bridge"), record.z);
    preview.rotation.y = record.yaw;
  }

  // Press on one spot and release on another; before pressing, a short stub
  // shows where the bridge will start.
  function stampBridge(force) {
    const hit = surfaceFromCursor(false, BRIDGE.width);
    if (!bridgeStart) {
      if (!hit) return showBridge(null);
      const yaw = rampYaw();
      const reach = BRIDGE.minLength * 1.5;
      const stub = bridgeBetween(hit, { x: hit.x + Math.sin(yaw) * reach, y: hit.y, z: hit.z + Math.cos(yaw) * reach });
      stub.ok = true;
      showBridge(stub);
      if (force) bridgeStart = hit;
      return;
    }
    if (hit) bridgeEnd = hit;
    showBridge(bridgeEnd ? bridgeBetween(bridgeStart, bridgeEnd) : null);
  }

  function finishBridge() {
    if (bridgeStart && bridgeEnd) {
      const record = bridgeBetween(bridgeStart, bridgeEnd);
      if (record.ok) {
        delete record.ok;
        place(record);
      }
    }
    bridgeStart = bridgeEnd = null;
  }

  function sculptHit() {
    return surfaceFromCursor(true, 0);
  }

  function stampSculpt(force, dt) {
    const hit = sculptHit();
    hidePreviews();
    showBrush(hit);
    if (!painting || !hit || !active) return;
    const mode = tools[active].sculpt;
    let amount = 0;
    if (force) amount = mode === "flatten" ? FLATTEN_CLICK : SCULPT_CLICK;
    else if (dt > 0) amount = (mode === "flatten" ? FLATTEN_HOLD : SCULPT_HOLD) * dt;
    if (!(amount > 0)) return;
    if (sculpt.brush(mode, hit.x, hit.z, amount, brushRadius)) {
      restampPieces();
      showBrush(hit);
    }
  }

  function tryStamp(force, dt) {
    if (active && tools[active].sculpt) return stampSculpt(force, dt);
    if (active === "bridge") return stampBridge(force);
    const hit = active && tools[active].prop ? surfaceFromCursor(true, propMargin()) : pointFromCursor();
    if (active === "fence") return stampFence(hit, force);
    showPreview(hit);
    if (!painting || !hit || !active) return;
    const step = tools[active].drag;
    if (!force && !step) return;
    if (!force && lastStamp && Math.hypot(hit.x - lastStamp.x, hit.z - lastStamp.z) < step) return;
    placeAt(hit.x, hit.z);
    lastStamp = { x: hit.x, z: hit.z };
  }

  function stopPainting() {
    painting = false;
    lastStamp = null;
    fenceRun = null;
    bridgeStart = bridgeEnd = null;
    if (stroke) commit(stroke);
    stroke = null;
    if (sandStroke) {
      const after = sculpt.snapshot();
      let changed = false;
      for (let i = 0; i < after.length; i++) {
        if (after[i] !== sandStroke[i]) {
          changed = true;
          break;
        }
      }
      if (changed) commit({ sand: true, before: sandStroke, after: after });
      sandStroke = null;
    }
  }

  function onPointerMove(event) {
    cursor = { x: event.clientX, y: event.clientY };
  }

  function onPointerDown(event) {
    if (paused || event.button !== 0 || !active) return;
    cursor = { x: event.clientX, y: event.clientY };
    painting = true;
    lastStamp = null;
    stroke = [];
    sandStroke = tools[active].sculpt ? sculpt.snapshot() : null;
    capturePointer(event);
    tryStamp(true);
  }

  function onPointerUp(event) {
    if (event.button !== 0) return;
    if (fenceRun) {
      cursor = { x: event.clientX, y: event.clientY };
      tryStamp(false);
    }
    if (bridgeStart) {
      cursor = { x: event.clientX, y: event.clientY };
      tryStamp(false);
      finishBridge();
    }
    stopPainting();
  }

  function onPointerCancel() {
    stopPainting();
  }

  function onKeyDown(event) {
    if (paused) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "z" || key === "y")) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.repeat) return;
    if (!painting && event.key.toLowerCase() === "r"
        && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (active === "fence") fenceYaw = (fenceYaw + Math.PI / 4) % (2 * Math.PI);
      if (active === "npc") npcTurn = (npcTurn + Math.PI / 4) % (2 * Math.PI);
      if (active === "hut") hutTurn = (hutTurn + Math.PI / 4) % (2 * Math.PI);
      if (active && tools[active].box) boxTurn = (boxTurn + Math.PI / 4) % (2 * Math.PI);
    }
  }

  function onWheel(event) {
    if (paused) return;
    if (active && tools[active] && tools[active].sculpt) {
      event.preventDefault();
      brushWheel += event.deltaY;
      while (brushWheel <= -BRUSH_WHEEL) {
        brushWheel += BRUSH_WHEEL;
        setBrushRadius(brushRadius + BRUSH_STEP);
      }
      while (brushWheel >= BRUSH_WHEEL) {
        brushWheel -= BRUSH_WHEEL;
        setBrushRadius(brushRadius - BRUSH_STEP);
      }
      return;
    }
    if (active !== "hill") return;
    event.preventDefault();
    hillWheel += event.deltaY;
    while (hillWheel <= -HILL_WHEEL) {
      hillWheel += HILL_WHEEL;
      setHillHeight(hillHeight + HILL_STEP);
    }
    while (hillWheel >= HILL_WHEEL) {
      hillWheel -= HILL_WHEEL;
      setHillHeight(hillHeight - HILL_STEP);
    }
  }

  if (!options.readOnly) {
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("lostpointercapture", onPointerCancel);
    window.addEventListener("keydown", onKeyDown);
    canvas.addEventListener("wheel", onWheel, { passive: false });
  }

  function update(dt) {
    if (paused || !active) {
      brushRing.visible = false;
      return;
    }
    tryStamp(false, dt || 0);
  }

  function equippedName() {
    return active;
  }

  function setPaused(next) {
    paused = !!next;
    if (paused) stopPainting();
  }

  function exportPieces() {
    return pieces.map(function (piece) {
      const copy = { type: piece.type, x: piece.x, z: piece.z };
      if (piece.yaw) copy.yaw = piece.yaw;
      if (piece.type === "hill") copy.height = piece.height;
      if (piece.type === "bridge") Object.assign(copy, bridgeSpan(piece));
      if (piece.lift) copy.lift = piece.lift;
      return copy;
    });
  }

  function importPieces(list) {
    if (!Array.isArray(list)) return;
    list.forEach(function (piece) {
      if (!piece || !tools[piece.type]) return;
      if (!Number.isFinite(piece.x) || !Number.isFinite(piece.z)) return;
      const record = { type: piece.type, x: piece.x, z: piece.z };
      if (Number.isFinite(piece.yaw)) record.yaw = piece.yaw;
      if (piece.type === "hill") {
        const height = Number.isFinite(piece.height) ? piece.height : HILL_H;
        record.height = Math.max(HILL_MIN_H, Math.min(HILL_H, height));
      }
      if (piece.type === "bridge") Object.assign(record, bridgeSpan(piece));
      if (piece.type !== "bridge" && Number.isFinite(piece.lift) && piece.lift !== 0) {
        record.lift = Math.max(-0.2, Math.min(piece.lift, 1));
      }
      addPiece(record);
    });
    // Bridges saved before ladders: find their ladder feet now that everything
    // they could stand on is in place.
    const older = pieces.filter((p) => p.type === "bridge" && !Number.isFinite(p.foot0));
    if (older.length) {
      sand.parent.updateMatrixWorld(true);
      older.forEach(function (record) {
        setLadderFeet(record);
        removePiece(record);
        addPiece(record);
      });
    }
    restampPieces();
  }

  function importSand(data) {
    sculpt.load(data);
    restampPieces();
  }

  function exportSand() {
    return sculpt.export();
  }

  function dispose() {
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerCancel);
    canvas.removeEventListener("lostpointercapture", onPointerCancel);
    window.removeEventListener("keydown", onKeyDown);
    canvas.removeEventListener("wheel", onWheel);
    Object.keys(previews).forEach(function (name) {
      if (previews[name].parent) previews[name].parent.remove(previews[name]);
    });
    if (brushRing.parent) brushRing.parent.remove(brushRing);
    brushRing.geometry.dispose();
    brushRing.material.dispose();
    towerBody.dispose();
    footGeometry.dispose();
    wallBody.dispose();
    rampGeometry.dispose();
    hillGeometry.dispose();
    hillBaseGeometry.dispose();
    previews.fence.dispose();
    previews.npc.dispose();
    previews.hut.dispose();
    previews.bridge.dispose();
    towers.children.forEach(function (piece) {
      if (typeof piece.dispose === "function") piece.dispose();
    });
    fence.dispose();
    npc.dispose();
    hut.dispose();
    bridge.dispose();
    boxModels.dispose();
    if (towers.parent) towers.parent.remove(towers);
  }

  return {
    group: towers,
    update: update,
    dispose: dispose,
    equippedName: equippedName,
    // Pick up a tool by name (null puts it away), or toggle it.
    setActive: setActive,
    toggle: toggle,
    setPaused: setPaused,
    exportPieces: exportPieces,
    importPieces: importPieces,
    exportSand: exportSand,
    importSand: importSand,
    undo: undo,
    redo: redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0
  };
}
