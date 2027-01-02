import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "../build/sandbox.js?v=flag57";
import { drawToon } from "../build/toon.js?v=toon17";
import { createSandTools, PIECE_SIZE } from "../build/bucket.js?v=pk107";
import { createTerrain } from "./terrain.js?v=foot68";
import { sandHasHeight } from "../build/sculpt.js?v=sculpt30";
import { createPlayer } from "./player.js?v=pk100";
import { createArsenal } from "./weapons.js?v=ctf96";
import { kitOf, loadLoadout } from "./loadout.js?v=load3";

import { createSounds, stereoPan } from "./sounds.js?v=foot12";
import { sfxLevel } from "./sfx-mix.js?v=sfx5";
import { createInsects, INSECTS, SNAPSHOT_RATE } from "./insects.js?v=pk70";
import { createWaves } from "./waves.js?v=mp31";
import { createCarver } from "./carve.js?v=pk95";
import { createFlag, FLAG_HEALTH } from "./flag.js?v=pk70";
import { createRemotePlayers } from "./remote-players.js?v=pk210";
import { loadLook } from "../look.js?v=look9";
import { createCtf, TEAMS, assignTeams, otherTeam } from "./ctf.js?v=pk77";
import { bindFlagBattle, unbindFlagBattle, debugHoldColor, savedTeamSize } from "./flag-hold.js?v=flag7";
import { STAND_TIME } from "./ragdoll.js?v=rag96";
import { createBots } from "./bots.js?v=pk139";
import { createAutocam } from "./autocam.js?v=cam58";

export { assignTeams };

const MAX_HEALTH = 100;
const WAVE_HEAL = 35;
const TRACK_LAST = 3;
const CRATER_RADIUS = 0.06;
const EDGE = 0.04;
// How long the flag stays marked after a bite, and how often to shout about it.
const FLAG_ALERT = 3;
const FLAG_BANNER_GAP = 10;
const POSE_RATE = 1 / 20;
const SPAWN_SPACING = 0.04;
// Capture the flag: weapons are tuned for bugs, so hits on soldiers count for more.
const PVP_SCALE = 8;
const HEAL_AMOUNT = 20;
const HEAL_RANGE = PIECE_SIZE.figureHeight * 5;
const RESPAWN_TIME = 3;
const RESPAWN_MAX = 5;
// Capture the flag: the match ends after this long, and the higher score wins.
const MATCH_TIME = 600;

function disposeObject(root) {
  root.traverse(function (node) {
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(function (material) {
        if (material.map) material.map.dispose();
        if (material.normalMap) material.normalMap.dispose();
        if (material.roughnessMap) material.roughnessMap.dispose();
        material.dispose();
      });
    }
  });
}

// A keep with four corner towers, used until the player saves a castle.
function defaultCastle() {
  const pieces = [{ type: "tower", x: 0, z: -0.25 }];
  const corners = [[-0.5, -0.55], [0.5, -0.55], [0.5, 0.05], [-0.5, 0.05]];
  corners.forEach(function (corner) {
    pieces.push({ type: "tower", x: corner[0], z: corner[1] });
  });
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.floor(length / 0.055);
    for (let j = 1; j < count; j++) {
      const t = j / count;
      if (i === 2 && Math.abs(t - 0.5) < 0.2) continue;
      pieces.push({ type: "wall", x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t });
    }
  }
  pieces.push({ type: "ramp", x: 0.3, z: -0.4, yaw: Math.PI });
  return pieces;
}

// The chosen build or official map, else the most recent build with pieces,
// else the default castle.
export function loadCastle(buildId) {
  const builds = window.Sandbox && window.Sandbox.listBuilds ? window.Sandbox.listBuilds() : [];
  const official = (window.Sandbox && window.Sandbox.officialMaps) || [];
  const usable = builds.filter(function (b) {
    return (Array.isArray(b.pieces) && b.pieces.length) || sandHasHeight(b.sand);
  });
  const chosen = usable.concat(official).find(function (b) { return b.id === buildId; }) || usable[0];
  if (chosen) return { id: chosen.id, name: chosen.name, pieces: chosen.pieces || [], sand: chosen.sand || null };
  return { id: null, name: "Default castle", pieces: defaultCastle(), sand: null };
}

// The open sand spot nearest the front of the box, facing the middle.
function findSpawn(terrain) {
  const sand = SANDBOX.sandY;
  let best = null;
  for (let x = -1.0; x <= 1.0; x += 0.05) {
    for (let z = -0.75; z <= 0.75; z += 0.05) {
      let open = true;
      for (let i = 0; i < 8 && open; i++) {
        const a = (i / 8) * Math.PI * 2;
        if (terrain.heightAt(x + Math.cos(a) * 0.05, z + Math.sin(a) * 0.05) > sand + 0.01) open = false;
      }
      if (!open) continue;
      const score = Math.abs(x) + Math.abs(z - 0.55);
      if (!best || score < best.score) best = { x: x, z: z, score: score };
    }
  }
  if (!best) best = { x: 0, z: 0.7 };
  return { x: best.x, z: best.z, yaw: Math.atan2(best.x, best.z) };
}

export function startBattle(root, hud, options) {
  const canvas = root.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.autoClear = false;

  const world = createSandboxWorld(renderer);
  const BASE_FOV = 72;
  const SPRINT_FOV = 78;
  const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.003, 30);
  if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.listen(camera);
  let fov = BASE_FOV;
  // Co-op: the session, and the host's castle that everyone plays on.
  const net = (options && options.net) || null;
  const castle = (options && options.castle) || loadCastle(options && options.buildId);
  const pieces = createSandTools({
    readOnly: true,
    canvas: canvas,
    camera: camera,
    sand: world.sand,
    sandMaterial: world.pieceMaterial,
    previewMaterial: world.previewMaterial,
    hillMaterial: world.hillMaterial,
    hillPreviewMaterial: world.hillPreviewMaterial,
    refreshSandContact: world.refreshSandContact
  });
  pieces.importSand(castle.sand);
  pieces.importPieces(castle.pieces);
  if (castle.id && window.Sandbox && window.Sandbox.markBuildUsed) window.Sandbox.markBuildUsed(castle.id);
  if (hud.setCastle) hud.setCastle(castle.name, castle.id);

  // The loaded pieces, which have any details older saves lack (like bridge ladder feet).
  const terrain = createTerrain(pieces.exportPieces(), pieces.exportSand());
  const carver = createCarver({ group: pieces.group, terrain: terrain });
  carver.bake();
  const selfId = net ? net.selfId : "me";
  // Capture the flag (a PvP match between two teams) or survival against the bugs.
  const ctf = options && options.mode === "ctf" ? createCtf({
    scene: world.scene,
    terrain: terrain,
    host: !net || net.isHost,
    selfId: selfId,
    teams: (options && options.teams) || assignTeams([selfId]),
    positionOf: positionOf,
    send: send,
    onChange: onCtfChange
  }) : null;
  let myTeam = ctf ? ctf.teamOf(selfId) || "red" : "";
  let spawn = ctf ? ctf.spawnSpot(myTeam) : findSpawn(terrain);
  if (net && !ctf) {
    // Teammates stand side by side instead of inside each other.
    const me = net.players().find(function (p) { return p.id === net.selfId; });
    spawn.x += (me ? me.slot : 0) * SPAWN_SPACING;
  }
  const player = createPlayer(camera, terrain, spawn);
  const autocam = createAutocam(camera, terrain, PIECE_SIZE.figureHeight);
  const targets = world.scene.children.slice();
  const sounds = createSounds();
  // Toy-scale stride: a step every few centimeters of grounded travel.
  const FOOT_STRIDE = 0.042;
  const FOOT_MIN_SPEED = 0.025;
  const FOOT_TELEPORT = 0.2;
  const footTrack = new Map();
  const flag = createFlag({ scene: world.scene, terrain: terrain, camera: camera, targets: targets });
  // Solo, or the co-op host: runs the bugs and waves. Co-op guests mirror them.
  const sim = !net || net.isHost;
  let health = MAX_HEALTH;
  let kills = 0;
  let over = false;
  // Seconds left in a capture the flag match. The host counts it down and tells the others.
  let timeLeft = MATCH_TIME;
  let clockShown = -1;
  let halved = false;
  // Knocked out in co-op: watching until the wave is cleared.
  let down = false;
  // Debug spectator: floating camera, with a bot filling this soldier's slot.
  let spectating = false;
  let autocamOn = false;
  // Spectator view cycle: 0 all, 1 no nameplates, 2 also no flag markers, 3 clean.
  let spectateView = 0;
  // Guests wait for the host to plant the flag instead.
  let placing = sim && !ctf;
  let flagAlert = 0;
  let flagBanner = 0;
  let waveInfo = null;
  // Co-op guests: the host's first bug of the wave, and whether the wave is all out.
  let hostFirst = 0;
  let hostAllOut = false;
  // Other soldiers: co-op teammates, everyone else in a match, and bots.
  const teammates = createRemotePlayers({ scene: world.scene, terrain: terrain, targets: targets });
  const knocks = new Map();
  // Host: bots evening out capture the flag teams.
  let bots = null;
  const toVec = (a) => new THREE.Vector3(a[0], a[1], a[2]);
  const round = (v) => Math.round(v * 10000) / 10000;
  const fromVec = (v) => [round(v.x), round(v.y), round(v.z)];

  function send(kind, data, target) {
    if (net) net.send(kind, data, target);
  }

  function flagUnderAttack(left) {
    hud.setFlag(left, FLAG_HEALTH);
    flagAlert = FLAG_ALERT;
    if (flagBanner <= 0 && left > 0) {
      flagBanner = FLAG_BANNER_GAP;
      hud.banner("Your flag is under attack!", "Get back and defend it");
    }
  }

  function biteFlag(amount) {
    const left = flag.damage(amount);
    flagUnderAttack(left);
    send("flagHit", left);
    if (left <= 0) lose("flag");
  }

  function feetNow(id) {
    if (id === selfId) return player.position;
    if (bots && bots.has(id)) return bots.feet(id);
    if (!teammates) return null;
    return teammates.spot(id) || teammates.positions().find(function (p) { return p.id === id; }) || null;
  }

  // Knockback by arsenal slot. A machine gun only shoves; a rocket or bat launches.

  const KNOCK = [
    { push: 0.055, lift: 0.03 },
    { push: 0.11, lift: 0.045 },
    { push: 0.34, lift: 0.16 },
    { push: 0.05, lift: 0.028 },
    { push: 0.09, lift: 0.04 },
    { push: 0.04, lift: 0.025 },
    { push: 0.34, lift: 0.16 },
    { push: 0.02, lift: 0.01 }
  ];

  function weaponOf(id) {
    if (id === selfId) return weapon;
    if (bots && bots.has(id)) return bots.weapon(id);
    const seen = teammates && teammates.spot(id);
    return seen && Number.isInteger(seen.weapon) ? seen.weapon : 0;
  }

  // Knock the body away from whoever fired, along the shot.
  function rememberShot(victimId, killerId, from) {
    const victim = feetNow(victimId);
    const killer = from || feetNow(killerId);
    let x = 0;
    let z = 0;
    if (victim && killer) {
      x = victim.x - killer.x;
      z = victim.z - killer.z;
    }
    const len = Math.hypot(x, z);
    if (len < 1e-4) {
      x = -Math.sin(camera.rotation.y);
      z = -Math.cos(camera.rotation.y);
    } else {
      x /= len;
      z /= len;
    }
    const bug = !killerId && !!from;
    const spec = bug ? { push: 0.04, lift: 0.028 } : (KNOCK[weaponOf(killerId)] || KNOCK[0]);
    const knock = { x: x * spec.push, y: spec.lift, z: z * spec.push };
    knocks.set(victimId, knock);
    teammates.setKnock(victimId, knock);
    return knock;
  }

  // Rocket blast: throw the body along the line from the impact to that soldier.
  function rocketKnock(point, victim) {
    const mid = PIECE_SIZE.figureHeight / 2;
    let x = victim.x - point.x;
    let y = victim.y + mid - point.y;
    let z = victim.z - point.z;
    const len = Math.hypot(x, y, z);
    if (len < 1e-4) {
      x = 0;
      y = 1;
      z = 0;
    } else {
      x /= len;
      y /= len;
      z /= len;
    }
    const spec = KNOCK[2];
    return { x: x * spec.push, y: y * spec.push + spec.lift, z: z * spec.push };
  }

  function batKnock(direction) {
    const spec = KNOCK[4];
    let x = direction ? direction.x : 0;
    let z = direction ? direction.z : 0;
    const len = Math.hypot(x, z);
    if (len < 1e-4) {
      x = -Math.sin(camera.rotation.y);
      z = -Math.cos(camera.rotation.y);
    } else {
      x /= len;
      z /= len;
    }
    return { x: x * spec.push, y: spec.lift, z: z * spec.push };
  }

  function setKnock(id, knock) {
    knocks.set(id, knock);
    if (teammates) teammates.setKnock(id, knock);
  }

  function knockFromHit(hit) {
    if (!hit || !Array.isArray(hit.k) || hit.k.length < 3) return null;
    return { x: Number(hit.k[0]) || 0, y: Number(hit.k[1]) || 0, z: Number(hit.k[2]) || 0 };
  }

  function hurt(amount, charge, insect) {
    if (over || (down && !stunned)) return;
    health = Math.max(0, health - amount);
    sounds.hurt();
    if (charge) player.kick(0.03, (Math.random() - 0.5) * 0.05);
    else player.kick(0.012, (Math.random() - 0.5) * 0.02);
    hud.setHealth(health, MAX_HEALTH);
    hud.hurt();
    if (health > 0) return;
    rememberShot(selfId, null, insect);
    if (ctf) {
      takenOut(null);
      return;
    }
    if (net) knockOut();
    else {
      down = true;
      player.setDown(true);
      dropCorpse();
      gun.setEnabled(false);
      lose("player");
    }
  }

  function corpseLook() {
    const look = Object.assign({}, loadLook());
    if (ctf) look.shirt = TEAMS[myTeam].color;
    return look;
  }

  function dropCorpse() {
    const mine = net && net.players().find(function (p) { return p.id === selfId; });
    const p = player.position;
    teammates.setCorpse({
      id: selfId,
      name: mine ? mine.name : "You",
      color: ctf ? TEAMS[myTeam].color : "#e5483b",
      look: corpseLook(),
      hideTag: true
    });
    const knock = knocks.get(selfId) || { x: 0, y: 0.1, z: 0 };
    const pose = [
      round(p.x), round(p.y), round(p.z), round(camera.rotation.y), round(camera.rotation.x),
      0, 1, weapon, 0, 0, 0, round(knock.x), round(knock.y), round(knock.z)
    ];
    pose[14] = stunned ? 1 : 0;
    teammates.setPose(selfId, pose);
  }

  function knockOut() {
    down = true;
    player.setDown(true);
    if (!knocks.has(selfId)) rememberShot(selfId, null, null);
    dropCorpse();
    gun.setEnabled(false);
    hud.banner("You're down!", "Your squad has to clear the wave to bring you back");
    if (hud.setDown) hud.setDown(true);
  }

  function getUp() {
    down = false;
    stunned = false;
    stunRising = false;
    stunWait = 0;
    stunRise = 0;
    teammates.setCorpse(null);
    player.setDown(false);
    player.teleport(spawn);
    gun.setEnabled(gunReady());
    if (hud.setDown) hud.setDown(false);
  }

  // Capture the flag ----------------------------------------------------------

  // Feet of a player who's up: us, or a teammate's last pose.
  function positionOf(id) {
    if (id === selfId) return down || spectating ? null : player.position;
    if (bots && bots.has(id)) return bots.position(id);
    if (!teammates) return null;
    return teammates.positions().find(function (p) { return p.id === id; }) || null;
  }

  function nameOf(id) {
    if (ctf && ctf.isBot(id)) return ctf.nameOf(id);
    if (!net) return "You";
    const p = net.players().find(function (other) { return other.id === id; });
    return p ? p.name : "Someone";
  }

  // Capture the flag scoreboard: captures, takedowns, and damage for each soldier.
  const stats = {};
  let boardOpen = false;

  function statOf(id) {
    if (!stats[id]) stats[id] = { c: 0, t: 0, d: 0 };
    return stats[id];
  }

  function packedStats() {
    const p = {};
    Object.keys(stats).forEach(function (id) {
      const s = stats[id];
      p[id] = [s.c, s.t, Math.round(s.d)];
    });
    return { p: p };
  }

  function applyStats(data) {
    if (!data || !data.p) return;
    Object.keys(stats).forEach(function (id) { delete stats[id]; });
    Object.keys(data.p).forEach(function (id) {
      const row = data.p[id];
      if (!Array.isArray(row)) return;
      stats[id] = { c: row[0] | 0, t: row[1] | 0, d: Number(row[2]) || 0 };
    });
    paintBoard();
  }

  function pushStats() {
    paintBoard();
    if (sim && net) send("stats", packedStats());
  }

  function noteDamage(by, amount) {
    if (!sim || !ctf || !by || !(amount > 0)) return;
    statOf(by).d += amount;
    pushStats();
  }

  function noteTakedown(by, who) {
    if (!sim || !ctf || !by || by === who) return;
    if (ctf.teamOf(by) && ctf.teamOf(by) === ctf.teamOf(who)) return;
    statOf(by).t += 1;
    pushStats();
  }

  function noteCapture(by) {
    if (!sim || !ctf || !by) return;
    statOf(by).c += 1;
    pushStats();
  }

  function boardName(id) {
    if (id === selfId) {
      try {
        const saved = localStorage.getItem("sandbox-battle.name");
        if (saved) return saved;
      } catch (err) {}
    }
    return nameOf(id);
  }

  function paintBoard() {
    if (!ctf || !hud.setScoreboard) return;
    const state = ctf.state();
    const sides = { red: [], blue: [] };
    Object.keys(state.teams).forEach(function (id) {
      const team = state.teams[id];
      if (!sides[team]) return;
      const s = statOf(id);
      sides[team].push({
        id: id,
        name: boardName(id),
        self: id === selfId,
        captures: s.c,
        takedowns: s.t,
        damage: Math.round(s.d)
      });
    });
    function rank(a, b) {
      return b.captures - a.captures || b.takedowns - a.takedowns || b.damage - a.damage || a.name.localeCompare(b.name);
    }
    sides.red.sort(rank);
    sides.blue.sort(rank);
    const left = myTeam === "blue" ? "blue" : "red";
    const right = left === "blue" ? "red" : "blue";
    hud.setScoreboard({
      left: { team: left, name: TEAMS[left].name, score: state.score[left], rows: sides[left] },
      right: { team: right, name: TEAMS[right].name, score: state.score[right], rows: sides[right] }
    });
  }

  function setBoardOpen(on) {
    boardOpen = !!on;
    if (hud.setScoreboardOpen) hud.setScoreboardOpen(boardOpen);
    if (boardOpen) paintBoard();
  }

  function hideBoard() {
    if (boardOpen) setBoardOpen(false);
  }

  function onCtfKeyUp(event) {
    if (event.key !== "Tab" || !boardOpen) return;
    event.preventDefault();
    event.stopPropagation();
    hideBoard();
  }

  // In capture the flag everyone wears their team's color, and the other team
  // goes without name tags.
  function dressed(list) {
    if (!ctf) return list;
    return list.map(function (p) {
      const team = ctf.teamOf(p.id);
      if (!team) return p;
      const color = TEAMS[team].color;
      return Object.assign({}, p, { color: color, hideTag: spectating ? spectateView >= 1 : team !== myTeam, look: Object.assign({}, p.look || {}, { shirt: color }) });
    });
  }

  // Everyone else in the room, plus the match's bots.
  function roster() {
    const list = net ? net.players().slice() : [];
    if (ctf) {
      const b = ctf.state().bots;
      Object.keys(b).forEach(function (id) {
        // Bucketheads bots wear the team's bucket. Shovelers keep the cap.
        const look = ctf.teamOf(id) === "blue" ? { hat: "bucket", cap: TEAMS.blue.color } : null;
        list.push({ id: id, name: b[id].name, color: "#888888", look: look });
      });
    }
    return dressed(list);
  }

  const teamColors = { red: new THREE.Color(TEAMS.red.color), blue: new THREE.Color(TEAMS.blue.color) };
  let respawnIn = 0;
  let deaths = 0;

  function isRival(id) {
    const team = ctf.teamOf(id);
    return !!team && team !== myTeam;
  }

  // Whoever fired deals the damage: it goes through the host to the soldier hit.
  function hitPlayer(id, amount, knock) {
    const hit = { to: id, a: Math.round(amount * 10) / 10, by: selfId };
    if (knock) hit.k = [round(knock.x), round(knock.y), round(knock.z)];
    if (knock) setKnock(id, knock);
    if (bots && bots.has(id)) noteDamage(selfId, bots.hit(id, hit.a, selfId, knock));
    else if (sim) {
      noteDamage(selfId, hit.a);
      send("pvp", hit, id);
    } else send("pvp", hit);
  }

  // Stands in for the bugs as the weapons' targets: soldiers on the other team.
  const rivals = {
    hitTest: function (origin, direction, far) {
      const hit = teammates ? teammates.hitTest(origin, direction, far, isRival) : null;
      if (!hit) return null;
      return { point: hit.point, distance: hit.distance, insect: { id: hit.id, color: hit.color || teamColors[ctf.teamOf(hit.id)] } };
    },
    damage: function (target, amount, direction) {
      hitPlayer(target.id, amount * PVP_SCALE, weapon === 4 ? batKnock(direction) : null);
      return "hit";
    },
    colorAt: function (point) {
      return teammates ? teammates.colorAt(point) : null;
    },
    blast: function (point, radius, amount) {
      if (!teammates) return;
      teammates.positions().forEach(function (p) {
        if (!isRival(p.id)) return;
        const mid = p.prone ? PIECE_SIZE.figureHeight * 0.18 : PIECE_SIZE.figureHeight / 2;
        const d = Math.hypot(p.x - point.x, p.y + mid - point.y, p.z - point.z);
        if (d <= radius) hitPlayer(p.id, amount * (1 - (d / radius) * 0.6) * PVP_SCALE, rocketKnock(point, p));
      });
    }
  };

  const healAim = new THREE.Vector3();

  function allyOf(id) {
    if (!id || id === selfId) return false;
    return ctf ? !isRival(id) : true;
  }

  function aimedAlly() {
    if (!teammates) return null;
    camera.getWorldDirection(healAim);
    const hit = teammates.hitTest(camera.position, healAim, HEAL_RANGE, allyOf);
    return hit ? hit.id : null;
  }

  function restoreHealth(amount) {
    if (over || down) return;
    health = Math.min(MAX_HEALTH, health + amount);
    hud.setHealth(health, MAX_HEALTH);
  }

  function sameSide(a, b) {
    if (!ctf) return true;
    const left = ctf.teamOf(a);
    const right = ctf.teamOf(b);
    return !!left && left === right;
  }

  // A finished heal: yourself, or the teammate under the crosshair.
  function giveHeal(who) {
    if (!who) {
      restoreHealth(HEAL_AMOUNT);
      return;
    }
    if (!allyOf(who)) return;
    if (bots && bots.has(who)) {
      if (sim) bots.heal(who, HEAL_AMOUNT);
      else send("heal", { to: who });
      return;
    }
    if (net) send("heal", { to: who }, sim ? who : undefined);
  }

  function takeHit(hit) {
    if (over || !ctf || spectating || !isRival(hit.by)) return;
    if (down && !stunned) return;
    const knock = knockFromHit(hit);
    const before = health;
    health = Math.max(0, health - (Number(hit.a) || 0));
    if (sim) noteDamage(hit.by, before - health);
    sounds.hurt();
    player.kick(0.012, (Math.random() - 0.5) * 0.02);
    hud.setHealth(health, MAX_HEALTH);
    hud.hurt();
    if (knock) setKnock(selfId, knock);
    if (health <= 0) {
      if (!knock) rememberShot(selfId, hit.by);
      stunned = false;
      stunRise = 0;
      stunRising = false;
      takenOut(hit.by);
    } else if (knock && (!stunned || stunRising)) {
      beginStun();
    }
  }

  // Rocket hit that didn't kill: ragdoll, then stand up a second after landing.
  let stunned = false;
  let stunWait = 0;
  function beginStun() {
    stunned = true;
    stunWait = 0;
    stunDown = 0;
    stunRise = 0;
    stunRising = false;
    down = true;
    ctf.dropHere(player.position);
    player.setDown(true);
    dropCorpse();
    gun.setEnabled(false);
  }

  let stunRise = 0;
  let stunRising = false;
  let stunDown = 0;
  function recoverStun() {
    const at = teammates && teammates.ragdollState(selfId);
    stunWait = 0;
    if (!at) {
      finishStun();
      return;
    }
    stunRising = true;
    stunRise = STAND_TIME;
    player.teleport({ x: at.x, z: at.z, yaw: camera.rotation.y });
    const p = player.position;
    teammates.setPose(selfId, [
      round(p.x), round(p.y), round(p.z), round(camera.rotation.y), round(camera.rotation.x),
      0, 0, weapon, 0, 0, 0
    ]);
  }

  function finishStun() {
    stunned = false;
    stunRising = false;
    stunRise = 0;
    down = false;
    teammates.setCorpse(null);
    player.setDown(false);
    gun.setEnabled(gunReady());
  }

  const botStun = new Map();
  const botDown = new Map();
  function recoverBots(dt) {
    if (!bots || !teammates) return;
    bots.stunnedIds().forEach(function (id) {
      if (bots.rising(id)) {
        const waited = (botStun.get(id) || 0) + dt;
        botStun.set(id, waited);
        if ((waited >= STAND_TIME && !teammates.ragdollState(id)) || waited >= STAND_TIME + 1.2) {
          bots.recover(id);
          botStun.delete(id);
          botDown.delete(id);
          knocks.delete(id);
        }
        return;
      }
      const rag = teammates.ragdollState(id);
      if (!rag) {
        botStun.set(id, 0);
        botDown.set(id, 0);
        return;
      }
      const downFor = (botDown.get(id) || 0) + dt;
      botDown.set(id, downFor);
      if (!rag.settled) botStun.set(id, 0);
      else botStun.set(id, (botStun.get(id) || 0) + dt);
      if ((botStun.get(id) || 0) >= 1 || downFor >= 3.5) {
        bots.rise(id, { x: rag.x, z: rag.z });
        botStun.set(id, 0);
        botDown.set(id, 0);
      }
    });
  }

  // Out for a few seconds, dropping any flag where we fell.
  function takenOut(by) {
    stunned = false;
    stunRising = false;
    stunRise = 0;
    down = true;
    respawnIn = Math.min(RESPAWN_MAX, RESPAWN_TIME + deaths);
    deaths += 1;
    ctf.dropHere(player.position);
    player.setDown(true);
    dropCorpse();
    gun.setEnabled(false);
    hud.banner("You were taken out", "by " + nameOf(by));
    showRespawn();
    const ko = { by: by, who: selfId };
    if (sim) {
      send("ko", ko);
      koSeen(ko);
    } else {
      send("ko", ko);
    }
  }

  function koSeen(ko) {
    if (ctf && hud.addTakedown) {
      hud.addTakedown({
        killer: nameOf(ko.by),
        victim: nameOf(ko.who),
        killerTeam: ctf.teamOf(ko.by) || "",
        victimTeam: ctf.teamOf(ko.who) || ""
      });
    }
    if (sim) noteTakedown(ko.by, ko.who);
    if (ko.by !== selfId) return;
    kills += 1;
    hud.setKills(kills, "takedowns");
    hud.banner("Takedown!", "You took out " + nameOf(ko.who));
  }

  function showRespawn() {
    if (!hud.setDown) return;
    if (pickingLoadout && respawnIn <= 0) {
      hud.setDown(true, "Spawn when you finish your loadout");
      return;
    }
    const left = Math.max(1, Math.ceil(respawnIn));
    hud.setDown(true, pickingLoadout
      ? "Back at your end in " + left
      : "Back at your end in " + left + " · E for loadout");
  }

  function applyLoadout() {
    kit = kitOf(loadLoadout());
    if (hud.setKit) hud.setKit(kit);
    gun.setKit(kit);
  }

  function requestDeathLoadout() {
    if (!ctf || !down || stunned || spectating || over || pickingLoadout) return;
    pickingLoadout = true;
    loadoutKind = "death";
    setLoadoutView(true);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    showRespawn();
    if (hud.openLoadout) hud.openLoadout("death");
  }

  function requestPauseLoadout() {
    if (over || spectating || pickingLoadout) return false;
    pickingLoadout = true;
    loadoutKind = "pause";
    setLoadoutView(true);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    if (hud.openLoadout) hud.openLoadout("pause");
    return true;
  }

  function finishDeathLoadout(apply) {
    if (!pickingLoadout) return;
    const kind = loadoutKind;
    pickingLoadout = false;
    loadoutKind = "";
    setLoadoutView(false);
    if (kind === "pause") {
      if (hud.setPlaying) hud.setPlaying(false);
      return;
    }
    if (apply) applyLoadout();
    if (down && !over && respawnIn <= 0) respawn();
    else if (down && !spectating) showRespawn();
    if (!over) requestPlay();
  }

  function respawn() {
    applyLoadout();
    spawn = ctf.spawnSpot(myTeam);
    getUp();
    health = MAX_HEALTH;
    hud.setHealth(health, MAX_HEALTH);
    gun.rearm();
  }

  function teamNoun(team) {
    return TEAMS[team].name.replace(/s$/, "");
  }

  function teamFlag(team) {
    return "the " + TEAMS[team].name + "' flag";
  }

  function onCtfChange(state, event) {
    const team = ctf.teamOf(selfId);
    if (team && team !== myTeam) {
      // Placed on a team by the host, including a switch from the pause menu.
      myTeam = team;
      spawn = ctf.spawnSpot(team);
      if (down) {
        respawnIn = 0;
        health = MAX_HEALTH;
        hud.setHealth(health, MAX_HEALTH);
        gun.rearm();
        getUp();
      } else {
        player.teleport(spawn);
      }
      if (hud.setTeam) hud.setTeam(team, TEAMS[team]);
      if (!spectating) hud.banner("You're a " + teamNoun(team), "Grab the " + TEAMS[otherTeam(team)].name + "' flag and bring it back to your end");
    }
    if (bots) bots.sync(state);
    if (teammates) teammates.setRoster(roster(), selfId);
    if (hud.setScore) hud.setScore(state.score, myTeam);
    paintBoard();
    if (ctf.secondHalf()) beginSecondHalf();
    if (!event) return;
    const mine = event.t === myTeam;
    if (event.k === "cap") {
      if (mine) sounds.waveClear();
      else sounds.waveStart();
      if (sim) noteCapture(event.by);
      if (spectating) hud.banner(TEAMS[event.t].name + " score!", nameOf(event.by) + " brought back " + teamFlag(otherTeam(event.t)));
      else if (event.by === selfId) hud.banner("You scored!", "+1 for the " + TEAMS[myTeam].name);
      else if (mine) hud.banner(TEAMS[myTeam].name + " score!", nameOf(event.by) + " brought back the " + TEAMS[otherTeam(myTeam)].name + "' flag");
      else hud.banner(TEAMS[event.t].name + " score", nameOf(event.by) + " got away with your flag");
    } else if (event.k === "grab") {
      sounds.thunk(1, stereoPan(flag.state.position.x, flag.state.position.z, camera));
      noteAutocamGrab(event.by);
      if (spectating) {
        const grabberTeam = ctf.teamOf(event.by);
        if (grabberTeam && grabberTeam !== event.t) hud.banner(nameOf(event.by) + " took " + teamFlag(event.t));
      } else if (event.by === selfId && !mine) hud.banner("You've got their flag!", "Bring it back to your end of the sandbox");
      else if (event.by === selfId) hud.banner("You picked up your flag", "Press E to put it down somewhere safer");
      else if (mine && isRival(event.by)) hud.banner("Your flag was taken!", nameOf(event.by) + " has it. Stop them before they reach their end");
    } else if (event.k === "drop") {
      sounds.thunk(1, stereoPan(flag.state.position.x, flag.state.position.z, camera));
    }
  }

  // Everyone the bugs can go for: us unless we're down, and teammates who are up.
  function soldiers() {
    const list = [];
    if (!down || stunned) list.push({ id: selfId, x: player.position.x, y: player.position.y, z: player.position.z });
    return teammates ? list.concat(teammates.positions()) : list;
  }

  const insects = createInsects({
    scene: world.scene,
    terrain: terrain,
    sounds: sounds,
    flag: flag.state,
    targets: soldiers,
    listener: player.position,
    camera: camera,
    puppet: !sim,
    onHit: function (id, amount, dir, point, pierce) {
      send("hit", { i: id, a: amount, d: dir ? fromVec(dir) : null, p: point ? fromVec(point) : null, x: pierce ? 1 : 0 });
    },
    onBlast: function (point, radius, amount) {
      send("bdmg", { p: fromVec(point), r: radius, a: amount });
    },
    onBite: function (amount, insect, who, targetId, charge) {
      if (over) return;
      if (who === "flag") biteFlag(amount);
      else if (targetId === selfId) hurt(amount, charge, insect);
      else if (targetId) send("bite", { a: amount, c: charge ? 1 : 0 }, targetId);
    },
    onKill: function () {
      kills += 1;
      hud.setKills(kills);
      send("kills", kills);
    }
  });

  // Every crater so far, so a teammate who joins late digs the same holes:
  // [x, y, z] for a rocket, [x, y, z, radius] for a smaller weapon's dig.
  const blasts = [];
  // This frame's digs, sent to teammates in one message.
  let digs = [];
  // The weapon slot in hand, for teammates to see.
  let weapon = 0;
  let kit = kitOf(loadLoadout());
  if (hud.setKit) hud.setKit(kit);
  let pickingLoadout = false;
  let loadoutKind = "";

  const gun = createArsenal({
    kit: kit,
    camera: camera,
    scene: world.scene,
    targets: targets,
    player: player,
    sounds: sounds,
    enemies: ctf ? rivals : insects,
    carve: function (point) {
      const at = fromVec(point);
      if (sim) {
        blasts.push(at);
        send("blast", { p: at, from: selfId });
      } else {
        send("blast", { p: at });
      }
      return carver.carve(point, CRATER_RADIUS);
    },
    dig: function (point, radius) {
      if (!carver.carve(point, radius)) return false;
      if (net) {
        const at = fromVec(point).concat(radius);
        digs.push(at);
        if (sim) blasts.push(at);
      }
      return true;
    },
    craterRadius: CRATER_RADIUS,
    onShot: function (shot) {
      if (net) net.sendAct({ s: shot });
      noteAutocamFire(selfId, shot);
    },
    onBoom: function (point, n) {
      if (net) net.sendAct({ b: [fromVec(point), fromVec(n)] });
    },
    onSmoke: function (point) {
      if (net) net.sendAct({ m: fromVec(point) });
    },
    splashSelf: function (amount, knock) {
      if (over || spectating || (down && !stunned)) return;
      const scaled = Math.round(amount * (ctf ? PVP_SCALE : 1) * 10) / 10;
      if (!ctf) {
        hurt(scaled);
        return;
      }
      health = Math.max(0, health - scaled);
      sounds.hurt();
      player.kick(0.02, (Math.random() - 0.5) * 0.03);
      hud.setHealth(health, MAX_HEALTH);
      hud.hurt();
      if (knock) setKnock(selfId, knock);
      if (health <= 0) {
        if (!knock) rememberShot(selfId, selfId);
        stunned = false;
        stunRise = 0;
        stunRising = false;
        takenOut(selfId);
      } else if (knock && (!stunned || stunRising)) beginStun();
    },
    onAmmo: hud.setAmmo,
    onSelect: function (index) {
      weapon = index;
      hud.setWeapon(index);
    },
    healTarget: aimedAlly,
    onHeal: giveHeal,
    onHealProgress: hud.setHealProgress,
    onReloadProgress: hud.setReloadProgress
  });

  function waveCleared(wave) {
    sounds.waveClear();
    if (down) {
      getUp();
      health = MAX_HEALTH;
    } else {
      health = Math.min(MAX_HEALTH, health + WAVE_HEAL);
    }
    hud.setHealth(health, MAX_HEALTH);
    gun.refill();
    hud.banner("Wave " + wave + " cleared!", "Ammo refilled · +" + WAVE_HEAL + " health");
  }

  function waveBanner(wave, text) {
    sounds.waveStart();
    hud.banner("Wave " + wave, text);
  }

  const waves = createWaves({
    insects: insects,
    onWave: function (wave, spawns) {
      const kinds = [];
      spawns.forEach(function (id) {
        if (kinds.indexOf(id) < 0) kinds.push(id);
      });
      const fresh = kinds.filter(function (id) { return id !== "ant"; }).map(function (id) { return INSECTS[id].plural || INSECTS[id].name + "s"; });
      const text = fresh.length ? fresh.join(" and ") + " incoming!" : "Ants are coming!";
      waveBanner(wave, text);
      send("wave", { n: wave, t: text });
    },
    onCleared: function (wave) {
      waveCleared(wave);
      send("cleared", wave);
    },
    onChange: function (info) {
      waveInfo = info;
      hud.setWave(info);
      send("waveInfo", info);
    }
  });
  hud.setHealth(health, MAX_HEALTH);
  hud.setFlag(FLAG_HEALTH, FLAG_HEALTH);
  hud.setKills(0);
  hud.setPlacing(placing, false);
  if (ctf) {
    if (hud.setTeam) hud.setTeam(myTeam, TEAMS[myTeam]);
    if (hud.setScore) hud.setScore(ctf.state().score, myTeam);
    if (hud.setClock) hud.setClock(timeLeft);
    hud.setKills(0, "takedowns");
    paintBoard();
    if (!(options && options.spectate)) {
      hud.banner("You're a " + teamNoun(myTeam), "Grab the " + TEAMS[otherTeam(myTeam)].name + "' flag and bring it back to your end");
    }
  }

  if (ctf && sim) {
    bots = createBots({
      terrain: terrain,
      ctf: ctf,
      respawnTime: RESPAWN_TIME,
      smoke: function () { return gun.smokeClouds(); },
      humans: function () {
        const list = [];
        if (!spectating && (!down || stunned)) {
          const rag = stunned && teammates.ragdollState(selfId);
          list.push({
            id: selfId,
            team: myTeam,
            x: rag ? rag.x : player.position.x,
            y: rag ? rag.y - PIECE_SIZE.figureHeight / 2 : player.position.y,
            z: rag ? rag.z : player.position.z,
            prone: !!(stunned && rag)
          });
        }
        teammates.positions().forEach(function (p) {
          const team = ctf.teamOf(p.id);
          if (team && p.id !== selfId && !ctf.isBot(p.id)) {
            list.push({ id: p.id, team: team, x: p.x, y: p.y, z: p.z, prone: !!p.prone });
          }
        });
        return list;
      },
      damage: function (to, power, by, knock) {
        const hit = { to: to, a: Math.round(power * PVP_SCALE * 10) / 10, by: by };
        if (knock) hit.k = [round(knock.x), round(knock.y), round(knock.z)];
        if (knock) setKnock(to, knock);
        if (to === selfId) takeHit(hit);
        else if (bots.has(to)) noteDamage(by, bots.hit(to, hit.a, by, knock));
        else {
          noteDamage(by, hit.a);
          send("pvp", hit, to);
        }
      },
      blast: function (at) {
        const point = new THREE.Vector3(at.x, at.y, at.z);
        const packed = fromVec(point);
        if (sim) blasts.push(packed);
        send("blast", { p: packed });
        gun.blastEffects(point, null, carver.carve(point, CRATER_RADIUS));
      },
      knockedOut: function (id, by) {
        if (!knocks.has(id)) rememberShot(id, by);
        const ko = { by: by, who: id };
        send("ko", ko);
        koSeen(ko);
      },
      fired: function (id, shot) {
        gun.remoteShot(shot, teammates.fired(id, shot));
        send("bact", { i: id, s: shot });
        noteAutocamFire(id, shot);
      }
    });
  }

  const netOff = [];
  let poseTimer = 0;
  let botPoseTimer = 0;
  let bugTimer = 0;

  function on(kind, fn) {
    netOff.push(net.onMessage(kind, fn));
  }

  // A crater someone else dug: same hole, same boom, no damage (the host already did that).
  function remoteBlast(at) {
    const point = toVec(at);
    gun.blastEffects(point, null, carver.carve(point, CRATER_RADIUS));
  }

  function standFlag(f) {
    flag.placeAt(f[0], f[1], f[2], f[3], f[4]);
    hud.setFlag(f[4], FLAG_HEALTH);
  }

  if (net) {
    teammates.setRoster(roster(), net.selfId);
    netOff.push(net.on("players", function (list) {
      if (ctf) ctf.setRoster(list);
      teammates.setRoster(roster(), net.selfId);
    }));
    netOff.push(net.on("pose", teammates.setPose));
    // What teammates' weapons are doing, just for show: the damage is dealt by whoever fired.
    netOff.push(net.on("act", function (peerId, act) {
      if (act.s) {
        gun.remoteShot(act.s, teammates.fired(peerId, act.s));
        noteAutocamFire(peerId, act.s);
      }
      if (Array.isArray(act.b)) gun.blastEffects(toVec(act.b[0]), toVec(act.b[1]), false);
      if (Array.isArray(act.m)) gun.remoteSmoke(toVec(act.m));
      if (Array.isArray(act.d)) {
        act.d.forEach(function (at) {
          if (!Array.isArray(at) || !(at[3] > 0)) return;
          carver.carve(toVec(at), Math.min(at[3], CRATER_RADIUS));
          if (sim) blasts.push(at);
        });
      }
    }));
    on("heal", function (msg, peerId) {
      if (!msg || !msg.to) return;
      if (!sim) {
        if (msg.to === selfId) restoreHealth(HEAL_AMOUNT);
        return;
      }
      if (!sameSide(peerId, msg.to)) return;
      if (msg.to === selfId) restoreHealth(HEAL_AMOUNT);
      else if (bots && bots.has(msg.to)) bots.heal(msg.to, HEAL_AMOUNT);
      else send("heal", { to: msg.to }, msg.to);
    });
    if (ctf) {
      ["ctf", "ctfGrab", "ctfDrop", "ctfJoin", "ctfTeam"].forEach(function (kind) {
        on(kind, function (data, peerId) {
          if (kind === "ctfTeam" && sim) ctf.switchTeam(peerId);
          else ctf.handle(kind, data, peerId);
        });
      });
      on("pvp", function (hit) {
        if (!hit) return;
        if (hit.to === selfId) takeHit(hit);
        else if (bots && bots.has(hit.to)) {
          const team = ctf.teamOf(hit.by);
          if (team && team !== ctf.teamOf(hit.to)) {
            const knock = knockFromHit(hit);
            if (knock) setKnock(hit.to, knock);
            noteDamage(hit.by, bots.hit(hit.to, Number(hit.a) || 0, hit.by, knock));
          }
        } else if (sim) {
          noteDamage(hit.by, Number(hit.a) || 0);
          send("pvp", hit, hit.to);
        }
      });
      on("ko", function (ko) {
        if (!ko) return;
        if (sim) send("ko", ko);
        if (!knocks.has(ko.who)) rememberShot(ko.who, ko.by);
        koSeen(ko);
      });
      if (sim) {
        ctf.setRoster(net.players());
        ctf.announce();
        // The holes dug so far, for someone joining partway through.
        on("craters", function (d, peerId) { send("craters", blasts, peerId); });
        on("ctfJoin", function (d, peerId) {
          send("clock", timeLeft, peerId);
          send("stats", packedStats(), peerId);
        });
      } else {
        on("bpose", function (d) { if (d) teammates.setPose(d.i, d.q); });
        on("bact", function (d) {
          if (d && d.s) {
            gun.remoteShot(d.s, teammates.fired(d.i, d.s));
            noteAutocamFire(d.i, d.s);
          }
        });
        on("craters", function (list) {
          if (!Array.isArray(list)) return;
          list.forEach(function (at) { carver.carve(toVec(at), Math.min(at[3] || CRATER_RADIUS, CRATER_RADIUS)); });
        });
        on("clock", function (left) {
          if (Number.isFinite(left)) {
            timeLeft = Math.max(0, left);
            showClock();
          }
        });
        on("stats", function (data) { applyStats(data); });
        on("over", function (d) {
          if (d && d.reason === "time") finishCtf(d);
        });
        send("ctfJoin", 1);
        send("craters", 1);
      }
    } else if (sim) {
      if (hud.setStatus) hud.setStatus("Co-op · plant the flag to start");
      on("join", function (data, peerId) {
        const p = flag.state.position;
        send("sync", {
          blasts: blasts,
          flag: placing ? null : [round(p.x), round(p.y), round(p.z), flag.yaw(), flag.state.health],
          kills: kills,
          wave: waveInfo,
          over: over
        }, peerId);
      });
      on("hit", function (d) {
        if (over || !d) return;
        insects.hitById(d.i, d.a, d.d ? toVec(d.d) : null, d.p ? toVec(d.p) : null, !!d.x);
      });
      on("bdmg", function (d) {
        if (over || !d) return;
        insects.blast(toVec(d.p), d.r, d.a);
      });
    } else {
      if (hud.setStatus) hud.setStatus("Host is planting the flag…");
      on("sync", function (d) {
        d.blasts.forEach(function (at) { carver.carve(toVec(at), at[3] || CRATER_RADIUS); });
        if (d.flag) standFlag(d.flag);
        kills = d.kills;
        hud.setKills(kills);
        if (d.wave) hud.setWave(d.wave);
      });
      on("flag", function (f) {
        standFlag(f);
        sounds.thunk(1, stereoPan(flag.state.position.x, flag.state.position.z, camera));
        hud.banner("Flag planted!", "Defend it from the bugs");
      });
      on("flagHit", function (left) {
        const lost = flag.state.health - left;
        if (lost > 0) flag.damage(lost);
        flagUnderAttack(left);
      });
      on("bugs", function (d) {
        insects.applySnapshot(d.r);
        hostFirst = d.f;
        hostAllOut = !!d.a;
      });
      on("bite", function (d) {
        sounds.bite();
        hurt(d.a, !!d.c);
      });
      on("kills", function (k) {
        kills = k;
        hud.setKills(kills);
      });
      on("wave", function (d) { waveBanner(d.n, d.t); });
      on("waveInfo", function (info) {
        waveInfo = info;
        hud.setWave(info);
      });
      on("cleared", waveCleared);
      on("over", function (d) {
        if (!over) lose(d.reason, d);
      });
      send("join", 1);
    }
    // Rocket craters in any mode: the host digs a guest's and passes it on.
    if (sim) {
      on("blast", function (d, peerId) {
        if (!d) return;
        blasts.push(d.p);
        remoteBlast(d.p);
        send("blast", { p: d.p, from: peerId });
      });
    } else {
      on("blast", function (d) {
        if (d && d.from !== selfId) remoteBlast(d.p);
      });
    }
  }

  if (ctf && !net) ctf.setRoster([{ id: selfId }]);

  // Host: where the bots are, for our own view and everyone else's.
  function sendBotPoses(dt) {
    botPoseTimer -= dt;
    if (botPoseTimer > 0) return;
    botPoseTimer = POSE_RATE;
    bots.poses().forEach(function (entry) {
      const pose = entry[1].slice();
      const knock = knocks.get(entry[0]);
      if (pose[6] && knock) pose.push(round(knock.x), round(knock.y), round(knock.z));
      else if (!pose[6]) knocks.delete(entry[0]);
      if (pose[6]) pose[14] = bots.stunned(entry[0]) ? 1 : 0;
      pose[15] = bots.reloading(entry[0]) ? 1 : 0;
      teammates.setPose(entry[0], pose);
      send("bpose", { i: entry[0], q: pose });
    });
  }

  function sendPose(dt) {
    poseTimer -= dt;
    if (poseTimer > 0) return;
    poseTimer = POSE_RATE;
    const p = player.position;
    const state = player.state();
    const rising = stunned && stunRising;
    const pose = [
      round(p.x), round(p.y), round(p.z), round(camera.rotation.y), round(camera.rotation.x),
      state.crouching ? 1 : 0, (down && !rising) || spectating ? 1 : 0, weapon, state.running ? 1 : 0,
      state.grounded || state.climbing ? 0 : 1, placing ? 1 : carriedCode()
    ];
    const knock = down && !rising && !spectating ? knocks.get(selfId) : null;
    if (knock) pose.push(round(knock.x), round(knock.y), round(knock.z));
    if (pose[6]) pose[14] = stunned ? 1 : 0;
    if (!down) knocks.delete(selfId);
    net.sendPose(pose);
  }

  function carriedCode() {
    const team = ctf && !down ? ctf.carrying(selfId) : "";
    return team ? TEAMS[team].code : 0;
  }

  function sendBugs(dt) {
    bugTimer -= dt;
    if (bugTimer > 0) return;
    bugTimer = SNAPSHOT_RATE;
    const first = waves.firstBug();
    send("bugs", { r: insects.snapshot(), f: first ? first.id : 0, a: waves.allSpawned() ? 1 : 0 });
  }

  // The host ends the match when nobody on the team is left standing.
  function checkWipe() {
    if (down && teammates.positions().length === 0) lose("players");
  }
  const viewPoint = new THREE.Vector3();
  const screenPoint = new THREE.Vector3();
  const flagPoint = new THREE.Vector3();

  // The bugs worth pointing at: the first of each wave until it dies, then the
  // last few once the wave has finished spawning.
  function trackedBugs() {
    if (over) return [];
    if (sim ? waves.allSpawned() : hostAllOut) {
      const bugs = insects.living();
      if (bugs.length && bugs.length <= TRACK_LAST) return bugs;
    }
    const first = insects.centerOf(sim ? waves.firstBug() : hostFirst ? insects.find(hostFirst) : null);
    return first ? [first] : [];
  }

  // Where on screen to point at a world spot: a marker over it when it's in
  // view, otherwise an arrow on the screen edge.
  // Terrain between the camera and a point hides it. A flag behind the camera
  // is out of sight even when nothing solid is in the way.
  function inSight(point) {
    viewPoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
    if (viewPoint.z >= 0) return false;
    const eye = camera.position;
    const dx = point.x - eye.x;
    const dy = point.y - eye.y;
    const dz = point.z - eye.z;
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.015));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const y = eye.y + dy * t;
      if (terrain.heightAt(eye.x + dx * t, eye.z + dz * t, y) > y + 0.002) return false;
    }
    return true;
  }

  // Where on screen to point at a world spot: a marker over it when it's in
  // view, otherwise an arrow on the screen edge.
  function screenSpot(point) {
    viewPoint.copy(point).applyMatrix4(camera.matrixWorldInverse);
    screenPoint.copy(point).project(camera);
    const ahead = viewPoint.z < 0;
    if (ahead && Math.abs(screenPoint.x) < 1 - EDGE * 2 && Math.abs(screenPoint.y) < 1 - EDGE * 2) {
      return { x: (screenPoint.x + 1) / 2, y: (1 - screenPoint.y) / 2, onScreen: true };
    }
    let dx = viewPoint.x;
    let dy = viewPoint.y;
    if (Math.hypot(dx, dy) < 1e-6) dy = -1;
    return { angle: Math.atan2(dy, dx), onScreen: false };
  }

  function trackers() {
    return trackedBugs().map(screenSpot);
  }

  // Points at the flag while bugs are chewing on it.
  function flagMarker() {
    if (over || flagAlert <= 0 || !flag.state.standing) return null;
    return screenSpot(flag.topPoint(flagPoint));
  }

  // Objective markers: CAPTURE, ESCORT, INTERCEPT, RETURN, DEFEND.
  // Sight rules follow each objective. Carrying the enemy flag still marks home.
  const homeSpot = new THREE.Vector3();
  const ownFlagSpot = new THREE.Vector3();
  const enemyFlagSpot = new THREE.Vector3();
  let hintText = null;
  // Both hands are on the flag pole while carrying a flag, so no shooting.
  let holding = false;
  function gunReady() {
    return active && !placing && !down && !holding && !spectating;
  }
  function setSpectating(on) {
    if (!ctf || !sim || over) return false;
    on = !!on;
    if (on === spectating) return spectating;
    if (on) ctf.setSpectator(selfId, true);
    spectating = on;
    spectateView = 0;
    player.setSpectate(on);
    if (!on) setAutocamMode(false);
    if (!on) ctf.setSpectator(selfId, false);
    gun.setEnabled(gunReady());
    if (hud.setSpectating) hud.setSpectating(on);
    if (hud.setSpectateView) hud.setSpectateView(0);
    if (on && hud.setDown) hud.setDown(false);
    else if (down) showRespawn();
    if (teammates) teammates.setRoster(roster(), selfId);
    return spectating;
  }
  function applySpectateView() {
    if (hud.setSpectateView) hud.setSpectateView(spectating ? spectateView : 0);
    if (teammates) teammates.setRoster(roster(), selfId);
  }
  function cycleSpectateView() {
    if (!spectating) return spectateView;
    spectateView = (spectateView + 1) % 4;
    applySpectateView();
    return spectateView;
  }
  function autocamSubjects() {
    const list = [];
    function tag(p) {
      p.carry = ctf ? ctf.carrying(p.id) : "";
      p.team = ctf ? ctf.teamOf(p.id) : "";
      if (!Number.isFinite(p.yaw)) p.yaw = 0;
      if (!Number.isFinite(p.pitch)) p.pitch = 0;
      p.crouch = !!p.crouch;
      return p;
    }
    const botPose = {};
    if (bots) {
      bots.poses().forEach(function (entry) {
        botPose[entry[0]] = entry[1];
      });
    }
    if (ctf) {
      Object.keys(ctf.state().bots).forEach(function (id) {
        const feet = bots && bots.feet(id);
        const pose = botPose[id];
        if (feet) list.push(tag({
          id: id, x: feet.x, y: feet.y, z: feet.z, yaw: bots.yaw(id),
          pitch: pose ? pose[4] : 0, crouch: pose ? !!pose[5] : false
        }));
      });
    }
    if (teammates) {
      const seen = {};
      teammates.positions().forEach(function (p) {
        seen[p.id] = true;
        list.push(tag(p));
      });
      roster().forEach(function (p) {
        if (seen[p.id] || (bots && bots.has(p.id))) return;
        const spot = teammates.spot(p.id);
        if (spot) list.push(tag(spot));
      });
    }
    return list;
  }
  function setAutocamMode(on) {
    on = !!on && spectating;
    if (on === autocamOn) return autocamOn;
    autocamOn = on;
    player.setAutocam(on);
    if (on) autocam.start(autocamSubjects());
    return autocamOn;
  }
  function gunshot(shot) {
    const w = shot && Number(shot.w);
    return w === 0 || w === 1 || w === 2 || w === 3;
  }
  function noteAutocamFire(id, shot) {
    if (!spectating || !autocamOn || !id || !gunshot(shot)) return;
    autocam.fired(id, autocamSubjects());
  }
  function noteAutocamGrab(id) {
    if (!spectating || !autocamOn || !id) return;
    autocam.grabbed(id, autocamSubjects());
  }
  bindFlagBattle({
    hold: function (color) {
      const carried = ctf && !down && !spectating ? ctf.carrying(selfId) : "";
      holding = !!color || !!carried;
      gun.holdFlag(color || (carried ? TEAMS[carried].color : ""));
      gun.setEnabled(gunReady());
    },
    teamInfo: function () {
      if (!ctf) return { ctf: false, host: sim, size: 1 };
      return { ctf: true, host: sim, size: ctf.teamSize() };
    },
    setTeamSize: function (size) {
      if (!ctf || !sim) return ctf ? ctf.teamSize() : 1;
      return ctf.setTeamSize(size);
    },
    spectateInfo: function () {
      return { ctf: !!ctf, host: !!sim, on: spectating };
    },
    setSpectate: setSpectating
  });
  // A refresh starts the match over. Put the debug team size back before play.
  if (ctf && sim) {
    const saved = savedTeamSize();
    if (saved) ctf.setTeamSize(saved);
  }
  function colored(spot, color) {
    spot.color = color;
    return spot;
  }
  function showCtf() {
    const carried = down || spectating ? "" : ctf.carrying(selfId);
    const shown = debugHoldColor() || carried;
    if (!!shown !== holding) {
      holding = !!shown;
      gun.holdFlag(debugHoldColor() || (carried ? TEAMS[carried].color : ""));
      gun.setEnabled(gunReady());
    } else if (debugHoldColor()) {
      gun.holdFlag(debugHoldColor());
    }
    const rival = otherTeam(myTeam);
    const ownColor = TEAMS[myTeam].color;
    const rivalColor = TEAMS[rival].color;
    const flags = ctf.state().flags;
    let marker = null;
    let enemyMarker = null;
    if (spectating) {
      // Watchers get a permanent team marker on each flag, including while it is carried.
      if (spectateView < 2) {
        if (ctf.flagPoint("red", ownFlagSpot)) {
          marker = colored(screenSpot(ownFlagSpot), TEAMS.red.color);
          marker.label = TEAMS.red.name;
        }
        if (ctf.flagPoint("blue", enemyFlagSpot)) {
          enemyMarker = colored(screenSpot(enemyFlagSpot), TEAMS.blue.color);
          enemyMarker.label = TEAMS.blue.name;
        }
      }
      hud.setFlagMarker(marker);
      if (hud.setEnemyMarker) hud.setEnemyMarker(enemyMarker);
      if (hud.setTrackers) hud.setTrackers([]);
      if (hintText && hud.setHint) hud.setHint("");
      hintText = "";
      return;
    }
    const markers = [];
    function addMarker(point, label, color, needSight) {
      if (!point) return;
      if (needSight && !inSight(point)) return;
      const spot = colored(screenSpot(point), color);
      spot.label = label;
      markers.push(spot);
    }
    function carrierPoint(id, out) {
      const feet = positionOf(id);
      if (!feet) return null;
      return out.set(feet.x, feet.y + PIECE_SIZE.figureHeight * 0.72, feet.z);
    }
    if (carried === rival) {
      addMarker(ctf.homePoint(myTeam, player.position.z, homeSpot), "CAPTURE", ownColor, false);
    }
    function markFlag(team, color) {
      const flag = flags[team];
      if (flag.carrier) {
        if (flag.carrier === selfId) return;
        const point = carrierPoint(flag.carrier, team === myTeam ? ownFlagSpot : enemyFlagSpot);
        const ally = ctf.teamOf(flag.carrier) === myTeam;
        addMarker(point, ally ? "ESCORT" : "INTERCEPT", color, !ally);
        return;
      }
      const point = ctf.flagPoint(team, team === myTeam ? ownFlagSpot : enemyFlagSpot);
      if (!point) return;
      if (ctf.upfield(team)) {
        addMarker(point, team === myTeam ? "RETURN" : "CAPTURE", color, team !== myTeam);
        return;
      }
      if (team === myTeam) {
        addMarker(point, "DEFEND", color, false);
        return;
      }
      const close = Math.hypot(flag.x - player.position.x, flag.z - player.position.z) < 0.35;
      if (close) addMarker(point, "CAPTURE", color, true);
    }
    markFlag(myTeam, ownColor);
    if (carried !== rival) markFlag(rival, rivalColor);
    marker = markers[0] || null;
    enemyMarker = markers[1] || null;
    hud.setFlagMarker(marker);
    if (hud.setEnemyMarker) hud.setEnemyMarker(enemyMarker);
    if (hud.setTrackers) hud.setTrackers(markers.slice(2));
    let text = "";
    if (active && !down && !spectating) {
      const near = carried ? "" : ctf.flagNear(player.position, myTeam);
      if (carried === rival) text = "Get the " + TEAMS[rival].name + "' flag to your end · E to drop it";
      else if (carried) text = "Carrying your flag · E to put it down";
      else if (near) text = "Press E to pick up your flag";
    }
    if (text !== hintText && hud.setHint) hud.setHint(text);
    hintText = text;
  }

  function onCtfKey(event) {
    if (!ctf) return;
    if (event.key === "Tab") {
      // Held Tab repeats. Swallow those too, or the browser walks focus off the match.
      if (loadoutView || pickingLoadout) return;
      if (!active && !boardOpen) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) setBoardOpen(true);
      return;
    }
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === "v") {
      if (!spectating) return;
      event.preventDefault();
      cycleSpectateView();
      return;
    }
    if (!active || key !== "e") return;
    if (spectating) {
      event.preventDefault();
      setAutocamMode(!autocamOn);
      return;
    }
    if (down) {
      event.preventDefault();
      requestDeathLoadout();
      return;
    }
    ctf.interact(player.position);
  }

  const clock = new THREE.Clock();
  let frame = 0;
  let running = true;
  let active = false;
  let loadoutView = !!(options && options.loadout);
  const LOADOUT_FOV = 46;
  const LOADOUT_RADIUS = 3.7;
  const LOADOUT_HEIGHT = 2.55;
  const LOADOUT_SPEED = 0.05;

  function setLoadoutView(on) {
    loadoutView = !!on;
    if (loadoutView) {
      camera.fov = LOADOUT_FOV;
      camera.updateProjectionMatrix();
    } else {
      fov = BASE_FOV;
      camera.fov = BASE_FOV;
      camera.updateProjectionMatrix();
    }
  }

  function placeLoadoutCamera() {
    const angle = 0.55 + clock.elapsedTime * LOADOUT_SPEED;
    camera.position.set(
      Math.sin(angle) * LOADOUT_RADIUS,
      LOADOUT_HEIGHT,
      Math.cos(angle) * LOADOUT_RADIUS * 0.88
    );
    camera.lookAt(0, SANDBOX.sandY + 0.08, 0);
  }

  function setActive(next) {
    active = next && !over;
    player.setEnabled(active);
    gun.setEnabled(gunReady());
    if (!active) hideBoard();
    if (over) return;
    if (hud.setPlaying) hud.setPlaying(active);
  }

  function showClock() {
    const left = Math.max(0, Math.ceil(timeLeft));
    if (left === clockShown || !hud.setClock) return;
    clockShown = left;
    hud.setClock(left);
  }

  // Host, or solo: count the match down and keep the other players' clocks in step.
  function tickClock(dt) {
    if (!ctf || over || !sim || (!net && !active)) return;
    const before = Math.ceil(timeLeft);
    timeLeft = Math.max(0, timeLeft - dt);
    showClock();
    if (net && Math.ceil(timeLeft) !== before) send("clock", timeLeft);
    if (!halved && timeLeft <= MATCH_TIME / 2) ctf.swapSides();
    if (timeLeft <= 0) finishCtf();
  }

  // Halftime: restore the castle, send everyone to the new ends, and keep the score.
  function beginSecondHalf() {
    if (halved || !ctf) return;
    halved = true;
    carver.reset();
    blasts.length = 0;
    digs = [];
    if (gun.clearField) gun.clearField();
    if (bots && bots.restartHalf) bots.restartHalf();
    if (pickingLoadout) {
      if (root._closeLoadout) root._closeLoadout();
      finishDeathLoadout(false);
    }
    if (!spectating) {
      spawn = ctf.spawnSpot(myTeam);
      health = MAX_HEALTH;
      hud.setHealth(health, MAX_HEALTH);
      gun.rearm();
      respawnIn = 0;
      getUp();
    }
    if (hud.banner) {
      hud.banner("Halftime", spectating ? "Teams switch sides and the map resets" : "You switch sides. Grab their flag and bring it back to your new end");
    }
  }

  // Time's up: whoever has more captures wins, and a tie is a draw.
  function finishCtf(result) {
    if (over) return;
    const score = ctf.state().score;
    const info = result || {
      reason: "time",
      score: { red: score.red, blue: score.blue },
      winner: score.red === score.blue ? "" : score.red > score.blue ? "red" : "blue"
    };
    over = true;
    hideBoard();
    timeLeft = 0;
    showClock();
    if (info.winner === myTeam) sounds.waveClear();
    else sounds.lose();
    setActive(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    if (sim) send("over", info);
    hud.gameOver({ reason: "time", score: info.score, winner: info.winner, team: myTeam, spectating: spectating, coop: !!net, host: sim });
  }

  // `result` carries the host's wave and kill count to co-op guests.
  function lose(reason, result) {
    over = true;
    sounds.lose();
    setActive(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    const info = result || { wave: waves.wave(), kills: kills, reason: reason };
    if (sim) send("over", info);
    hud.gameOver({ wave: info.wave, kills: info.kills, reason: reason, coop: !!net, host: sim });
  }

  // While placing, a click plants the flag under the crosshair and starts the waves.
  function onPlantClick(event) {
    if (!active || !placing || event.button !== 0) return;
    if (!flag.plant()) return;
    placing = false;
    sounds.thunk(1, stereoPan(flag.state.position.x, flag.state.position.z, camera));
    hud.setPlacing(false);
    hud.banner("Flag planted!", "Defend it from the bugs");
    gun.setEnabled(gunReady());
    const p = flag.state.position;
    send("flag", [round(p.x), round(p.y), round(p.z), flag.yaw(), flag.state.health]);
  }

  function onLockChange() {
    if (pickingLoadout) return;
    setActive(document.pointerLockElement === canvas);
  }

  function onLockError() {
    if (pickingLoadout) return;
    if (hud.setPlaying) hud.setPlaying(false, "Click Play again to grab the mouse.");
  }

  function onMouseMove(event) {
    if (!(active && document.pointerLockElement === canvas)) return;
    if (autocamOn && (Math.abs(event.movementX) > 2 || Math.abs(event.movementY) > 2)) setAutocamMode(false);
    player.look(event.movementX, event.movementY);
  }

  function footFalloff(x, y, z) {
    const d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
    const maxDist = sfxLevel("footMaxDist");
    if (!(maxDist > 0) || d >= maxDist) return 0;
    const gain = Math.min(1, 0.28 / (d + 0.08));
    const fadeStart = maxDist * 0.75;
    if (d <= fadeStart) return gain;
    return gain * ((maxDist - d) / (maxDist - fadeStart));
  }

  function footSpeedGain(speed) {
    return Math.max(0.28, Math.min(1.4, speed / 0.15));
  }

  function playWalkerStep(id, x, y, z, dt, grounded) {
    let track = footTrack.get(id);
    if (!track) {
      footTrack.set(id, { x: x, z: z, dist: 0 });
      return;
    }
    const moved = Math.hypot(x - track.x, z - track.z);
    track.x = x;
    track.z = z;
    if (!grounded || moved > FOOT_TELEPORT) {
      track.dist = 0;
      return;
    }
    const speed = dt > 0 ? moved / dt : 0;
    if (speed < FOOT_MIN_SPEED) return;
    track.dist += moved;
    if (track.dist < FOOT_STRIDE) return;
    track.dist %= FOOT_STRIDE;
    const volume = footSpeedGain(speed) * footFalloff(x, y, z) * (id === selfId ? sfxLevel("footSelf") : 1);
    if (!(volume > 0.015)) return;
    sounds.footstep(terrain.surfaceAt(x, z, y), volume, id === selfId ? 0 : stereoPan(x, z, camera));
  }

  function updateFootsteps(dt) {
    const live = Object.create(null);
    if (!spectating && !down) {
      const state = player.state();
      const p = player.position;
      live[selfId] = true;
      playWalkerStep(selfId, p.x, p.y, p.z, dt, !!(state.grounded && !state.climbing));
    }
    if (teammates) {
      teammates.positions().forEach(function (p) {
        if (p.prone) return;
        live[p.id] = true;
        const ground = terrain.heightAt(p.x, p.z, p.y);
        playWalkerStep(p.id, p.x, p.y, p.z, dt, p.y <= ground + 0.006);
      });
    }
    Array.from(footTrack.keys()).forEach(function (id) {
      if (!live[id]) footTrack.delete(id);
    });
  }

  function requestPlay() {
    if (over || document.pointerLockElement === canvas) return;
    sounds.unlock();
    try {
      const request = canvas.requestPointerLock();
      if (request && request.catch) request.catch(onLockError);
    } catch (err) {
      onLockError();
    }
  }

  function onCanvasDown() {
    if (!active) requestPlay();
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  document.addEventListener("pointerlockchange", onLockChange);
  document.addEventListener("pointerlockerror", onLockError);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mousedown", onPlantClick);
  window.addEventListener("keydown", onCtfKey, true);
  window.addEventListener("keyup", onCtfKeyUp, true);
  window.addEventListener("blur", hideBoard);
  canvas.addEventListener("mousedown", onCanvasDown);
  canvas.addEventListener("contextmenu", onContextMenu);

  function resize() {
    const width = Math.max(1, root.clientWidth);
    const height = Math.max(1, root.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();

  function tick() {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    step(true);
  }

  // Hidden tabs get no animation frames and main-thread timers drop to about
  // once a second, which would freeze everyone in a co-op room. A worker's
  // timer isn't throttled, so it keeps the game stepping (without drawing).
  let backgroundTicker = null;
  function onVisibility() {
    if (document.hidden && net && running && !backgroundTicker) {
      const source = "setInterval(function () { postMessage(0); }, 33);";
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      backgroundTicker = new Worker(url);
      URL.revokeObjectURL(url);
      backgroundTicker.onmessage = function () {
        if (running && document.hidden) step(false);
      };
    } else if (!document.hidden && backgroundTicker) {
      backgroundTicker.terminate();
      backgroundTicker = null;
    }
  }
  document.addEventListener("visibilitychange", onVisibility);

  const DEATH_CAM_PAD = 0.02;
  const DEATH_CAM_BACK = 0.16;
  const DEATH_CAM_LIFT = 0.075;
  const DEATH_CAM_STEP = 0.006;
  const DEATH_LIMIT_X = SANDBOX.width / 2 - DEATH_CAM_PAD;
  const DEATH_LIMIT_Z = SANDBOX.depth / 2 - DEATH_CAM_PAD;
  const DEATH_CEILING = 1.25;

  function clampDeath(v, limit) {
    return Math.max(-limit, Math.min(limit, v));
  }

  function deathCamFloor(x, y, z) {
    const from = y + DEATH_CAM_PAD;
    let h = terrain.heightAt(x, z, from);
    h = Math.max(h, terrain.heightAt(x + DEATH_CAM_PAD, z, from));
    h = Math.max(h, terrain.heightAt(x - DEATH_CAM_PAD, z, from));
    h = Math.max(h, terrain.heightAt(x, z + DEATH_CAM_PAD, from));
    h = Math.max(h, terrain.heightAt(x, z - DEATH_CAM_PAD, from));
    return h;
  }

  function deathCamClear(x, y, z) {
    if (Math.abs(x) > DEATH_LIMIT_X || Math.abs(z) > DEATH_LIMIT_Z) return false;
    if (y > DEATH_CEILING) return false;
    if (deathCamFloor(x, y, z) > y - DEATH_CAM_PAD) return false;
    if (terrain.headroom && !terrain.headroom(x, z, y - DEATH_CAM_PAD, y + DEATH_CAM_PAD)) return false;
    return true;
  }

  function holdDeathCamera(x, y, z) {
    x = clampDeath(x, DEATH_LIMIT_X);
    z = clampDeath(z, DEATH_LIMIT_Z);
    y = Math.min(DEATH_CEILING, y);
    const floor = deathCamFloor(x, y, z) + DEATH_CAM_PAD;
    if (y < floor) y = Math.min(DEATH_CEILING, floor);
    let guard = 0;
    while (!deathCamClear(x, y, z) && y < DEATH_CEILING && guard < 80) {
      y = Math.min(DEATH_CEILING, y + DEATH_CAM_STEP);
      guard += 1;
    }
    return { x: x, y: y, z: z };
  }

  // Keep the ragdoll camera inside the sandbox, pulling in toward the body
  // when the usual offset would leave the map or clip into sand.
  function placeDeathCamera(corpse) {
    const yaw = camera.rotation.y;
    const wantX = corpse.x + Math.sin(yaw) * DEATH_CAM_BACK;
    const wantY = corpse.y + DEATH_CAM_LIFT;
    const wantZ = corpse.z + Math.cos(yaw) * DEATH_CAM_BACK;
    const start = holdDeathCamera(corpse.x, corpse.y + 0.04, corpse.z);
    let x = start.x;
    let y = start.y;
    let z = start.z;
    const span = Math.hypot(wantX - start.x, wantY - start.y, wantZ - start.z);
    const steps = Math.max(2, Math.ceil(span / 0.01));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nx = start.x + (wantX - start.x) * t;
      const ny = start.y + (wantY - start.y) * t;
      const nz = start.z + (wantZ - start.z) * t;
      if (!deathCamClear(nx, ny, nz)) break;
      x = nx;
      y = ny;
      z = nz;
    }
    const held = holdDeathCamera(x, y, z);
    camera.position.set(held.x, held.y, held.z);
    camera.lookAt(corpse.x, corpse.y, corpse.z);
  }

  function step(draw) {
    try {
      const dt = Math.min(clock.getDelta(), 0.05);
      world.update(clock.elapsedTime);
      if (spectating && autocamOn && player.wantsFly()) setAutocamMode(false);
      player.update(dt);
      if (spectating && autocamOn) autocam.update(dt, autocamSubjects());
      if (!loadoutView) {
        const zoomFov = spectating && autocamOn ? autocam.fov() : null;
        const wantFov = Number.isFinite(zoomFov) ? zoomFov : (player.state().running ? SPRINT_FOV : BASE_FOV);
        fov += (wantFov - fov) * Math.min(1, dt * 8);
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
      }
      if (ctf) {
        if (down && stunned) {
          if (stunRising) {
            stunRise -= dt;
            // The stand blend starts after the pose delay, so it can still be
            // going when the rise timer ends. Stay rising until the ragdoll is gone.
            if ((stunRise <= 0 && !(teammates && teammates.ragdollState(selfId))) || stunRise <= -1.2) finishStun();
          } else {
            const rag = teammates && teammates.ragdollState(selfId);
            if (!rag) {
              stunWait = 0;
            } else {
              stunDown += dt;
              if (!rag.settled) stunWait = 0;
              else stunWait += dt;
              // A body that never quite settles still has to get up.
              if (stunWait >= 1 || stunDown >= 3.5) recoverStun();
            }
          }
        } else if (down) {
          respawnIn -= dt;
          if (respawnIn <= 0 && !pickingLoadout) respawn();
          else if (!spectating) showRespawn();
        }
        if (active && !down && !spectating) ctf.touch(player.position, dt);
        if (bots && (net || active)) bots.update(dt);
        ctf.update(dt);
        tickClock(dt);
      } else if (placing && !over) {
        if (active) hud.setPlacing(true, flag.preview());
        else flag.hideGhost();
      } else if (!over && (net ? true : active)) {
        // Co-op keeps going while a tab is in the background; solo pauses.
        if (sim) {
          waves.update(dt);
          insects.update(dt);
          if (net) {
            sendBugs(dt);
            checkWipe();
          }
        } else {
          insects.update(dt);
        }
        flagAlert = Math.max(0, flagAlert - dt);
        flagBanner = Math.max(0, flagBanner - dt);
      }
      if (net) sendPose(dt);
      if (bots) sendBotPoses(dt);
      if (teammates) teammates.update(dt);
      updateFootsteps(dt);
      if (ctf) recoverBots(dt);
      if (loadoutView) placeLoadoutCamera();
      else if (down && !spectating && teammates) {
        const corpse = teammates.corpsePoint();
        if (corpse) placeDeathCamera(corpse);
      }
      flag.update(dt);
      gun.update(dt);
      if (net && digs.length) {
        net.sendAct({ d: digs });
        digs = [];
      }
      carver.flush().forEach(function (chunk) { gun.crumble(chunk.point, chunk.count); });
      if (!draw) return;
      renderer.clear();
      drawToon(renderer, world.scene, camera);
      if (!loadoutView && (!placing || holding) && !down && !spectating && !player.state().spectating) gun.render(renderer);
      if (ctf) {
        showCtf();
      } else {
        if (hud.setTrackers) hud.setTrackers(trackers());
        hud.setFlagMarker(flagMarker());
      }
    } catch (err) {
      console.error(err);
    }
  }

  // A rematch keeps watching if this soldier was already spectating.
  if (ctf && sim && options && options.spectate) {
    setSpectating(true);
    const view = Number(options.spectateView);
    if (view > 0 && view <= 3) {
      spectateView = view;
      applySpectateView();
    }
    if (options.autocam) setAutocamMode(true);
  }

  if (loadoutView) setLoadoutView(true);

  tick();
  onVisibility();

  function changeTeam() {
    if (!ctf || over) return;
    if (sim) ctf.switchTeam(selfId);
    else send("ctfTeam", true);
  }

  return {
    play: requestPlay,
    changeTeam: changeTeam,
    canSpectate: function () { return !!(ctf && sim && !over); },
    spectating: function () { return spectating; },
    toggleSpectate: function () { return setSpectating(!spectating); },
    spectateView: function () { return spectating ? spectateView : 0; },
    autocam: function () { return autocamOn; },
    toggleAutocam: function () { return spectating ? setAutocamMode(!autocamOn) : false; },
    autocamShot: function () { return autocamOn ? autocam.shotName() : ""; },
    isOver: function () { return over; },
    finishLoadout: finishDeathLoadout,
    openPauseLoadout: requestPauseLoadout,
    setLoadoutView: setLoadoutView,
    stop: function () {
      if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.unlisten(camera);
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      if (backgroundTicker) backgroundTicker.terminate();
      backgroundTicker = null;
      observer.disconnect();
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("pointerlockerror", onLockError);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mousedown", onPlantClick);
      window.removeEventListener("keydown", onCtfKey, true);
      window.removeEventListener("keyup", onCtfKeyUp, true);
      window.removeEventListener("blur", hideBoard);
      canvas.removeEventListener("mousedown", onCanvasDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      netOff.forEach(function (off) { off(); });
      if (teammates) teammates.dispose();
      player.dispose();
      unbindFlagBattle();
      gun.dispose();
      insects.dispose();
      flag.dispose();
      if (bots) bots.dispose();
      if (ctf) ctf.dispose();
      carver.dispose();
      sounds.dispose();
      pieces.dispose();
      disposeObject(world.scene);
      if (world.scene.background && world.scene.background.dispose) world.scene.background.dispose();
      if (world.scene.environment && world.scene.environment.dispose) world.scene.environment.dispose();
      if (world.dispose) world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
