// Live first-person flag hold. The debug panel (` key) edits these while a battle is open.
export const FLAG_HOLD_DEFAULTS = {
  x: -0.11,
  y: -0.27,
  z: -0.34,
  rotX: 0,
  rotY: -0.49,
  rotZ: -0.68,
  scale: 9,
  clothYaw: 0.06
};

const STORE = "sandbox-battle.flagHold2";

export const FLAG_HOLD = Object.assign({}, FLAG_HOLD_DEFAULTS);

let battle = null;
let debugColor = "";

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    if (!saved || typeof saved !== "object") return;
    Object.keys(FLAG_HOLD_DEFAULTS).forEach(function (key) {
      if (typeof saved[key] === "number" && isFinite(saved[key])) FLAG_HOLD[key] = saved[key];
    });
  } catch (err) {
    // Ignore a bad saved pose and keep the defaults.
  }
}

function saveHold() {
  try {
    localStorage.setItem(STORE, JSON.stringify(FLAG_HOLD));
  } catch (err) {
    // Private mode can refuse storage; the sliders still work for this visit.
  }
}

loadSaved();

export function flagHoldSnapshot() {
  return Object.assign({}, FLAG_HOLD);
}

export function setFlagHold(key, value) {
  if (!(key in FLAG_HOLD)) return;
  const next = Number(value);
  if (!isFinite(next)) return;
  FLAG_HOLD[key] = next;
  saveHold();
}

export function resetFlagHold() {
  Object.assign(FLAG_HOLD, FLAG_HOLD_DEFAULTS);
  saveHold();
}

export function debugHoldColor() {
  return debugColor;
}

export function setDebugHold(color) {
  debugColor = color || "";
  if (battle) battle.hold(debugColor);
}

export function bindFlagBattle(api) {
  battle = api;
  if (debugColor && battle) battle.hold(debugColor);
}

export function unbindFlagBattle() {
  battle = null;
  debugColor = "";
}

export function debugTeamInfo() {
  if (!battle || !battle.teamInfo) return null;
  return battle.teamInfo();
}

export function setDebugTeamSize(size) {
  if (!battle || !battle.setTeamSize) return null;
  return battle.setTeamSize(size);
}
