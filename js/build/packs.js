// Build packs: sets of toys to build with. Everyone has the Basic Pack; other
// packs are unlocked (one day, bought) and add their items to the inventory.
export const PACKS = [
  {
    id: "basic",
    name: "Basic Pack",
    blurb: "The sand bucket and yard toys every kid starts with."
  },
  {
    id: "dungeon",
    name: "Dungeon Pack",
    blurb: "A grey plastic castle playset with the glow-in-the-dark dungeon add-on."
  },
  {
    id: "western",
    name: "Wild West Pack",
    blurb: "A dime-store cowboy town of painted wood and tin, cactus included."
  },
  {
    id: "space",
    name: "Space Invaders Pack",
    blurb: "Tin flying saucers and glow-in-the-dark moon base pieces from the cereal box."
  },
  {
    id: "army",
    name: "Army Men Pack",
    blurb: "The green plastic soldiers’ bucket of sandbags, wire and lookout towers."
  }
];

// hint: how to use it, shown while it's in hand (the slot key is added after).
export const ITEMS = [
  { id: "tower", name: "Tower", pack: "basic", hint: "click or drag on the sand" },
  { id: "wall", name: "Wall", pack: "basic", hint: "click or drag on the sand" },
  { id: "ramp", name: "Ramp", pack: "basic", hint: "slopes up away from you to wall height" },
  { id: "hill", name: "Hill", pack: "basic", hint: "scroll to change height · click or drag on the sand" },
  { id: "raise", name: "Raise", pack: "basic", hint: "scroll to change circle size · click or hold to raise the sand · drag to sculpt a hill" },
  { id: "lower", name: "Lower", pack: "basic", hint: "scroll to change circle size · click or hold to lower the sand · drag to sculpt a valley" },
  { id: "flatten", name: "Flatten", pack: "basic", hint: "scroll to change circle size · click or hold to level the sand to the center of the circle" },
  { id: "fence", name: "Fence", pack: "basic", hint: "R rotates 45° · click to place or drag along the fence to extend" },
  { id: "npc", name: "NPC", pack: "basic", hint: "click to place a standing figure · R rotates 45°" },
  { id: "hut", name: "Hut", pack: "basic", hint: "door faces you · R rotates 45° · click to place" },
  { id: "bridge", name: "Bridge", pack: "basic", hint: "drag from one spot to another to span it · ends land on towers, walls and hills" },
  { id: "dungeon-wall", name: "Stone wall", pack: "dungeon", hint: "R rotates 45° · click to place · climb it with the stairs" },
  { id: "dungeon-gate", name: "Gatehouse", pack: "dungeon", hint: "walk-through arch facing you · R rotates 45° · click to place" },
  { id: "dungeon-stairs", name: "Stairs", pack: "dungeon", hint: "climb away from you to wall height · R rotates 45° · click to place" },
  { id: "dungeon-cell", name: "Cell", pack: "dungeon", hint: "open door faces you · R rotates 45° · click to place" },
  { id: "dungeon-torch", name: "Torch", pack: "dungeon", hint: "click to place a glowing torch pillar" },
  { id: "dungeon-throne", name: "Throne", pack: "dungeon", hint: "faces you · R rotates 45° · click to place" },
  { id: "dungeon-chest", name: "Chest", pack: "dungeon", hint: "faces you · R rotates 45° · click to place" },
  { id: "western-saloon", name: "Saloon", pack: "western", hint: "walk in through the swinging doors, then take the stairs · R rotates 45° · click to place" },
  { id: "western-tower", name: "Water tower", pack: "western", hint: "walk under the tank · R rotates 45° · click to place" },
  { id: "western-cactus", name: "Cactus", pack: "western", hint: "R rotates 45° · click to place" },
  { id: "western-wagon", name: "Covered wagon", pack: "western", hint: "faces you · R rotates 45° · click to place" },
  { id: "western-hay", name: "Hay bales", pack: "western", hint: "stack of cover to hide behind · R rotates 45° · click to place" },
  { id: "western-fence", name: "Ranch fence", pack: "western", hint: "R rotates 45° · click to place" },
  { id: "western-mine", name: "Mine entrance", pack: "western", hint: "tunnel opens toward you · R rotates 45° · click to place" },
  { id: "western-sheriff", name: "Sheriff's office", pack: "western", hint: "door faces you · stairs lead to the rooms upstairs · R rotates 45° · click to place" },
  { id: "western-store", name: "General store", pack: "western", hint: "door faces you · stairs lead to the rooms upstairs · R rotates 45° · click to place" },
  { id: "western-bank", name: "Bank", pack: "western", hint: "door faces you between the columns · stairs lead upstairs · R rotates 45° · click to place" },
  { id: "western-chapel", name: "Chapel", pack: "western", hint: "walk in through the double doors · R rotates 45° · click to place" },
  { id: "space-saucer", name: "Flying saucer", pack: "space", hint: "walk under it on its tripod legs · click to place" },
  { id: "space-rocket", name: "Rocket", pack: "space", hint: "click to place a rocket on its launch pad" },
  { id: "space-dome", name: "Moon base", pack: "space", hint: "airlock faces you · climb onto the roof · R rotates 45° · click to place" },
  { id: "space-dish", name: "Radar dish", pack: "space", hint: "tilts toward you · R rotates 45° · click to place" },
  { id: "space-turret", name: "Ray turret", pack: "space", hint: "barrel faces you · R rotates 45° · click to place" },
  { id: "space-rocks", name: "Moon rocks", pack: "space", hint: "glowing crystal cover · R rotates 45° · click to place" },
  { id: "space-pods", name: "Alien pods", pack: "space", hint: "R rotates 45° · click to place" },
  { id: "army-sandbags", name: "Sandbags", pack: "army", hint: "chest-high cover to shoot over · R rotates 45° · click to place" },
  { id: "army-tower", name: "Watchtower", pack: "army", hint: "climb the ladder facing you · R rotates 45° · click to place" },
  { id: "army-bunker", name: "Bunker", pack: "army", hint: "doorway faces you · R rotates 45° · click to place" },
  { id: "army-wire", name: "Barbed wire", pack: "army", hint: "R rotates 45° · click to place" },
  { id: "army-hedgehog", name: "Tank trap", pack: "army", hint: "R rotates 45° · click to place" },
  { id: "army-tent", name: "Tent", pack: "army", hint: "doorways front and back · R rotates 45° · click to place" },
  { id: "army-jeep", name: "Jeep", pack: "army", hint: "faces you · R rotates 45° · click to place" }
];

export const HOTBAR_SIZE = 10;
// The key for each hotbar slot, left to right.
export const HOTBAR_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

const PACKS_KEY = "sandbox-battle.packs";
const HOTBAR_KEY = "sandbox-battle.hotbar";
// Unlocked for everyone for now.
const STARTER_PACKS = ["basic", "dungeon", "western", "space", "army"];
const DEFAULT_HOTBAR = ["tower", "wall", "ramp", "hill", "fence", "npc", "hut", "bridge", "dungeon-wall", "dungeon-gate"];

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (err) {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // Private mode or full storage: the change just won't last.
  }
}

export function itemById(id) {
  return ITEMS.find(function (item) { return item.id === id; }) || null;
}

export function unlockedPacks() {
  const saved = read(PACKS_KEY);
  const list = STARTER_PACKS.slice();
  if (Array.isArray(saved)) {
    saved.forEach(function (id) {
      if (list.indexOf(id) < 0 && PACKS.some(function (p) { return p.id === id; })) list.push(id);
    });
  }
  return list;
}

export function unlockPack(id) {
  const list = unlockedPacks();
  if (list.indexOf(id) < 0) list.push(id);
  write(PACKS_KEY, list);
}

export function unlockedItems() {
  const packs = unlockedPacks();
  return ITEMS.filter(function (item) { return packs.indexOf(item.pack) >= 0; });
}

// Ten slots, each an unlocked item id or null; no item twice.
export function loadHotbar() {
  const saved = read(HOTBAR_KEY);
  const source = Array.isArray(saved) ? saved : DEFAULT_HOTBAR;
  const usable = unlockedItems().map(function (item) { return item.id; });
  const slots = [];
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const id = source[i];
    slots.push(usable.indexOf(id) >= 0 && slots.indexOf(id) < 0 ? id : null);
  }
  return slots;
}

export function saveHotbar(slots) {
  write(HOTBAR_KEY, slots.slice(0, HOTBAR_SIZE));
}
