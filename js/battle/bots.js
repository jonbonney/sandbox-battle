import * as THREE from "three";
import { PIECE_SIZE } from "../build/bucket.js?v=pk7";
import { SANDBOX } from "../build/sandbox.js?v=mp31";
import { createPlayer } from "./player.js?v=pk7";
import { TEAMS, otherTeam } from "./ctf.js?v=bot1";

const FIGURE = PIECE_SIZE.figureHeight;
const EYE = FIGURE * 0.86;
const CHEST = FIGURE * 0.55;
// Soldiers are hit as upright boxes this wide (half-width) and this tall.
const BOX_R = FIGURE * 0.2;
const MAX_HEALTH = 100;
// What a bot notices: anyone in front of it within sight, anyone at all this close.
const SIGHT = 1.3;
const FOV = 1.15;
const HEAR = 0.3;
// Seconds a bot keeps hunting a soldier it lost sight of.
const LOSE = 1.6;
const TURN = 6;
const PITCH_TURN = 4;
const RANGE = 3;
// Scales every source of aim error: drift, settling in and weapon spread.
const SLOP = 1.3;
const STEP = 0.01;
const POSE_ROUND = (v) => Math.round(v * 10000) / 10000;
// w: the arsenal slot the avatar holds.
const LOADOUTS = [
  { w: 0, weight: 0.7, interval: 0.11, mag: 30, reload: 1.7, spread: 0.012, pellets: 1, burst: [4, 9], gap: [0.25, 0.6], range: 1.4, keep: 0.6 },
  { w: 1, weight: 0.3, interval: 0.85, mag: 6, reload: 2.2, spread: 0.07, pellets: 9, burst: [1, 1], gap: [0, 0.2], range: 0.55, keep: 0.25 }
];

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function pickLoadout() {
  let roll = Math.random();
  for (let i = 0; i < LOADOUTS.length; i++) {
    roll -= LOADOUTS[i].weight;
    if (roll <= 0) return LOADOUTS[i];
  }
  return LOADOUTS[0];
}

function turnToward(current, target, max) {
  let d = target - current;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  return current + Math.max(-max, Math.min(max, d));
}

function angleGap(a, b) {
  let d = b - a;
  d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
  return Math.abs(d);
}

// Host-side capture the flag bots: they run, climb and jump with the same body
// as a player, look for the other team, and shoot with drifting, imperfect aim.
// options: terrain, ctf, respawnTime,
//   humans() -> [{ id, team, x, y, z }] players who are up,
//   damage(targetId, power, botId), knockedOut(botId, byId), fired(botId, shot).
export function createBots(options) {
  const terrain = options.terrain;
  const ctf = options.ctf;
  const respawnTime = options.respawnTime || 3;
  const bots = new Map();
  const lastSeen = new Map();
  const dir = new THREE.Vector3();
  const aimDir = new THREE.Vector3();

  function spawnBot(id, team) {
    const keys = Object.create(null);
    const spot = ctf.spawnSpot(team);
    const body = createPlayer(new THREE.Object3D(), terrain, spot, keys);
    body.setEnabled(true);
    const bot = {
      id: id, team: team, keys: keys, body: body,
      yaw: spot.yaw, pitch: 0, health: MAX_HEALTH, down: false, respawn: 0,
      gun: null, mag: 0, reloading: 0, cooldown: 0, burst: 0, gap: 0,
      target: null, visible: false, unseen: 0, react: 0,
      err: new THREE.Vector3(), errGoal: new THREE.Vector3(), errTimer: 0, settle: 1,
      look: 0, patrol: null, patrolTime: 0, knowsFlag: false,
      last: { x: spot.x, y: body.position.y, z: spot.z }, stuckTimer: 0.5, detour: 0, detourTime: 0,
      strafe: 1, strafeTime: 0, jump: false
    };
    arm(bot);
    bots.set(id, bot);
  }

  function arm(bot) {
    bot.gun = pickLoadout();
    bot.mag = bot.gun.mag;
    bot.reloading = 0;
    bot.burst = Math.round(rand(bot.gun.burst[0], bot.gun.burst[1]));
  }

  function clearKeys(bot) {
    Object.keys(bot.keys).forEach(function (k) { bot.keys[k] = false; });
  }

  // Bots to match the match's roster: { id: { name } } with teams by id.
  function sync(state) {
    bots.forEach(function (bot, id) {
      if (!state.bots[id]) {
        bot.body.dispose();
        bots.delete(id);
      }
    });
    Object.keys(state.bots).forEach(function (id) {
      if (!bots.has(id) && state.teams[id]) spawnBot(id, state.teams[id]);
    });
  }

  // Nothing solid between two points: sand, walls and towers block, open air doesn't.
  function clear(ax, ay, az, bx, by, bz) {
    const length = Math.hypot(bx - ax, by - ay, bz - az);
    const steps = Math.ceil(length / STEP);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const y = ay + (by - ay) * t;
      if (terrain.heightAt(ax + (bx - ax) * t, az + (bz - az) * t, y) > y) return false;
    }
    return true;
  }

  // How far a shot flies before it hits the ground.
  function trace(o, d, far) {
    for (let s = STEP; s < far; s += STEP) {
      const y = o.y + d.y * s;
      if (y < 0 || terrain.heightAt(o.x + d.x * s, o.z + d.z * s, y) > y) return s;
    }
    return far;
  }

  // Where a ray enters a soldier's box, or Infinity.
  function boxHit(o, d, t) {
    let near = 0;
    let far = RANGE;
    const min = [t.x - BOX_R, t.y, t.z - BOX_R];
    const max = [t.x + BOX_R, t.y + FIGURE, t.z + BOX_R];
    const origin = [o.x, o.y, o.z];
    const direction = [d.x, d.y, d.z];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(direction[i]) < 1e-9) {
        if (origin[i] < min[i] || origin[i] > max[i]) return Infinity;
        continue;
      }
      let a = (min[i] - origin[i]) / direction[i];
      let b = (max[i] - origin[i]) / direction[i];
      if (a > b) { const s = a; a = b; b = s; }
      near = Math.max(near, a);
      far = Math.min(far, b);
      if (near > far) return Infinity;
    }
    return near;
  }

  // Everyone in the match who's up, with how fast they're moving.
  function soldiers(dt) {
    const list = options.humans().slice();
    bots.forEach(function (bot) {
      if (!bot.down) list.push({ id: bot.id, team: bot.team, x: bot.body.position.x, y: bot.body.position.y, z: bot.body.position.z });
    });
    list.forEach(function (s) {
      const prev = lastSeen.get(s.id);
      s.speed = prev && dt > 0 ? Math.min(0.6, Math.hypot(s.x - prev.x, s.z - prev.z) / dt) : 0;
      lastSeen.set(s.id, { x: s.x, z: s.z });
    });
    return list;
  }

  function eyeOf(bot) {
    const p = bot.body.position;
    return { x: p.x, y: p.y + EYE, z: p.z };
  }

  function yawTo(from, x, z) {
    return Math.atan2(-(x - from.x), -(z - from.z));
  }

  // Look around: keep an eye on the current target, or pick up a new one.
  function perceive(bot, all, interval) {
    const eye = eyeOf(bot);
    const current = bot.target && all.find(function (s) { return s.id === bot.target; });
    if (current && Math.hypot(current.x - eye.x, current.z - eye.z) < SIGHT * 1.2 && clear(eye.x, eye.y, eye.z, current.x, current.y + CHEST, current.z)) {
      bot.visible = true;
      bot.unseen = 0;
    } else {
      bot.visible = false;
      bot.unseen += interval;
      if (!current || bot.unseen > LOSE) bot.target = null;
      let best = null;
      let bestD = SIGHT;
      all.forEach(function (s) {
        if (s.team === bot.team) return;
        const d = Math.hypot(s.x - eye.x, s.z - eye.z);
        if (d >= bestD) return;
        if (d > HEAR && angleGap(bot.yaw, yawTo(eye, s.x, s.z)) > FOV) return;
        if (!clear(eye.x, eye.y, eye.z, s.x, s.y + CHEST, s.z)) return;
        best = s;
        bestD = d;
      });
      if (best) {
        if (best.id !== bot.target) {
          bot.react = rand(0.35, 0.75);
          bot.settle = 1;
        }
        bot.target = best.id;
        bot.visible = true;
        bot.unseen = 0;
      }
    }
    // Spot the enemy flag when it's close or in plain view.
    const flag = ctf.state().flags[otherTeam(bot.team)];
    if (flag.carrier) {
      bot.knowsFlag = false;
    } else {
      const d = Math.hypot(flag.x - eye.x, flag.z - eye.z);
      if (d < 0.35 || (d < 1.1 && clear(eye.x, eye.y, eye.z, flag.x, flag.y + FIGURE, flag.z))) bot.knowsFlag = true;
    }
  }

  // Where to head: home with their flag, after whoever has ours, to their flag
  // once it's been spotted, or searching their end for it.
  function goalOf(bot, all) {
    const p = bot.body.position;
    const st = ctf.state();
    const end = TEAMS[bot.team].end;
    const enemy = otherTeam(bot.team);
    if (ctf.carrying(bot.id) === enemy) {
      return { x: end * (SANDBOX.width / 2 - ctf.capture * 0.4), z: Math.max(-0.6, Math.min(0.6, p.z * 0.8)) };
    }
    const own = st.flags[bot.team];
    if (own.carrier && ctf.teamOf(own.carrier) === enemy) {
      const thief = all.find(function (s) { return s.id === own.carrier; });
      if (thief) return { x: thief.x, z: thief.z };
    }
    const theirs = st.flags[enemy];
    if (!theirs.carrier && bot.knowsFlag) return { x: theirs.x, z: theirs.z };
    if (!bot.patrol || bot.patrolTime <= 0 || Math.hypot(bot.patrol.x - p.x, bot.patrol.z - p.z) < 0.08) {
      // A teammate already has their flag: roam the middle looking for trouble.
      const escort = theirs.carrier && ctf.teamOf(theirs.carrier) === bot.team;
      const x = escort ? rand(-0.5, 0.5) : -end * rand(0.8, 1.1);
      bot.patrol = { x: x, z: rand(-0.7, 0.7) };
      bot.patrolTime = rand(5, 9);
    }
    return bot.patrol;
  }

  // Keys for walking along (mx, mz) in world space while facing the bot's yaw.
  function drive(bot, mx, mz, run) {
    const keys = bot.keys;
    const length = Math.hypot(mx, mz);
    keys.w = keys.s = keys.a = keys.d = false;
    if (length > 1e-6) {
      mx /= length;
      mz /= length;
      const forward = mx * -Math.sin(bot.yaw) + mz * -Math.cos(bot.yaw);
      const side = mx * Math.cos(bot.yaw) + mz * -Math.sin(bot.yaw);
      keys.w = forward > 0.38;
      keys.s = forward < -0.38;
      keys.d = side > 0.38;
      keys.a = side < -0.38;
    }
    keys.Shift = run && keys.w;
    keys[" "] = bot.jump;
    bot.jump = false;
  }

  function aimAt(bot, target, dt) {
    const eye = eyeOf(bot);
    const tx = target.x;
    const ty = target.y + CHEST;
    const tz = target.z;
    const dist = Math.hypot(tx - eye.x, ty - eye.y, tz - eye.z);
    bot.errTimer -= dt;
    if (bot.errTimer <= 0) {
      bot.errTimer = rand(0.2, 0.5);
      const moving = bot.keys.w || bot.keys.a || bot.keys.s || bot.keys.d;
      let size = FIGURE * (0.12 + 0.35 * dist) + FIGURE * 0.9 * Math.min(1, target.speed / 0.25) + (moving ? FIGURE * 0.15 : 0);
      size *= (1 + bot.settle * 1.8) * SLOP;
      bot.errGoal.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(size * Math.sqrt(Math.random()));
    }
    bot.err.lerp(bot.errGoal, Math.min(1, dt * 5));
    bot.settle = Math.max(0, bot.settle - dt * 0.9);
    const ax = tx + bot.err.x;
    const ay = ty + bot.err.y;
    const az = tz + bot.err.z;
    const aimYaw = yawTo(eye, ax, az);
    const aimPitch = Math.atan2(ay - eye.y, Math.hypot(ax - eye.x, az - eye.z));
    return { yaw: aimYaw, pitch: aimPitch, dist: dist };
  }

  function shoot(bot, all) {
    const eye = eyeOf(bot);
    const gun = bot.gun;
    const cp = Math.cos(bot.pitch);
    dir.set(-Math.sin(bot.yaw) * cp, Math.sin(bot.pitch), -Math.cos(bot.yaw) * cp);
    const ends = [];
    for (let i = 0; i < gun.pellets; i++) {
      aimDir.copy(dir);
      const spread = gun.spread * SLOP;
      aimDir.x += (Math.random() - 0.5) * spread;
      aimDir.y += (Math.random() - 0.5) * spread;
      aimDir.z += (Math.random() - 0.5) * spread;
      aimDir.normalize();
      let hitId = null;
      let hitAt = RANGE;
      all.forEach(function (s) {
        if (s.team === bot.team) return;
        const t = boxHit(eye, aimDir, s);
        if (t < hitAt) {
          hitAt = t;
          hitId = s.id;
        }
      });
      const wall = trace(eye, aimDir, hitAt);
      let what = 0;
      let at = RANGE;
      if (hitId && wall >= hitAt) {
        options.damage(hitId, 1, bot.id);
        what = 2;
        at = hitAt;
      } else if (wall < RANGE) {
        what = 1;
        at = wall;
      }
      ends.push([POSE_ROUND(eye.x + aimDir.x * at), POSE_ROUND(eye.y + aimDir.y * at), POSE_ROUND(eye.z + aimDir.z * at), what]);
    }
    options.fired(bot.id, { w: gun.w, e: ends });
  }

  function think(bot, dt, all) {
    const body = bot.body;
    if (bot.down) {
      bot.respawn -= dt;
      if (bot.respawn <= 0) respawn(bot);
      body.update(dt);
      return;
    }
    const p = body.position;
    ctf.botTouch(bot.id, p);
    const carrying = !!ctf.carrying(bot.id);

    bot.look -= dt;
    if (bot.look <= 0) {
      const interval = rand(0.12, 0.22);
      bot.look = interval;
      perceive(bot, all, interval);
    }
    const target = bot.target ? all.find(function (s) { return s.id === bot.target; }) : null;
    if (bot.target && !target) bot.target = null;

    const goal = goalOf(bot, all);
    bot.patrolTime -= dt;
    let mx = goal.x - p.x;
    let mz = goal.z - p.z;
    if (bot.detourTime > 0) {
      bot.detourTime -= dt;
      const c = Math.cos(bot.detour);
      const s = Math.sin(bot.detour);
      const rx = mx * c - mz * s;
      mz = mx * s + mz * c;
      mx = rx;
    }
    const arrived = Math.hypot(goal.x - p.x, goal.z - p.z) < 0.03;

    let faceYaw = Math.hypot(mx, mz) > 1e-6 ? Math.atan2(-mx, -mz) : bot.yaw;
    let facePitch = 0;
    let aim = null;
    let run = true;
    if (target && bot.visible) {
      aim = aimAt(bot, target, dt);
      // Fighting on foot: face them, strafe, and keep a comfortable distance.
      // Carrying their flag: keep running home and only shoot what's ahead.
      if (!carrying || angleGap(faceYaw, aim.yaw) < 0.6) {
        faceYaw = aim.yaw;
        facePitch = aim.pitch;
      }
      if (!carrying) {
        run = false;
        bot.strafeTime -= dt;
        if (bot.strafeTime <= 0) {
          bot.strafe = Math.random() < 0.5 ? -1 : 1;
          bot.strafeTime = rand(0.5, 1.4);
        }
        const tx = target.x - p.x;
        const tz = target.z - p.z;
        const d = Math.hypot(tx, tz) || 1;
        const close = d > bot.gun.keep * 1.3 ? 1 : d < bot.gun.keep * 0.6 ? -1 : 0;
        mx = (tx / d) * close + (-tz / d) * bot.strafe * 0.8;
        mz = (tz / d) * close + (tx / d) * bot.strafe * 0.8;
        if (Math.random() < dt * 0.25) bot.jump = true;
      }
    } else if (target) {
      // Lost sight: head for where they were.
      mx = target.x - p.x;
      mz = target.z - p.z;
      faceYaw = Math.atan2(-mx, -mz);
    }
    if (arrived && !aim) mx = mz = 0;

    bot.yaw = turnToward(bot.yaw, faceYaw, TURN * dt);
    bot.pitch += Math.max(-PITCH_TURN * dt, Math.min(PITCH_TURN * dt, facePitch - bot.pitch));
    drive(bot, mx, mz, run);

    // Stuck on something it can't climb: jump and try another way round.
    bot.stuckTimer -= dt;
    if (bot.stuckTimer <= 0) {
      bot.stuckTimer = 0.5;
      const moved = Math.hypot(p.x - bot.last.x, p.y - bot.last.y, p.z - bot.last.z);
      const trying = bot.keys.w || bot.keys.s || bot.keys.a || bot.keys.d;
      if (trying && moved < 0.012) {
        bot.detour = (Math.random() < 0.5 ? -1 : 1) * rand(1.1, 1.9);
        bot.detourTime = rand(0.5, 1);
        bot.jump = true;
        bot.patrolTime = Math.min(bot.patrolTime, 1);
      }
      bot.last = { x: p.x, y: p.y, z: p.z };
    }

    body.face(bot.yaw, bot.pitch);
    body.update(dt);

    bot.cooldown -= dt;
    bot.react -= dt;
    bot.gap -= dt;
    if (bot.reloading > 0) {
      bot.reloading -= dt;
      if (bot.reloading <= 0) bot.mag = bot.gun.mag;
    }
    if (aim && bot.react <= 0 && bot.reloading <= 0 && bot.gap <= 0 && bot.cooldown <= 0 &&
        aim.dist < bot.gun.range && angleGap(bot.yaw, aim.yaw) < 0.12) {
      shoot(bot, all);
      bot.cooldown = bot.gun.interval;
      bot.mag -= 1;
      bot.burst -= 1;
      if (bot.burst <= 0) {
        bot.burst = Math.round(rand(bot.gun.burst[0], bot.gun.burst[1]));
        bot.gap = rand(bot.gun.gap[0], bot.gun.gap[1]);
      }
      if (bot.mag <= 0) bot.reloading = bot.gun.reload;
    } else if (!aim && bot.mag < bot.gun.mag && bot.reloading <= 0) {
      bot.reloading = bot.gun.reload;
    }
  }

  function respawn(bot) {
    const spot = ctf.spawnSpot(bot.team);
    bot.body.teleport(spot);
    bot.body.setDown(false);
    bot.yaw = spot.yaw;
    bot.pitch = 0;
    bot.health = MAX_HEALTH;
    bot.down = false;
    bot.target = null;
    bot.patrol = null;
    bot.knowsFlag = false;
    bot.last = { x: spot.x, y: bot.body.position.y, z: spot.z };
    arm(bot);
  }

  function update(dt) {
    if (!bots.size) return;
    const all = soldiers(dt);
    bots.forEach(function (bot) { think(bot, dt, all); });
  }

  // Shot by someone on the other team (already checked): turn on them, and go
  // down at zero.
  function hit(id, amount, by) {
    const bot = bots.get(id);
    if (!bot || bot.down) return;
    bot.health -= amount;
    if (!bot.target || !bot.visible) {
      bot.target = by;
      bot.unseen = 0;
      bot.react = rand(0.25, 0.55);
      bot.settle = 1;
      bot.look = 0;
    }
    if (bot.health > 0) return;
    bot.down = true;
    bot.respawn = respawnTime;
    ctf.botDrop(id, bot.body.position);
    bot.body.setDown(true);
    clearKeys(bot);
    options.knockedOut(id, by);
  }

  // [x, y, z, yaw, pitch, crouch, down, weapon, running, airborne, flag carried]
  function poses() {
    const out = [];
    bots.forEach(function (bot) {
      const p = bot.body.position;
      const s = bot.body.state();
      const team = bot.down ? "" : ctf.carrying(bot.id);
      out.push([bot.id, [
        POSE_ROUND(p.x), POSE_ROUND(p.y), POSE_ROUND(p.z), POSE_ROUND(bot.yaw), POSE_ROUND(bot.pitch),
        0, bot.down ? 1 : 0, bot.gun.w, s.running ? 1 : 0, s.grounded || s.climbing ? 0 : 1,
        team ? TEAMS[team].code : 0
      ]]);
    });
    return out;
  }

  return {
    sync: sync,
    update: update,
    hit: hit,
    poses: poses,
    has: function (id) { return bots.has(id); },
    position: function (id) {
      const bot = bots.get(id);
      return bot && !bot.down ? bot.body.position : null;
    },
    dispose: function () {
      bots.forEach(function (bot) { bot.body.dispose(); });
      bots.clear();
    }
  };
}
