import * as THREE from "three";
import { PIECE_SIZE } from "../build/bucket.js?v=pk101";
import { SANDBOX } from "../build/sandbox.js?v=flag52";
import { createPlayer } from "./player.js?v=pk94";
import { TEAMS, otherTeam } from "./ctf.js?v=pk72";
import { randomLoadout, weaponIndex } from "./loadout.js?v=load3";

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
// w: the arsenal slot the avatar holds. Medkit and grenades stay player tools.
const GUNS = [
  { w: 0, weight: 0.32, interval: 0.11, mag: 30, reserve: 90, reload: 1.7, spread: 0.012, pellets: 1, power: 1, burst: [4, 9], gap: [0.25, 0.6], range: 1.4, keep: 0.6 },
  { w: 1, weight: 0.22, interval: 0.85, mag: 6, reserve: 24, reload: 2.2, spread: 0.07, pellets: 9, power: 1, burst: [1, 1], gap: [0, 0.2], range: 0.55, keep: 0.25 },
  { w: 2, weight: 0.16, interval: 0.7, mag: 1, reserve: 6, reload: 2.4, spread: 0.03, aim: 1.4, pellets: 1, power: 9, burst: [1, 1], gap: [0.3, 0.8], range: 1.6, keep: 0.85, rocket: true },
  { w: 3, weight: 0.18, interval: 0.2, mag: 20, reserve: Infinity, reload: 1.4, spread: 0.01, aim: 1.35, pellets: 1, power: 2, burst: [3, 6], gap: [0.2, 0.45], range: 1.5, keep: 0.55 },
  { w: 4, weight: 0.12, interval: 0.7, mag: 1, reserve: 0, reload: 0.05, spread: 0, pellets: 1, power: 4, burst: [1, 1], gap: [0.05, 0.15], range: 0.07, keep: 0.035, melee: true }
];
const ROCKET_SPEED = 1.4;
const ROCKET_RADIUS = 0.09;

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function aimHeight(target) {
  return target && target.prone ? FIGURE * 0.18 : CHEST;
}

function gunOf(id) {
  const w = weaponIndex(id);
  return GUNS.find(function (gun) { return gun.w === w; }) || GUNS[0];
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
  const rockets = [];
  const dir = new THREE.Vector3();
  const aimDir = new THREE.Vector3();

  function spawnBot(id, team) {
    const keys = Object.create(null);
    const spot = ctf.spawnSpot(team);
    const body = createPlayer(new THREE.Object3D(), terrain, spot, keys);
    body.setEnabled(true);
    const bot = {
      id: id, team: team, keys: keys, body: body,
      yaw: spot.yaw, pitch: 0, health: MAX_HEALTH, down: false, respawn: 0, deaths: 0,
      kit: null, preferred: null, secondary: null, melee: null, gun: null, ammo: null, reloading: 0, cooldown: 0, burst: 0, gap: 0, swap: 0,
      target: null, visible: false, unseen: 0, react: 0,
      err: new THREE.Vector3(), errGoal: new THREE.Vector3(), errTimer: 0, settle: 1,
      look: 0, patrol: null, patrolTime: 0, knowsFlag: false, knowsOwn: false,
      last: { x: spot.x, y: body.position.y, z: spot.z }, stuckTimer: 0.5, detour: 0, detourTime: 0,
      avoid: 1, avoidTime: 0, stall: 0, homeDist: null, wasCarrying: false,
      stunned: false, rising: false,
      strafe: 1, strafeTime: 0, step: "diag", retreat: false, jump: false, crouch: false, crouchTime: 0,
      patrolWait: 0, patrolPaused: false
    };
    bot.kit = randomLoadout();
    bot.preferred = gunOf(bot.kit.primary);
    bot.secondary = gunOf(bot.kit.secondary);
    bot.melee = gunOf(bot.kit.melee);
    bot.swap = rand(8, 14);
    arm(bot);
    bots.set(id, bot);
  }

  function freshAmmo() {
    return GUNS.map(function (gun) {
      return { mag: gun.mag, reserve: gun.reserve };
    });
  }

  function slotAmmo(bot) {
    return bot.ammo[bot.gun.w];
  }

  function startReload(bot) {
    if (!bot.gun || bot.gun.melee || bot.reloading > 0) return;
    const slot = slotAmmo(bot);
    if (slot.mag >= bot.gun.mag || slot.reserve <= 0) return;
    bot.reloading = bot.gun.reload;
  }

  function finishReload(bot) {
    const slot = slotAmmo(bot);
    const take = Math.min(bot.gun.mag - slot.mag, slot.reserve);
    slot.mag += take;
    if (slot.reserve !== Infinity) slot.reserve -= take;
    bot.reloading = 0;
  }

  function arm(bot) {
    bot.ammo = freshAmmo();
    bot.gun = bot.preferred;
    bot.reloading = 0;
    bot.burst = Math.round(rand(bot.gun.burst[0], bot.gun.burst[1]));
    bot.gap = 0;
  }

  function equip(bot, gun) {
    bot.gun = gun;
    // Switching keeps whatever is left in that gun. It does not refill the magazine.
    bot.reloading = 0;
    bot.burst = Math.round(rand(gun.burst[0], gun.burst[1]));
    bot.gap = 0;
  }

  // Stay on the primary most of the time, borrow the secondary briefly, and draw the bat up close.
  function chooseGun(bot, dt, dist) {
    if (dist != null && dist < bot.melee.range * 1.2) {
      if (bot.gun !== bot.melee) equip(bot, bot.melee);
      return;
    }
    if (bot.gun === bot.melee) {
      equip(bot, bot.preferred);
      bot.swap = rand(8, 14);
      return;
    }
    bot.swap -= dt;
    if (bot.swap > 0) return;
    if (bot.gun === bot.secondary) {
      equip(bot, bot.preferred);
      bot.swap = rand(9, 16);
    } else if (Math.random() < 0.28) {
      equip(bot, bot.secondary);
      bot.swap = rand(3, 6);
    } else {
      bot.swap = rand(5, 10);
    }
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
    return !smoked(ax, ay, az, bx, by, bz);
  }

  // Smoke blocks sight if the line between two points passes through a cloud.
  function smoked(ax, ay, az, bx, by, bz) {
    const clouds = options.smoke ? options.smoke() : [];
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len2 = dx * dx + dy * dy + dz * dz;
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i];
      let t = len2 > 1e-8 ? ((cloud.x - ax) * dx + (cloud.y - ay) * dy + (cloud.z - az) * dz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = ax + dx * t - cloud.x;
      const py = ay + dy * t - cloud.y;
      const pz = az + dz * t - cloud.z;
      if (px * px + py * py + pz * pz <= cloud.r * cloud.r) return true;
    }
    return false;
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
    const radius = t.prone ? BOX_R * 1.7 : BOX_R;
    const tall = t.prone ? FIGURE * 0.38 : FIGURE;
    const min = [t.x - radius, t.y, t.z - radius];
    const max = [t.x + radius, t.y + tall, t.z + radius];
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
    const list = present();
    list.forEach(function (s) {
      const prev = lastSeen.get(s.id);
      s.speed = prev && dt > 0 ? Math.min(0.6, Math.hypot(s.x - prev.x, s.z - prev.z) / dt) : 0;
      lastSeen.set(s.id, { x: s.x, z: s.z });
    });
    return list;
  }

  function present() {
    const list = options.humans().slice();
    bots.forEach(function (bot) {
      if (!bot.down) {
        list.push({
          id: bot.id,
          team: bot.team,
          x: bot.body.position.x,
          y: bot.body.position.y,
          z: bot.body.position.z,
          prone: !!(bot.stunned && !bot.rising)
        });
      }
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
    if (current && Math.hypot(current.x - eye.x, current.z - eye.z) < SIGHT * 1.2 && clear(eye.x, eye.y, eye.z, current.x, current.y + aimHeight(current), current.z)) {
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
        if (!clear(eye.x, eye.y, eye.z, s.x, s.y + aimHeight(s), s.z)) return;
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
    // Spot our own flag when it has been left upfield.
    const ownFlag = ctf.state().flags[bot.team];
    if (ownFlag.carrier || !ctf.upfield(bot.team)) {
      bot.knowsOwn = false;
    } else {
      const d = Math.hypot(ownFlag.x - eye.x, ownFlag.z - eye.z);
      if (d < 0.35 || (d < 1.1 && clear(eye.x, eye.y, eye.z, ownFlag.x, ownFlag.y + FIGURE, ownFlag.z))) bot.knowsOwn = true;
    }
  }

  // Where to head: home with a flag, after whoever has ours, back to our flag
  // once it's been seen upfield, to their flag once it's been spotted, or
  // searching their end for it.
  function goalOf(bot, all) {
    const p = bot.body.position;
    const st = ctf.state();
    const end = ctf.endOf(bot.team);
    const enemy = otherTeam(bot.team);
    if (ctf.carrying(bot.id)) {
      // Cross the capture line on open sand, clear of the wooden frame.
      const homeZ = SANDBOX.depth / 2 - 0.16;
      return {
        x: end * (SANDBOX.width / 2 - ctf.capture * 0.35),
        z: Math.max(-homeZ, Math.min(homeZ, p.z))
      };
    }
    const own = st.flags[bot.team];
    if (own.carrier && ctf.teamOf(own.carrier) === enemy) {
      const thief = all.find(function (s) { return s.id === own.carrier; });
      if (thief) return { x: thief.x, z: thief.z };
    }
    if (!own.carrier && bot.knowsOwn && ctf.upfield(bot.team)) return { x: own.x, z: own.z };
    const theirs = st.flags[enemy];
    if (!theirs.carrier && bot.knowsFlag) return { x: theirs.x, z: theirs.z };
    if (bot.patrolWait > 0) return { x: p.x, z: p.z };
    if (bot.patrol && Math.hypot(bot.patrol.x - p.x, bot.patrol.z - p.z) < 0.08) {
      // Pause once on arrival so a standing idle can play.
      if (!bot.patrolPaused) {
        bot.patrolPaused = true;
        bot.patrolWait = rand(0.8, 1.6);
        bot.crouch = false;
        return { x: p.x, z: p.z };
      }
      bot.patrolPaused = false;
      bot.patrol = null;
    }
    if (!bot.patrol || bot.patrolTime <= 0) {
      // A teammate already has their flag: roam the middle looking for trouble.
      const escort = theirs.carrier && ctf.teamOf(theirs.carrier) === bot.team;
      const x = escort ? rand(-0.5, 0.5) : -end * rand(0.8, 1.1);
      bot.patrol = { x: x, z: rand(-0.7, 0.7) };
      bot.patrolTime = rand(5, 9);
      bot.patrolPaused = false;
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
    const ty = target.y + aimHeight(target);
    const tz = target.z;
    const dist = Math.hypot(tx - eye.x, ty - eye.y, tz - eye.z);
    bot.errTimer -= dt;
    if (bot.errTimer <= 0) {
      bot.errTimer = rand(0.2, 0.5);
      const moving = bot.keys.w || bot.keys.a || bot.keys.s || bot.keys.d;
      let size = FIGURE * (0.12 + 0.35 * dist) + FIGURE * 0.9 * Math.min(1, target.speed / 0.25) + (moving ? FIGURE * 0.15 : 0);
      size *= (1 + bot.settle * 1.8) * SLOP * (bot.gun && bot.gun.aim ? bot.gun.aim : 1);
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

  function aimShot(bot, spread) {
    const eye = eyeOf(bot);
    const cp = Math.cos(bot.pitch);
    dir.set(-Math.sin(bot.yaw) * cp, Math.sin(bot.pitch), -Math.cos(bot.yaw) * cp);
    aimDir.copy(dir);
    if (spread) {
      aimDir.x += (Math.random() - 0.5) * spread;
      aimDir.y += (Math.random() - 0.5) * spread;
      aimDir.z += (Math.random() - 0.5) * spread;
      aimDir.normalize();
    }
    return eye;
  }

  function traceShot(eye, aim, far, all, team, reach) {
    let hitId = null;
    let hitAt = far;
    all.forEach(function (s) {
      if (s.team === team) return;
      const t = boxHit(eye, aim, s);
      if (t < hitAt) {
        hitAt = t;
        hitId = s.id;
      }
    });
    const wall = trace(eye, aim, hitAt);
    let what = 0;
    let at = far;
    if (hitId && wall >= hitAt && hitAt <= reach) {
      what = 2;
      at = hitAt;
    } else if (wall < far) {
      what = 1;
      at = wall;
    }
    return {
      id: what === 2 ? hitId : null,
      at: at,
      end: [POSE_ROUND(eye.x + aim.x * at), POSE_ROUND(eye.y + aim.y * at), POSE_ROUND(eye.z + aim.z * at), what]
    };
  }

  function launchRocket(bot, all) {
    const gun = bot.gun;
    const eye = aimShot(bot, gun.spread * SLOP);
    const shot = traceShot(eye, aimDir, RANGE, all, bot.team, RANGE);
    options.fired(bot.id, { w: gun.w, e: [shot.end] });
    rockets.push({
      team: bot.team,
      by: bot.id,
      power: gun.power,
      x: shot.end[0],
      y: shot.end[1],
      z: shot.end[2],
      wait: Math.max(0.05, shot.at / ROCKET_SPEED)
    });
  }

  function detonate(rocket, all) {
    const point = { x: rocket.x, y: rocket.y, z: rocket.z };
    if (options.blast) options.blast(point);
    all.forEach(function (s) {
      if (s.team === rocket.team) return;
      const mid = s.prone ? FIGURE * 0.18 : FIGURE / 2;
      const dx = s.x - point.x;
      const dy = s.y + mid - point.y;
      const dz = s.z - point.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > ROCKET_RADIUS) return;
      const power = rocket.power * (1 - (d / ROCKET_RADIUS) * 0.6);
      let len = d;
      let kx = dx;
      let ky = dy;
      let kz = dz;
      if (len < 1e-4) {
        kx = 0;
        ky = 1;
        kz = 0;
        len = 1;
      }
      const spec = 0.34;
      options.damage(s.id, power, rocket.by, {
        x: (kx / len) * spec,
        y: (ky / len) * spec + 0.16,
        z: (kz / len) * spec
      });
    });
  }

  function shoot(bot, all) {
    const gun = bot.gun;
    if (gun.rocket) {
      launchRocket(bot, all);
      return;
    }
    const ends = [];
    const reach = gun.melee ? gun.range : RANGE;
    for (let i = 0; i < gun.pellets; i++) {
      const eye = aimShot(bot, gun.spread * SLOP);
      const shot = traceShot(eye, aimDir, reach, all, bot.team, reach);
      if (shot.id) {
        const knock = gun.melee ? { x: aimDir.x * 0.09, y: 0.04, z: aimDir.z * 0.09 } : null;
        options.damage(shot.id, gun.power, bot.id, knock);
      }
      ends.push(shot.end);
    }
    options.fired(bot.id, { w: gun.w, e: ends });
  }

  const SAND_X = SANDBOX.width / 2 - 0.06;
  const SAND_Z = SANDBOX.depth / 2 - 0.06;

  function onSand(x, z) {
    return Math.abs(x) <= SAND_X && Math.abs(z) <= SAND_Z;
  }

  // A lane that stays on the sand. Hills, towers, walls and ramps are walked or
  // climbed unless the carrier is stuck and no longer closing on home.
  function laneClear(p, mx, mz, dist) {
    const len = Math.hypot(mx, mz);
    if (len < 1e-6) return false;
    mx /= len;
    mz /= len;
    for (let s = 0.03; s <= dist; s += 0.03) {
      const x = p.x + mx * s;
      const z = p.z + mz * s;
      if (!onSand(x, z)) return false;
    }
    return true;
  }

  function turned(dx, dz, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return { mx: dx * c - dz * s, mz: dx * s + dz * c };
  }

  // Walk around the blockage on one side until the way home is open again.
  function around(p, dx, dz, side) {
    const angles = [0.75, 1.1, 1.45, 1.85, 2.25, 2.7];
    for (let i = 0; i < angles.length; i++) {
      const dir = turned(dx, dz, side * angles[i]);
      if (laneClear(p, dir.mx, dir.mz, 0.16)) return dir;
    }
    return null;
  }

  function beginAvoid(bot, p, dx, dz) {
    const left = around(p, dx, dz, 1);
    const right = around(p, dx, dz, -1);
    if (left && !right) bot.avoid = 1;
    else if (right && !left) bot.avoid = -1;
    else bot.avoid = bot.avoid || 1;
    bot.avoidTime = 2.2;
    bot.stall = 0;
  }

  // Run home. Hills, towers, walls and ramps are not avoided up front. Go around
  // only after the carry stops closing on home, or the carrier is stuck.
  function carrySteer(bot, goal, dt) {
    const p = bot.body.position;
    let dx = goal.x - p.x;
    let dz = goal.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-6) return { mx: 0, mz: 0 };
    dx /= dist;
    dz /= dist;

    const climbing = bot.body.state().climbing;
    if (bot.homeDist == null || dist < bot.homeDist - 0.01) {
      bot.homeDist = dist;
      bot.stall = 0;
    } else if (climbing) {
      // A climb is progress even before the run home gets closer.
      bot.stall = 0;
    } else {
      bot.stall += dt;
    }

    // The last stretch is the capture line. Don't treat the end wall past it as a blockage.
    const end = ctf.endOf(bot.team);
    if (p.x * end >= SANDBOX.width / 2 - ctf.capture - 0.08) {
      bot.avoidTime = 0;
      return { mx: dx, mz: dz };
    }

    const wedged = bot.stall > 0.4;
    if (bot.avoidTime > 0) {
      // Stay on the way around until home is getting closer again.
      if (bot.stall <= 0 && bot.avoidTime < 1.5) {
        bot.avoidTime = 0;
        return { mx: dx, mz: dz };
      }
    } else if (!wedged) {
      return { mx: dx, mz: dz };
    } else {
      beginAvoid(bot, p, dx, dz);
    }

    bot.avoidTime -= dt;
    let dir = around(p, dx, dz, bot.avoid);
    if (!dir) {
      bot.avoid = -bot.avoid;
      dir = around(p, dx, dz, bot.avoid);
    }
    if (!dir) dir = { mx: -dx, mz: -dz };
    return dir;
  }

  function think(bot, dt, all) {
    const body = bot.body;
    if (bot.down) {
      bot.respawn -= dt;
      if (bot.respawn <= 0) respawn(bot);
      body.update(dt);
      return;
    }
    // Knocked flat by a rocket but still alive: stay down until the match stands them up.
    if (bot.stunned) {
      clearKeys(bot);
      body.update(dt);
      return;
    }
    const p = body.position;
    ctf.botTouch(bot.id, p);
    ctf.botReturn(bot.id, p);
    const carrying = !!ctf.carrying(bot.id);
    if (carrying && !bot.wasCarrying) {
      bot.homeDist = null;
      bot.stall = 0;
      bot.avoidTime = 0;
    }
    bot.wasCarrying = carrying;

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
    if (bot.patrolWait > 0) bot.patrolWait -= dt;
    let mx = goal.x - p.x;
    let mz = goal.z - p.z;
    if (!carrying && bot.detourTime > 0) {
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
    // Ordinary travel is a walk. Running is for carrying the flag or chasing.
    let run = carrying;
    if (carrying) {
      // Both hands are on the flag: run home, and don't chase or climb.
      const steer = carrySteer(bot, goal, dt);
      mx = steer.mx;
      mz = steer.mz;
      faceYaw = Math.hypot(mx, mz) > 1e-6 ? Math.atan2(-mx, -mz) : bot.yaw;
      bot.crouch = false;
    } else if (target && bot.visible) {
      aim = aimAt(bot, target, dt);
      // Fighting on foot: face them, strafe, and keep a comfortable distance.
      faceYaw = aim.yaw;
      facePitch = aim.pitch;
      run = false;
      bot.crouchTime -= dt;
      if (bot.crouchTime <= 0) {
        // A short crouch now and then. Most of a fight stays standing.
        bot.crouch = !bot.crouch && Math.random() < 0.16;
        bot.crouchTime = bot.crouch ? rand(0.6, 1.1) : rand(2.6, 4.4);
      }
      bot.strafeTime -= dt;
      if (bot.strafeTime <= 0) {
        const roll = Math.random();
        bot.step = roll < 0.34 ? "straight" : roll < 0.67 ? "strafe" : "diag";
        bot.strafe = -bot.strafe;
        // A short step back so walk-back and the back diagonals show up in a fight.
        bot.retreat = Math.random() < 0.38;
        bot.strafeTime = rand(0.55, 1.3);
      }
      const tx = target.x - p.x;
      const tz = target.z - p.z;
      const d = Math.hypot(tx, tz) || 1;
      const close = d > bot.gun.keep * 1.3 ? 1 : (d < bot.gun.keep || bot.retreat) ? -1 : 0;
      // Straight steps play walk and walk back. A held strafe is a pure side
      // step. Mixing the two plays the forward and back diagonals.
      const along = bot.step === "strafe" ? 0 : close;
      const side = bot.step === "straight" ? 0 : bot.strafe * 0.8;
      mx = (tx / d) * along + (-tz / d) * side;
      mz = (tz / d) * along + (tx / d) * side;
      if (Math.random() < dt * 0.45) bot.jump = true;
    } else if (target) {
      // Lost sight: head for where they were.
      mx = target.x - p.x;
      mz = target.z - p.z;
      faceYaw = Math.atan2(-mx, -mz);
      run = true;
      bot.crouch = false;
    } else if (!aim && !(bot.patrolWait > 0)) {
      bot.crouch = false;
    }
    if (!carrying) {
      const near = target && !bot.down ? Math.hypot(target.x - p.x, target.z - p.z) : null;
      chooseGun(bot, dt, bot.visible ? near : null);
    }
    if (!carrying && arrived && !aim) mx = mz = 0;

    bot.yaw = turnToward(bot.yaw, faceYaw, TURN * dt);
    bot.pitch += Math.max(-PITCH_TURN * dt, Math.min(PITCH_TURN * dt, facePitch - bot.pitch));
    drive(bot, mx, mz, run);
    bot.keys.c = bot.crouch && !carrying;

    // Stuck on something it can't climb: jump and try another way round.
    bot.stuckTimer -= dt;
    if (bot.stuckTimer <= 0) {
      bot.stuckTimer = 0.5;
      const moved = Math.hypot(p.x - bot.last.x, p.y - bot.last.y, p.z - bot.last.z);
      const trying = bot.keys.w || bot.keys.s || bot.keys.a || bot.keys.d;
      if (trying && moved < 0.012) {
        if (carrying) {
          if (bot.avoidTime > 0) bot.avoid = -bot.avoid;
          bot.stall = 1;
          bot.avoidTime = 0;
        } else {
          bot.detour = (Math.random() < 0.5 ? -1 : 1) * rand(1.1, 1.9);
          bot.detourTime = rand(0.5, 1);
          bot.jump = true;
          bot.patrolTime = Math.min(bot.patrolTime, 1);
        }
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
      if (bot.reloading <= 0) finishReload(bot);
    }
    const slot = slotAmmo(bot);
    if (aim && !carrying && bot.react <= 0 && bot.reloading <= 0 && bot.gap <= 0 && bot.cooldown <= 0 &&
        aim.dist < bot.gun.range && angleGap(bot.yaw, aim.yaw) < 0.12) {
      if (!bot.gun.melee && slot.mag <= 0) {
        startReload(bot);
      } else {
        shoot(bot, all);
        bot.cooldown = bot.gun.interval;
        if (!bot.gun.melee) slot.mag -= 1;
        bot.burst -= 1;
        if (bot.burst <= 0) {
          bot.burst = Math.round(rand(bot.gun.burst[0], bot.gun.burst[1]));
          bot.gap = rand(bot.gun.gap[0], bot.gun.gap[1]);
        }
        if (slot.mag <= 0) startReload(bot);
      }
    } else if (!aim && !bot.gun.melee && slot.mag < bot.gun.mag && bot.reloading <= 0) {
      startReload(bot);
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
    bot.stunned = false;
    bot.rising = false;
    bot.target = null;
    bot.patrol = null;
    bot.patrolWait = 0;
    bot.patrolPaused = false;
    bot.crouch = false;
    bot.knowsFlag = false;
    bot.knowsOwn = false;
    bot.avoidTime = 0;
    bot.stall = 0;
    bot.homeDist = null;
    bot.wasCarrying = false;
    bot.detourTime = 0;
    bot.last = { x: spot.x, y: bot.body.position.y, z: spot.z };
    bot.swap = rand(8, 14);
    arm(bot);
  }

  function tickRockets(dt, all) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      rockets[i].wait -= dt;
      if (rockets[i].wait > 0) continue;
      const rocket = rockets[i];
      rockets.splice(i, 1);
      detonate(rocket, all);
    }
  }

  function update(dt) {
    if (!bots.size && !rockets.length) return;
    const all = soldiers(dt);
    bots.forEach(function (bot) { think(bot, dt, all); });
    tickRockets(dt, present());
  }

  // Shot by someone on the other team (already checked): turn on them, and go
  // down at zero.
  function hit(id, amount, by, knock) {
    const bot = bots.get(id);
    if (!bot || bot.down) return 0;
    const dealt = Math.min(amount, Math.max(0, bot.health));
    bot.health -= amount;
    if (!bot.target || !bot.visible) {
      bot.target = by;
      bot.unseen = 0;
      bot.react = rand(0.25, 0.55);
      bot.settle = 1;
      bot.look = 0;
    }
    if (bot.health > 0) {
      if (knock && (!bot.stunned || bot.rising)) {
        bot.stunned = true;
        bot.rising = false;
        ctf.botDrop(id, bot.body.position);
        bot.body.setDown(true);
        clearKeys(bot);
      }
      return dealt;
    }
    bot.stunned = false;
    bot.rising = false;
    bot.down = true;
    bot.respawn = Math.min(5, respawnTime + bot.deaths);
    bot.deaths += 1;
    ctf.botDrop(id, bot.body.position);
    bot.body.setDown(true);
    clearKeys(bot);
    options.knockedOut(id, by);
    return dealt;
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
        s.crouching ? 1 : 0, bot.down || (bot.stunned && !bot.rising) ? 1 : 0, bot.gun.w, s.running ? 1 : 0, s.grounded || s.climbing ? 0 : 1,
        team ? TEAMS[team].code : 0
      ]]);
    });
    return out;
  }

  function heal(id, amount) {
    const bot = bots.get(id);
    if (!bot || bot.down) return;
    bot.health = Math.min(MAX_HEALTH, bot.health + amount);
  }

  return {
    sync: sync,
    update: update,
    hit: hit,
    stunned: function (id) {
      const bot = bots.get(id);
      return !!(bot && bot.stunned);
    },
    stunnedIds: function () {
      const ids = [];
      bots.forEach(function (bot) { if (bot.stunned) ids.push(bot.id); });
      return ids;
    },
    rise: function (id, spot) {
      const bot = bots.get(id);
      if (!bot || !bot.stunned || bot.down || bot.rising) return;
      bot.rising = true;
      if (spot) bot.body.teleport(spot);
    },
    rising: function (id) {
      const bot = bots.get(id);
      return !!(bot && bot.rising);
    },
    recover: function (id) {
      const bot = bots.get(id);
      if (!bot || !bot.stunned || bot.down) return;
      bot.rising = false;
      bot.stunned = false;
      bot.body.setDown(false);
    },
    heal: heal,
    poses: poses,
    has: function (id) { return bots.has(id); },
    position: function (id) {
      const bot = bots.get(id);
      return bot && !bot.down ? bot.body.position : null;
    },
    feet: function (id) {
      const bot = bots.get(id);
      return bot ? bot.body.position : null;
    },
    yaw: function (id) {
      const bot = bots.get(id);
      return bot ? bot.yaw : 0;
    },
    weapon: function (id) {
      const bot = bots.get(id);
      return bot && bot.gun ? bot.gun.w : 0;
    },
    reloading: function (id) {
      const bot = bots.get(id);
      return !!(bot && bot.reloading > 0);
    },
    restartHalf: function () {
      rockets.length = 0;
      bots.forEach(respawn);
    },
    dispose: function () {
      bots.forEach(function (bot) { bot.body.dispose(); });
      bots.clear();
      rockets.length = 0;
    }
  };
}
