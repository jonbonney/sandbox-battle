import { PIECE_SIZE } from "../build/bucket.js?v=pk20";
import { SANDBOX } from "../build/sandbox.js?v=flag5";

// The soldier is the same size as the NPC figure, so everything is toy scale.
const EYE = PIECE_SIZE.figureHeight * 0.86;
const RADIUS = 0.009;
const CROUCH_EYE = EYE * 0.55;
const WALK = 0.14;
const RUN = 0.25;
const SNEAK = 0.07;
const CROUCH_RATE = 14;
const GRAVITY = 1.1;
const JUMP_SPEED = 0.25;
const CLIMB_SPEED = 0.09;
const MAX_SLOPE = 1.3;
const LIP = 0.0015;
const SUBSTEP = 0.003;
const LOOK_SPEED = 0.0022;
const PITCH_LIMIT = 1.5;
const RING = 8;

// input: a keys object to drive the soldier from code (a bot) instead of the keyboard.
export function createPlayer(camera, terrain, spawn, input) {
  const keys = input || Object.create(null);
  const pos = { x: spawn.x, y: 0, z: spawn.z };
  let yaw = spawn.yaw || 0;
  let pitch = 0;
  let vy = 0;
  let grounded = true;
  let climbing = false;
  let running = false;
  let runBlocked = false;
  let crouching = false;
  let height = EYE;
  let moving = false;
  let bob = 0;
  let eyeY = 0;
  let enabled = false;
  // Knocked out in co-op: can look around, can't move.
  let down = false;

  camera.rotation.order = "YXZ";

  // Highest ground under the soldier's round base, as seen from height fromY
  // (so a blasted tunnel's floor counts, not the sand above it).
  function footprint(x, z, fromY) {
    let h = terrain.heightAt(x, z, fromY);
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      h = Math.max(h, terrain.heightAt(x + Math.cos(a) * RADIUS, z + Math.sin(a) * RADIUS, fromY));
    }
    return h;
  }

  // Room for the whole soldier above a floor, under any blasted overhang.
  function fits(x, z, floor, eye) {
    return !terrain.headroom || terrain.headroom(x, z, floor + LIP * 2, floor + (eye || height) + 0.004);
  }

  pos.y = footprint(pos.x, pos.z);
  eyeY = pos.y + EYE;

  // Invisible wall at the outer edge of the frame: the soldier can stand on it but not step off.
  const LIMIT_X = SANDBOX.width / 2 + SANDBOX.wall - RADIUS;
  const LIMIT_Z = SANDBOX.depth / 2 + SANDBOX.wall - RADIUS;

  function clamp(v, limit) {
    return Math.max(-limit, Math.min(limit, v));
  }

  function tryMove(dx, dz) {
    const nx = clamp(pos.x + dx, LIMIT_X);
    const nz = clamp(pos.z + dz, LIMIT_Z);
    const h = footprint(nx, nz, pos.y);
    const len = Math.hypot(dx, dz);
    const limit = grounded ? MAX_SLOPE * len + LIP : LIP;
    if (h - pos.y > limit) return false;
    if (!fits(nx, nz, Math.max(h, pos.y))) return false;
    pos.x = nx;
    pos.z = nz;
    if (h > pos.y) pos.y = h;
    return true;
  }

  function onKey(event, down) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === " " || key === "Shift" || key === "w" || key === "a" || key === "s" || key === "d" || key === "c") {
      if (enabled) event.preventDefault();
    }
    keys[key] = down;
  }

  function onKeyDown(event) { onKey(event, true); }
  function onKeyUp(event) { onKey(event, false); }

  function clearKeys() {
    for (const key in keys) keys[key] = false;
  }

  if (!input) {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearKeys);
  }

  function look(dx, dy) {
    if (!enabled || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    // Some browsers report one huge jump as pointer lock starts or resumes.
    if (Math.abs(dx) > 300 || Math.abs(dy) > 300) return;
    yaw -= dx * LOOK_SPEED;
    pitch -= dy * LOOK_SPEED;
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
  }

  function face(nextYaw, nextPitch) {
    yaw = nextYaw;
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, nextPitch));
  }

  function kick(up, side) {
    pitch = Math.min(PITCH_LIMIT, pitch + up);
    yaw += side;
  }

  function update(dt) {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const canMove = enabled && !down;
    const forward = canMove ? (keys.w ? 1 : 0) - (keys.s ? 1 : 0) : 0;
    const side = canMove ? (keys.d ? 1 : 0) - (keys.a ? 1 : 0) : 0;
    // Stay down under a low overhang until there's room to stand.
    crouching = (canMove && !!keys.c) || (crouching && !fits(pos.x, pos.z, pos.y, EYE));
    const eye = down ? CROUCH_EYE * 0.4 : crouching ? CROUCH_EYE : EYE;
    height += (eye - height) * Math.min(1, dt * CROUCH_RATE);
    running = canMove && !!keys.Shift && forward > 0 && !crouching && !runBlocked;

    let wx = fx * forward - fz * side;
    let wz = fz * forward + fx * side;
    const wish = Math.hypot(wx, wz);
    moving = wish > 0;
    const wasGrounded = grounded;
    let moved = 0;
    if (moving) {
      const speed = (running ? RUN : crouching ? SNEAK : WALK) * (climbing ? 0.5 : 1);
      const dist = speed * dt;
      wx = (wx / wish) * dist;
      wz = (wz / wish) * dist;
      const steps = Math.max(1, Math.ceil(dist / SUBSTEP));
      for (let i = 0; i < steps; i++) {
        const sx = wx / steps;
        const sz = wz / steps;
        if (tryMove(sx, sz) || tryMove(sx, 0) || tryMove(0, sz)) moved += Math.hypot(sx, sz);
      }
    }

    // Walking forward into a face too steep to walk up starts a climb.
    // Keep climbing until the feet clear the top, then the next step lands on it.
    const ahead = footprint(pos.x + fx * 0.006, pos.z + fz * 0.006, pos.y) - pos.y;
    if (forward > 0 && (climbing ? ahead > -LIP : ahead > MAX_SLOPE * 0.006 + 0.003)) {
      climbing = true;
    } else {
      climbing = false;
    }

    if (canMove && keys[" "] && grounded && !climbing) {
      vy = JUMP_SPEED;
      grounded = false;
    }

    if (climbing) {
      vy = 0;
      pos.y += CLIMB_SPEED * dt;
    } else {
      vy -= GRAVITY * dt;
      pos.y += vy * dt;
    }
    // Bump the head on a blasted overhang.
    if ((vy > 0 || climbing) && !fits(pos.x, pos.z, pos.y)) {
      pos.y -= climbing ? CLIMB_SPEED * dt : vy * dt;
      vy = 0;
      climbing = false;
    }

    const ground = footprint(pos.x, pos.z, pos.y);
    if (pos.y <= ground) {
      pos.y = ground;
      if (vy < 0) vy = 0;
      grounded = true;
    } else if (wasGrounded && vy <= 0 && !climbing && pos.y - ground <= MAX_SLOPE * moved + 0.002) {
      pos.y = ground;
      vy = 0;
      grounded = true;
    } else {
      grounded = false;
    }
    if (climbing) grounded = false;

    if (grounded && moving) bob += dt * (running ? 15 : crouching ? 7 : 10);
    const sway = grounded && moving ? Math.sin(bob) * 0.0011 * (running ? 1.4 : crouching ? 0.6 : 1) : 0;
    const target = pos.y + height + sway;
    eyeY = target > eyeY ? eyeY + (target - eyeY) * Math.min(1, dt * 22) : target;

    if (down) {
      // Step back so the fallen body is in view.
      camera.position.set(pos.x + Math.sin(yaw) * 0.09, pos.y + EYE * 0.62, pos.z + Math.cos(yaw) * 0.09);
    } else {
      camera.position.set(pos.x, eyeY, pos.z);
    }
    camera.rotation.set(pitch, yaw, 0);
  }

  function setEnabled(next) {
    enabled = !!next;
    if (!enabled) clearKeys();
  }

  function state() {
    return { grounded: grounded, climbing: climbing, running: running, crouching: crouching, moving: moving, bob: bob, down: down };
  }

  function setDown(next) {
    const was = down;
    down = !!next;
    // Tip the view down so the pull-back shows the fallen body.
    if (down && !was) pitch = Math.min(pitch, -0.55);
  }

  function setRunBlocked(next) {
    runBlocked = !!next;
    if (runBlocked) running = false;
  }

  // Back on its feet at a spawn point.
  function teleport(spot) {
    pos.x = spot.x;
    pos.z = spot.z;
    pos.y = footprint(pos.x, pos.z);
    vy = 0;
    climbing = false;
    eyeY = pos.y + height;
    if (Number.isFinite(spot.yaw)) yaw = spot.yaw;
  }

  function dispose() {
    if (input) return;
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", clearKeys);
  }

  return { update: update, look: look, face: face, kick: kick, setEnabled: setEnabled, setDown: setDown, setRunBlocked: setRunBlocked, teleport: teleport, state: state, dispose: dispose, position: pos };
}
