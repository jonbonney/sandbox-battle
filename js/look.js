// The player's avatar colors, kept between visits and shared with teammates.
export const LOOK_KEY = "sandbox-battle.look";

export const LOOK_PARTS = [
  { key: "shirt", label: "Shirt", colors: ["#18a89f", "#3f7de0", "#e5483b", "#3fae4f", "#f2b631", "#8e5bd6", "#ff7ab6", "#ff8a2a", "#f4f1ea", "#2b2f36"] },
  { key: "pants", label: "Pants", colors: ["#254567", "#2b2f36", "#5b6b3a", "#8a6a45", "#c9c2b2", "#6a3d2a", "#3f7de0", "#b0302a"] },
  { key: "cap", label: "Cap & shoes", colors: ["#ef4933", "#3f7de0", "#3fae4f", "#f2b631", "#8e5bd6", "#ff7ab6", "#f4f1ea", "#2b2f36"] },
  { key: "pack", label: "Backpack", colors: ["#efa32b", "#6b8f3a", "#3f7de0", "#e5483b", "#8a6a45", "#2b2f36"] },
  { key: "skin", label: "Skin", colors: ["#ffba85", "#ffd7b5", "#e8a272", "#c98552", "#a0663f", "#6e4329"] },
  { key: "hair", label: "Hair", colors: ["#542f28", "#2a1d18", "#8a5a32", "#d9a05b", "#f3d98a", "#b5392a", "#9aa0a6", "#f4f1ea"] }
];

export const DEFAULT_LOOK = LOOK_PARTS.reduce(function (look, part) {
  look[part.key] = part.colors[0];
  return look;
}, {});

const HEX = /^#[0-9a-f]{6}$/i;

// Only known parts, only #rrggbb colors; anything else falls back to the default.
export function cleanLook(look) {
  const out = {};
  LOOK_PARTS.forEach(function (part) {
    const color = look && look[part.key];
    out[part.key] = typeof color === "string" && HEX.test(color) ? color.toLowerCase() : DEFAULT_LOOK[part.key];
  });
  return out;
}

export function loadLook() {
  try {
    return cleanLook(JSON.parse(localStorage.getItem(LOOK_KEY) || "null"));
  } catch (err) {
    return cleanLook(null);
  }
}

export function saveLook(look) {
  const clean = cleanLook(look);
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(clean));
  } catch (err) {
    // Storage can be blocked; the look just won't be remembered.
  }
  return clean;
}

export function randomLook() {
  const out = {};
  LOOK_PARTS.forEach(function (part) {
    out[part.key] = part.colors[Math.floor(Math.random() * part.colors.length)];
  });
  return out;
}
