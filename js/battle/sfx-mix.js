// Live SFX mix for the debug panel. Values stay in this browser.
const KEY = "sandbox-battle.sfx-mix";

export const SFX_BUSES = [
  { key: "master", label: "Master" },
  { key: "footsteps", label: "Footsteps" },
  { key: "guns", label: "Guns" },
  { key: "explosions", label: "Explosions" },
  { key: "impacts", label: "Impacts" },
  { key: "insects", label: "Insects" },
  { key: "reloads", label: "Reloads" },
  { key: "hurt", label: "Hurt" },
  { key: "stingers", label: "Match cues" }
];

export const SFX_FOOT_MATERIALS = [
  { key: "footSand", label: "Sand", material: "sand" },
  { key: "footCastle", label: "Castle", material: "castle" },
  { key: "footWood", label: "Wood", material: "wood" },
  { key: "footStick", label: "Stick", material: "stick" },
  { key: "footPlastic", label: "Plastic", material: "plastic" },
  { key: "footMetal", label: "Metal", material: "metal" },
  { key: "footStone", label: "Stone", material: "stone" },
  { key: "footGrass", label: "Grass", material: "grass" }
];

export const SFX_FOOT_MAX = { key: "footMaxDist", label: "Max distance", min: 0.4, max: 6, step: 0.05, fallback: 1.6 };
export const SFX_FOOT_SELF = { key: "footSelf", label: "Own steps" };

const DEFAULTS = {
  master: 1,
  footsteps: 0.44,
  guns: 1.26,
  explosions: 1.37,
  impacts: 1.13,
  insects: 1,
  reloads: 1,
  hurt: 1,
  stingers: 1,
  footSand: 0.21,
  footCastle: 0.35,
  footWood: 0.35,
  footStick: 0.31,
  footPlastic: 0.45,
  footMetal: 0.37,
  footStone: 0.35,
  footGrass: 0.29,
  footMaxDist: 1.6,
  footSelf: 0.8
};
const LIMITS = {};
SFX_BUSES.forEach(function (bus) {
  LIMITS[bus.key] = { min: 0, max: 1.5, fallback: DEFAULTS[bus.key] };
});
SFX_FOOT_MATERIALS.forEach(function (row) {
  LIMITS[row.key] = { min: 0, max: 1.5, fallback: DEFAULTS[row.key] };
});
LIMITS[SFX_FOOT_MAX.key] = { min: SFX_FOOT_MAX.min, max: SFX_FOOT_MAX.max, fallback: SFX_FOOT_MAX.fallback };
LIMITS[SFX_FOOT_SELF.key] = { min: 0, max: 1.5, fallback: DEFAULTS[SFX_FOOT_SELF.key] };

const MATERIAL_KEY = {
  sand: "footSand",
  castle: "footCastle",
  wood: "footWood",
  stick: "footStick",
  plastic: "footPlastic",
  metal: "footMetal",
  stone: "footStone",
  grass: "footGrass"
};

let mix = read();
const listeners = [];

function clamp(key, value) {
  const limit = LIMITS[key] || { min: 0, max: 1.5, fallback: 1 };
  const n = Number(value);
  if (!isFinite(n)) return limit.fallback;
  return Math.max(limit.min, Math.min(limit.max, n));
}

function read() {
  const next = {};
  Object.keys(DEFAULTS).forEach(function (key) { next[key] = DEFAULTS[key]; });
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && typeof saved === "object") {
      Object.keys(DEFAULTS).forEach(function (key) {
        if (saved[key] != null) next[key] = clamp(key, saved[key]);
      });
      // The first Own steps default was 50%. Lift that saved default to 80% once.
      if (saved.footSelf === 0.5 && localStorage.getItem(KEY + ".footSelf80") !== "1") {
        next.footSelf = 0.8;
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
          localStorage.setItem(KEY + ".footSelf80", "1");
        } catch (err) {}
      }
    }
  } catch (err) {}
  return next;
}

function write() {
  try { localStorage.setItem(KEY, JSON.stringify(mix)); } catch (err) {}
}

function notify() {
  listeners.forEach(function (fn) { fn(mix); });
}

export function sfxMixSnapshot() {
  const next = {};
  Object.keys(DEFAULTS).forEach(function (key) { next[key] = mix[key]; });
  return next;
}

export function sfxLevel(key) {
  return mix[key] == null ? 1 : mix[key];
}

export function sfxMaterialLevel(material) {
  return sfxLevel(MATERIAL_KEY[material] || "footSand");
}

export function setSfxMix(key, value) {
  if (DEFAULTS[key] == null) return mix[key];
  mix[key] = clamp(key, value);
  write();
  notify();
  return mix[key];
}

export function resetSfxMix() {
  Object.keys(DEFAULTS).forEach(function (key) { mix[key] = DEFAULTS[key]; });
  write();
  notify();
}

export function onSfxMix(fn) {
  listeners.push(fn);
  return function () {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}
