// Pre-match loadout. Saved in this browser and used as the match kit.
const KEY = "sandbox-battle.loadout";

export const WEAPON_IDS = ["mg", "shotgun", "rocket", "ray", "bat", "medkit", "frag", "smoke"];

export const LOADOUT_ITEMS = {
  mg: { id: "mg", name: "Machine gun" },
  shotgun: { id: "shotgun", name: "Shotgun" },
  rocket: { id: "rocket", name: "Rocket launcher" },
  ray: { id: "ray", name: "Ray gun" },
  bat: { id: "bat", name: "Bat" },
  medkit: { id: "medkit", name: "Medkit" },
  frag: { id: "frag", name: "Frag grenade" },
  smoke: { id: "smoke", name: "Smoke grenade" }
};

export const LOADOUT_SLOTS = [
  { key: "primary", label: "Primary", options: ["mg", "shotgun", "rocket", "ray"] },
  { key: "secondary", label: "Secondary", options: ["mg", "shotgun", "rocket", "ray"] },
  { key: "melee", label: "Melee", options: ["bat"] },
  { key: "gear", label: "Gear", options: ["medkit"] },
  { key: "throwable", label: "Throwable", options: ["frag", "smoke"] }
];

const DEFAULTS = {
  primary: "mg",
  secondary: "shotgun",
  melee: "bat",
  gear: "medkit",
  throwable: "frag"
};

function slotOf(key) {
  return LOADOUT_SLOTS.find(function (slot) { return slot.key === key; });
}

export function cleanLoadout(raw) {
  const next = {};
  LOADOUT_SLOTS.forEach(function (slot) {
    const id = raw && raw[slot.key];
    next[slot.key] = slot.options.indexOf(id) >= 0 ? id : DEFAULTS[slot.key];
  });
  return next;
}

export function loadLoadout() {
  try {
    return cleanLoadout(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch (err) {
    return cleanLoadout(null);
  }
}

export function saveLoadout(loadout) {
  const clean = cleanLoadout(loadout);
  try {
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch (err) {
    // Storage can be blocked; the picks still last for this visit.
  }
  return clean;
}

// Primary and secondary stay different guns. Taking the other slot's gun swaps them.
export function equipLoadout(loadout, slot, id) {
  const next = Object.assign({}, loadout);
  if (slot === "primary" && id === next.secondary) {
    next.secondary = next.primary;
    next.primary = id;
  } else if (slot === "secondary" && id === next.primary) {
    next.primary = next.secondary;
    next.secondary = id;
  } else {
    next[slot] = id;
  }
  return saveLoadout(next);
}

export function itemName(id) {
  return (LOADOUT_ITEMS[id] && LOADOUT_ITEMS[id].name) || id;
}

export function kitOf(loadout) {
  const clean = cleanLoadout(loadout);
  return [clean.primary, clean.secondary, clean.melee, clean.gear, clean.throwable];
}

export function weaponIndex(id) {
  return WEAPON_IDS.indexOf(id);
}

export function randomLoadout() {
  const guns = LOADOUT_SLOTS[0].options;
  const primary = guns[Math.floor(Math.random() * guns.length)];
  const others = guns.filter(function (id) { return id !== primary; });
  const secondary = others[Math.floor(Math.random() * others.length)];
  const throws = LOADOUT_SLOTS[4].options;
  return cleanLoadout({
    primary: primary,
    secondary: secondary,
    melee: "bat",
    gear: "medkit",
    throwable: throws[Math.floor(Math.random() * throws.length)]
  });
}

export function slotOptions(key) {
  const slot = slotOf(key);
  return slot ? slot.options.slice() : [];
}
