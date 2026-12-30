import { box, free, solid } from "./box-kit.js?v=pk9";

// The Wild West Pack: a dime-store cowboy set of painted wood and tin. The
// front faces +z.

export const WESTERN_TYPES = [
  "western-saloon", "western-tower", "western-cactus", "western-wagon",
  "western-hay", "western-fence", "western-mine", "western-sheriff",
  "western-store", "western-bank", "western-chapel"
];

const cache = {};

// Two storeys a soldier can walk: the upstairs floor clears a standing figure,
// and each room is wide enough for the doorways between them.
const WALL = 0.006;
const SLAB0 = 0.054;
const FLOOR = 0.058;
const EAVE = 0.116;
const DOOR_H = 0.05;

export function westernParts(inset) {
  if (cache[inset]) return cache[inset];
  const g = (y) => inset + y;
  const parts = {};

  function windowAt(list, x0, x1, y0, y1, z, frame) {
    const out = z + 0.0018;
    list.push(box(x0, x1, g(y0), g(y1), z, z + 0.0012, "glassDark"));
    list.push(box(x0 - 0.0016, x1 + 0.0016, g(y1), g(y1 + 0.0024), z, out, frame));
    list.push(box(x0 - 0.0016, x1 + 0.0016, g(y0 - 0.0022), g(y0), z, out + 0.0006, frame));
    list.push(box(x0 - 0.0016, x0, g(y0), g(y1), z, out, frame));
    list.push(box(x1, x1 + 0.0016, g(y0), g(y1), z, out, frame));
    const mid = (x0 + x1) / 2;
    list.push(box(mid - 0.0007, mid + 0.0007, g(y0), g(y1), z + 0.0004, out, frame));
    list.push(box(x0, x1, g((y0 + y1) / 2 - 0.0007), g((y0 + y1) / 2 + 0.0007), z + 0.0004, out, frame));
  }

  function windowSide(list, x, z0, z1, y0, y1, frame) {
    const dir = x < 0 ? -1 : 1;
    const outer = x + dir * 0.0012;
    const trim = x + dir * 0.002;
    list.push(box(Math.min(x, outer), Math.max(x, outer), g(y0), g(y1), z0, z1, "glassDark"));
    list.push(box(Math.min(x, trim), Math.max(x, trim), g(y1), g(y1 + 0.0022), z0 - 0.0014, z1 + 0.0014, frame));
    list.push(box(Math.min(x, trim), Math.max(x, trim), g(y0 - 0.0022), g(y0), z0 - 0.0014, z1 + 0.0014, frame));
    list.push(box(Math.min(x, trim), Math.max(x, trim), g(y0), g(y1), z0 - 0.0014, z0, frame));
    list.push(box(Math.min(x, trim), Math.max(x, trim), g(y0), g(y1), z1, z1 + 0.0014, frame));
    const mid = (z0 + z1) / 2;
    list.push(box(Math.min(x, trim), Math.max(x, trim), g(y0), g(y1), mid - 0.0006, mid + 0.0006, frame));
  }

  // Frame and leaves span the wall so each door sits in its opening,
  // touching the jambs, lintel, floor, and threshold.
  function doorFrame(list, d0, d1, y0, y1, z, frame) {
    const back = z - WALL;
    const out = z + 0.0016;
    const jamb = 0.0022;
    list.push(box(d0 - jamb, d0, g(y0), g(y1), back, out, frame));
    list.push(box(d1, d1 + jamb, g(y0), g(y1), back, out, frame));
    list.push(box(d0 - jamb, d1 + jamb, g(y1), g(y1 + 0.0024), back, out, frame));
  }

  function doorLeaves(list, d0, d1, y0, y1, z, m, split) {
    const back = z - WALL;
    const face = z - 0.0003;
    if (!split) {
      list.push(box(d0, d1, g(y0), g(y1), back, face, m));
      return;
    }
    const mid = (d0 + d1) / 2;
    list.push(box(d0, mid, g(y0), g(y1), back, face, m));
    list.push(box(mid, d1, g(y0), g(y1), back, face, m));
  }

  // Four walls from y0 to y1. A front doorway is optional; pass null to close it.
  function walls(hx, z0, z1, y0, y1, m, door) {
    const list = [
      box(-hx, hx, g(y0), g(y1), z0, z0 + WALL, m, true),
      box(-hx, -hx + WALL, g(y0), g(y1), z0 + WALL, z1 - WALL, m, true),
      box(hx - WALL, hx, g(y0), g(y1), z0 + WALL, z1 - WALL, m, true)
    ];
    if (!door) {
      list.push(box(-hx, hx, g(y0), g(y1), z1 - WALL, z1, m, true));
      return list;
    }
    list.push(box(-hx, door[0], g(y0), g(y1), z1 - WALL, z1, m, true));
    list.push(box(door[1], hx, g(y0), g(y1), z1 - WALL, z1, m, true));
    list.push(box(door[0], door[1], g(y0 + door[2]), g(y1), z1 - WALL, z1, m, true));
    return list;
  }

  // A wall across the building, with a doorway a soldier can walk through.
  function partition(list, x0, x1, z, y0, y1, d0, d1, m) {
    list.push(box(x0, d0, g(y0), g(y1), z, z + 0.005, m, true));
    list.push(box(d1, x1, g(y0), g(y1), z, z + 0.005, m, true));
    list.push(box(d0, d1, g(y0 + DOOR_H), g(y1), z, z + 0.005, m, true));
  }

  // Upstairs floor with a stairwell left open.
  function slab(list, x0, x1, z0, z1, hole, m) {
    if (hole[0] > x0) list.push(box(x0, hole[0], g(SLAB0), g(FLOOR), z0, z1, m, true));
    if (hole[1] < x1) list.push(box(hole[1], x1, g(SLAB0), g(FLOOR), z0, z1, m, true));
    if (hole[2] > z0) list.push(box(hole[0], hole[1], g(SLAB0), g(FLOOR), z0, hole[2], m, true));
    if (hole[3] < z1) list.push(box(hole[0], hole[1], g(SLAB0), g(FLOOR), hole[3], z1, m, true));
  }

  // Stairs rise toward -z. The steps are decoration; soldiers walk the slope.
  function stairs(list, x0, x1, zBack, zFront, m) {
    const steps = 9;
    const run = (zFront - zBack) / steps;
    for (let i = 0; i < steps; i++) {
      const za = zFront - (i + 1) * run;
      const zb = zFront - i * run;
      list.push(box(x0, x1, 0, g(FLOOR * (i + 1) / steps), za, zb, m));
      list.push(box(x0, x1, g(FLOOR * (i + 1) / steps), g(FLOOR * (i + 1) / steps + 0.0012), za, za + 0.0014, "woodDark"));
    }
    list.push(solid(x0, x1, 0, g(FLOOR), zBack, zFront, { slope: [g(0.003), g(FLOOR)] }));
  }

  function rail(list, x0, x1, z0, z1, m) {
    list.push(box(x0, x1, g(FLOOR), g(FLOOR + 0.016), z0, z1, m, true));
  }

  function floorBoards(list, x0, x1, z0, z1, m) {
    list.push(box(x0, x1, inset, g(0.0016), z0, z1, m));
  }

  function baseboard(list, hx, z0, z1, m) {
    list.push(box(-hx - 0.0012, hx + 0.0012, 0, g(0.006), z0 - 0.0012, z0, m));
    list.push(box(-hx - 0.0012, -hx, 0, g(0.006), z0, z1, m));
    list.push(box(hx, hx + 0.0012, 0, g(0.006), z0, z1, m));
  }

  function belt(list, hx, z0, z1, m) {
    list.push(box(-hx - 0.0014, hx + 0.0014, g(FLOOR - 0.002), g(FLOOR + 0.003), z1, z1 + 0.0016, m));
    list.push(box(-hx - 0.0016, -hx, g(FLOOR - 0.002), g(FLOOR + 0.003), z0, z1, m));
    list.push(box(hx, hx + 0.0016, g(FLOOR - 0.002), g(FLOOR + 0.003), z0, z1, m));
  }

  function corners(list, hx, z0, z1, m) {
    list.push(box(-hx - 0.0016, -hx + 0.002, 0, g(EAVE), z1 - 0.002, z1 + 0.0014, m));
    list.push(box(hx - 0.002, hx + 0.0016, 0, g(EAVE), z1 - 0.002, z1 + 0.0014, m));
    list.push(box(-hx - 0.0016, -hx + 0.002, 0, g(EAVE), z0 - 0.0014, z0 + 0.002, m));
    list.push(box(hx - 0.002, hx + 0.0016, 0, g(EAVE), z0 - 0.0014, z0 + 0.002, m));
  }

  function lamp(list, x, y, z) {
    list.push(box(x - 0.0022, x + 0.0022, g(y), g(y + 0.006), z, z + 0.0024, "lamp", false, { flame: true }));
  }

  function table(list, x, z, m) {
    list.push(box(x - 0.012, x + 0.012, g(0.012), g(0.016), z - 0.008, z + 0.008, m, true));
    list.push(box(x - 0.01, x - 0.007, g(0.002), g(0.012), z - 0.006, z - 0.003, "woodDark", true));
    list.push(box(x + 0.007, x + 0.01, g(0.002), g(0.012), z + 0.003, z + 0.006, "woodDark", true));
  }

  function bed(list, x0, x1, z0, z1, y0) {
    const y = y0 || 0;
    list.push(box(x0, x1, g(y + 0.004), g(y + 0.01), z0, z1, "woodDark", true));
    list.push(box(x0 + 0.001, x1 - 0.001, g(y + 0.01), g(y + 0.014), z0 + 0.002, z1 - 0.006, "canvas", true));
    list.push(box(x0 + 0.002, x1 - 0.002, g(y + 0.014), g(y + 0.018), z1 - 0.008, z1 - 0.002, "white"));
  }

  function shelf(list, x0, x1, z, y) {
    list.push(box(x0, x1, g(y), g(y + 0.002), z, z + 0.008, "wood", true));
  }

  function desk(list, x, z, y0) {
    const y = y0 || 0;
    list.push(box(x - 0.014, x + 0.014, g(y + 0.012), g(y + 0.016), z - 0.008, z + 0.008, "wood", true));
  }

  // Saloon: porch and swinging doors below, a balcony above, a bar room and a
  // back room downstairs, two rooms upstairs, and stairs along the left wall.
  const saloon = [];
  saloon.push(
    box(-0.108, 0.108, 0, g(EAVE), -0.09, -0.084, "woodRed", true),
    box(-0.108, -0.102, 0, g(EAVE), -0.084, 0.084, "woodRed", true),
    box(0.102, 0.108, 0, g(EAVE), -0.084, 0.084, "woodRed", true),
    box(-0.108, -0.022, 0, g(EAVE), 0.084, 0.09, "woodRed", true),
    box(0.022, 0.108, 0, g(EAVE), 0.084, 0.09, "woodRed", true),
    box(-0.022, 0.022, g(DOOR_H), g(FLOOR), 0.084, 0.09, "woodRed", true),
    box(-0.022, -0.02, g(FLOOR), g(EAVE), 0.084, 0.09, "woodRed", true),
    box(0.02, 0.022, g(FLOOR), g(EAVE), 0.084, 0.09, "woodRed", true),
    box(-0.02, 0.02, g(FLOOR + DOOR_H), g(EAVE), 0.084, 0.09, "woodRed", true),
    box(-0.116, 0.116, g(EAVE), g(EAVE + 0.007), -0.096, 0.09, "roof", true),
    box(-0.112, 0.112, g(EAVE + 0.007), g(0.15), 0.084, 0.09, "woodTan", true),
    box(-0.062, 0.062, g(0.15), g(0.166), 0.084, 0.09, "woodTan", true),
    box(-0.078, 0.078, g(0.126), g(0.146), 0.09, 0.0924, "sign"),
    box(-0.066, 0.066, g(0.132), g(0.14), 0.0924, 0.0936, "yellow"),
    box(-0.112, 0.112, 0, g(0.004), 0.09, 0.128, "woodDark", true),
    box(-0.108, -0.1, 0, g(SLAB0), 0.118, 0.126, "woodDark", true),
    box(0.1, 0.108, 0, g(SLAB0), 0.118, 0.126, "woodDark", true),
    box(-0.05, -0.044, 0, g(SLAB0), 0.118, 0.126, "woodDark", true),
    box(0.044, 0.05, 0, g(SLAB0), 0.118, 0.126, "woodDark", true),
    box(-0.112, 0.112, g(SLAB0), g(FLOOR), 0.09, 0.122, "woodDark", true),
    box(-0.114, 0.114, g(FLOOR), g(FLOOR + 0.004), 0.118, 0.124, "woodTan", true),
    box(0.058, 0.098, g(0.018), g(0.03), 0.02, 0.036, "woodDark", true),
    box(0.06, 0.096, g(0.03), g(0.034), 0.018, 0.038, "woodTan"),
    box(0.066, 0.072, g(0.034), g(0.042), 0.022, 0.028, "glassDark"),
    box(0.082, 0.088, g(0.034), g(0.042), 0.024, 0.03, "yellow")
  );
  floorBoards(saloon, -0.102, 0.102, -0.084, 0.084, "wood");
  baseboard(saloon, 0.108, -0.09, 0.09, "woodDark");
  belt(saloon, 0.108, -0.09, 0.09, "woodDark");
  corners(saloon, 0.108, -0.09, 0.09, "woodDark");
  slab(saloon, -0.102, 0.102, -0.084, 0.084, [-0.1, -0.06, -0.074, 0.05], "woodDark");
  stairs(saloon, -0.098, -0.064, -0.074, 0.046, "woodTan");
  partition(saloon, -0.058, 0.102, -0.006, 0, SLAB0, 0.018, 0.054, "woodRed");
  partition(saloon, -0.058, 0.102, -0.006, FLOOR, EAVE, 0.014, 0.05, "woodRed");
  rail(saloon, -0.062, -0.058, -0.074, 0.044, "woodTan");
  rail(saloon, -0.1, -0.06, 0.046, 0.05, "woodTan");
  rail(saloon, -0.112, 0.112, 0.118, 0.122, "woodTan");
  rail(saloon, -0.112, -0.108, 0.09, 0.122, "woodTan");
  rail(saloon, 0.108, 0.112, 0.09, 0.122, "woodTan");
  doorFrame(saloon, -0.022, 0.022, 0, DOOR_H, 0.09, "woodDark");
  doorLeaves(saloon, -0.022, 0.022, 0, DOOR_H, 0.09, "woodTan", true);
  doorFrame(saloon, -0.02, 0.02, FLOOR, FLOOR + DOOR_H, 0.09, "woodTan");
  doorLeaves(saloon, -0.02, 0.02, FLOOR, FLOOR + DOOR_H, 0.09, "woodTan", false);
  windowAt(saloon, -0.084, -0.048, 0.016, 0.046, 0.09, "woodTan");
  windowAt(saloon, 0.048, 0.084, 0.016, 0.046, 0.09, "woodTan");
  windowAt(saloon, -0.084, -0.048, 0.07, 0.104, 0.09, "woodTan");
  windowAt(saloon, 0.048, 0.084, 0.07, 0.104, 0.09, "woodTan");
  windowAt(saloon, -0.1, -0.078, 0.128, 0.146, 0.09, "woodDark");
  windowAt(saloon, 0.078, 0.1, 0.128, 0.146, 0.09, "woodDark");
  windowSide(saloon, -0.108, -0.05, -0.016, 0.016, 0.046, "woodTan");
  windowSide(saloon, 0.108, -0.05, -0.016, 0.016, 0.046, "woodTan");
  windowSide(saloon, -0.108, 0.016, 0.05, 0.07, 0.104, "woodTan");
  windowSide(saloon, 0.108, 0.016, 0.05, 0.07, 0.104, "woodTan");
  shelf(saloon, -0.04, 0.05, -0.082, 0.028);
  shelf(saloon, -0.04, 0.05, -0.082, 0.04);
  table(saloon, 0.02, -0.05, "wood");
  bed(saloon, 0.036, 0.094, -0.07, -0.028, FLOOR);
  desk(saloon, 0.04, 0.04, FLOOR);
  lamp(saloon, -0.02, 0.04, 0.078);
  lamp(saloon, 0.03, FLOOR + 0.036, 0.078);
  parts["western-saloon"] = saloon;

  // Water tower: four legs you can walk between, a banded tank and a cone roof.
  const tower = [
    box(-0.036, 0.036, g(0.07), g(0.112), -0.036, 0.036, "woodTan", true, { shape: "cyl" }),
    box(-0.037, 0.037, g(0.08), g(0.083), -0.037, 0.037, "iron", false, { shape: "cyl" }),
    box(-0.037, 0.037, g(0.1), g(0.103), -0.037, 0.037, "iron", false, { shape: "cyl" }),
    box(-0.04, 0.04, g(0.112), g(0.132), -0.04, 0.04, "roof", false, { shape: "cone" }),
    box(-0.03, 0.03, g(0.066), g(0.07), -0.03, 0.03, "woodDark", true),
    // Spout roots in the tank wall and angles out and down on the +x/+z side.
    free("cyl", [0.030, inset + 0.078, 0.030], [0.006, 0.034, 0.006], [0, -Math.PI / 4, -(Math.PI / 2 + 0.38)], "iron")
  ];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
    const x = c[0] * 0.026;
    const z = c[1] * 0.026;
    tower.push(box(x - 0.003, x + 0.003, 0, g(0.07), z - 0.003, z + 0.003, "woodDark", true));
  });
  [0.03, 0.05].forEach(function (y) {
    tower.push(box(-0.026, 0.026, g(y), g(y + 0.003), -0.0275, -0.0245, "woodDark"));
    tower.push(box(-0.026, 0.026, g(y), g(y + 0.003), 0.0245, 0.0275, "woodDark"));
    tower.push(box(-0.0275, -0.0245, g(y), g(y + 0.003), -0.026, 0.026, "woodDark"));
    tower.push(box(0.0245, 0.0275, g(y), g(y + 0.003), -0.026, 0.026, "woodDark"));
  });
  parts["western-tower"] = tower;

  // Saguaro cactus with two arms, ribs and a pink flower on top.
  parts["western-cactus"] = [
    box(-0.008, 0.008, 0, g(0.075), -0.008, 0.008, "cactus", true, { shape: "cyl" }),
    box(-0.008, 0.008, g(0.069), g(0.081), -0.008, 0.008, "cactus", false, { shape: "sphere" }),
    box(-0.001, 0.001, g(0.004), g(0.072), 0.0072, 0.0084, "cactus"),
    box(-0.001, 0.001, g(0.004), g(0.072), -0.0084, -0.0072, "cactus"),
    free("cyl", [-0.014, inset + 0.034, 0], [0.01, 0.016, 0.01], [0, 0, Math.PI / 2], "cactus"),
    box(-0.025, -0.015, g(0.03), g(0.056), -0.005, 0.005, "cactus", false, { shape: "cyl" }),
    box(-0.025, -0.015, g(0.051), g(0.061), -0.005, 0.005, "cactus", false, { shape: "sphere" }),
    free("cyl", [0.014, inset + 0.044, 0], [0.01, 0.016, 0.01], [0, 0, Math.PI / 2], "cactus"),
    box(0.015, 0.025, g(0.04), g(0.064), -0.005, 0.005, "cactus", false, { shape: "cyl" }),
    box(0.015, 0.025, g(0.059), g(0.069), -0.005, 0.005, "cactus", false, { shape: "sphere" }),
    box(-0.004, 0.004, g(0.079), g(0.087), -0.004, 0.004, "pink", false, { shape: "sphere" })
  ];

  // Covered wagon, front to +z, with a canvas top over a red bed, a seat
  // and spoked wheels.
  const wagon = [
    box(-0.024, 0.024, g(0.012), g(0.03), -0.042, 0.042, "woodRed"),
    box(-0.026, 0.026, g(0.01), g(0.014), -0.04, 0.04, "woodDark"),
    free("cyl", [0, inset + 0.03, 0], [0.05, 0.07, 0.044], [Math.PI / 2, 0, 0], "canvas"),
    free("cyl", [0, inset + 0.03, -0.034], [0.046, 0.004, 0.04], [Math.PI / 2, 0, 0], "woodTan"),
    free("cyl", [0, inset + 0.03, 0.034], [0.046, 0.004, 0.04], [Math.PI / 2, 0, 0], "woodTan"),
    box(-0.018, 0.018, g(0.03), g(0.036), 0.028, 0.04, "woodTan"),
    box(-0.002, 0.002, g(0.012), g(0.016), 0.042, 0.074, "woodDark"),
    box(-0.012, 0.012, g(0.014), g(0.017), 0.07, 0.074, "woodDark"),
    solid(-0.03, 0.03, 0, g(0.052), -0.042, 0.042)
  ];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
    const x = c[0] * 0.028;
    const z = c[1] * 0.03;
    wagon.push(free("cyl", [x, inset + 0.015, z], [0.03, 0.005, 0.03], [0, 0, Math.PI / 2], "woodDark"));
    wagon.push(free("cyl", [c[0] * 0.031, inset + 0.015, z], [0.008, 0.004, 0.008], [0, 0, Math.PI / 2], "iron"));
    wagon.push(free("box", [x, inset + 0.015, z], [0.002, 0.026, 0.002], [0, 0, 0], "woodTan"));
    wagon.push(free("box", [x, inset + 0.015, z], [0.002, 0.026, 0.002], [0, 0, Math.PI / 2], "woodTan"));
  });
  parts["western-wagon"] = wagon;

  // Hay bales: two on the bottom and one on top, tied with twine.
  const hay = [];
  [[-0.042, -0.002, 0, 0.022], [0.002, 0.042, 0, 0.022], [-0.02, 0.02, 0.022, 0.044]].forEach(function (b) {
    const y0 = b[2] ? g(b[2]) : 0;
    hay.push(box(b[0], b[1], y0, g(b[3]), -0.012, 0.012, "hay", true));
    [0.3, 0.7].forEach(function (t) {
      const x = b[0] + (b[1] - b[0]) * t;
      hay.push(box(x - 0.001, x + 0.001, y0, g(b[3] + 0.0005), -0.0125, 0.0125, "twine"));
    });
  });
  parts["western-hay"] = hay;

  // Ranch fence: three posts and two rails, too tall to hop.
  parts["western-fence"] = [
    box(-0.062, -0.054, 0, g(0.045), -0.004, 0.004, "woodDark"),
    box(-0.004, 0.004, 0, g(0.045), -0.004, 0.004, "woodDark"),
    box(0.054, 0.062, 0, g(0.045), -0.004, 0.004, "woodDark"),
    box(-0.06, 0.06, g(0.018), g(0.024), -0.0025, 0.0025, "woodTan"),
    box(-0.06, 0.06, g(0.034), g(0.04), -0.0025, 0.0025, "woodTan"),
    solid(-0.062, 0.062, 0, g(0.045), -0.004, 0.004)
  ];

  // Mine entrance: a rocky hill with a timbered tunnel you can duck into, rails
  // running out of it and a cart of gold inside.
  const mine = [
    box(-0.068, -0.022, 0, g(0.07), -0.062, 0.036, "rock", true),
    box(0.022, 0.066, 0, g(0.068), -0.058, 0.038, "rock", true),
    box(-0.05, -0.018, g(0.07), g(0.086), -0.05, 0.01, "rockDark", true),
    box(0.016, 0.052, g(0.068), g(0.082), -0.046, 0.016, "rockDark", true),
    box(-0.03, 0.028, g(0.078), g(0.094), -0.04, 0.004, "rock", true),
    box(-0.022, 0.022, 0, g(0.078), -0.062, -0.03, "rock", true),
    box(-0.022, 0.022, g(0.052), g(0.078), -0.03, 0.04, "rock", true),
    box(-0.06, -0.04, 0, g(0.028), 0.02, 0.042, "rockDark", true),
    box(0.038, 0.06, 0, g(0.024), 0.018, 0.04, "rock", true),
    box(-0.018, 0.022, g(0.09), g(0.102), -0.028, 0.006, "rock", true),
    box(-0.072, -0.05, g(0.02), g(0.052), -0.02, 0.03, "rockDark", true),
    box(0.046, 0.07, g(0.016), g(0.048), -0.018, 0.032, "rock", true),
    box(0.03, 0.05, g(0.08), g(0.092), -0.03, 0.008, "rockDark", true),
    box(-0.022, 0.022, g(0.001), g(0.052), -0.0305, -0.0295, "shadow"),
    box(-0.0222, -0.0212, 0, g(0.052), -0.03, 0.036, "shadow"),
    box(0.0212, 0.0222, 0, g(0.052), -0.03, 0.036, "shadow"),
    box(-0.022, 0.022, g(0.051), g(0.0515), -0.03, 0.036, "shadow"),
    box(-0.028, -0.02, 0, g(0.058), 0.036, 0.046, "woodDark", true),
    box(0.02, 0.028, 0, g(0.058), 0.036, 0.046, "woodDark", true),
    box(-0.032, 0.032, g(0.052), g(0.06), 0.036, 0.046, "woodDark"),
    box(-0.03, 0.03, g(0.06), g(0.064), 0.034, 0.044, "woodTan"),
    box(-0.003, 0.003, g(0.042), g(0.049), 0.046, 0.05, "lamp", false, { flame: true }),
    box(-0.012, -0.009, g(0.001), g(0.003), -0.03, 0.08, "iron"),
    box(0.009, 0.012, g(0.001), g(0.003), -0.03, 0.08, "iron"),
    box(-0.011, 0.011, g(0.004), g(0.02), -0.022, -0.004, "iron", true),
    box(-0.008, 0.008, g(0.02), g(0.025), -0.02, -0.006, "gold"),
    box(-0.02, -0.012, g(0.03), g(0.05), 0.04, 0.0415, "woodDark"),
    box(0.012, 0.02, g(0.03), g(0.05), 0.04, 0.0415, "woodDark")
  ];
  for (let z = -0.02; z < 0.08; z += 0.014) {
    mine.push(box(-0.016, 0.016, g(0.0002), g(0.0012), z - 0.003, z + 0.003, "woodDark"));
  }
  [-0.016, 0.016].forEach(function (x) {
    mine.push(box(x - 0.0015, x + 0.0015, g(0.008), g(0.046), -0.028, -0.026, "woodDark"));
  });
  parts["western-mine"] = mine;

  function townShell(hx, z0, z1, m, door) {
    return walls(hx, z0, z1, 0, EAVE, m, door);
  }

  // Sheriff's office: office and jail downstairs, two rooms upstairs, a star
  // on the false front and a hitching post out front.
  const sheriff = townShell(0.094, -0.082, 0.082, "adobe", [-0.052, -0.016, DOOR_H]);
  sheriff.push(
    box(-0.102, 0.102, g(EAVE), g(EAVE + 0.007), -0.088, 0.082, "roof", true),
    box(-0.096, 0.096, g(EAVE + 0.007), g(0.146), 0.076, 0.082, "adobe", true),
    box(-0.05, 0.05, g(0.146), g(0.158), 0.076, 0.082, "adobe", true),
    box(-0.058, 0.058, g(0.124), g(0.142), 0.082, 0.0842, "sign"),
    free("star", [0, g(0.133), 0.085], [0.016, 0.016, 1], [0, 0, 0], "yellow"),
    box(-0.096, 0.096, 0, g(0.003), 0.082, 0.116, "woodDark", true),
    box(-0.09, -0.084, 0, g(0.05), 0.108, 0.114, "woodDark", true),
    box(0.084, 0.09, 0, g(0.05), 0.108, 0.114, "woodDark", true),
    box(-0.098, 0.098, g(0.05), g(0.054), 0.082, 0.118, "woodDark", true),
    box(-0.1, 0.1, g(0.054), g(0.058), 0.114, 0.12, "woodTan", true),
    box(0.064, 0.07, 0, g(0.026), 0.104, 0.11, "woodDark", true),
    box(0.034, 0.04, 0, g(0.026), 0.104, 0.11, "woodDark", true),
    box(0.034, 0.07, g(0.02), g(0.024), 0.105, 0.109, "woodDark"),
    box(-0.07, -0.02, g(0.016), g(0.026), 0.03, 0.046, "wood", true),
    box(-0.066, -0.024, g(0.026), g(0.028), 0.032, 0.044, "woodTan")
  );
  floorBoards(sheriff, -0.088, 0.088, -0.076, 0.076, "wood");
  baseboard(sheriff, 0.094, -0.082, 0.082, "woodDark");
  belt(sheriff, 0.094, -0.082, 0.082, "woodDark");
  corners(sheriff, 0.094, -0.082, 0.082, "woodDark");
  slab(sheriff, -0.088, 0.088, -0.076, 0.076, [0.05, 0.088, -0.068, 0.044], "woodDark");
  stairs(sheriff, 0.054, 0.086, -0.068, 0.04, "woodTan");
  partition(sheriff, -0.088, 0.048, -0.004, 0, SLAB0, -0.042, -0.006, "adobe");
  partition(sheriff, -0.088, 0.048, -0.004, FLOOR, EAVE, -0.022, 0.014, "adobe");
  // Jail bars across the back room, with a gap for the cell door.
  sheriff.push(box(-0.088, -0.052, 0, g(0.046), -0.042, -0.038, "iron", true));
  sheriff.push(box(-0.018, 0.048, 0, g(0.046), -0.042, -0.038, "iron", true));
  sheriff.push(box(-0.08, -0.034, g(0.006), g(0.012), -0.072, -0.05, "woodDark", true));
  sheriff.push(box(-0.078, -0.036, g(0.012), g(0.016), -0.07, -0.054, "canvas"));
  rail(sheriff, 0.046, 0.05, -0.068, 0.038, "woodDark");
  doorFrame(sheriff, -0.052, -0.016, 0, DOOR_H, 0.082, "woodDark");
  doorLeaves(sheriff, -0.052, -0.016, 0, DOOR_H, 0.082, "woodDark", false);
  windowAt(sheriff, 0.014, 0.052, 0.018, 0.046, 0.082, "woodDark");
  windowAt(sheriff, -0.052, -0.016, 0.07, 0.104, 0.082, "woodDark");
  windowAt(sheriff, 0.014, 0.052, 0.07, 0.104, 0.082, "woodDark");
  for (let x = 0.018; x < 0.05; x += 0.006) {
    sheriff.push(box(x - 0.0008, x + 0.0008, g(0.018), g(0.046), 0.0834, 0.0844, "iron"));
  }
  windowSide(sheriff, -0.094, -0.04, -0.006, 0.018, 0.046, "woodDark");
  windowSide(sheriff, 0.094, -0.036, -0.004, 0.07, 0.104, "woodDark");
  bed(sheriff, -0.08, -0.028, 0.028, 0.066, FLOOR);
  desk(sheriff, 0.0, 0.04, FLOOR);
  lamp(sheriff, -0.03, 0.04, 0.07);
  parts["western-sheriff"] = sheriff;

  // General store: shop and stockroom downstairs, two rooms upstairs, a striped
  // awning and a false front.
  const store = townShell(0.104, -0.088, 0.088, "storeBlue", [-0.02, 0.02, DOOR_H]);
  store.push(
    box(-0.112, 0.112, g(EAVE), g(EAVE + 0.007), -0.094, 0.088, "roof", true),
    box(-0.106, 0.106, g(EAVE + 0.007), g(0.148), 0.082, 0.088, "woodTan", true),
    box(-0.056, 0.056, g(0.148), g(0.162), 0.082, 0.088, "woodTan", true),
    box(-0.052, 0.052, g(0.126), g(0.144), 0.088, 0.0902, "sign"),
    box(-0.042, 0.042, g(0.131), g(0.139), 0.0902, 0.0914, "white"),
    box(-0.106, 0.106, 0, g(0.003), 0.088, 0.122, "woodDark", true),
    box(-0.1, -0.094, 0, g(0.052), 0.114, 0.12, "woodDark", true),
    box(0.094, 0.1, 0, g(0.052), 0.114, 0.12, "woodDark", true),
    box(-0.074, -0.054, 0, g(0.016), 0.098, 0.116, "wood", true),
    box(-0.07, -0.058, g(0.016), g(0.03), 0.102, 0.114, "wood", true),
    box(0.072, 0.088, 0, g(0.02), 0.098, 0.114, "woodDark", true, { shape: "cyl" }),
    box(-0.05, 0.03, g(0.016), g(0.028), 0.028, 0.044, "wood", true),
    box(-0.048, 0.028, g(0.028), g(0.031), 0.026, 0.046, "woodTan")
  );
  floorBoards(store, -0.098, 0.098, -0.082, 0.082, "wood");
  baseboard(store, 0.104, -0.088, 0.088, "woodDark");
  belt(store, 0.104, -0.088, 0.088, "woodTan");
  corners(store, 0.104, -0.088, 0.088, "woodTan");
  // Sit the clapboards proud of the wall so their backs do not share the wall face.
  for (let y = 0.012; y < 0.11; y += 0.012) {
    store.push(box(-0.104, -0.024, g(y), g(y + 0.0014), 0.08845, 0.08955, "woodTan"));
    store.push(box(0.024, 0.104, g(y), g(y + 0.0014), 0.08845, 0.08955, "woodTan"));
  }
  slab(store, -0.098, 0.098, -0.082, 0.082, [-0.096, -0.056, -0.072, 0.046], "woodDark");
  stairs(store, -0.094, -0.06, -0.072, 0.042, "woodTan");
  partition(store, -0.054, 0.098, -0.002, 0, SLAB0, 0.018, 0.054, "storeBlue");
  partition(store, -0.054, 0.098, -0.002, FLOOR, EAVE, 0.016, 0.052, "storeBlue");
  rail(store, -0.058, -0.054, -0.072, 0.04, "woodTan");
  doorFrame(store, -0.02, 0.02, 0, DOOR_H, 0.088, "woodTan");
  doorLeaves(store, -0.02, 0.02, 0, DOOR_H, 0.088, "woodDark", false);
  windowAt(store, -0.082, -0.042, 0.018, 0.046, 0.0897, "woodTan");
  windowAt(store, 0.042, 0.082, 0.018, 0.046, 0.0897, "woodTan");
  windowAt(store, -0.082, -0.046, 0.07, 0.104, 0.0897, "woodDark");
  windowAt(store, 0.046, 0.082, 0.07, 0.104, 0.0897, "woodDark");
  windowSide(store, -0.104, -0.04, -0.006, 0.018, 0.046, "woodTan");
  windowSide(store, 0.104, -0.036, -0.004, 0.07, 0.104, "woodTan");
  for (let i = 0; i < 10; i++) {
    const x = -0.1 + (i + 0.5) * 0.2 / 10;
    // Nudge every other stripe so neighbouring faces are not coplanar.
    store.push(free("box", [x, g(0.052), 0.106 + (i % 2) * 0.00045], [0.2 / 10, 0.0016, 0.032], [0.38, 0, 0], i % 2 ? "white" : "red"));
  }
  shelf(store, -0.04, 0.08, -0.08, 0.02);
  shelf(store, -0.04, 0.08, -0.08, 0.034);
  shelf(store, 0.02, 0.09, -0.08, 0.078);
  store.push(box(-0.02, 0.02, g(0.02), g(0.03), -0.07, -0.05, "wood", true));
  store.push(box(0.04, 0.07, g(0.02), g(0.034), -0.068, -0.048, "hay", true));
  desk(store, 0.04, 0.04, FLOOR);
  bed(store, -0.04, 0.02, -0.07, -0.03, FLOOR);
  lamp(store, 0, 0.042, 0.076);
  parts["western-store"] = store;

  // Bank: lobby and vault downstairs, two offices upstairs, columns and steps
  // out front.
  const bank = townShell(0.1, -0.084, 0.084, "brick", [-0.02, 0.02, DOOR_H]);
  bank.push(
    box(-0.108, 0.108, g(EAVE), g(EAVE + 0.008), -0.09, 0.096, "stone", true),
    box(-0.056, 0.056, g(EAVE + 0.008), g(0.14), 0.062, 0.096, "stone", true),
    box(-0.046, 0.046, g(0.1), g(0.116), 0.084, 0.0862, "sign"),
    box(-0.036, 0.036, g(0.105), g(0.111), 0.0862, 0.0874, "gold"),
    box(-0.104, 0.104, 0, g(0.004), 0.084, 0.112, "stone", true),
    box(-0.09, 0.09, 0, g(0.008), 0.1, 0.118, "stone", true),
    box(-0.078, -0.064, g(0.004), g(EAVE), 0.09, 0.1, "stone", true, { shape: "cyl" }),
    box(0.064, 0.078, g(0.004), g(EAVE), 0.09, 0.1, "stone", true, { shape: "cyl" }),
    box(-0.08, -0.062, g(0.004), g(0.01), 0.088, 0.102, "stone", true),
    box(0.062, 0.08, g(0.004), g(0.01), 0.088, 0.102, "stone", true),
    box(-0.08, -0.062, g(EAVE - 0.006), g(EAVE), 0.088, 0.102, "stone"),
    box(0.062, 0.08, g(EAVE - 0.006), g(EAVE), 0.088, 0.102, "stone"),
    box(-0.04, 0.02, g(0.016), g(0.028), 0.02, 0.036, "woodDark", true),
    box(-0.038, 0.018, g(0.028), g(0.031), 0.018, 0.038, "stone"),
    free("cyl", [0, g(0.03), -0.076], [0.03, 0.0024, 0.03], [Math.PI / 2, 0, 0], "metalDark"),
    free("cyl", [0, g(0.03), -0.0744], [0.009, 0.002, 0.009], [Math.PI / 2, 0, 0], "gold")
  );
  floorBoards(bank, -0.094, 0.094, -0.078, 0.078, "stone");
  baseboard(bank, 0.1, -0.084, 0.084, "stone");
  belt(bank, 0.1, -0.084, 0.084, "stone");
  corners(bank, 0.1, -0.084, 0.084, "stone");
  slab(bank, -0.094, 0.094, -0.078, 0.078, [0.054, 0.094, -0.07, 0.042], "stone");
  stairs(bank, 0.058, 0.092, -0.07, 0.038, "stone");
  partition(bank, -0.094, 0.052, -0.008, 0, SLAB0, -0.042, -0.006, "brick");
  partition(bank, -0.094, 0.052, -0.008, FLOOR, EAVE, -0.02, 0.016, "brick");
  rail(bank, 0.05, 0.054, -0.07, 0.036, "stone");
  doorFrame(bank, -0.02, 0.02, 0, DOOR_H, 0.084, "stone");
  doorLeaves(bank, -0.02, 0.02, 0, DOOR_H, 0.084, "woodDark", false);
  windowAt(bank, -0.074, -0.042, 0.02, 0.048, 0.084, "stone");
  windowAt(bank, 0.042, 0.074, 0.02, 0.048, 0.084, "stone");
  windowAt(bank, -0.074, -0.042, 0.07, 0.104, 0.084, "stone");
  windowAt(bank, 0.042, 0.074, 0.07, 0.104, 0.084, "stone");
  windowSide(bank, -0.1, -0.04, -0.006, 0.02, 0.048, "stone");
  windowSide(bank, 0.1, -0.036, -0.004, 0.07, 0.104, "stone");
  desk(bank, -0.05, 0.048, 0);
  desk(bank, -0.05, 0.04, FLOOR);
  desk(bank, -0.04, -0.05, FLOOR);
  lamp(bank, 0, 0.042, 0.072);
  parts["western-bank"] = bank;

  // Chapel: one open nave under the pitched roof, with double doors, pews,
  // a center aisle, and an altar. Steeple and cross above the front gable.
  const pitch = Math.PI / 4;
  const chapelDoor = 0.072;
  const chapel = townShell(0.082, -0.104, 0.074, "white", [-0.02, 0.02, chapelDoor]);
  chapel.push(
    // Roof boards meet at the ridge, sit on the wall tops, and overhang the eaves.
    free("box", [-0.044, g(0.164), -0.015], [0.13, 0.005, 0.194], [0, 0, pitch], "roof"),
    free("box", [0.044, g(0.164), -0.015], [0.13, 0.005, 0.194], [0, 0, -pitch], "roof"),
    // Gable ends fill the triangle under the roof. The prism points up after the turn.
    free("prism", [0, g(0.146), 0.074], [0.194, 0.008, 0.123], [-Math.PI / 2, 0, 0], "white"),
    free("prism", [0, g(0.146), -0.104], [0.194, 0.008, 0.123], [-Math.PI / 2, 0, 0], "white"),
    box(-0.018, 0.018, g(0.168), g(0.226), 0.03, 0.066, "white", true),
    box(-0.009, 0.009, g(0.198), g(0.214), 0.066, 0.0674, "shadow"),
    box(-0.0032, 0.0032, g(0.198), g(0.207), 0.042, 0.05, "gold", false, { shape: "cone" }),
    box(-0.022, 0.022, g(0.226), g(0.258), 0.028, 0.068, "roof", false, { shape: "cone" }),
    box(-0.0014, 0.0014, g(0.256), g(0.278), 0.046, 0.0484, "woodDark"),
    box(-0.008, 0.008, g(0.265), g(0.2684), 0.046, 0.0484, "woodDark"),
    box(-0.024, 0.024, 0, g(0.004), 0.074, 0.092, "stone", true)
  );
  for (let y = 0; y < 0.092; y += 0.004) {
    const w = Math.max(0.004, 0.082 * (1 - y / 0.092));
    chapel.push(solid(-w, w, g(EAVE + y), g(EAVE + y + 0.004), -0.104, 0.074));
  }
  floorBoards(chapel, -0.076, 0.076, -0.098, 0.068, "wood");
  doorFrame(chapel, -0.02, 0.02, 0, chapelDoor, 0.074, "woodDark");
  doorLeaves(chapel, -0.02, 0.02, 0, chapelDoor, 0.074, "woodDark", true);
  windowAt(chapel, -0.01, 0.01, 0.086, 0.108, 0.074, "woodDark");
  windowSide(chapel, -0.082, -0.078, -0.05, 0.028, 0.09, "woodDark");
  windowSide(chapel, 0.082, -0.078, -0.05, 0.028, 0.09, "woodDark");
  windowSide(chapel, -0.082, -0.028, 0.0, 0.028, 0.09, "woodDark");
  windowSide(chapel, 0.082, -0.028, 0.0, 0.028, 0.09, "woodDark");
  windowSide(chapel, -0.082, 0.016, 0.044, 0.028, 0.09, "woodDark");
  windowSide(chapel, 0.082, 0.016, 0.044, 0.028, 0.09, "woodDark");
  // Pews face the altar and leave the aisle and the doorway clear.
  [-0.046, -0.022, 0.002, 0.026].forEach(function (z) {
    chapel.push(box(-0.07, -0.024, g(0.008), g(0.014), z, z + 0.012, "woodTan", true));
    chapel.push(box(-0.07, -0.024, g(0.014), g(0.026), z + 0.009, z + 0.012, "woodDark", true));
    chapel.push(box(0.024, 0.07, g(0.008), g(0.014), z, z + 0.012, "woodTan", true));
    chapel.push(box(0.024, 0.07, g(0.014), g(0.026), z + 0.009, z + 0.012, "woodDark", true));
  });
  chapel.push(box(-0.024, 0.024, g(0.002), g(0.022), -0.094, -0.078, "woodDark", true));
  chapel.push(box(-0.0022, 0.0022, g(0.022), g(0.05), -0.09, -0.086, "woodDark"));
  chapel.push(box(-0.01, 0.01, g(0.036), g(0.0404), -0.09, -0.086, "woodDark"));
  parts["western-chapel"] = chapel;

  cache[inset] = parts;
  return parts;
}
