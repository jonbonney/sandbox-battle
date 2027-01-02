import * as THREE from "three";
import { SANDBOX } from "../build/sandbox.js?v=flag57";

const ORBIT_SPEED = 0.055;
const FOLLOW = 0.38;
const FOLLOW_CLOSE = 0.72;
const GLIDE = 1.7;
const RADIUS_FOLLOW = 0.55;
const MIN_RADIUS = 0.78;
const MAX_RADIUS = 1.28;
const HEIGHT = 0.46;
const BOB = 0.022;
const SHOTS = [
  { name: "wide orbital", kind: "orbit", tighten: 1 },
  { name: "mid orbital", kind: "orbit", tighten: 0.7 },
  { name: "close orbit", kind: "orbit", tighten: 0.49 },
  { name: "close follow", kind: "follow" },
  { name: "shoulder cam", kind: "shoulder" },
  { name: "reverse OTS", kind: "reverse" },
  { name: "low sand cam", kind: "sand" },
  { name: "carrier cam", kind: "carrier" },
  { name: "sideline zoom", kind: "sideline" }
];
const SIDELINE_FOV_WIDE = 72;
const SIDELINE_FOV_TIGHT = 12;
const SIDELINE_ZOOM = 0.52;
const SIDELINE_HEIGHT = 0.22;
const CARRIER_BACK = 0.078;
const CARRIER_SIDE = 0.02;
const CARRIER_LOOK = 0.11;
const REVERSE_AHEAD = 0.074;
const REVERSE_SIDE = 0.018;
const REVERSE_PAST = 0.055;
const SAND_BACK = 0.058;
const SAND_SIDE = 0.026;
const SAND_LIFT = 0.014;
const FOLLOW_CARRIER = 3.4;
const YAW_FOLLOW = 5.2;
const FOLLOW_OTS = 2.15;
const YAW_OTS = 2.9;
const OTS_HOLD = 5.4;
const FIRE_CUT_AGE = 4;
const FIRE_CUT_CHANCE = 0.28;
const FIRE_OTS_SKIP = 3;

function damp(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function dampVec(current, target, rate, dt) {
  const t = 1 - Math.exp(-rate * dt);
  current.x += (target.x - current.x) * t;
  current.y += (target.y - current.y) * t;
  current.z += (target.z - current.z) * t;
}

function nextHold() {
  return 5 + Math.random() * 2;
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(current, target, rate, dt) {
  return current + wrapAngle(target - current) * (1 - Math.exp(-rate * dt));
}

function isOts(kind) {
  return kind === "carrier" || kind === "shoulder";
}

function isLead(kind) {
  return isOts(kind) || kind === "reverse" || kind === "sand" || kind === "sideline";
}

function needsCast(kind) {
  return kind === "shoulder" || kind === "reverse" || kind === "sand";
}

function needsCarrier(kind) {
  return kind === "carrier" || kind === "sideline";
}

// Cycles wide orbital, mid orbital, close orbit, a low close follow, shoulder cam, reverse OTS, low sand cam, carrier cam, and sideline zoom.
export function createAutocam(camera, terrain, figureHeight) {
  const focus = new THREE.Vector3(0, SANDBOX.sandY, 0);
  const aim = new THREE.Vector3();
  const want = new THREE.Vector3();
  let angle = 0;
  let orbitDir = 1;
  let radius = 0.95;
  let time = 0;
  let shot = 0;
  let hold = nextHold();
  let shotAge = 0;
  let followIds = [];
  let shotIds = [];
  let carrierId = "";
  let carrierSide = 1;
  let carrierYaw = 0;
  let carrierPitch = 0;
  const otsHold = new THREE.Vector3();
  let otsHoldId = "";
  let reverseAhead = REVERSE_AHEAD;
  let fireOtsSkip = 0;
  let sidelineSign = 1;
  let sidelineFov = SIDELINE_FOV_WIDE;
  const dropped = {};
  const missing = {};
  const lastPos = {};
  const lookLift = figureHeight * 0.55;
  const closeHeight = figureHeight * 1.05;
  const carrierHeight = figureHeight * 1.22;
  const carrierAim = figureHeight * 0.72;
  const reverseHeight = figureHeight * 0.86;
  const reverseAim = figureHeight * 0.7;
  const sandAim = figureHeight * 0.36;
  const closeRadius = 0.24;
  const clearPad = 0.028;
  const lookTarget = new THREE.Vector3();
  const LIMIT_X = SANDBOX.width / 2 - 0.03;
  const LIMIT_Z = SANDBOX.depth / 2 - 0.03;

  function average(subjects, out) {
    if (!subjects.length) {
      return out.set(0, SANDBOX.sandY, 0);
    }
    let x = 0;
    let y = 0;
    let z = 0;
    subjects.forEach(function (p) {
      x += p.x;
      y += p.y;
      z += p.z;
    });
    return out.set(x / subjects.length, y / subjects.length, z / subjects.length);
  }

  function spreadOf(subjects, center) {
    let far = 0;
    subjects.forEach(function (p) {
      far = Math.max(far, Math.hypot(p.x - center.x, p.z - center.z));
    });
    return far;
  }

  function closestTrio(subjects) {
    if (subjects.length <= 3) return subjects.map(function (p) { return p.id; });
    let best = null;
    let bestScore = Infinity;
    subjects.forEach(function (origin) {
      const near = subjects
        .filter(function (other) { return other.id !== origin.id; })
        .sort(function (a, b) { return dist(origin, a) - dist(origin, b); })
        .slice(0, 2);
      if (near.length < 2) return;
      const trio = [origin, near[0], near[1]];
      const score = dist(trio[0], trio[1]) + dist(trio[1], trio[2]) + dist(trio[2], trio[0]);
      if (score < bestScore) {
        bestScore = score;
        best = trio;
      }
    });
    return (best || subjects.slice(0, 3)).map(function (p) { return p.id; });
  }

  function carriersOf(subjects) {
    return subjects.filter(function (p) { return !!p.carry; });
  }

  function pickCarrier(subjects) {
    const held = carriersOf(subjects);
    if (!held.length) return null;
    held.sort(function (a, b) {
      const aHome = a.team === "blue" ? SANDBOX.width / 2 - a.x : a.x + SANDBOX.width / 2;
      const bHome = b.team === "blue" ? SANDBOX.width / 2 - b.x : b.x + SANDBOX.width / 2;
      return aHome - bHome;
    });
    return held[0];
  }

  function pickShoulder(subjects) {
    if (!subjects.length) return null;
    const trio = closestTrio(subjects);
    const pack = subjects.filter(function (p) { return trio.indexOf(p.id) >= 0; });
    const group = pack.length ? pack : subjects;
    const center = average(group, new THREE.Vector3());
    let best = group[0];
    let bestScore = Infinity;
    group.forEach(function (p) {
      const score = dist(p, center);
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    });
    return best;
  }

  function crouchedOf(subjects) {
    return subjects.filter(function (p) { return !!p.crouch && !p.prone; });
  }

  function pickSand(subjects) {
    const down = crouchedOf(subjects);
    return pickShoulder(down.length ? down : subjects);
  }

  function seesTarget(from, to) {
    return sees(from.x, from.y + lookLift, from.z, to.x, to.y + lookLift, to.z);
  }

  function visibleTarget(shooter, subjects) {
    if (!shooter || !subjects.length) return null;
    const yaw = Number.isFinite(shooter.yaw) ? shooter.yaw : 0;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    let best = null;
    let bestScore = Infinity;
    subjects.forEach(function (other) {
      if (other.id === shooter.id) return;
      if (shooter.team && other.team && shooter.team === other.team) return;
      const dx = other.x - shooter.x;
      const dz = other.z - shooter.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 0.03) return;
      const facing = (dx * fx + dz * fz) / horiz;
      if (facing < 0.2) return;
      if (!seesTarget(shooter, other)) return;
      const score = horiz - facing * 0.2;
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    });
    return best;
  }

  function yawToward(from, to) {
    return Math.atan2(-(to.x - from.x), -(to.z - from.z));
  }

  function pitchToward(from, to) {
    const horiz = Math.hypot(to.x - from.x, to.z - from.z);
    return Math.atan2((to.y + lookLift) - (from.y + lookLift), Math.max(0.001, horiz));
  }

  function pickReverse(subjects) {
    if (!subjects.length) return null;
    let best = null;
    let bestScore = Infinity;
    subjects.forEach(function (p) {
      if (!visibleTarget(p, subjects)) return;
      const score = p.crouch ? 0.2 : 0;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    });
    return best || pickShoulder(subjects);
  }

  function pickLead(subjects, kind) {
    if (needsCarrier(kind)) return pickCarrier(subjects);
    if (kind === "sand") return pickSand(subjects);
    if (kind === "reverse") return pickReverse(subjects);
    return pickShoulder(subjects);
  }

  function aimReverse(held, subjects) {
    const target = visibleTarget(held, subjects);
    if (target) {
      reverseAhead = Math.min(REVERSE_AHEAD, Math.max(0.038, dist(held, target) * 0.42));
      return {
        yaw: yawToward(held, target),
        pitch: pitchToward(held, target)
      };
    }
    reverseAhead = REVERSE_AHEAD;
    return {
      yaw: Number.isFinite(held.yaw) ? held.yaw : 0,
      pitch: Number.isFinite(held.pitch) ? held.pitch : 0
    };
  }

  function subjectOf(subjects, id) {
    for (let i = 0; i < subjects.length; i++) {
      if (subjects[i].id === id) return subjects[i];
    }
    return null;
  }

  function shotIndex(kind) {
    for (let i = 0; i < SHOTS.length; i++) {
      if (SHOTS[i].kind === kind) return i;
    }
    return -1;
  }

  function shoulderIndex() {
    return shotIndex("shoulder");
  }

  function nextShot(subjects) {
    for (let i = 0; i < SHOTS.length; i++) {
      shot = (shot + 1) % SHOTS.length;
      if (needsCarrier(SHOTS[shot].kind) && !carriersOf(subjects).length) continue;
      if (needsCast(SHOTS[shot].kind) && !subjects.length) continue;
      return;
    }
  }

  function seedCast(subjects, forceId) {
    if (forceId && subjectOf(subjects, forceId)) {
      carrierId = forceId;
      shotIds = [forceId];
    } else if (isLead(SHOTS[shot].kind)) {
      const held = pickLead(subjects, SHOTS[shot].kind);
      carrierId = held ? held.id : "";
      shotIds = carrierId ? [carrierId] : [];
    } else {
      carrierId = "";
      shotIds = SHOTS[shot].kind === "follow" ? closestTrio(subjects) : subjects.map(function (p) { return p.id; });
    }
    followIds = SHOTS[shot].kind === "follow" ? shotIds.slice() : [];
    Object.keys(dropped).forEach(function (id) { delete dropped[id]; });
    Object.keys(missing).forEach(function (id) { delete missing[id]; });
    Object.keys(lastPos).forEach(function (id) { delete lastPos[id]; });
    subjects.forEach(function (p) {
      lastPos[p.id] = { x: p.x, y: p.y, z: p.z };
    });
  }

  function cast(subjects) {
    const seen = {};
    subjects.forEach(function (p) {
      seen[p.id] = true;
      if (shotIds.indexOf(p.id) >= 0 && !dropped[p.id]) {
        const prev = lastPos[p.id];
        const jumped = prev && Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > 0.2;
        if (missing[p.id] || jumped) dropped[p.id] = true;
      }
      lastPos[p.id] = { x: p.x, y: p.y, z: p.z };
      missing[p.id] = false;
    });
    shotIds.forEach(function (id) {
      if (!seen[id]) missing[id] = true;
    });
    return subjects.filter(function (p) {
      return shotIds.indexOf(p.id) >= 0 && !dropped[p.id];
    });
  }

  function start(subjects) {
    average(subjects, focus);
    aim.copy(focus);
    time = 0;
    shot = 0;
    hold = nextHold();
    shotAge = 0;
    fireOtsSkip = 0;
    cutToShot(subjects);
  }

  function clampToMap(point) {
    point.x = Math.max(-LIMIT_X, Math.min(LIMIT_X, point.x));
    point.z = Math.max(-LIMIT_Z, Math.min(LIMIT_Z, point.z));
  }

  function occupied(x, y, z) {
    if (Math.abs(x) > LIMIT_X || Math.abs(z) > LIMIT_Z) return true;
    if (terrain.heightAt(x, z, y + clearPad) > y - clearPad) return true;
    if (terrain.headroom && !terrain.headroom(x, z, y - clearPad, y + clearPad)) return true;
    return false;
  }

  function sees(fromX, fromY, fromZ, toX, toY, toZ) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    const span = Math.hypot(dx, dy, dz);
    const steps = Math.max(2, Math.ceil(span / 0.014));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const y = fromY + dy * t;
      if (terrain.heightAt(fromX + dx * t, fromZ + dz * t, y) > y + 0.002) return false;
    }
    return true;
  }

  function otsSubject(subjects, needCarry) {
    for (let i = 0; i < subjects.length; i++) {
      if (subjects[i].id === carrierId && (!needCarry || subjects[i].carry)) return subjects[i];
    }
    return null;
  }

  function carrierPoint(p, yaw, side, back, out) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return out.set(
      p.x - fx * back + rx * side * CARRIER_SIDE,
      p.y + carrierHeight,
      p.z - fz * back + rz * side * CARRIER_SIDE
    );
  }

  function carrierLook(p, yaw, out) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    return out.set(
      p.x + fx * CARRIER_LOOK,
      p.y + carrierAim,
      p.z + fz * CARRIER_LOOK
    );
  }

  function pickCarrierSide(p, yaw) {
    const order = Math.random() < 0.5 ? [1, -1] : [-1, 1];
    for (let i = 0; i < order.length; i++) {
      carrierPoint(p, yaw, order[i], CARRIER_BACK, want);
      if (!occupied(want.x, want.y, want.z)) return order[i];
    }
    return order[0];
  }

  function keepCarrierClear(point, p, yaw) {
    if (!occupied(point.x, point.y, point.z)) return;
    const other = -carrierSide;
    carrierPoint(p, yaw, other, CARRIER_BACK, want);
    if (!occupied(want.x, want.y, want.z)) {
      carrierSide = other;
      point.copy(want);
      return;
    }
    carrierPoint(p, yaw, carrierSide, CARRIER_BACK * 0.62, want);
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    point.y = terrain.heightAt(point.x, point.z, point.y + 0.2) + clearPad;
  }

  function reversePoint(p, yaw, pitch, side, ahead, out) {
    const cp = Math.cos(pitch);
    const fx = -Math.sin(yaw) * cp;
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * cp;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return out.set(
      p.x + fx * ahead + rx * side * REVERSE_SIDE,
      p.y + reverseHeight + fy * ahead * 0.35,
      p.z + fz * ahead + rz * side * REVERSE_SIDE
    );
  }

  function reverseLook(p, yaw, pitch, out) {
    const cp = Math.cos(pitch);
    const fx = -Math.sin(yaw) * cp;
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * cp;
    return out.set(
      p.x - fx * REVERSE_PAST,
      p.y + reverseAim - fy * REVERSE_PAST * 0.3,
      p.z - fz * REVERSE_PAST
    );
  }

  function sandPoint(p, yaw, side, back, out) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    return out.set(
      p.x - fx * back + rx * side * SAND_SIDE,
      p.y + SAND_LIFT,
      p.z - fz * back + rz * side * SAND_SIDE
    );
  }

  function sandLook(p, yaw, crouched, out) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    return out.set(
      p.x + fx * 0.018,
      p.y + (crouched ? sandAim : lookLift),
      p.z + fz * 0.018
    );
  }

  function pickLeadSide(p, yaw, pitch, kind) {
    const order = Math.random() < 0.5 ? [1, -1] : [-1, 1];
    for (let i = 0; i < order.length; i++) {
      if (kind === "reverse") reversePoint(p, yaw, pitch, order[i], reverseAhead, want);
      else if (kind === "sand") sandPoint(p, yaw, order[i], SAND_BACK, want);
      else carrierPoint(p, yaw, order[i], CARRIER_BACK, want);
      if (!occupied(want.x, want.y, want.z)) return order[i];
    }
    return order[0];
  }

  function keepReverseClear(point, p, yaw, pitch) {
    if (!occupied(point.x, point.y, point.z)) return;
    const other = -carrierSide;
    reversePoint(p, yaw, pitch, other, reverseAhead, want);
    if (!occupied(want.x, want.y, want.z)) {
      carrierSide = other;
      point.copy(want);
      return;
    }
    reversePoint(p, yaw, pitch, carrierSide, reverseAhead * 0.58, want);
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    reversePoint(p, yaw, pitch, carrierSide, reverseAhead, want);
    want.y += 0.02;
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    point.y = terrain.heightAt(point.x, point.z, point.y + 0.2) + clearPad;
  }

  function keepSandClear(point, p, yaw) {
    if (!occupied(point.x, point.y, point.z)) return;
    const other = -carrierSide;
    sandPoint(p, yaw, other, SAND_BACK, want);
    if (!occupied(want.x, want.y, want.z)) {
      carrierSide = other;
      point.copy(want);
      return;
    }
    sandPoint(p, yaw, carrierSide, SAND_BACK * 0.55, want);
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    sandPoint(p, yaw + Math.PI, carrierSide, 0.04, want);
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    point.y = terrain.heightAt(point.x, point.z, point.y + 0.2) + SAND_LIFT;
  }

  function followPoint(a, r, out) {
    return out.set(
      focus.x + Math.sin(a) * r,
      focus.y + closeHeight,
      focus.z + Math.cos(a) * r
    );
  }

  function followScore(a, r, group, prefer) {
    followPoint(a, r, want);
    if (occupied(want.x, want.y, want.z)) return -100;
    lookTarget.set(focus.x, focus.y + lookLift, focus.z);
    let score = sees(want.x, want.y, want.z, lookTarget.x, lookTarget.y, lookTarget.z) ? 6 : -8;
    group.forEach(function (p) {
      if (sees(want.x, want.y, want.z, p.x, p.y + lookLift, p.z)) score += 1.4;
      else score -= 1.1;
    });
    score += Math.cos(wrapAngle(a - prefer)) * 1.6;
    return score;
  }

  function bestFollowAngle(group, prefer, pickRandom) {
    const r = closeRadius + spreadOf(group, focus) * 0.85;
    const samples = 24;
    let best = prefer;
    let bestScore = -Infinity;
    const clear = [];
    for (let i = 0; i < samples; i++) {
      const a = (i / samples) * Math.PI * 2;
      const score = followScore(a, r, group, prefer);
      if (score > 0) clear.push(a);
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (pickRandom && clear.length) return clear[Math.floor(Math.random() * clear.length)];
    return best;
  }

  function keepClear(point, group) {
    if (!occupied(point.x, point.y, point.z)) return;
    if (!occupied(want.x, want.y, want.z)) {
      point.copy(want);
      return;
    }
    const rescued = bestFollowAngle(group, angle, false);
    followPoint(rescued, Math.max(0.16, radius), point);
    if (occupied(point.x, point.y, point.z)) {
      point.y = terrain.heightAt(point.x, point.z, point.y + 0.2) + clearPad;
    }
  }

  function sidelinePoint(sign, out) {
    const y = SANDBOX.sandY + SIDELINE_HEIGHT;
    return out.set(0, y, sign * LIMIT_Z);
  }

  function pickSideline(p) {
    const order = Math.random() < 0.5 ? [1, -1] : [-1, 1];
    let best = order[0];
    let bestScore = -Infinity;
    for (let i = 0; i < order.length; i++) {
      const sign = order[i];
      sidelinePoint(sign, want);
      let score = Math.abs(p.z - want.z);
      if (!occupied(want.x, want.y, want.z)) score += 3;
      if (sees(want.x, want.y, want.z, p.x, p.y + lookLift, p.z)) score += 5;
      if (score > bestScore) {
        bestScore = score;
        best = sign;
      }
    }
    return best;
  }

  function keepSidelineClear(point) {
    if (!occupied(point.x, point.y, point.z)) return;
    const other = -sidelineSign;
    sidelinePoint(other, want);
    if (!occupied(want.x, want.y, want.z)) {
      sidelineSign = other;
      point.copy(want);
      return;
    }
    point.y = terrain.heightAt(point.x, point.z, point.y + 0.2) + 0.04;
  }

  function leaveClip() {
    if (fireOtsSkip > 0) fireOtsSkip -= 1;
  }

  function cutToShot(subjects, forceId) {
    shotAge = 0;
    angle = Math.random() * Math.PI * 2;
    orbitDir = Math.random() < 0.5 ? -1 : 1;
    seedCast(subjects, forceId);
    const group = cast(subjects);
    if (group.length) average(group, focus);
    else average(subjects, focus);
    aim.copy(focus);
    if (SHOTS[shot].kind === "follow") angle = bestFollowAngle(group.length ? group : subjects, angle, true);
    if (SHOTS[shot].kind === "sideline") sidelineFov = SIDELINE_FOV_WIDE;
    if (isLead(SHOTS[shot].kind)) {
      const needCarry = !forceId && needsCarrier(SHOTS[shot].kind);
      const held = (forceId && subjectOf(subjects, forceId)) || otsSubject(subjects, needCarry) || pickLead(subjects, SHOTS[shot].kind);
      if (held) {
        carrierId = held.id;
        if (SHOTS[shot].kind === "reverse") {
          const aimAt = aimReverse(held, subjects);
          carrierYaw = aimAt.yaw;
          carrierPitch = aimAt.pitch;
        } else {
          carrierYaw = Number.isFinite(held.yaw) ? held.yaw : 0;
          carrierPitch = Number.isFinite(held.pitch) ? held.pitch : 0;
        }
        if (SHOTS[shot].kind === "sideline") sidelineSign = pickSideline(held);
        else carrierSide = pickLeadSide(held, carrierYaw, carrierPitch, SHOTS[shot].kind);
        focus.set(held.x, held.y, held.z);
        aim.copy(focus);
        if (isOts(SHOTS[shot].kind)) {
          otsHold.set(held.x, held.y, held.z);
          otsHoldId = held.id;
        }
      }
    }
    place(subjects, true, 0);
  }

  function place(subjects, snap, dt) {
    const current = SHOTS[shot];
    const group = cast(subjects);
    const held = isLead(current.kind) ? otsSubject(subjects, needsCarrier(current.kind)) : null;
    if (isOts(current.kind) && held) {
      // Ease the tracked body so walk bob and short strafes do not whip the shot.
      if (snap || otsHoldId !== held.id) {
        otsHold.set(held.x, held.y, held.z);
        otsHoldId = held.id;
      } else {
        dampVec(otsHold, held, OTS_HOLD, dt);
      }
      if (!snap) carrierYaw = dampAngle(carrierYaw, Number.isFinite(held.yaw) ? held.yaw : carrierYaw, YAW_OTS, dt);
      carrierPoint(otsHold, carrierYaw, carrierSide, CARRIER_BACK, want);
      carrierLook(otsHold, carrierYaw, lookTarget);
    } else if (current.kind === "sideline" && held) {
      sidelinePoint(sidelineSign, want);
      lookTarget.set(held.x, held.y + lookLift, held.z);
      if (!snap) sidelineFov = damp(sidelineFov, SIDELINE_FOV_TIGHT, SIDELINE_ZOOM, dt);
    } else if (current.kind === "reverse" && held) {
      const aimAt = aimReverse(held, subjects);
      if (!snap) {
        carrierYaw = dampAngle(carrierYaw, aimAt.yaw, YAW_FOLLOW, dt);
        carrierPitch = damp(carrierPitch, aimAt.pitch, YAW_FOLLOW, dt);
      } else {
        carrierYaw = aimAt.yaw;
        carrierPitch = aimAt.pitch;
      }
      reversePoint(held, carrierYaw, carrierPitch, carrierSide, reverseAhead, want);
      reverseLook(held, carrierYaw, carrierPitch, lookTarget);
    } else if (current.kind === "sand" && held) {
      if (!snap) carrierYaw = dampAngle(carrierYaw, Number.isFinite(held.yaw) ? held.yaw : carrierYaw, YAW_FOLLOW, dt);
      sandPoint(held, carrierYaw, carrierSide, SAND_BACK, want);
      sandLook(held, carrierYaw, !!held.crouch, lookTarget);
    } else if (current.kind === "follow") {
      radius = closeRadius + spreadOf(group, focus) * 0.85;
      if (!snap) angle = dampAngle(angle, bestFollowAngle(group, angle, false), 2.4, dt);
      followPoint(angle, radius, want);
    } else {
      const wideRadius = Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, 0.7 + spreadOf(group.length ? group : subjects, focus) * 1.2));
      const wantRadius = wideRadius * current.tighten;
      radius = snap ? wantRadius : damp(radius, wantRadius, RADIUS_FOLLOW, dt);
      want.set(
        focus.x + Math.sin(angle) * radius,
        focus.y + HEIGHT + Math.sin(time * 0.35) * BOB,
        focus.z + Math.cos(angle) * radius
      );
    }
    // Stay inside the sandbox, at the in-bounds point nearest the shot's target.
    clampToMap(want);
    const floorPad = current.kind === "orbit" ? 0.14 : current.kind === "sand" ? SAND_LIFT : 0.03;
    const floor = terrain.heightAt(want.x, want.z, want.y) + floorPad;
    if (want.y < floor) want.y = floor;
    if (snap) camera.position.copy(want);
    else dampVec(camera.position, want, isOts(current.kind) ? FOLLOW_OTS : isLead(current.kind) ? FOLLOW_CARRIER : current.kind === "follow" ? 2.3 : GLIDE, dt);
    if (current.kind === "follow") keepClear(camera.position, group);
    if (isOts(current.kind) && held) keepCarrierClear(camera.position, otsHold, carrierYaw);
    if (current.kind === "reverse" && held) keepReverseClear(camera.position, held, carrierYaw, carrierPitch);
    if (current.kind === "sand" && held) keepSandClear(camera.position, held, carrierYaw);
    if (current.kind === "sideline" && held) keepSidelineClear(camera.position);
    clampToMap(camera.position);
    const liveFloor = terrain.heightAt(camera.position.x, camera.position.z, camera.position.y) + floorPad;
    if (camera.position.y < liveFloor) camera.position.y = liveFloor;
    if (isLead(current.kind) && held) camera.lookAt(lookTarget.x, lookTarget.y, lookTarget.z);
    else camera.lookAt(focus.x, focus.y + lookLift, focus.z);
  }

  function update(dt, subjects) {
    shotAge += dt;
    hold -= dt;
    if (hold <= 0) {
      leaveClip();
      nextShot(subjects);
      hold = nextHold();
      cutToShot(subjects);
      return;
    }
    if (isLead(SHOTS[shot].kind)) {
      const held = otsSubject(subjects, needsCarrier(SHOTS[shot].kind));
      const jumped = held && lastPos[held.id] && Math.hypot(held.x - lastPos[held.id].x, held.y - lastPos[held.id].y, held.z - lastPos[held.id].z) > 0.2;
      if (!held || jumped) {
        leaveClip();
        nextShot(subjects);
        hold = nextHold();
        cutToShot(subjects);
        return;
      }
    }
    const group = cast(subjects);
    if (group.length) {
      average(group, aim);
      dampVec(focus, aim, SHOTS[shot].kind === "follow" || isLead(SHOTS[shot].kind) ? FOLLOW_CLOSE : FOLLOW, dt);
    }
    time += dt;
    if (SHOTS[shot].kind === "orbit") angle += ORBIT_SPEED * orbitDir * dt;
    place(subjects, false, dt);
  }

  function shotName() {
    return SHOTS[shot].name;
  }

  // A gunshot can jump-cut to over-the-shoulder on the shooter once this shot is old enough.
  // After that cutaway, the next three clips cannot take another shooting OTS.
  function fired(id, subjects) {
    if (shotAge < FIRE_CUT_AGE) return false;
    if (fireOtsSkip > 0) return false;
    if (!id || !subjects || !subjects.length) return false;
    if (!subjectOf(subjects, id)) return false;
    if (isOts(SHOTS[shot].kind) && carrierId === id) return false;
    if (Math.random() >= FIRE_CUT_CHANCE) return false;
    let idx = shoulderIndex();
    if (idx < 0) {
      SHOTS.push({ name: "shoulder cam", kind: "shoulder" });
      idx = SHOTS.length - 1;
    }
    shot = idx;
    hold = nextHold();
    cutToShot(subjects, id);
    // Keep the shooting OTS blocked through this clip and the next three.
    fireOtsSkip = FIRE_OTS_SKIP + 1;
    return true;
  }

  // Every flag grab jump-cuts to the sideline zoom or carrier OTS, picked at random.
  function grabbed(id, subjects) {
    if (!id || !subjects || !subjects.length) return false;
    const who = subjectOf(subjects, id);
    if (!who && !carriersOf(subjects).length) return false;
    const pick = Math.random() < 0.5 ? "sideline" : "carrier";
    let idx = shotIndex(pick);
    if (idx < 0) return false;
    leaveClip();
    shot = idx;
    hold = nextHold();
    cutToShot(subjects, who ? id : undefined);
    return true;
  }

  function fov() {
    return SHOTS[shot].kind === "sideline" ? sidelineFov : null;
  }

  return { start: start, update: update, shotName: shotName, fired: fired, grabbed: grabbed, fov: fov };
}
