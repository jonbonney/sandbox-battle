import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "../build/sandbox.js?v=flag5";
import { createSandTools, PIECE_SIZE } from "../build/bucket.js?v=pk20";
import { createTerrain } from "./terrain.js?v=pk20";
import { createPlayer } from "./player.js?v=pk20";
import { createArsenal } from "./weapons.js?v=ctf9";
import { createSounds } from "./sounds.js?v=mp31";
import { createInsects, INSECTS, SNAPSHOT_RATE } from "./insects.js?v=pk20";
import { createWaves } from "./waves.js?v=mp31";
import { createCarver } from "./carve.js?v=pk20";
import { createFlag, FLAG_HEALTH } from "./flag.js?v=pk20";
import { createRemotePlayers } from "./remote-players.js?v=pk63";
import { createCtf, TEAMS, assignTeams, otherTeam } from "./ctf.js?v=pk21";
import { bindFlagBattle, unbindFlagBattle, debugHoldColor } from "./flag-hold.js?v=flag5";
import { createBots } from "./bots.js?v=pk21";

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
const RESPAWN_TIME = 3;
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
  const usable = builds.filter(function (b) { return Array.isArray(b.pieces) && b.pieces.length; });
  const chosen = usable.concat(official).find(function (b) { return b.id === buildId; }) || usable[0];
  if (chosen) return { id: chosen.id, name: chosen.name, pieces: chosen.pieces };
  return { id: null, name: "Default castle", pieces: defaultCastle() };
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
  const camera = new THREE.PerspectiveCamera(72, 1, 0.003, 30);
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
  pieces.importPieces(castle.pieces);
  if (castle.id && window.Sandbox && window.Sandbox.markBuildUsed) window.Sandbox.markBuildUsed(castle.id);
  if (hud.setCastle) hud.setCastle(castle.name, castle.id);

  // The loaded pieces, which have any details older saves lack (like bridge ladder feet).
  const terrain = createTerrain(pieces.exportPieces());
  const carver = createCarver({ group: pieces.group, terrain: terrain });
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
  const targets = world.scene.children.slice();
  const sounds = createSounds();
  const flag = createFlag({ scene: world.scene, terrain: terrain, camera: camera, targets: targets });
  // Solo, or the co-op host: runs the bugs and waves. Co-op guests mirror them.
  const sim = !net || net.isHost;
  let health = MAX_HEALTH;
  let kills = 0;
  let over = false;
  // Seconds left in a capture the flag match. The host counts it down and tells the others.
  let timeLeft = MATCH_TIME;
  let clockShown = -1;
  // Knocked out in co-op: watching until the wave is cleared.
  let down = false;
  // Guests wait for the host to plant the flag instead.
  let placing = sim && !ctf;
  let flagAlert = 0;
  let flagBanner = 0;
  let waveInfo = null;
  // Co-op guests: the host's first bug of the wave, and whether the wave is all out.
  let hostFirst = 0;
  let hostAllOut = false;
  // Other soldiers: co-op teammates, everyone else in a match, and bots.
  const teammates = net || ctf ? createRemotePlayers({ scene: world.scene }) : null;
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

  function hurt(amount, charge) {
    if (over || down) return;
    health = Math.max(0, health - amount);
    sounds.hurt();
    if (charge) player.kick(0.03, (Math.random() - 0.5) * 0.05);
    else player.kick(0.012, (Math.random() - 0.5) * 0.02);
    hud.setHealth(health, MAX_HEALTH);
    hud.hurt();
    if (health > 0) return;
    if (net) knockOut();
    else lose("player");
  }

  function knockOut() {
    down = true;
    player.setDown(true);
    gun.setEnabled(false);
    hud.banner("You're down!", "Your squad has to clear the wave to bring you back");
    if (hud.setDown) hud.setDown(true);
  }

  function getUp() {
    down = false;
    player.setDown(false);
    player.teleport(spawn);
    gun.setEnabled(gunReady());
    if (hud.setDown) hud.setDown(false);
  }

  // Capture the flag ----------------------------------------------------------

  // Feet of a player who's up: us, or a teammate's last pose.
  function positionOf(id) {
    if (id === selfId) return down ? null : player.position;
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

  // In capture the flag everyone wears their team's color, and the other team
  // goes without name tags.
  function dressed(list) {
    if (!ctf) return list;
    return list.map(function (p) {
      const team = ctf.teamOf(p.id);
      if (!team) return p;
      const color = TEAMS[team].color;
      return Object.assign({}, p, { color: color, hideTag: team !== myTeam, look: Object.assign({}, p.look || {}, { shirt: color }) });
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

  function isRival(id) {
    const team = ctf.teamOf(id);
    return !!team && team !== myTeam;
  }

  // Whoever fired deals the damage: it goes through the host to the soldier hit.
  function hitPlayer(id, amount) {
    const hit = { to: id, a: Math.round(amount * 10) / 10, by: selfId };
    if (bots && bots.has(id)) bots.hit(id, hit.a, selfId);
    else if (sim) send("pvp", hit, id);
    else send("pvp", hit);
  }

  // Stands in for the bugs as the weapons' targets: soldiers on the other team.
  const rivals = {
    hitTest: function (origin, direction, far) {
      const hit = teammates ? teammates.hitTest(origin, direction, far, isRival) : null;
      if (!hit) return null;
      return { point: hit.point, distance: hit.distance, insect: { id: hit.id, color: teamColors[ctf.teamOf(hit.id)] } };
    },
    damage: function (target, amount) {
      hitPlayer(target.id, amount * PVP_SCALE);
      return "hit";
    },
    blast: function (point, radius, amount) {
      if (!teammates) return;
      teammates.positions().forEach(function (p) {
        if (!isRival(p.id)) return;
        const d = Math.hypot(p.x - point.x, p.y + PIECE_SIZE.figureHeight / 2 - point.y, p.z - point.z);
        if (d <= radius) hitPlayer(p.id, amount * (1 - (d / radius) * 0.6) * PVP_SCALE);
      });
    }
  };

  function takeHit(hit) {
    if (over || down || !ctf || !isRival(hit.by)) return;
    health = Math.max(0, health - (Number(hit.a) || 0));
    sounds.hurt();
    player.kick(0.012, (Math.random() - 0.5) * 0.02);
    hud.setHealth(health, MAX_HEALTH);
    hud.hurt();
    if (health <= 0) takenOut(hit.by);
  }

  // Out for a few seconds, dropping any flag where we fell.
  function takenOut(by) {
    down = true;
    respawnIn = RESPAWN_TIME;
    ctf.dropHere(player.position);
    player.setDown(true);
    gun.setEnabled(false);
    hud.banner("You were taken out", "by " + nameOf(by));
    if (hud.setDown) hud.setDown(true, "Back at your end in a moment…");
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
    if (ko.by !== selfId) return;
    kills += 1;
    hud.setKills(kills, "takedowns");
    hud.banner("Takedown!", "You took out " + nameOf(ko.who));
  }

  function respawn() {
    spawn = ctf.spawnSpot(myTeam);
    getUp();
    health = MAX_HEALTH;
    hud.setHealth(health, MAX_HEALTH);
    gun.rearm();
  }

  function teamNoun(team) {
    return TEAMS[team].name.replace(/s$/, "");
  }

  function onCtfChange(state, event) {
    const team = ctf.teamOf(selfId);
    if (team && team !== myTeam) {
      // Placed on a team by the host after joining late.
      myTeam = team;
      spawn = ctf.spawnSpot(team);
      player.teleport(spawn);
      if (hud.setTeam) hud.setTeam(team, TEAMS[team]);
    }
    if (bots) bots.sync(state);
    if (teammates) teammates.setRoster(roster(), selfId);
    if (hud.setScore) hud.setScore(state.score, myTeam);
    if (!event) return;
    const mine = event.t === myTeam;
    if (event.k === "cap") {
      if (mine) sounds.waveClear();
      else sounds.waveStart();
      if (event.by === selfId) hud.banner("You scored!", "+1 for the " + TEAMS[myTeam].name);
      else if (mine) hud.banner(TEAMS[myTeam].name + " score!", nameOf(event.by) + " brought back the " + TEAMS[otherTeam(myTeam)].name + "' flag");
      else hud.banner(TEAMS[event.t].name + " score", nameOf(event.by) + " got away with your flag");
    } else if (event.k === "grab") {
      sounds.thunk();
      if (event.by === selfId && !mine) hud.banner("You've got their flag!", "Bring it back to your end of the sandbox");
      else if (event.by === selfId) hud.banner("You picked up your flag", "Press E to put it down somewhere safer");
      else if (mine && isRival(event.by)) hud.banner("Your flag was taken!", nameOf(event.by) + " has it. Stop them before they reach their end");
    } else if (event.k === "drop") {
      sounds.thunk();
    }
  }

  // Everyone the bugs can go for: us unless we're down, and teammates who are up.
  function soldiers() {
    const list = [];
    if (!down) list.push({ id: selfId, x: player.position.x, y: player.position.y, z: player.position.z });
    return teammates ? list.concat(teammates.positions()) : list;
  }

  const insects = createInsects({
    scene: world.scene,
    terrain: terrain,
    sounds: sounds,
    flag: flag.state,
    targets: soldiers,
    listener: player.position,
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
      else if (targetId === selfId) hurt(amount, charge);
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

  const gun = createArsenal({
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
    },
    onBoom: function (point, n) {
      if (net) net.sendAct({ b: [fromVec(point), fromVec(n)] });
    },
    onAmmo: hud.setAmmo,
    onSelect: function (index) {
      weapon = index;
      hud.setWeapon(index);
    }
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
    hud.banner("You're a " + teamNoun(myTeam), "Grab the " + TEAMS[otherTeam(myTeam)].name + "' flag and bring it back to your end");
  }

  if (ctf && sim) {
    bots = createBots({
      terrain: terrain,
      ctf: ctf,
      respawnTime: RESPAWN_TIME,
      humans: function () {
        const list = [];
        if (!down) list.push({ id: selfId, team: myTeam, x: player.position.x, y: player.position.y, z: player.position.z });
        teammates.positions().forEach(function (p) {
          const team = ctf.teamOf(p.id);
          if (team && !ctf.isBot(p.id)) list.push({ id: p.id, team: team, x: p.x, y: p.y, z: p.z });
        });
        return list;
      },
      damage: function (to, power, by) {
        const hit = { to: to, a: Math.round(power * PVP_SCALE * 10) / 10, by: by };
        if (to === selfId) takeHit(hit);
        else if (bots.has(to)) bots.hit(to, hit.a, by);
        else send("pvp", hit, to);
      },
      knockedOut: function (id, by) {
        const ko = { by: by, who: id };
        send("ko", ko);
        koSeen(ko);
      },
      fired: function (id, shot) {
        gun.remoteShot(shot, teammates.fired(id, shot));
        send("bact", { i: id, s: shot });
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
      if (act.s) gun.remoteShot(act.s, teammates.fired(peerId, act.s));
      if (Array.isArray(act.b)) gun.blastEffects(toVec(act.b[0]), toVec(act.b[1]), false);
      if (Array.isArray(act.d)) {
        act.d.forEach(function (at) {
          if (!Array.isArray(at) || !(at[3] > 0)) return;
          carver.carve(toVec(at), Math.min(at[3], CRATER_RADIUS));
          if (sim) blasts.push(at);
        });
      }
    }));
    if (ctf) {
      ["ctf", "ctfGrab", "ctfDrop", "ctfJoin"].forEach(function (kind) {
        on(kind, function (data, peerId) { ctf.handle(kind, data, peerId); });
      });
      on("pvp", function (hit) {
        if (!hit) return;
        if (hit.to === selfId) takeHit(hit);
        else if (bots && bots.has(hit.to)) {
          const team = ctf.teamOf(hit.by);
          if (team && team !== ctf.teamOf(hit.to)) bots.hit(hit.to, Number(hit.a) || 0, hit.by);
        } else if (sim) send("pvp", hit, hit.to);
      });
      on("ko", function (ko) {
        if (!ko) return;
        if (sim) send("ko", ko);
        koSeen(ko);
      });
      if (sim) {
        ctf.setRoster(net.players());
        ctf.announce();
        // The holes dug so far, for someone joining partway through.
        on("craters", function (d, peerId) { send("craters", blasts, peerId); });
        on("ctfJoin", function (d, peerId) { send("clock", timeLeft, peerId); });
      } else {
        on("bpose", function (d) { if (d) teammates.setPose(d.i, d.q); });
        on("bact", function (d) { if (d && d.s) gun.remoteShot(d.s, teammates.fired(d.i, d.s)); });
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
        sounds.thunk();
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
      teammates.setPose(entry[0], entry[1]);
      send("bpose", { i: entry[0], q: entry[1] });
    });
  }

  function sendPose(dt) {
    poseTimer -= dt;
    if (poseTimer > 0) return;
    poseTimer = POSE_RATE;
    const p = player.position;
    const state = player.state();
    net.sendPose([
      round(p.x), round(p.y), round(p.z), round(camera.rotation.y), round(camera.rotation.x),
      state.crouching ? 1 : 0, down ? 1 : 0, weapon, state.running ? 1 : 0,
      state.grounded || state.climbing ? 0 : 1, placing ? 1 : carriedCode()
    ]);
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

  // Our own flag gets the big marker in our team color, unless we're carrying
  // it or the other team has it; while we carry the enemy flag, our end does
  // and our flag drops to an arrow. The enemy flag is never marked: finding it
  // is the game.
  const homeSpot = new THREE.Vector3();
  const ownFlagSpot = new THREE.Vector3();
  let hintText = null;
  // Both hands are on the flag pole while carrying a flag, so no shooting.
  let holding = false;
  function gunReady() {
    return active && !placing && !down && !holding;
  }
  bindFlagBattle({
    hold: function (color) {
      const carried = ctf && !down ? ctf.carrying(selfId) : "";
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
    }
  });
  function colored(spot, color) {
    spot.color = color;
    return spot;
  }
  function showCtf() {
    const carried = down ? "" : ctf.carrying(selfId);
    const shown = debugHoldColor() || carried;
    if (!!shown !== holding) {
      holding = !!shown;
      gun.holdFlag(debugHoldColor() || (carried ? TEAMS[carried].color : ""));
      gun.setEnabled(gunReady());
    } else if (debugHoldColor()) {
      gun.holdFlag(debugHoldColor());
    }
    const rival = otherTeam(myTeam);
    const ownCarrier = ctf.state().flags[myTeam].carrier;
    const ownSeen = carried !== myTeam && !(ownCarrier && isRival(ownCarrier)) && ctf.flagPoint(myTeam, ownFlagSpot);
    const ownColor = TEAMS[myTeam].color;
    let marker = null;
    let arrows = [];
    if (carried === rival) {
      marker = screenSpot(ctf.homePoint(myTeam, player.position.z, homeSpot));
      if (ownSeen) arrows = [colored(screenSpot(ownFlagSpot), ownColor)];
    } else if (ownSeen) {
      marker = colored(screenSpot(ownFlagSpot), ownColor);
    }
    hud.setFlagMarker(marker);
    if (hud.setTrackers) hud.setTrackers(arrows);
    let text = "";
    if (active && !down) {
      const near = carried ? "" : ctf.flagNear(player.position, myTeam);
      if (carried === rival) text = "Get the " + TEAMS[rival].name + "' flag to your end · E to drop it";
      else if (carried) text = "Carrying your flag · E to put it down";
      else if (near) text = "Press E to pick up your flag";
    }
    if (text !== hintText && hud.setHint) hud.setHint(text);
    hintText = text;
  }

  function onCtfKey(event) {
    if (!ctf || !active || down || event.repeat || event.key.toLowerCase() !== "e") return;
    ctf.interact(player.position);
  }

  const clock = new THREE.Clock();
  let frame = 0;
  let running = true;
  let active = false;

  function setActive(next) {
    active = next && !over;
    player.setEnabled(active);
    gun.setEnabled(gunReady());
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
    if (timeLeft <= 0) finishCtf();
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
    timeLeft = 0;
    showClock();
    if (info.winner === myTeam) sounds.waveClear();
    else sounds.lose();
    setActive(false);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    if (sim) send("over", info);
    hud.gameOver({ reason: "time", score: info.score, winner: info.winner, team: myTeam, coop: !!net, host: sim });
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
    sounds.thunk();
    hud.setPlacing(false);
    hud.banner("Flag planted!", "Defend it from the bugs");
    gun.setEnabled(gunReady());
    const p = flag.state.position;
    send("flag", [round(p.x), round(p.y), round(p.z), flag.yaw(), flag.state.health]);
  }

  function onLockChange() {
    setActive(document.pointerLockElement === canvas);
  }

  function onLockError() {
    if (hud.setPlaying) hud.setPlaying(false, "Click Play again to grab the mouse.");
  }

  function onMouseMove(event) {
    if (active && document.pointerLockElement === canvas) player.look(event.movementX, event.movementY);
  }

  function requestPlay() {
    if (over || document.pointerLockElement === canvas) return;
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
  window.addEventListener("keydown", onCtfKey);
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

  function step(draw) {
    try {
      const dt = Math.min(clock.getDelta(), 0.05);
      world.update(clock.elapsedTime);
      player.update(dt);
      if (ctf) {
        if (down) {
          respawnIn -= dt;
          if (respawnIn <= 0) respawn();
        }
        if (active && !down) ctf.touch(player.position, dt);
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
      flag.update(dt);
      gun.update(dt);
      if (net && digs.length) {
        net.sendAct({ d: digs });
        digs = [];
      }
      carver.flush().forEach(function (chunk) { gun.crumble(chunk.point, chunk.count); });
      if (!draw) return;
      renderer.clear();
      renderer.render(world.scene, camera);
      if (!placing || holding) gun.render(renderer);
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

  tick();
  onVisibility();

  return {
    play: requestPlay,
    isOver: function () { return over; },
    stop: function () {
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
      window.removeEventListener("keydown", onCtfKey);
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
