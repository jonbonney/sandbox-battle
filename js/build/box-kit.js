// Parts for box-built pack pieces (see box-pieces.js).
//
// box(): an upright part [x0, x1, y0, y1, z0, z1] in the piece's local space,
// y measured from its base (`inset` below the sand). m is the material name
// (null: invisible), solid makes it collide. extra can set shape ("cyl",
// "cone", "sphere", "dome"; boxes by default), top (a cylinder's top radius
// as a fraction of its base), turn (spin about y), slope ([top height at z1,
// at z0] for a ramp along z), slopeX ([top height at x1, at x0] for a ramp
// along x), hip ({ ix, iz, ox, oz, high, low } for a corner ramp) or flame
// (flickers).
export function box(x0, x1, y0, y1, z0, z1, m, solid, extra) {
  return Object.assign({ b: [x0, x1, y0, y1, z0, z1], m: m, solid: !!solid }, extra || {});
}

// free(): a decoration centred at `at`, sized `size` along its own axes and
// turned by rot [x, y, z]; never solid. For wheels, tilted boards and the like.
export function free(shape, at, size, rot, m, extra) {
  return Object.assign({ shape: shape, at: at, size: size, rot: rot || [0, 0, 0], m: m, solid: false }, extra || {});
}

// An invisible solid box, for collision under decorations.
export function solid(x0, x1, y0, y1, z0, z1, extra) {
  return box(x0, x1, y0, y1, z0, z1, null, true, extra);
}
