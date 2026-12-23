import * as THREE from "three";
import { createNpcModel } from "../build/npc.js?v=scale2";
import { PIECE_SIZE } from "../build/bucket.js?v=mp12";

// Teammates drawn a little in the past so their 20 Hz poses blend smoothly.
const DELAY = 110;
const KEEP = 1000;
const SHIRT = new THREE.Color("#18a89f");
const TAG_HEIGHT = PIECE_SIZE.figureHeight * 1.25;

export function createRemotePlayers(options) {
  const scene = options.scene;
  const model = createNpcModel(PIECE_SIZE.figureHeight);
  const material = model.material.clone();
  const avatars = new Map();
  const roster = new Map();
  const tint = new THREE.Color();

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

  function create(id) {
    const info = roster.get(id) || { name: "Soldier", color: "#888888" };
    const group = new THREE.Group();
    const figure = model.create(material, true);
    // The figure faces +z; the soldier looks down -z.
    figure.rotation.y = Math.PI;
    tint.set(info.color);
    for (let i = 0; i < figure.count; i++) {
      const c = new THREE.Color();
      figure.getColorAt(i, c);
      if (Math.abs(c.r - SHIRT.r) + Math.abs(c.g - SHIRT.g) + Math.abs(c.b - SHIRT.b) < 0.01) figure.setColorAt(i, tint);
    }
    figure.instanceColor.needsUpdate = true;
    const body = new THREE.Group();
    // Tip over first, then turn: a downed soldier lies along the way they faced.
    body.rotation.order = "YXZ";
    body.add(figure);
    group.add(body);
    const tag = nameTag(info.name, info.color);
    tag.position.y = TAG_HEIGHT;
    group.add(tag);
    group.visible = false;
    scene.add(group);
    const avatar = { id: id, group: group, body: body, figure: figure, tag: tag, samples: [], crouch: 0, down: 0, name: info.name, color: info.color };
    avatars.set(id, avatar);
    return avatar;
  }

  function remove(id) {
    const avatar = avatars.get(id);
    if (!avatar) return;
    scene.remove(avatar.group);
    avatar.figure.dispose();
    avatar.tag.material.map.dispose();
    avatar.tag.material.dispose();
    avatars.delete(id);
  }

  // Who's in the match (everyone but us). Rebuilds an avatar whose name or color changed.
  function setRoster(list, selfId) {
    roster.clear();
    list.forEach(function (p) { if (p.id !== selfId) roster.set(p.id, p); });
    Array.from(avatars.keys()).forEach(function (id) {
      const info = roster.get(id);
      const avatar = avatars.get(id);
      if (!info || info.name !== avatar.name || info.color !== avatar.color) remove(id);
    });
  }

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
      avatar.group.position.set(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
      avatar.body.rotation.y = lerpAngle(p[3], q[3], t);
      avatar.crouch += ((q[5] ? 1 : 0) - avatar.crouch) * Math.min(1, dt * 14);
      avatar.body.scale.y = 1 - avatar.crouch * 0.35;
      avatar.down += ((q[6] ? 1 : 0) - avatar.down) * Math.min(1, dt * 8);
      avatar.body.rotation.x = -avatar.down * Math.PI / 2;
      avatar.body.position.y = avatar.down * 0.003;
      avatar.tag.position.y = TAG_HEIGHT * avatar.body.scale.y * (1 - avatar.down * 0.7);
    });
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
    material.dispose();
    model.dispose();
  }

  return { setRoster: setRoster, setPose: setPose, update: update, count: count, positions: positions, dispose: dispose };
}
