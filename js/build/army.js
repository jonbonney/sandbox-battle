import { box, free, solid } from "./box-kit.js?v=pk7";

// The Army Men Pack: the green plastic soldiers' bucket of gear and
// fortifications. The front faces +z.

export const ARMY_TYPES = [
  "army-sandbags", "army-tower", "army-bunker", "army-wire",
  "army-hedgehog", "army-tent", "army-jeep"
];

const cache = {};

export function armyParts(inset) {
  if (cache[inset]) return cache[inset];
  const g = (y) => inset + y;
  const parts = {};

  // Sandbag wall: three staggered rows, chest high so you can shoot over it.
  const bags = [solid(-0.06, 0.06, 0, g(0.036), -0.015, 0.015)];
  for (let r = 0; r < 3; r++) {
    const y0 = r ? g(r * 0.012 - 0.002) : 0;
    const y1 = g(r * 0.012 + 0.013);
    const start = r % 2 ? -0.06 : -0.075;
    for (let x = start; x < 0.06; x += 0.03) {
      const x0 = Math.max(-0.06, x);
      const x1 = Math.min(0.06, x + 0.031);
      if (x1 - x0 < 0.01) continue;
      bags.push(box(x0, x1, y0, y1, -0.015, 0.015, "sandbag", false, { shape: "sphere" }));
    }
  }
  parts["army-sandbags"] = bags;

  // Watchtower: climb the front ladder to a railed platform under a roof.
  const tower = [
    box(-0.036, 0.036, g(0.066), g(0.072), -0.036, 0.036, "armyDark", true),
    box(-0.036, 0.036, g(0.072), g(0.09), -0.036, -0.032, "armyGreen", true),
    box(-0.036, -0.032, g(0.072), g(0.09), -0.032, 0.036, "armyGreen", true),
    box(0.032, 0.036, g(0.072), g(0.09), -0.032, 0.036, "armyGreen", true),
    box(-0.032, -0.012, g(0.072), g(0.09), 0.032, 0.036, "armyGreen", true),
    box(0.012, 0.032, g(0.072), g(0.09), 0.032, 0.036, "armyGreen", true),
    box(-0.042, 0.042, g(0.124), g(0.13), -0.042, 0.042, "armyDark", true),
    box(-0.011, -0.008, 0, g(0.072), 0.038, 0.041, "armyDark"),
    box(0.008, 0.011, 0, g(0.072), 0.038, 0.041, "armyDark"),
    solid(-0.012, 0.012, 0, g(0.072), 0.036, 0.042)
  ];
  for (let y = 0.012; y < 0.072; y += 0.01) {
    tower.push(box(-0.009, 0.009, g(y), g(y + 0.002), 0.0385, 0.0405, "armyDark"));
  }
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
    const x = c[0] * 0.031;
    const z = c[1] * 0.031;
    tower.push(box(x - 0.003, x + 0.003, 0, g(0.066), z - 0.003, z + 0.003, "armyGreen", true));
    tower.push(box(x - 0.002, x + 0.002, g(0.09), g(0.124), z - 0.002, z + 0.002, "armyGreen", true));
  });
  [-1, 1].forEach(function (s) {
    tower.push(free("box", [s * 0.031, inset + 0.034, 0], [0.003, 0.003, 0.078], [0.9, 0, 0], "armyGreen"));
    tower.push(free("box", [0, inset + 0.034, s * 0.031], [0.078, 0.003, 0.003], [0, 0, 0.9], "armyGreen"));
  });
  parts["army-tower"] = tower;

  // Concrete bunker: duck in through the front, peek out of the gun slits,
  // stand on the roof.
  const h = 0.052;
  parts["army-bunker"] = [
    box(-0.06, 0.06, 0, g(h), -0.045, -0.037, "concrete", true),
    box(-0.06, -0.052, 0, g(h), -0.037, 0.037, "concrete", true),
    box(0.052, 0.06, 0, g(h), -0.037, 0.037, "concrete", true),
    box(-0.06, -0.016, 0, g(h), 0.037, 0.045, "concrete", true),
    box(0.016, 0.06, 0, g(h), 0.037, 0.045, "concrete", true),
    box(-0.064, 0.064, g(h), g(h + 0.01), -0.049, 0.049, "concrete", true),
    box(-0.048, -0.024, g(0.034), g(0.04), 0.045, 0.0455, "shadow"),
    box(0.024, 0.048, g(0.034), g(0.04), 0.045, 0.0455, "shadow"),
    box(-0.016, 0.016, g(0.001), g(0.05), -0.037, -0.036, "shadow"),
    box(-0.05, -0.02, g(h + 0.01), g(h + 0.02), -0.03, -0.01, "sandbag", true, { shape: "sphere" }),
    box(0.01, 0.045, g(h + 0.01), g(h + 0.018), 0.0, 0.025, "sandbag", true, { shape: "sphere" })
  ];

  // Barbed wire: coils strung between three stakes.
  const wire = [solid(-0.06, 0.06, 0, g(0.03), -0.016, 0.016)];
  [-0.056, 0, 0.056].forEach(function (x) {
    wire.push(box(x - 0.002, x + 0.002, 0, g(0.036), -0.002, 0.002, "metalDark"));
  });
  for (let x = -0.054; x <= 0.054; x += 0.006) {
    const tilt = Math.round(x / 0.006) % 2 ? 0.25 : -0.25;
    wire.push(free("torus", [x, inset + 0.016, 0], [0.03, 0.03, 0.03], [tilt, Math.PI / 2, 0], "wire"));
  }
  parts["army-wire"] = wire;

  // Czech hedgehog tank trap: three crossed steel beams.
  const trap = [solid(-0.014, 0.014, 0, g(0.034), -0.014, 0.014)];
  for (let i = 0; i < 3; i++) {
    trap.push(free("box", [0, inset + 0.018, 0], [0.006, 0.062, 0.006], [0, (i / 3) * Math.PI * 2, 0.96], "rust"));
  }
  parts["army-hedgehog"] = trap;

  // Army tent: an olive A-frame with dark doorways at both ends.
  parts["army-tent"] = [
    free("prism", [0, inset + 0.015, 0], [0.069, 0.08, 0.06], [-Math.PI / 2, 0, 0], "armyCanvas"),
    free("prism", [0, inset + 0.0085, 0], [0.032, 0.0806, 0.034], [-Math.PI / 2, 0, 0], "shadow"),
    box(-0.0012, 0.0012, 0, g(0.052), 0.039, 0.042, "woodDark"),
    solid(-0.03, 0.03, 0, g(0.015), -0.04, 0.04),
    solid(-0.019, 0.019, 0, g(0.03), -0.04, 0.04),
    solid(-0.008, 0.008, 0, g(0.044), -0.04, 0.04)
  ];

  // Willys jeep, front to +z: open tub with seats, slatted grille between round
  // headlights, fenders over the wheels, a fold-up windshield, white hood star,
  // pedestal machine gun, spare tire and jerry can on the back, whip antenna.

  const jeep = [
    box(-0.019, 0.019, g(0.008), g(0.014), -0.042, 0.042, "armyDark"),
    box(-0.02, 0.02, g(0.012), g(0.016), -0.042, 0.004, "armyGreen"),
    box(-0.02, -0.017, g(0.012), g(0.03), -0.042, 0.004, "armyGreen"),
    box(0.017, 0.02, g(0.012), g(0.03), -0.042, 0.004, "armyGreen"),
    box(-0.02, 0.02, g(0.012), g(0.03), -0.042, -0.039, "armyGreen"),
    box(-0.02, 0.02, g(0.016), g(0.032), 0.002, 0.006, "armyGreen"),
    box(-0.016, 0.016, g(0.016), g(0.031), 0.006, 0.043, "armyGreen"),
    box(-0.0004, 0.0004, g(0.031), g(0.0313), 0.007, 0.042, "armyDark"),
    box(-0.016, 0.016, g(0.012), g(0.031), 0.043, 0.0455, "armyGreen"),
    box(-0.029, -0.016, g(0.025), g(0.027), 0.012, 0.045, "armyGreen"),
    box(0.016, 0.029, g(0.025), g(0.027), 0.012, 0.045, "armyGreen"),
    box(-0.029, -0.02, g(0.025), g(0.027), -0.04, -0.012, "armyGreen"),
    box(0.02, 0.029, g(0.025), g(0.027), -0.04, -0.012, "armyGreen"),
    box(-0.027, 0.027, g(0.007), g(0.011), 0.045, 0.049, "armyDark"),
    box(-0.02, -0.012, g(0.009), g(0.013), -0.046, -0.042, "armyDark"),
    box(0.012, 0.02, g(0.009), g(0.013), -0.046, -0.042, "armyDark"),
    box(-0.0195, -0.016, g(0.024), g(0.028), -0.0425, -0.0415, "red"),
    box(0.016, 0.0195, g(0.024), g(0.028), -0.0425, -0.0415, "red"),
    free("box", [0, g(0.041), 0.0055], [0.036, 0.019, 0.0008], [-0.15, 0, 0], "armyGreen"),
    free("box", [0, g(0.041), 0.0055], [0.031, 0.014, 0.0012], [-0.15, 0, 0], "glassDark"),
    box(-0.016, -0.004, g(0.016), g(0.021), -0.016, -0.004, "seat"),
    box(-0.016, -0.004, g(0.021), g(0.032), -0.018, -0.015, "seat"),
    box(0.004, 0.016, g(0.016), g(0.021), -0.016, -0.004, "seat"),
    box(0.004, 0.016, g(0.021), g(0.032), -0.018, -0.015, "seat"),
    box(-0.017, 0.017, g(0.016), g(0.021), -0.036, -0.026, "seat"),
    box(-0.017, 0.017, g(0.021), g(0.03), -0.039, -0.036, "seat"),
    free("cyl", [-0.01, g(0.029), 0.0], [0.0016, 0.012, 0.0016], [0.7, 0, 0], "tire"),
    free("torus", [-0.01, g(0.033), -0.004], [0.011, 0.011, 0.011], [-0.9, 0, 0], "tire", { top: 0.1 }),
    free("star", [0, g(0.0314), 0.026], [0.014, 0.014, 1], [-Math.PI / 2, 0, 0], "white"),
    box(-0.029, -0.016, g(0.019), g(0.027), 0.0435, 0.0455, "armyGreen"),
    box(0.016, 0.029, g(0.019), g(0.027), 0.0435, 0.0455, "armyGreen"),
    box(-0.0012, 0.0012, g(0.016), g(0.04), -0.0232, -0.0208, "metalDark", false, { shape: "cyl" }),
    box(-0.0022, 0.0022, g(0.04), g(0.0455), -0.028, -0.015, "metalDark"),
    box(0.0022, 0.0062, g(0.038), g(0.0435), -0.026, -0.019, "armyDark"),
    free("cyl", [0, g(0.0428), -0.006], [0.0018, 0.017, 0.0018], [Math.PI / 2, 0, 0], "metalDark"),
    free("cyl", [-0.007, g(0.0215), -0.046], [0.019, 0.006, 0.019], [Math.PI / 2, 0, 0], "tire"),
    free("cyl", [-0.007, g(0.0215), -0.0492], [0.009, 0.001, 0.009], [Math.PI / 2, 0, 0], "armyGreen"),
    box(0.008, 0.017, g(0.013), g(0.029), -0.0475, -0.0425, "armyDark"),
    box(0.0105, 0.0145, g(0.029), g(0.031), -0.0465, -0.0435, "armyDark"),
    box(-0.019, -0.0175, g(0.03), g(0.078), -0.0405, -0.039, "armyDark", false, { shape: "cyl" }),
    solid(-0.029, 0.029, 0, g(0.031), -0.05, 0.049)
  ];
  for (let x = -0.006; x <= 0.0061; x += 0.002) {
    jeep.push(box(x - 0.0007, x + 0.0007, g(0.015), g(0.028), 0.0455, 0.0462, "shadow"));
  }
  [-1, 1].forEach(function (s) {
    jeep.push(free("cyl", [s * 0.011, g(0.024), 0.0458], [0.0085, 0.0015, 0.0085], [Math.PI / 2, 0, 0], "metal"));
    jeep.push(free("cyl", [s * 0.011, g(0.024), 0.0466], [0.0065, 0.0012, 0.0065], [Math.PI / 2, 0, 0], "glowYellow"));
  });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
    const steer = c[1] > 0 ? -0.22 : 0;
    jeep.push(free("cyl", [c[0] * 0.0245, g(0.012), c[1] * 0.026], [0.024, 0.008, 0.024], [0, steer, Math.PI / 2], "tire"));
    jeep.push(free("cyl", [c[0] * 0.0287, g(0.012), c[1] * 0.026], [0.012, 0.0012, 0.012], [0, steer, Math.PI / 2], "armyGreen"));
  });
  parts["army-jeep"] = jeep;

  cache[inset] = parts;
  return parts;
}
