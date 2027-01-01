// The player's avatar colors, kept between visits and shared with teammates.
export const LOOK_KEY = "sandbox-battle.look";

export const LOOK_PARTS = [
  { key: "shirt", label: "Shirt", colors: ["#18a89f", "#3f7de0", "#e5483b", "#3fae4f", "#f2b631", "#8e5bd6", "#ff7ab6", "#ff8a2a", "#f4f1ea", "#2b2f36"] },
  { key: "pants", label: "Pants", colors: ["#254567", "#2b2f36", "#5b6b3a", "#8a6a45", "#c9c2b2", "#6a3d2a", "#3f7de0", "#b0302a"] },
  { key: "cap", label: "Hat", colors: ["#ef4933", "#3f7de0", "#3fae4f", "#f2b631", "#8e5bd6", "#ff7ab6", "#f4f1ea", "#2b2f36"] },
  { key: "shoes", label: "Shoes", colors: ["#ef4933", "#3f7de0", "#3fae4f", "#f2b631", "#8e5bd6", "#ff7ab6", "#f4f1ea", "#2b2f36"] },
  { key: "pack", label: "Backpack", colors: ["#efa32b", "#6b8f3a", "#3f7de0", "#e5483b", "#8a6a45", "#2b2f36"] },
  { key: "skin", label: "Skin", colors: ["#ffba85", "#ffd7b5", "#e8a272", "#c98552", "#a0663f", "#6e4329"] },
  { key: "hair", label: "Hair", colors: ["#542f28", "#2a1d18", "#8a5a32", "#d9a05b", "#f3d98a", "#b5392a", "#9aa0a6", "#f4f1ea"] }
];

// Headwear. The bucket is a plastic sand pail worn upside down.
export const HATS = [
  { id: "cap", label: "Cap" },
  { id: "bucket", label: "Bucket" },
  { id: "cowboy", label: "Cowboy" },
  { id: "alien", label: "Alien eyes" },
  { id: "crown", label: "Crown" }
];

// What the avatar holds on the main menu, by arsenal weapon id.
export const GUNS = [
  { id: "mg", label: "Machine gun" },
  { id: "shotgun", label: "Shotgun" },
  { id: "rocket", label: "Rocket" },
  { id: "ray", label: "Ray gun" },
  { id: "bat", label: "Bat" },
  { id: "none", label: "None" }
];

// Classic is the built-in plastic soldier. The rest are the imported glTF bodies.
export const CHARACTERS = [
  { id: "classic", label: "Classic" },
  { id: "BlueSoldier_Female", label: "Blue Soldier Female" },
  { id: "BlueSoldier_Male", label: "Blue Soldier Male" },
  { id: "Casual_Female", label: "Casual Female" },
  { id: "Casual_Male", label: "Casual Male" },
  { id: "Casual2_Female", label: "Casual 2 Female" },
  { id: "Casual2_Male", label: "Casual 2 Male" },
  { id: "Casual3_Female", label: "Casual 3 Female" },
  { id: "Casual3_Male", label: "Casual 3 Male" },
  { id: "Chef_Hat", label: "Chef Hat" },
  { id: "Chef_Male", label: "Chef Male" },
  { id: "Cowboy_Female", label: "Cowboy Female" },
  { id: "Cowboy_Hair", label: "Cowboy Hair" },
  { id: "Doctor_Female_Old", label: "Doctor Female Old" },
  { id: "Doctor_Female_Young", label: "Doctor Female Young" },
  { id: "Doctor_Male_Old", label: "Doctor Male Old" },
  { id: "Elf", label: "Elf" },
  { id: "Kimono_Female", label: "Kimono Female" },
  { id: "Ninja_Male", label: "Ninja Male" },
  { id: "OldClassy_Female", label: "Old Classy Female" },
  { id: "Viking_Female", label: "Viking Female" },
  { id: "Worker_Male", label: "Worker Male" },
  { id: "Zombie_Female", label: "Zombie Female" },
  { id: "Casual_Bald", label: "Casual Bald" },
  { id: "Chef_Female", label: "Chef Female" },
  { id: "Cow", label: "Cow" },
  { id: "Cowboy_Male", label: "Cowboy Male" },
  { id: "Doctor_Male_Young", label: "Doctor Male Young" },
  { id: "Goblin_Female", label: "Goblin Female" },
  { id: "Goblin_Male", label: "Goblin Male" },
  { id: "Kimono_Male", label: "Kimono Male" },
  { id: "Knight_Golden_Female", label: "Knight Golden Female" },
  { id: "Knight_Golden_Male", label: "Knight Golden Male" },
  { id: "Knight_Male", label: "Knight Male" },
  { id: "Ninja_Female", label: "Ninja Female" },
  { id: "Ninja_Male_Hair", label: "Ninja Male Hair" },
  { id: "Ninja_Sand", label: "Ninja Sand" },
  { id: "Ninja_Sand_Female", label: "Ninja Sand Female" },
  { id: "OldClassy_Male", label: "Old Classy Male" },
  { id: "Pirate_Female", label: "Pirate Female" },
  { id: "Pirate_Male", label: "Pirate Male" },
  { id: "Pug", label: "Pug" },
  { id: "Soldier_Female", label: "Soldier Female" },
  { id: "Soldier_Male", label: "Soldier Male" },
  { id: "Suit_Female", label: "Suit Female" },
  { id: "Suit_Male", label: "Suit Male" },
  { id: "Viking_Male", label: "Viking Male" },
  { id: "VikingHelmet", label: "Viking Helmet" },
  { id: "Witch", label: "Witch" },
  { id: "Wizard", label: "Wizard" },
  { id: "Worker_Female", label: "Worker Female" },
  { id: "Zombie_Male", label: "Zombie Male" },
  { id: "BaseCharacter", label: "Base Character" }
];

export const DEFAULT_LOOK = LOOK_PARTS.reduce(function (look, part) {
  look[part.key] = part.colors[0];
  return look;
}, { gun: GUNS[0].id, hat: HATS[0].id, body: "classic" });

const HEX = /^#[0-9a-f]{6}$/i;

// Only known parts, only #rrggbb colors, only known guns, hats, and bodies; anything else falls back to the default.
export function cleanLook(look) {
  const out = {};
  LOOK_PARTS.forEach(function (part) {
    const color = look && look[part.key];
    out[part.key] = typeof color === "string" && HEX.test(color) ? color.toLowerCase() : DEFAULT_LOOK[part.key];
  });
  const gun = look && look.gun;
  out.gun = GUNS.some(function (g) { return g.id === gun; }) ? gun : DEFAULT_LOOK.gun;
  const hat = look && look.hat;
  out.hat = HATS.some(function (h) { return h.id === hat; }) ? hat : DEFAULT_LOOK.hat;
  const body = look && look.body;
  out.body = CHARACTERS.some(function (c) { return c.id === body; }) ? body : DEFAULT_LOOK.body;
  // Older looks stored one color for both. Keep those shoes matching the hat
  // until a shoe color is chosen.
  const shoes = look && look.shoes;
  if (!(typeof shoes === "string" && HEX.test(shoes))) out.shoes = out.cap;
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
  const out = { gun: DEFAULT_LOOK.gun, hat: HATS[Math.floor(Math.random() * HATS.length)].id, body: DEFAULT_LOOK.body };
  LOOK_PARTS.forEach(function (part) {
    out[part.key] = part.colors[Math.floor(Math.random() * part.colors.length)];
  });
  return out;
}
