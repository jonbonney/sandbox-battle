import { box, free, solid } from "./box-kit.js?v=pk9";

// The Wild West Pack: a dime-store cowboy set of painted wood and tin. The
// front faces +z.

export const WESTERN_TYPES = [
  "western-saloon", "western-tower", "western-cactus", "western-wagon",
  "western-hay", "western-fence", "western-mine", "western-sheriff",
  "western-store", "western-bank", "western-chapel"
];

const cache = {};

export function westernParts(inset) {
  if (cache[inset]) return cache[inset];
  const g = (y) => inset + y;
  const parts = {};

  // Saloon: walk in through the swinging doors; tall false front with a sign,
  // a porch with an awning you can stand under, and a flat roof to stand on.
  const h = 0.07;
  parts["western-saloon"] = [
    box(-0.06, 0.06, 0, g(h), -0.045, -0.039, "woodRed", true),
    box(-0.06, -0.054, 0, g(h), -0.039, 0.039, "woodRed", true),
    box(0.054, 0.06, 0, g(h), -0.039, 0.039, "woodRed", true),
    box(-0.06, -0.017, 0, g(h), 0.039, 0.045, "woodRed", true),
    box(0.017, 0.06, 0, g(h), 0.039, 0.045, "woodRed", true),
    box(-0.017, 0.017, g(0.054), g(h), 0.039, 0.045, "woodRed", true),
    box(-0.063, 0.063, g(h), g(h + 0.006), -0.048, 0.045, "roof", true),
    box(-0.06, 0.06, g(h + 0.006), g(0.1), 0.039, 0.045, "woodTan", true),
    box(-0.03, 0.03, g(0.1), g(0.11), 0.039, 0.045, "woodTan", true),
    box(-0.04, 0.04, g(0.078), g(0.094), 0.045, 0.047, "sign"),
    box(-0.032, 0.032, g(0.084), g(0.088), 0.047, 0.048, "yellow"),
    box(-0.06, 0.06, 0, g(0.004), 0.045, 0.075, "woodDark", true),
    box(-0.058, -0.053, 0, g(0.056), 0.07, 0.075, "woodDark", true),
    box(0.053, 0.058, 0, g(0.056), 0.07, 0.075, "woodDark", true),
    box(-0.062, 0.062, g(0.056), g(0.061), 0.045, 0.078, "roof", true),
    box(-0.016, -0.001, g(0.016), g(0.04), 0.041, 0.043, "woodTan"),
    box(0.001, 0.016, g(0.016), g(0.04), 0.041, 0.043, "woodTan"),
    box(-0.048, -0.028, g(0.024), g(0.044), 0.045, 0.0465, "glassDark"),
    box(0.028, 0.048, g(0.024), g(0.044), 0.045, 0.0465, "glassDark")
  ];

  // Water tower: four legs you can walk between, a banded tank and a cone roof.
  const tower = [
    box(-0.036, 0.036, g(0.07), g(0.112), -0.036, 0.036, "woodTan", true, { shape: "cyl" }),
    box(-0.037, 0.037, g(0.08), g(0.083), -0.037, 0.037, "iron", false, { shape: "cyl" }),
    box(-0.037, 0.037, g(0.1), g(0.103), -0.037, 0.037, "iron", false, { shape: "cyl" }),
    box(-0.04, 0.04, g(0.112), g(0.132), -0.04, 0.04, "roof", false, { shape: "cone" }),
    box(-0.03, 0.03, g(0.066), g(0.07), -0.03, 0.03, "woodDark", true),
    free("cyl", [0.03, inset + 0.06, 0.03], [0.006, 0.03, 0.006], [0.5, 0, -0.5], "iron")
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

  // Saguaro cactus with two arms and a pink flower on top.
  parts["western-cactus"] = [
    box(-0.008, 0.008, 0, g(0.075), -0.008, 0.008, "cactus", true, { shape: "cyl" }),
    box(-0.008, 0.008, g(0.069), g(0.081), -0.008, 0.008, "cactus", false, { shape: "sphere" }),
    free("cyl", [-0.014, inset + 0.034, 0], [0.01, 0.016, 0.01], [0, 0, Math.PI / 2], "cactus"),
    box(-0.025, -0.015, g(0.03), g(0.056), -0.005, 0.005, "cactus", false, { shape: "cyl" }),
    box(-0.025, -0.015, g(0.051), g(0.061), -0.005, 0.005, "cactus", false, { shape: "sphere" }),
    free("cyl", [0.014, inset + 0.044, 0], [0.01, 0.016, 0.01], [0, 0, Math.PI / 2], "cactus"),
    box(0.015, 0.025, g(0.04), g(0.064), -0.005, 0.005, "cactus", false, { shape: "cyl" }),
    box(0.015, 0.025, g(0.059), g(0.069), -0.005, 0.005, "cactus", false, { shape: "sphere" }),
    box(-0.004, 0.004, g(0.079), g(0.087), -0.004, 0.004, "pink", false, { shape: "sphere" })
  ];

  // Covered wagon, front to +z, with a canvas top over a red bed.
  const wagon = [
    box(-0.024, 0.024, g(0.012), g(0.03), -0.042, 0.042, "woodRed"),
    free("cyl", [0, inset + 0.03, 0], [0.05, 0.07, 0.044], [Math.PI / 2, 0, 0], "canvas"),
    box(-0.002, 0.002, g(0.012), g(0.016), 0.042, 0.072, "woodDark"),
    solid(-0.03, 0.03, 0, g(0.052), -0.042, 0.042)
  ];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
    wagon.push(free("cyl", [c[0] * 0.028, inset + 0.015, c[1] * 0.028], [0.03, 0.005, 0.03], [0, 0, Math.PI / 2], "woodDark"));
    wagon.push(free("cyl", [c[0] * 0.031, inset + 0.015, c[1] * 0.028], [0.008, 0.004, 0.008], [0, 0, Math.PI / 2], "iron"));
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
    box(-0.065, -0.022, 0, g(0.075), -0.06, 0.04, "rock", true),
    box(0.022, 0.065, 0, g(0.075), -0.06, 0.04, "rock", true),
    box(-0.022, 0.022, 0, g(0.075), -0.06, -0.03, "rock", true),
    box(-0.022, 0.022, g(0.052), g(0.075), -0.03, 0.04, "rock", true),
    box(-0.05, 0, g(0.075), g(0.088), -0.05, 0.01, "rockDark", true),
    box(0.01, 0.055, g(0.075), g(0.083), -0.045, 0.02, "rockDark", true),
    box(-0.022, 0.022, g(0.001), g(0.052), -0.0305, -0.0295, "shadow"),
    box(-0.0222, -0.0212, 0, g(0.052), -0.03, 0.036, "shadow"),
    box(0.0212, 0.0222, 0, g(0.052), -0.03, 0.036, "shadow"),
    box(-0.022, 0.022, g(0.051), g(0.0515), -0.03, 0.036, "shadow"),
    box(-0.027, -0.02, 0, g(0.057), 0.038, 0.045, "woodDark", true),
    box(0.02, 0.027, 0, g(0.057), 0.038, 0.045, "woodDark", true),
    box(-0.029, 0.029, g(0.052), g(0.059), 0.038, 0.045, "woodDark"),
    box(-0.003, 0.003, g(0.042), g(0.049), 0.045, 0.049, "lamp", false, { flame: true }),
    box(-0.012, -0.009, g(0.001), g(0.003), -0.03, 0.08, "iron"),
    box(0.009, 0.012, g(0.001), g(0.003), -0.03, 0.08, "iron"),
    box(-0.011, 0.011, g(0.004), g(0.02), -0.022, -0.004, "iron", true),
    box(-0.008, 0.008, g(0.02), g(0.025), -0.02, -0.006, "gold")
  ];
  for (let z = -0.02; z < 0.08; z += 0.014) {
    mine.push(box(-0.016, 0.016, g(0.0002), g(0.0012), z - 0.003, z + 0.003, "woodDark"));
  }
  parts["western-mine"] = mine;

  // A walk-in room: four solid walls hx wide from z0 to z1, h tall, with a
  // doorway from x d0 to d1 (dh tall) in the front wall.
  function room(hx, z0, z1, h, m, d0, d1, dh) {
    const t = 0.006;
    return [
      box(-hx, hx, 0, g(h), z0, z0 + t, m, true),
      box(-hx, -hx + t, 0, g(h), z0 + t, z1 - t, m, true),
      box(hx - t, hx, 0, g(h), z0 + t, z1 - t, m, true),
      box(-hx, d0, 0, g(h), z1 - t, z1, m, true),
      box(d1, hx, 0, g(h), z1 - t, z1, m, true),
      box(d0, d1, g(dh), g(h), z1 - t, z1, m, true)
    ];
  }

  // Sheriff's office: an adobe jailhouse with a star on the sign, a barred
  // window, a flat roof to stand on and a hitching post out front.
  const sheriff = room(0.045, -0.04, 0.04, 0.06, "adobe", -0.032, -0.004, 0.05).concat([
    box(-0.048, 0.048, g(0.06), g(0.065), -0.043, 0.043, "roof", true),
    box(-0.045, 0.045, g(0.065), g(0.08), 0.034, 0.04, "adobe", true),
    box(-0.03, 0.03, g(0.066), g(0.078), 0.04, 0.042, "sign"),
    free("star", [0, g(0.072), 0.0425], [0.011, 0.011, 1], [0, 0, 0], "yellow"),
    box(0.01, 0.034, g(0.022), g(0.044), 0.04, 0.041, "glassDark"),
    box(-0.04, 0.04, 0, g(0.003), 0.04, 0.062, "woodDark", true),
    box(0.03, 0.034, 0, g(0.024), 0.056, 0.06, "woodDark", true),
    box(0.006, 0.01, 0, g(0.024), 0.056, 0.06, "woodDark", true),
    box(0.006, 0.034, g(0.02), g(0.023), 0.057, 0.059, "woodDark")
  ]);
  for (let x = 0.014; x < 0.032; x += 0.005) {
    sheriff.push(box(x - 0.0008, x + 0.0008, g(0.022), g(0.044), 0.041, 0.042, "iron"));
  }
  parts["western-sheriff"] = sheriff;

  // General store: painted blue clapboard under a tall false front, a striped
  // awning over the porch, and a barrel and crates waiting to be loaded.
  const store = room(0.055, -0.045, 0.045, 0.065, "storeBlue", -0.016, 0.016, 0.05).concat([
    box(-0.058, 0.058, g(0.065), g(0.071), -0.048, 0.045, "roof", true),
    box(-0.055, 0.055, g(0.071), g(0.095), 0.039, 0.045, "woodTan", true),
    box(-0.044, 0.044, g(0.076), g(0.09), 0.045, 0.047, "sign"),
    box(-0.036, 0.036, g(0.081), g(0.085), 0.047, 0.048, "white"),
    box(-0.048, -0.024, g(0.02), g(0.042), 0.045, 0.0465, "glassDark"),
    box(0.024, 0.048, g(0.02), g(0.042), 0.045, 0.0465, "glassDark"),
    box(-0.055, 0.055, 0, g(0.003), 0.045, 0.07, "woodDark", true),
    box(-0.05, -0.034, 0, g(0.016), 0.052, 0.068, "wood", true),
    box(-0.047, -0.037, g(0.016), g(0.03), 0.055, 0.065, "wood", true),
    box(0.04, 0.052, 0, g(0.018), 0.054, 0.066, "woodDark", true, { shape: "cyl" })
  ]);
  for (let i = 0; i < 8; i++) {
    const x = -0.0525 + (i + 0.5) * 0.105 / 8;
    store.push(free("box", [x, g(0.054), 0.057], [0.105 / 8, 0.0015, 0.026], [0.35, 0, 0], i % 2 ? "white" : "red"));
  }
  parts["western-store"] = store;

  // Bank: a brick strongroom with stone columns and steps, gold lettering and
  // a vault door at the back.
  const bank = room(0.05, -0.04, 0.04, 0.075, "brick", -0.015, 0.015, 0.05).concat([
    box(-0.054, 0.054, g(0.075), g(0.082), -0.044, 0.05, "stone", true),
    box(-0.03, 0.03, g(0.082), g(0.09), 0.032, 0.05, "stone", true),
    box(-0.036, 0.036, g(0.058), g(0.07), 0.04, 0.042, "sign"),
    box(-0.028, 0.028, g(0.062), g(0.066), 0.042, 0.043, "gold"),
    box(-0.05, 0.05, 0, g(0.004), 0.04, 0.056, "stone", true),
    box(-0.05, -0.04, g(0.004), g(0.075), 0.045, 0.051, "stone", true),
    box(0.04, 0.05, g(0.004), g(0.075), 0.045, 0.051, "stone", true),
    box(-0.028, -0.02, g(0.004), g(0.075), 0.044, 0.052, "stone", false, { shape: "cyl" }),
    box(0.02, 0.028, g(0.004), g(0.075), 0.044, 0.052, "stone", false, { shape: "cyl" }),
    box(-0.036, -0.026, g(0.026), g(0.044), 0.04, 0.0415, "glassDark"),
    box(0.026, 0.036, g(0.026), g(0.044), 0.04, 0.0415, "glassDark"),
    free("cyl", [0, g(0.026), -0.0335], [0.03, 0.002, 0.03], [Math.PI / 2, 0, 0], "metalDark"),
    free("cyl", [0, g(0.026), -0.0322], [0.008, 0.002, 0.008], [Math.PI / 2, 0, 0], "gold")
  ]);
  parts["western-bank"] = bank;

  // Chapel: whitewashed walls under a pitched roof, a steeple with a bell and
  // a cross, double doors and tall windows down the sides.
  const r = Math.PI / 4;
  const chapel = room(0.04, -0.06, 0.04, 0.058, "white", -0.012, 0.012, 0.046).concat([
    box(-0.04, 0.04, g(0.056), g(0.06), -0.06, 0.04, "white", true),
    free("box", [-0.021, g(0.08), -0.01], [0.064, 0.004, 0.106], [0, 0, r], "roof"),
    free("box", [0.021, g(0.08), -0.01], [0.064, 0.004, 0.106], [0, 0, -r], "roof"),
    box(-0.013, 0.013, g(0.058), g(0.125), 0.014, 0.042, "white", true),
    box(-0.007, 0.007, g(0.104), g(0.118), 0.042, 0.043, "shadow"),
    box(-0.003, 0.003, g(0.104), g(0.112), 0.024, 0.03, "gold", false, { shape: "cone" }),
    box(-0.017, 0.017, g(0.125), g(0.155), 0.011, 0.045, "roof", false, { shape: "cone" }),
    box(-0.001, 0.001, g(0.153), g(0.172), 0.027, 0.029, "woodDark"),
    box(-0.006, 0.006, g(0.162), g(0.165), 0.027, 0.029, "woodDark"),
    box(-0.0235, -0.012, 0, g(0.046), 0.04, 0.0415, "woodDark"),
    box(0.012, 0.0235, 0, g(0.046), 0.04, 0.0415, "woodDark")
  ]);
  for (let y = 0; y < 0.04; y += 0.004) {
    const w = 0.04 - y - 0.004;
    chapel.push(box(-w, w, g(0.06 + y), g(0.064 + y), 0.034, 0.04, "white"));
    chapel.push(box(-w, w, g(0.06 + y), g(0.064 + y), -0.06, -0.054, "white"));
    chapel.push(solid(-(0.037 - y), 0.037 - y, g(0.06 + y), g(0.064 + y), -0.06, 0.04));
  }
  [-0.035, -0.01].forEach(function (z) {
    chapel.push(box(-0.0405, -0.04, g(0.018), g(0.044), z - 0.006, z + 0.006, "glassDark"));
    chapel.push(box(0.04, 0.0405, g(0.018), g(0.044), z - 0.006, z + 0.006, "glassDark"));
  });
  parts["western-chapel"] = chapel;

  cache[inset] = parts;
  return parts;
}
