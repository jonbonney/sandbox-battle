import { SANDBOX } from "../build/sandbox.js?v=flag52";
import { createFlagModel } from "./flag.js?v=pk65";

// Capture the flag: Shovelers start on the -x end of the box, Bucketheads on +x
// (the short sides). At halftime the teams switch ends. Each team's flag starts
// somewhere along its own end.
export const TEAMS = {
  red: { id: "red", name: "Shovelers", color: "#e5483b", end: -1, code: 1 },
  blue: { id: "blue", name: "Bucketheads", color: "#3f7de0", end: 1, code: 2 }
};
export const TEAM_IDS = ["red", "blue"];
// How near a flag has to be to grab it, and how close to your own end a
// carried enemy flag has to get to score.
const REACH = 0.05;
const CAPTURE = 0.18;
// Spawns and flags sit this far in from the end wall, give or take the jitter.
const END_INSET = 0.07;
const END_JITTER = 0.05;
const END_SPREAD = SANDBOX.depth / 2 - 0.1;
const BOT_NAMES = [
  "Rusty", "Sarge", "Pebbles", "Dusty", "Scoop", "Gravel", "Sandy", "Grit", "Pail", "Shovel",
  "Dune", "Clay", "Ridge", "Tin", "Patch", "Nugget", "Brick", "Marble", "Drift", "Mound"
];

export function otherTeam(team) {
  return team === "red" ? "blue" : "red";
}

// Random, but as even as the head count allows.
export function assignTeams(ids) {
  const shuffled = ids.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = t;
  }
  const first = Math.random() < 0.5 ? "red" : "blue";
  const teams = {};
  shuffled.forEach(function (id, i) { teams[id] = i % 2 ? otherTeam(first) : first; });
  return teams;
}

// options: scene, terrain, host (runs the flags and score), selfId, teams,
// positionOf(id) -> feet {x, y, z} of a player who's up (else null),
// send(kind, data, target), onChange(state, event).
export function createCtf(options) {
  const scene = options.scene;
  const terrain = options.terrain;
  const host = options.host;
  const selfId = options.selfId;
  const positionOf = options.positionOf;
  const send = options.send || function () {};
  const onChange = options.onChange || function () {};
  const teams = Object.assign({}, options.teams || {});
  // Host: bots that even out the teams, by id: { name }.
  const bots = {};
  let botCount = 0;
  // 0 keeps the normal even match. A debug team size fills both sides up to that count.
  let teamTarget = 0;
  let humanIds = [];
  // Debug spectators stay on their team, but a bot fills the slot they leave.
  const spectators = {};

  function playing(ids) {
    return ids.filter(function (id) { return !spectators[id]; });
  }

  const flags = {};
  const models = {};
  // Which end each team holds. Halftime flips these without changing team colors.
  const ends = { red: TEAMS.red.end, blue: TEAMS.blue.end };
  let half = false;
  TEAM_IDS.forEach(function (team) {
    flags[team] = { x: 0, y: 0, z: 0, carrier: "" };
    const model = createFlagModel(TEAMS[team].color, true);
    model.group.visible = false;
    model.group.rotation.y = ends[team] > 0 ? Math.PI : 0;
    scene.add(model.group);
    models[team] = model;
  });
  const score = { red: 0, blue: 0 };
  let time = 0;

  function endOf(team) {
    return ends[team] || 0;
  }

  function faceFlags() {
    TEAM_IDS.forEach(function (team) {
      models[team].group.rotation.y = ends[team] > 0 ? Math.PI : 0;
    });
  }

  // Swap ends. Host rehomes the flags; guests take flag positions from the host.
  function flipEnds(rehome) {
    if (half) return false;
    half = true;
    ends.red = -ends.red;
    ends.blue = -ends.blue;
    faceFlags();
    if (rehome) TEAM_IDS.forEach(homeFlag);
    return true;
  }

  function open(x, z) {
    const sand = SANDBOX.sandY + 0.01;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (terrain.heightAt(x + Math.cos(a) * 0.03, z + Math.sin(a) * 0.03) > sand) return false;
    }
    return true;
  }

  // A random open spot along a team's end, facing down the box.
  function spawnSpot(team) {
    const end = endOf(team);
    const edge = SANDBOX.width / 2 - END_INSET;
    let spot = null;
    for (let i = 0; i < 40 && !spot; i++) {
      const x = end * (edge - Math.random() * END_JITTER);
      const z = (Math.random() * 2 - 1) * END_SPREAD;
      if (open(x, z)) spot = { x: x, z: z };
    }
    if (!spot) spot = { x: end * edge, z: (Math.random() * 2 - 1) * END_SPREAD };
    return { x: spot.x, z: spot.z, yaw: end > 0 ? Math.PI / 2 : -Math.PI / 2 };
  }

  function placeFlag(team, x, y, z) {
    const f = flags[team];
    f.x = x;
    f.z = z;
    f.y = Number.isFinite(y) ? y : terrain.heightAt(x, z);
    f.carrier = "";
  }

  function homeFlag(team) {
    const spot = spawnSpot(team);
    placeFlag(team, spot.x, null, spot.z);
  }

  function teamOf(id) {
    return teams[id] || "";
  }

  function carrying(id) {
    for (let i = 0; i < TEAM_IDS.length; i++) {
      if (flags[TEAM_IDS[i]].carrier === id) return TEAM_IDS[i];
    }
    return "";
  }

  function round(v) {
    return Math.round(v * 10000) / 10000;
  }

  function packed() {
    const f = {};
    TEAM_IDS.forEach(function (team) {
      const flag = flags[team];
      f[team] = [round(flag.x), round(flag.y), round(flag.z), flag.carrier];
    });
    return { f: f, s: [score.red, score.blue], t: teams, b: bots, h: half ? 1 : 0 };
  }

  // Host: tell everyone (or one late joiner) how things stand, with what just happened.
  function broadcast(event, target) {
    const data = packed();
    if (event) data.e = event;
    send("ctf", data, target);
    if (!target) onChange(state(), event || null);
  }

  function apply(data) {
    if (!data || !data.f) return;
    if (data.h) flipEnds(false);
    TEAM_IDS.forEach(function (team) {
      const f = data.f[team];
      if (!Array.isArray(f)) return;
      flags[team].x = f[0];
      flags[team].y = f[1];
      flags[team].z = f[2];
      flags[team].carrier = f[3] || "";
    });
    if (Array.isArray(data.s)) {
      score.red = data.s[0] | 0;
      score.blue = data.s[1] | 0;
    }
    if (data.t) Object.keys(data.t).forEach(function (id) { teams[id] = data.t[id]; });
    if (data.b) {
      Object.keys(bots).forEach(function (id) {
        if (!data.b[id]) {
          delete bots[id];
          delete teams[id];
        }
      });
      Object.keys(data.b).forEach(function (id) { bots[id] = data.b[id]; });
    }
    onChange(state(), data.e || null);
  }

  function state() {
    return { flags: flags, score: score, teams: teams, bots: bots };
  }

  // The flag within reach of these feet, if any (nearest first).
  function flagNear(pos, only) {
    let best = "";
    let bestD = REACH;
    TEAM_IDS.forEach(function (team) {
      const f = flags[team];
      if (f.carrier || (only && team !== only)) return;
      const d = Math.hypot(f.x - pos.x, f.z - pos.z);
      if (d < bestD && Math.abs(f.y - pos.y) < 0.06) {
        best = team;
        bestD = d;
      }
    });
    return best;
  }

  // Host side of a pickup or drop, whoever asked.
  function grab(id, team) {
    const f = flags[team];
    if (!f || f.carrier || carrying(id) || !teamOf(id)) return;
    f.carrier = id;
    broadcast({ k: "grab", t: team, by: id });
  }

  function drop(id, at) {
    const team = carrying(id);
    if (!team || !Array.isArray(at)) return;
    const limitX = SANDBOX.width / 2 - 0.02;
    const limitZ = SANDBOX.depth / 2 - 0.02;
    const x = Math.max(-limitX, Math.min(limitX, Number(at[0]) || 0));
    const z = Math.max(-limitZ, Math.min(limitZ, Number(at[2]) || 0));
    const ground = terrain.heightAt(x, z, (Number(at[1]) || 0) + 0.004);
    placeFlag(team, x, Math.max(ground, Math.min(Number(at[1]) || ground, ground + 0.02)), z);
    broadcast({ k: "drop", t: team, by: id });
  }

  function ask(team) {
    if (host) grab(selfId, team);
    else send("ctfGrab", team);
  }

  // E: put down the flag you're holding, or pick up our own at your feet.
  function interact(pos) {
    const at = [round(pos.x), round(pos.y), round(pos.z)];
    const held = carrying(selfId);
    if (held) {
      if (held !== teamOf(selfId)) stepOff = held;
      if (host) drop(selfId, at);
      else send("ctfDrop", at);
      return;
    }
    const team = flagNear(pos, teamOf(selfId));
    if (team) ask(team);
  }

  // The enemy flag is grabbed just by touching it. One we just put down stays
  // put until we step away from it.
  let stepOff = "";
  let askWait = 0;
  function touch(pos, dt) {
    askWait = Math.max(0, askWait - dt);
    const mine = teamOf(selfId);
    if (!mine) return;
    const enemy = otherTeam(mine);
    const near = flagNear(pos, enemy);
    if (stepOff && !near) stepOff = "";
    if (!near || stepOff || carrying(selfId) || askWait > 0) return;
    askWait = 0.3;
    ask(enemy);
  }

  // Knocked out while carrying: the flag falls where we went down.
  function dropHere(pos) {
    if (!carrying(selfId)) return;
    const at = [round(pos.x), round(pos.y), round(pos.z)];
    if (host) drop(selfId, at);
    else send("ctfDrop", at);
  }

  // Host: a carried enemy flag that reaches its carrier's end scores, and goes
  // back to its own end.
  function checkCaptures() {
    TEAM_IDS.forEach(function (flagTeam) {
      const f = flags[flagTeam];
      if (!f.carrier) return;
      const pos = positionOf(f.carrier);
      if (!pos) return;
      const team = teamOf(f.carrier);
      if (!team || team === flagTeam) return;
      if (pos.x * endOf(team) < SANDBOX.width / 2 - CAPTURE) return;
      score[team] += 1;
      const by = f.carrier;
      homeFlag(flagTeam);
      broadcast({ k: "cap", t: team, by: by });
    });
  }

  // Host: newcomers join the smaller team, bots make up the difference, and a
  // flag whose carrier left goes home.
  function setRoster(list) {
    if (!host) return;
    const ids = list.map(function (p) { return p.id; });
    humanIds = ids.slice();
    let changed = false;
    Object.keys(teams).forEach(function (id) {
      if (!bots[id] && ids.indexOf(id) < 0) {
        delete teams[id];
        changed = true;
      }
    });
    ids.forEach(function (id) {
      if (teams[id]) return;
      const active = playing(ids);
      const reds = active.filter(function (other) { return teams[other] === "red"; }).length;
      const blues = active.filter(function (other) { return teams[other] === "blue"; }).length;
      teams[id] = reds === blues ? (Math.random() < 0.5 ? "red" : "blue") : reds < blues ? "red" : "blue";
      changed = true;
    });
    if (balance(playing(ids))) changed = true;
    TEAM_IDS.forEach(function (team) {
      if (flags[team].carrier && !teams[flags[team].carrier]) {
        homeFlag(team);
        changed = true;
      }
    });
    if (changed) broadcast(null);
  }

  function sideCount(ids, team) {
    return ids.filter(function (id) { return teams[id] === team; }).length;
  }

  function currentTeamSize() {
    // Spectators stay listed on a team, but they are not part of the fielded size.
    const ids = playing(Object.keys(teams));
    return Math.max(1, sideCount(ids, "red"), sideCount(ids, "blue"));
  }

  function nextBotName() {
    const used = Object.keys(bots).map(function (id) { return bots[id].name; });
    const free = BOT_NAMES.filter(function (name) { return used.indexOf(name) < 0; });
    if (free.length) return free[Math.floor(Math.random() * free.length)];
    let n = 1;
    while (used.indexOf(String(n)) >= 0) n += 1;
    return String(n);
  }

  function balance(ids) {
    const count = { red: sideCount(ids, "red"), blue: sideCount(ids, "blue") };
    const target = Math.max(teamTarget, count.red, count.blue);
    let changed = false;
    TEAM_IDS.forEach(function (team) {
      const need = Math.max(0, target - count[team]);
      const mine = Object.keys(bots).filter(function (id) { return teams[id] === team; });
      while (mine.length > need) {
        const id = mine.pop();
        delete bots[id];
        delete teams[id];
        changed = true;
      }
      while (mine.length < need) {
        const id = "bot" + ++botCount;
        bots[id] = { name: nextBotName() };
        teams[id] = team;
        mine.push(id);
        changed = true;
      }
    });
    return changed;
  }

  // Host: move a soldier to the other team, drop what they carry, and refill with bots.
  function switchTeam(id) {
    if (!host || !teams[id]) return;
    if (carrying(id)) {
      const pos = positionOf(id);
      drop(id, pos ? [round(pos.x), round(pos.y), round(pos.z)] : [flags[carrying(id)].x, flags[carrying(id)].y, flags[carrying(id)].z]);
    }
    teams[id] = otherTeam(teams[id]);
    let changed = balance(playing(humanIds));
    TEAM_IDS.forEach(function (team) {
      if (flags[team].carrier && !teams[flags[team].carrier]) {
        homeFlag(team);
        changed = true;
      }
    });
    broadcast({ k: "team", by: id, t: teams[id] });
    return changed;
  }

  // Host debug: both teams play at this size, with bots filling any empty slots.
  function setTeamSize(size) {
    if (!host) return currentTeamSize();
    const want = Math.floor(Number(size));
    if (!isFinite(want)) return currentTeamSize();
    const floor = Math.max(1, sideCount(playing(humanIds), "red"), sideCount(playing(humanIds), "blue"));
    teamTarget = Math.max(floor, Math.min(50, want));
    let changed = balance(playing(humanIds));
    TEAM_IDS.forEach(function (team) {
      if (flags[team].carrier && !teams[flags[team].carrier]) {
        homeFlag(team);
        changed = true;
      }
    });
    if (changed) broadcast(null);
    return currentTeamSize();
  }

  // Host debug: step out of the match and let a bot take the slot.
  function setSpectator(id, on) {
    if (!host || !teams[id]) return false;
    on = !!on;
    if (!!spectators[id] === on) return on;
    if (on) {
      if (carrying(id)) {
        const pos = positionOf(id);
        const team = carrying(id);
        drop(id, pos ? [round(pos.x), round(pos.y), round(pos.z)] : [flags[team].x, flags[team].y, flags[team].z]);
      }
      // Keep the fielded size. A bot fills the slot this soldier leaves.
      if (!teamTarget) teamTarget = currentTeamSize();
      spectators[id] = true;
    } else {
      delete spectators[id];
    }
    balance(playing(humanIds));
    broadcast(null);
    return on;
  }

  // A loose flag still inside its own capture zone is home. Anywhere farther
  // up the sandbox has been moved upfield.
  function upfield(team) {
    const flag = flags[team];
    return !!flag && !flag.carrier && flag.x * endOf(team) < SANDBOX.width / 2 - CAPTURE;
  }

  // Host: a bot grabs the enemy flag by running into it, or its own flag when
  // that flag has been left upfield. It drops what it carries when taken out.
  function botTouch(id, pos) {
    const team = teamOf(id);
    if (!team || carrying(id)) return;
    const enemy = otherTeam(team);
    if (flagNear(pos, enemy)) grab(id, enemy);
    else if (upfield(team) && flagNear(pos, team)) grab(id, team);
  }

  // Host: a bot that carries its own flag back into its end puts it down there.
  function botReturn(id, pos) {
    const team = teamOf(id);
    if (!team || carrying(id) !== team || !pos) return;
    if (pos.x * endOf(team) < SANDBOX.width / 2 - CAPTURE) return;
    drop(id, [round(pos.x), round(pos.y), round(pos.z)]);
  }

  function botDrop(id, pos) {
    if (carrying(id)) drop(id, [round(pos.x), round(pos.y), round(pos.z)]);
  }

  // Match traffic: guests ask, the host decides and tells everyone.
  function handle(kind, data, peerId) {
    if (kind === "ctf" && !host) apply(data);
    else if (kind === "ctfGrab" && host) grab(peerId, data);
    else if (kind === "ctfDrop" && host) drop(peerId, data);
    else if (kind === "ctfJoin" && host) broadcast(null, peerId);
  }

  function update(dt) {
    time += dt;
    if (host) checkCaptures();
    TEAM_IDS.forEach(function (team) {
      const f = flags[team];
      const model = models[team];
      model.group.visible = !f.carrier;
      if (f.carrier) return;
      // Settle into a crater blown out from under it.
      const ground = terrain.heightAt(f.x, f.z, f.y + 0.002);
      if (ground < f.y) f.y = Math.max(ground, f.y - dt * 0.4);
      model.group.position.set(f.x, f.y, f.z);
      model.wave(time);
    });
  }

  // Where a flag is right now: on the ground, or up in its carrier's hands.
  function flagPoint(team, out) {
    const f = flags[team];
    if (f.carrier) {
      const pos = positionOf(f.carrier);
      if (!pos) return null;
      return out.set(pos.x, pos.y + 0.03, pos.z);
    }
    return out.set(f.x, f.y + models[team].height, f.z);
  }

  function dispose() {
    TEAM_IDS.forEach(function (team) {
      const model = models[team];
      scene.remove(model.group);
      model.group.traverse(function (node) {
        if (node.geometry) node.geometry.dispose();
      });
      model.materials.forEach(function (m) { m.dispose(); });
    });
  }

  if (host) {
    TEAM_IDS.forEach(homeFlag);
  }

  return {
    state: state,
    teamOf: teamOf,
    carrying: carrying,
    flagNear: flagNear,
    spawnSpot: spawnSpot,
    interact: interact,
    touch: touch,
    botTouch: botTouch,
    botReturn: botReturn,
    upfield: upfield,
    botDrop: botDrop,
    isBot: function (id) { return !!bots[id]; },
    nameOf: function (id) { return bots[id] ? bots[id].name : ""; },
    dropHere: dropHere,
    setRoster: setRoster,
    setTeamSize: setTeamSize,
    setSpectator: setSpectator,
    switchTeam: switchTeam,
    teamSize: currentTeamSize,
    handle: handle,
    announce: function () { if (host) broadcast(null); },
    update: update,
    flagPoint: flagPoint,
    capture: CAPTURE,
    homePoint: function (team, z, out) {
      return out.set(endOf(team) * (SANDBOX.width / 2 - CAPTURE / 2), SANDBOX.sandY + 0.03, z);
    },
    endOf: endOf,
    secondHalf: function () { return half; },
    swapSides: function () {
      if (!host || half) return false;
      flipEnds(true);
      broadcast({ k: "half" });
      return true;
    },
    dispose: dispose
  };
}