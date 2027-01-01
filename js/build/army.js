import { box, free, solid } from "./box-kit.js?v=pk9";

// The Army Men Pack: the green plastic soldiers' bucket of gear and
// fortifications. The front faces +z.

export const ARMY_TYPES = [
  "army-sandbags", "army-tower", "army-bunker", "army-wire",
  "army-hedgehog", "army-tent", "army-jeep"
];

// Pillbox size, used by the mesh and by battle footing.
export const BUNKER = {
  hx: 0.06,
  hz: 0.045,
  wall: 0.008,
  h: 0.054,
  roof: 0.01
};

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

  // Concrete pillbox: walk in the front door, look out the rear gun slits,
  // stand on the roof behind a sandbag parapet at the back.
  const hx = BUNKER.hx;
  const hz = BUNKER.hz;
  const wall = BUNKER.wall;
  const h = BUNKER.h;
  const roof = BUNKER.roof;
  const door = 0.016;
  const doorH = 0.05;
  const slitY0 = 0.035;
  const slitY1 = 0.045;
  const plate = 0.005;
  const rim = 0.004;
  const lip = 0.0006;
  const bunker = [
    box(-hx, hx, 0, g(plate), -hz, hz, "concreteDark", true),
    box(-hx, hx, 0, g(plate), hz, hz + rim, "concreteDark", true, { slope: [g(lip), g(plate)] }),
    box(-hx, hx, 0, g(plate), -hz - rim, -hz, "concreteDark", true, { slope: [g(plate), g(lip)] }),
    box(-hx - rim, -hx, 0, g(plate), -hz, hz, "concreteDark", true, { slopeX: [g(plate), g(lip)] }),
    box(hx, hx + rim, 0, g(plate), -hz, hz, "concreteDark", true, { slopeX: [g(lip), g(plate)] }),
    box(hx, hx + rim, 0, g(plate), hz, hz + rim, "concreteDark", true, { hip: { ix: hx, iz: hz, ox: hx + rim, oz: hz + rim, high: g(plate), low: g(lip) } }),
    box(-hx - rim, -hx, 0, g(plate), hz, hz + rim, "concreteDark", true, { hip: { ix: -hx, iz: hz, ox: -hx - rim, oz: hz + rim, high: g(plate), low: g(lip) } }),
    box(hx, hx + rim, 0, g(plate), -hz - rim, -hz, "concreteDark", true, { hip: { ix: hx, iz: -hz, ox: hx + rim, oz: -hz - rim, high: g(plate), low: g(lip) } }),
    box(-hx - rim, -hx, 0, g(plate), -hz - rim, -hz, "concreteDark", true, { hip: { ix: -hx, iz: -hz, ox: -hx - rim, oz: -hz - rim, high: g(plate), low: g(lip) } }),
    box(-hx + wall, hx - wall, g(0.005), g(0.0068), -hz + wall, hz - wall, "shadow"),
    box(-hx - 0.004, hx + 0.004, g(h), g(h + roof), -hz - 0.004, hz + 0.004, "concrete", true)
  ];

  function slitFrame(x0, x1, y0, y1, z, outward) {
    const z0 = outward > 0 ? z : z + outward * 0.0016;
    const z1 = outward > 0 ? z + outward * 0.0016 : z;
    bunker.push(box(x0 - 0.002, x1 + 0.002, g(y1), g(y1 + 0.0022), z0, z1, "concreteDark"));
    bunker.push(box(x0 - 0.002, x1 + 0.002, g(y0 - 0.0022), g(y0), z0, z1, "concreteDark"));
    bunker.push(box(x0 - 0.0022, x0, g(y0), g(y1), z0, z1, "concreteDark"));
    bunker.push(box(x1, x1 + 0.0022, g(y0), g(y1), z0, z1, "concreteDark"));
  }

  function slitFrameSide(z0, z1, y0, y1, x, outward) {
    const xA = outward > 0 ? x : x + outward * 0.0016;
    const xB = outward > 0 ? x + outward * 0.0016 : x;
    bunker.push(box(xA, xB, g(y1), g(y1 + 0.0022), z0 - 0.002, z1 + 0.002, "concreteDark"));
    bunker.push(box(xA, xB, g(y0 - 0.0022), g(y0), z0 - 0.002, z1 + 0.002, "concreteDark"));
    bunker.push(box(xA, xB, g(y0), g(y1), z0 - 0.0022, z0, "concreteDark"));
    bunker.push(box(xA, xB, g(y0), g(y1), z1, z1 + 0.0022, "concreteDark"));
  }

  function sideWall(x0, x1, outward) {
    bunker.push(box(x0, x1, 0, g(h), -hz + wall, -0.014, "concrete", true));
    bunker.push(box(x0, x1, 0, g(h), 0.014, hz - wall, "concrete", true));
    bunker.push(box(x0, x1, 0, g(slitY0), -0.014, 0.014, "concrete", true));
    bunker.push(box(x0, x1, g(slitY1), g(h), -0.014, 0.014, "concrete", true));
    slitFrameSide(-0.014, 0.014, slitY0, slitY1, outward > 0 ? x1 : x0, outward);
  }
  sideWall(-hx, -hx + wall, -1);
  sideWall(hx - wall, hx, 1);

  const zf0 = hz - wall;
  const zf1 = hz;
  bunker.push(box(-hx, -door, 0, g(h), zf0, zf1, "concrete", true));
  bunker.push(box(door, hx, 0, g(h), zf0, zf1, "concrete", true));
  bunker.push(box(-door, door, g(doorH), g(h), zf0, zf1, "concrete", true));
  bunker.push(box(-door - 0.0024, -door, g(0.001), g(doorH), zf1, zf1 + 0.0016, "concreteDark"));
  bunker.push(box(door, door + 0.0024, g(0.001), g(doorH), zf1, zf1 + 0.0016, "concreteDark"));
  bunker.push(box(-door - 0.0024, door + 0.0024, g(doorH), g(doorH + 0.0024), zf1, zf1 + 0.0016, "concreteDark"));

  const zb0 = -hz;
  const zb1 = -hz + wall;
  bunker.push(box(-hx, -0.05, 0, g(h), zb0, zb1, "concrete", true));
  bunker.push(box(-0.022, 0.022, 0, g(h), zb0, zb1, "concrete", true));
  bunker.push(box(0.05, hx, 0, g(h), zb0, zb1, "concrete", true));
  [[-0.05, -0.022], [0.022, 0.05]].forEach(function (span) {
    bunker.push(box(span[0], span[1], 0, g(slitY0), zb0, zb1, "concrete", true));
    bunker.push(box(span[0], span[1], g(slitY1), g(h), zb0, zb1, "concrete", true));
    slitFrame(span[0], span[1], slitY0, slitY1, zb0, -1);
  });

  const roofTop = h + roof;
  for (let r = 0; r < 2; r++) {
    const y0 = g(roofTop - 0.0035 + r * 0.007);
    const y1 = g(roofTop + 0.008 + r * 0.007);
    const start = r ? -0.046 : -0.058;
    for (let x = start; x < 0.05; x += 0.028) {
      const x0 = Math.max(-0.056, x);
      const x1 = Math.min(0.056, x + 0.03);
      if (x1 - x0 < 0.012) continue;
      bunker.push(box(x0, x1, y0, y1, -0.046, -0.02, "sandbag", true, { shape: "sphere" }));
    }
  }
  parts["army-bunker"] = bunker;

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
