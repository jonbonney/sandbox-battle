import { box, free, solid } from "./box-kit.js?v=pk9";

// The Space Invaders Pack: tin flying saucers and glow-in-the-dark plastic.
// The front faces +z.

export const SPACE_TYPES = [
  "space-saucer", "space-rocket", "space-dome", "space-dish",
  "space-turret", "space-rocks", "space-pods"
];

const cache = {};

export function spaceParts(inset) {
  if (cache[inset]) return cache[inset];
  const g = (y) => inset + y;
  const parts = {};

  // Flying saucer on three legs, high enough to walk under its tractor beam,
  // with a little alien in the glass dome.
  const saucer = [
    box(-0.044, 0.044, g(0.05), g(0.06), -0.044, 0.044, "silver", false, { shape: "cyl", top: 1.6 }),
    box(-0.07, 0.07, g(0.06), g(0.07), -0.07, 0.07, "silver", false, { shape: "cyl", top: 0.55 }),
    box(-0.071, 0.071, g(0.059), g(0.062), -0.071, 0.071, "glowGreen", false, { shape: "cyl" }),
    box(-0.026, 0.026, g(0.07), g(0.096), -0.026, 0.026, "glass", false, { shape: "dome" }),
    box(-0.008, 0.008, g(0.07), g(0.086), -0.008, 0.008, "alien", false, { shape: "sphere" }),
    box(-0.03, 0.03, 0, g(0.05), -0.03, 0.03, "beam", false, { shape: "cyl", top: 0.5 }),
    solid(-0.062, 0.062, g(0.05), g(0.07), -0.062, 0.062),
    solid(-0.022, 0.022, g(0.07), g(0.092), -0.022, 0.022)
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const x = Math.sin(a) * 0.042;
    const z = Math.cos(a) * 0.042;
    saucer.push(box(x - 0.003, x + 0.003, 0, g(0.05), z - 0.003, z + 0.003, "metal", true, { shape: "cyl" }));
    saucer.push(box(x - 0.007, x + 0.007, 0, g(0.002), z - 0.007, z + 0.007, "metalDark", false, { shape: "cyl" }));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.sin(a) * 0.058;
    const z = Math.cos(a) * 0.058;
    saucer.push(box(x - 0.003, x + 0.003, g(0.062), g(0.068), z - 0.003, z + 0.003, "glowYellow", false, { shape: "sphere" }));
  }
  parts["space-saucer"] = saucer;

  // Rocket on its launch pad: striped pad, red fins and nose, a glowing window.
  const rocket = [
    box(-0.04, 0.04, 0, g(0.008), -0.04, 0.04, "metalDark", true),
    box(-0.04, 0.04, g(0.008), g(0.0085), -0.004, 0.004, "yellow"),
    box(-0.004, 0.004, g(0.008), g(0.0085), -0.04, 0.04, "yellow"),
    box(-0.01, 0.01, g(0.008), g(0.016), -0.01, 0.01, "metalDark", false, { shape: "cyl", top: 1.3 }),
    box(-0.015, 0.015, g(0.016), g(0.1), -0.015, 0.015, "hull", true, { shape: "cyl" }),
    box(-0.0155, 0.0155, g(0.07), g(0.077), -0.0155, 0.0155, "red", false, { shape: "cyl" }),
    box(-0.015, 0.015, g(0.1), g(0.13), -0.015, 0.015, "red", true, { shape: "cone" }),
    box(-0.006, 0.006, g(0.078), g(0.09), 0.011, 0.017, "glowBlue", false, { shape: "sphere" })
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    rocket.push(free("box", [Math.sin(a) * 0.02, inset + 0.032, Math.cos(a) * 0.02], [0.003, 0.034, 0.014], [0, a, 0], "red"));
  }
  parts["space-rocket"] = rocket;

  // Moon base habitat: a white dome with a glowing band, an airlock and an
  // antenna. Its collision steps up so you can climb onto the roof.
  parts["space-dome"] = [
    box(-0.055, 0.055, 0, g(0.06), -0.055, 0.055, "hull", false, { shape: "dome" }),
    box(-0.0545, 0.0545, g(0.008), g(0.012), -0.0545, 0.0545, "glowGreen", false, { shape: "cyl", top: 0.97 }),
    box(-0.014, 0.014, 0, g(0.032), 0.036, 0.06, "metal", true),
    box(-0.009, 0.009, g(0.004), g(0.026), 0.06, 0.0605, "glowBlue"),
    box(-0.0015, 0.0015, g(0.058), g(0.085), -0.0015, 0.0015, "metal", false, { shape: "cyl" }),
    box(-0.004, 0.004, g(0.083), g(0.091), -0.004, 0.004, "glowYellow", false, { shape: "sphere" }),
    solid(-0.05, 0.05, 0, g(0.024), -0.05, 0.05),
    solid(-0.04, 0.04, 0, g(0.042), -0.04, 0.04),
    solid(-0.026, 0.026, 0, g(0.056), -0.026, 0.026)
  ];

  // Radar dish on a post, tilted at the sky with a glowing receiver.
  parts["space-dish"] = [
    box(-0.015, 0.015, 0, g(0.01), -0.015, 0.015, "metalDark", true),
    box(-0.004, 0.004, g(0.01), g(0.062), -0.004, 0.004, "metal", true, { shape: "cyl" }),
    free("cyl", [0, inset + 0.07, 0.004], [0.024, 0.014, 0.024], [0.6, 0, 0], "silver", { top: 2.6 }),
    free("cyl", [0, inset + 0.086, 0.016], [0.003, 0.03, 0.003], [0.6, 0, 0], "metal"),
    free("sphere", [0, inset + 0.098, 0.025], [0.008, 0.008, 0.008], [0, 0, 0], "glowGreen")
  ];

  // Ray-gun turret: a purple housing on a round base with a glowing barrel.
  parts["space-turret"] = [
    box(-0.022, 0.022, 0, g(0.02), -0.022, 0.022, "metalDark", true, { shape: "cyl" }),
    box(-0.016, 0.016, g(0.02), g(0.042), -0.016, 0.016, "purple", true),
    box(-0.01, 0.01, g(0.042), g(0.052), -0.01, 0.01, "glass", false, { shape: "dome" }),
    free("cyl", [0, inset + 0.032, 0.028], [0.008, 0.026, 0.008], [Math.PI / 2, 0, 0], "metal"),
    free("sphere", [0, inset + 0.032, 0.043], [0.01, 0.01, 0.01], [0, 0, 0], "glowGreen")
  ];

  // Moon rocks with glowing crystals growing out of them.
  parts["space-rocks"] = [
    box(-0.045, -0.005, 0, g(0.03), -0.022, 0.018, "moon", true, { shape: "sphere" }),
    box(0, 0.035, 0, g(0.022), -0.01, 0.025, "moon", true, { shape: "sphere" }),
    box(-0.015, 0.015, 0, g(0.016), 0.018, 0.04, "moonDark", true, { shape: "sphere" }),
    free("box", [-0.02, inset + 0.036, 0], [0.006, 0.022, 0.006], [0.2, 0, 0.3], "glowGreen"),
    free("box", [-0.03, inset + 0.03, -0.01], [0.005, 0.016, 0.005], [-0.3, 0, 0.5], "glowGreen"),
    free("box", [0.018, inset + 0.028, 0.006], [0.006, 0.018, 0.006], [-0.2, 0, -0.4], "glowPurple"),
    free("box", [0.004, inset + 0.022, 0.03], [0.004, 0.012, 0.004], [0.4, 0, 0.2], "glowPurple")
  ];

  // Alien egg pods glowing on their pedestals.
  const pods = [];
  [[-0.018, -0.008, 1], [0.018, -0.01, 0.85], [0, 0.02, 0.7]].forEach(function (p) {
    const x = p[0];
    const z = p[1];
    const r = 0.014 * p[2];
    const top = 0.05 * p[2];
    pods.push(box(x - r - 0.003, x + r + 0.003, 0, g(0.006), z - r - 0.003, z + r + 0.003, "metalDark", true, { shape: "cyl" }));
    pods.push(box(x - r, x + r, g(0.003), g(top), z - r, z + r, "pod", true, { shape: "sphere" }));
    pods.push(box(x - r * 0.45, x + r * 0.45, g(top * 0.35), g(top * 0.7), z - r * 0.45, z + r * 0.45, "alienDark", false, { shape: "sphere" }));
  });
  parts["space-pods"] = pods;

  cache[inset] = parts;
  return parts;
}
