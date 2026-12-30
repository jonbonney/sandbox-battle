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
const TEAM_STORE = "sandbox-battle.ctfTeamSize";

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
  if (battle && battle.setSpectate) battle.setSpectate(false);
  battle = null;
  debugColor = "";
}

export function debugTeamInfo() {
  if (!battle || !battle.teamInfo) return null;
  return battle.teamInfo();
}

export function savedTeamSize() {
  try {
    const saved = Math.floor(Number(localStorage.getItem(TEAM_STORE)));
    if (!isFinite(saved) || saved < 1) return 0;
    return Math.min(50, saved);
  } catch (err) {
    return 0;
  }
}

function saveTeamSize(size) {
  try {
    localStorage.setItem(TEAM_STORE, String(size));
  } catch (err) {
    // Private mode can refuse storage; the match still uses the size for this visit.
  }
}

export function setDebugTeamSize(size) {
  if (!battle || !battle.setTeamSize) return null;
  const applied = battle.setTeamSize(size);
  const info = battle.teamInfo && battle.teamInfo();
  if (info && info.host && applied != null) saveTeamSize(applied);
  return applied;
}

export function debugSpectateInfo() {
  if (!battle || !battle.spectateInfo) return null;
  return battle.spectateInfo();
}

export function setDebugSpectate(on) {
  if (!battle || !battle.setSpectate) return false;
  return battle.setSpectate(on);
}
