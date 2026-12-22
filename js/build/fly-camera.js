import * as THREE from "three";

const LOOK_SPEED = 0.0022;
const MOVE_SPEED = 1.7;
const PITCH_LIMIT = 1.35;

export function createFlyCamera(camera, canvas) {
  const keys = Object.create(null);
  let yaw = 0;
  let pitch = -0.55;
  let locked = false;
  let dragging = false;

  camera.position.set(0.15, 1.45, 2.55);
  camera.rotation.order = "YXZ";

  function applyLook() {
    pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
  }

  function onKey(event, down) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === " " || key === "Shift" || key === "w" || key === "a" || key === "s" || key === "d") {
      event.preventDefault();
    }
    keys[key] = down;
  }

  function onKeyDown(event) { onKey(event, true); }
  function onKeyUp(event) { onKey(event, false); }

  function onBlur() {
    for (const key in keys) keys[key] = false;
    endDrag();
  }

  function onMouseMove(event) {
    if (!locked && !dragging) return;
    if (!Number.isFinite(event.movementX) || !Number.isFinite(event.movementY)) return;
    // Some browsers report one huge jump as the lock kicks in.
    if (Math.abs(event.movementX) > 300 || Math.abs(event.movementY) > 300) return;
    yaw -= event.movementX * LOOK_SPEED;
    pitch -= event.movementY * LOOK_SPEED;
    applyLook();
  }

  function lockMouse() {
    try {
      const request = canvas.requestPointerLock();
      if (request && request.catch) request.catch(function () {});
    } catch (err) {
      // Pointer capture below still keeps the drag going without a lock.
    }
  }

  function endDrag() {
    dragging = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function onPointerDown(event) {
    if (event.button === 2) {
      dragging = true;
      lockMouse();
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (err) {
        // Ignore capture failures so looking around cannot throw out of the input handler.
      }
    }
  }

  // While locked, the button release can arrive on the document rather than the canvas.
  function onMouseUp(event) {
    if (event.button === 2) endDrag();
  }

  function onPointerCancel() {
    if (!locked) dragging = false;
  }

  function onLockChange() {
    const wasLocked = locked;
    locked = document.pointerLockElement === canvas;
    canvas.classList.toggle("is-looking", locked);
    // Esc or a lost lock mid-drag ends the drag too.
    if (wasLocked && !locked) dragging = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("mouseup", onMouseUp);
  document.addEventListener("pointerlockchange", onLockChange);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointercancel", onPointerCancel);
  canvas.addEventListener("lostpointercapture", onPointerCancel);
  canvas.addEventListener("contextmenu", onContextMenu);

  applyLook();

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const move = new THREE.Vector3();

  function update(dt) {
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
    forward.normalize();
    right.crossVectors(forward, up).normalize();

    move.set(0, 0, 0);
    if (keys.w) move.add(forward);
    if (keys.s) move.sub(forward);
    if (keys.d) move.add(right);
    if (keys.a) move.sub(right);
    if (keys[" "]) move.y += 1;
    if (keys.Shift) move.y -= 1;

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(MOVE_SPEED * dt);
      camera.position.add(move);
    }

    camera.position.x = Math.max(-4.2, Math.min(4.2, camera.position.x));
    camera.position.z = Math.max(-4.2, Math.min(4.2, camera.position.z));
    camera.position.y = Math.max(0.32, Math.min(4.8, camera.position.y));
  }

  function isLocked() {
    return locked;
  }

  function dispose() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", onMouseUp);
    document.removeEventListener("pointerlockchange", onLockChange);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointercancel", onPointerCancel);
    canvas.removeEventListener("lostpointercapture", onPointerCancel);
    canvas.removeEventListener("contextmenu", onContextMenu);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function isDragging() {
    return dragging || locked;
  }

  return { update: update, dispose: dispose, isLocked: isLocked, isDragging: isDragging };
}
