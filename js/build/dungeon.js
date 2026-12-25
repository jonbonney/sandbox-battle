import { box } from "./box-kit.js?v=pk7";

// The Dungeon Pack: a grey plastic castle playset. The front faces +z.

export const DUNGEON_TYPES = [
  "dungeon-wall", "dungeon-gate", "dungeon-stairs", "dungeon-cell",
  "dungeon-torch", "dungeon-throne", "dungeon-chest"
];

// What a person can walk under: the gate arch and the cell roof clear a soldier.
const GATE_CLEAR = 0.056;
const WALL_H = 0.08;

const cache = {};

export function dungeonParts(inset) {
  if (cache[inset]) return cache[inset];
  const g = (y) => inset + y;
  const parts = {};

  // Stone wall: a long block with a plinth, merlons along the top and arrow slits.
  const wall = [
    box(-0.082, 0.082, 0, g(0.012), -0.019, 0.019, "stoneDark", true),
    box(-0.08, 0.08, 0, g(WALL_H), -0.016, 0.016, "stone", true)
  ];
  [-0.06, -0.02, 0.02, 0.06].forEach(function (x) {
    wall.push(box(x - 0.013, x + 0.013, g(WALL_H), g(WALL_H + 0.016), -0.016, 0.016, "stone", true));
  });
  [-0.04, 0.04].forEach(function (x) {
    wall.push(box(x - 0.003, x + 0.003, g(0.035), g(0.06), 0.0158, 0.0168, "slit"));
    wall.push(box(x - 0.003, x + 0.003, g(0.035), g(0.06), -0.0168, -0.0158, "slit"));
  });
  parts["dungeon-wall"] = wall;

  // Gatehouse: two pillars and an arch you walk through, the portcullis
  // raised into it, red banners on the front.
  const gate = [
    box(-0.09, -0.032, 0, g(0.1), -0.025, 0.025, "stone", true),
    box(0.032, 0.09, 0, g(0.1), -0.025, 0.025, "stone", true),
    box(-0.032, 0.032, g(GATE_CLEAR), g(0.1), -0.025, 0.025, "stone", true),
    box(-0.092, -0.03, 0, g(0.01), -0.027, 0.027, "stoneDark", true),
    box(0.03, 0.092, 0, g(0.01), -0.027, 0.027, "stoneDark", true)
  ];
  [-0.075, -0.038, 0, 0.038, 0.075].forEach(function (x) {
    gate.push(box(x - 0.011, x + 0.011, g(0.1), g(0.118), -0.025, 0.025, "stone", true));
  });
  for (let x = -0.024; x <= 0.0241; x += 0.012) {
    gate.push(box(x - 0.0018, x + 0.0018, g(GATE_CLEAR - 0.01), g(GATE_CLEAR), -0.003, 0.003, "iron"));
  }
  gate.push(box(-0.03, 0.03, g(GATE_CLEAR - 0.006), g(GATE_CLEAR - 0.002), -0.0035, 0.0035, "iron"));
  [-0.061, 0.061].forEach(function (x) {
    gate.push(box(x - 0.012, x + 0.012, g(0.03), g(0.088), 0.025, 0.0275, "cloth"));
    gate.push(box(x - 0.004, x + 0.004, g(0.05), g(0.066), 0.0275, 0.0285, "gold"));
  });
  parts["dungeon-gate"] = gate;

  // Stairs: up to the top of a stone wall, rising away from the front. Soldiers
  // walk a smooth slope over the steps (the steps are too tall to stride up).
  const stairs = [];
  const steps = 10;
  const run = 0.016;
  const rise = WALL_H / steps;
  for (let i = 0; i < steps; i++) {
    stairs.push(box(-0.035, 0.035, 0, g(rise * (i + 1)), 0.08 - (i + 1) * run, 0.08 - i * run, i % 2 ? "stoneDark" : "stone"));
  }
  stairs.push(box(-0.035, 0.035, 0, g(WALL_H), -0.08, 0.08, null, true, { slope: [g(rise), g(WALL_H)] }));
  parts["dungeon-stairs"] = stairs;

  // Cell: a stone back wall, barred sides and front, the door swung open, and
  // a flat roof you can stand on.
  const cellH = 0.064;
  const cell = [
    box(-0.055, 0.055, 0, g(cellH), -0.055, -0.045, "stone", true),
    box(-0.055, -0.045, 0, g(cellH), 0.045, 0.055, "stone", true),
    box(0.045, 0.055, 0, g(cellH), 0.045, 0.055, "stone", true),
    box(-0.06, 0.06, g(cellH), g(cellH + 0.01), -0.06, 0.06, "stoneDark", true),
    box(-0.053, -0.047, 0, g(cellH), -0.045, 0.045, null, true),
    box(0.047, 0.053, 0, g(cellH), -0.045, 0.045, null, true),
    box(-0.045, -0.018, 0, g(cellH), 0.047, 0.053, null, true),
    box(0.018, 0.045, 0, g(cellH), 0.047, 0.053, null, true),
    box(-0.006, 0.006, g(0.03), g(0.041), -0.045, -0.041, "bone")
  ];
  for (let z = -0.039; z <= 0.04; z += 0.0105) {
    cell.push(box(-0.0518, -0.0482, 0, g(cellH), z - 0.0018, z + 0.0018, "iron"));
    cell.push(box(0.0482, 0.0518, 0, g(cellH), z - 0.0018, z + 0.0018, "iron"));
  }
  [-0.04, -0.0295, -0.019, 0.019, 0.0295, 0.04].forEach(function (x) {
    cell.push(box(x - 0.0018, x + 0.0018, 0, g(cellH), 0.0482, 0.0518, "iron"));
  });
  [g(0.02), g(0.046)].forEach(function (y) {
    cell.push(box(-0.0525, -0.0475, y, y + 0.004, -0.045, 0.045, "iron"));
    cell.push(box(0.0475, 0.0525, y, y + 0.004, -0.045, 0.045, "iron"));
    cell.push(box(-0.045, -0.018, y, y + 0.004, 0.0475, 0.0525, "iron"));
    cell.push(box(0.018, 0.045, y, y + 0.004, 0.0475, 0.0525, "iron"));
    cell.push(box(0.0175, 0.0215, y, y + 0.004, 0.055, 0.088, "iron"));
  });
  [0.062, 0.073, 0.084].forEach(function (z) {
    cell.push(box(0.0177, 0.0213, g(0.006), g(cellH - 0.006), z - 0.0018, z + 0.0018, "iron"));
  });
  parts["dungeon-cell"] = cell;

  // Torch: a stone pillar with an iron bowl and a glowing plastic flame.
  parts["dungeon-torch"] = [
    box(-0.015, 0.015, 0, g(0.008), -0.015, 0.015, "stoneDark", true),
    box(-0.011, 0.011, 0, g(0.07), -0.011, 0.011, "stone", true),
    box(-0.014, 0.014, g(0.07), g(0.076), -0.014, 0.014, "stoneDark", true),
    box(-0.009, 0.009, g(0.076), g(0.084), -0.009, 0.009, "iron", true),
    box(-0.0055, 0.0055, g(0.081), g(0.1), -0.0055, 0.0055, "flame", false, { flame: true, turn: Math.PI / 4 }),
    box(-0.003, 0.003, g(0.083), g(0.094), -0.003, 0.003, "flameCore", false, { flame: true })
  ];

  // Throne: stone seat and tall back (at the rear), red cushions, gold finials.
  parts["dungeon-throne"] = [
    box(-0.022, 0.022, 0, g(0.02), -0.018, 0.018, "stone", true),
    box(-0.022, 0.022, 0, g(0.07), -0.025, -0.016, "stone", true),
    box(-0.027, -0.022, 0, g(0.032), -0.018, 0.018, "stoneDark", true),
    box(0.022, 0.027, 0, g(0.032), -0.018, 0.018, "stoneDark", true),
    box(-0.018, 0.018, g(0.02), g(0.024), -0.015, 0.016, "cloth"),
    box(-0.016, 0.016, g(0.026), g(0.062), -0.016, -0.0145, "cloth"),
    box(-0.025, -0.017, g(0.07), g(0.079), -0.025, -0.016, "gold"),
    box(0.017, 0.025, g(0.07), g(0.079), -0.025, -0.016, "gold"),
    box(-0.005, 0.005, g(0.07), g(0.082), -0.022, -0.019, "gold")
  ];

  // Treasure chest: wooden box and lid with gold bands and a lock.
  parts["dungeon-chest"] = [
    box(-0.02, 0.02, 0, g(0.018), -0.013, 0.013, "wood", true),
    box(-0.021, 0.021, g(0.018), g(0.026), -0.014, 0.014, "woodDark", true),
    box(-0.0145, -0.0105, 0, g(0.027), -0.0145, 0.0145, "gold"),
    box(0.0105, 0.0145, 0, g(0.027), -0.0145, 0.0145, "gold"),
    box(-0.003, 0.003, g(0.012), g(0.021), 0.013, 0.0152, "gold")
  ];

  cache[inset] = parts;
  return parts;
}
