import { PIECE_SIZE } from "../build/bucket.js?v=pk101";
import { SANDBOX } from "../build/sandbox.js?v=flag52";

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
  // Debug spectator: the camera floats free of the soldier's body.
  let spectating = false;
  let autocam = false;
  const spec = { x: 0, y: 0, z: 0 };
  const FLY = 0.42;
  const SPEC_PAD = 0.01;
  const SPEC_CEILING = 1.25;
  const SPEC_STEP = 0.006;
  const SPEC_LIMIT_X = SANDBOX.width / 2 - SPEC_PAD;
  const SPEC_LIMIT_Z = SANDBOX.depth / 2 - SPEC_PAD;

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

  function specFloor(x, y, z) {
    const from = y + SPEC_PAD;
    let h = terrain.heightAt(x, z, from);
    h = Math.max(h, terrain.heightAt(x + SPEC_PAD, z, from));
    h = Math.max(h, terrain.heightAt(x - SPEC_PAD, z, from));
    h = Math.max(h, terrain.heightAt(x, z + SPEC_PAD, from));
    h = Math.max(h, terrain.heightAt(x, z - SPEC_PAD, from));
    return h;
  }

  function specBlocked(x, y, z) {
    if (Math.abs(x) > SPEC_LIMIT_X || Math.abs(z) > SPEC_LIMIT_Z) return true;
    if (y > SPEC_CEILING) return true;
    if (specFloor(x, y, z) > y - SPEC_PAD) return true;
    if (terrain.headroom && !terrain.headroom(x, z, y - SPEC_PAD, y + SPEC_PAD)) return true;
    return false;
  }

  function holdSpectate() {
    spec.x = clamp(spec.x, SPEC_LIMIT_X);
    spec.z = clamp(spec.z, SPEC_LIMIT_Z);
    spec.y = Math.min(SPEC_CEILING, spec.y);
    const floor = specFloor(spec.x, spec.y, spec.z) + SPEC_PAD;
    if (spec.y < floor) spec.y = Math.min(SPEC_CEILING, floor);
    let guard = 0;
    while (specBlocked(spec.x, spec.y, spec.z) && spec.y < SPEC_CEILING && guard < 80) {
      spec.y = Math.min(SPEC_CEILING, spec.y + SPEC_STEP);
      guard += 1;
    }
    camera.position.set(spec.x, spec.y, spec.z);
  }

  function moveSpectate(dx, dy, dz) {
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.max(1, Math.ceil(dist / SPEC_STEP));
    const sx = dx / steps;
    const sy = dy / steps;
    const sz = dz / steps;
    for (let i = 0; i < steps; i++) {
      if (!specBlocked(spec.x + sx, spec.y + sy, spec.z + sz)) {
        spec.x += sx;
        spec.y += sy;
        spec.z += sz;
        continue;
      }
      if (sx && !specBlocked(spec.x + sx, spec.y, spec.z)) spec.x += sx;
      if (sz && !specBlocked(spec.x, spec.y, spec.z + sz)) spec.z += sz;
      if (sy && !specBlocked(spec.x, spec.y + sy, spec.z)) spec.y += sy;
    }
    holdSpectate();
  }

  function update(dt) {
    if (spectating) {
      if (autocam) return;
      // Same fly keys as build mode: WASD on the flat, Space up, Shift down.
      const canFly = enabled;
      const forward = canFly ? (keys.w ? 1 : 0) - (keys.s ? 1 : 0) : 0;
      const side = canFly ? (keys.d ? 1 : 0) - (keys.a ? 1 : 0) : 0;
      const lift = canFly ? (keys[" "] ? 1 : 0) - (keys.Shift ? 1 : 0) : 0;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      let mx = fx * forward + rx * side;
      let my = lift;
      let mz = fz * forward + rz * side;
      const len = Math.hypot(mx, my, mz);
      if (len > 1e-6) {
        const speed = FLY * dt;
        moveSpectate((mx / len) * speed, (my / len) * speed, (mz / len) * speed);
      } else {
        holdSpectate();
      }
      camera.rotation.set(pitch, yaw, 0);
      return;
    }
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const canMove = enabled && !down;
    const forward = canMove ? (keys.w ? 1 : 0) - (keys.s ? 1 : 0) : 0;
    const side = canMove ? (keys.d ? 1 : 0) - (keys.a ? 1 : 0) : 0;
    // Stay down under a low overhang until there's room to stand.
    crouching = (canMove && !!keys.c) || (crouching && !fits(pos.x, pos.z, pos.y, EYE));
    const eye = down ? CROUCH_EYE * 0.4 : crouching ? CROUCH_EYE : EYE;
    height += (eye - height) * Math.min(1, dt * CROUCH_RATE);

    // Shift sprints only while moving forward.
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
      climbing = !terrain.canClimb || terrain.canClimb(pos.x, pos.z, pos.y);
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
    return { grounded: grounded, climbing: climbing, running: running, crouching: crouching, moving: moving, bob: bob, down: down, spectating: spectating };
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

  function setSpectate(next) {
    const on = !!next;
    if (on && !spectating) {
      spec.x = camera.position.x;
      spec.y = camera.position.y;
      spec.z = camera.position.z;
      holdSpectate();
    }
    spectating = on;
    if (!spectating) {
      autocam = false;
      eyeY = pos.y + height;
    }
  }

  function setAutocam(next) {
    const on = !!next && spectating;
    if (autocam && !on) {
      spec.x = camera.position.x;
      spec.y = camera.position.y;
      spec.z = camera.position.z;
      yaw = camera.rotation.y;
      pitch = camera.rotation.x;
      holdSpectate();
    }
    autocam = on;
  }

  function wantsFly() {
    return !!(keys.w || keys.a || keys.s || keys.d || keys[" "] || keys.Shift);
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

  return { update: update, look: look, face: face, kick: kick, setEnabled: setEnabled, setDown: setDown, setRunBlocked: setRunBlocked, setSpectate: setSpectate, setAutocam: setAutocam, holdSpectate: holdSpectate, wantsFly: wantsFly, teleport: teleport, state: state, dispose: dispose, position: pos };
}
