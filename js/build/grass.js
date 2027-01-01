import * as THREE from "three";

const STORE_KEY = "sandbox-battle.grass";
const fields = [];
let grassOn = true;

try {
  const raw = localStorage.getItem(STORE_KEY);
  if (raw === "0") grassOn = false;
} catch (err) {
  grassOn = true;
}

function applyGrassVisible() {
  fields.forEach(function (meshes) {
    meshes.forEach(function (mesh) { mesh.visible = grassOn; });
  });
}

export function grassVisible() {
  return grassOn;
}

export function setGrassVisible(on) {
  grassOn = !!on;
  try {
    localStorage.setItem(STORE_KEY, grassOn ? "1" : "0");
  } catch (err) {
    // Ignore private-mode storage failures.
  }
  applyGrassVisible();
}

const NEAR_BAND = 0.4;
const FIELD_REACH = 4;
const NEAR_BLADES = 7000;
const FAR_BLADES = 30000;
const BLADE_LENGTH = 0.34;
const SAND_CLEARANCE = 0.18;
const YARD_BLADES_PER_M2 = 210;

// A tapered, slightly twisted blade bent toward +z. The bend angle grows from
// `lean` at the root to `end` at the tip. `sway` stores how far each vertex
// moves in the wind.
function bladeGeometry(o) {
  const positions = [];
  const colors = [];
  const sway = [];
  const indices = [];
  const root = new THREE.Color("#2c5a1f");
  const mid = new THREE.Color("#5c9838");
  const tip = new THREE.Color("#c2dc78");
  const color = new THREE.Color();
  const curve = [];
  let y = 0;
  let z = 0;
  for (let i = 0; i <= o.segments; i++) {
    const t = i / o.segments;
    if (i > 0) {
      const at = (i - 0.5) / o.segments;
      const angle = o.lean + (o.end - o.lean) * Math.pow(at, o.power);
      y += Math.cos(angle) * o.length / o.segments;
      z += Math.sin(angle) * o.length / o.segments;
    }
    curve.push([y, z]);
    // Widest a little above the root, then a long taper to a point.
    const swell = 0.7 + 0.3 * Math.sin(Math.min(1, t / 0.25) * Math.PI / 2);
    const half = (o.width / 2) * swell * Math.pow(1 - t, 0.8);
    const twist = o.twist * t;
    const cx = Math.cos(twist) * half;
    const cz = Math.sin(twist) * half;
    positions.push(-cx, y, z - cz, cx, y, z + cz);
    if (t < 0.5) color.copy(root).lerp(mid, t / 0.5);
    else color.copy(mid).lerp(tip, (t - 0.5) / 0.5);
    colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    sway.push(t * t * o.sway, t * t * o.sway);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Lean the normals toward the sky so blades read as soft, lit grass from any side.
  const normals = geometry.attributes.normal;
  const n = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i).lerp(new THREE.Vector3(0, 1, 0), 0.55).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  geometry.userData.curve = curve;
  return geometry;
}

function windMaterial(time) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nattribute float sway;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" +
        "float phase = instanceMatrix[3].x * 4.0 + instanceMatrix[3].z * 2.5;\n" +
        "float gust = sin(uTime * 1.3 + phase) + 0.4 * sin(uTime * 3.1 + phase * 1.7);\n" +
        "transformed.x += gust * sway;\n" +
        "transformed.z += 0.35 * cos(uTime * 1.1 + phase) * sway;"
      );
    // Both sides of a blade share the sky-leaning normal instead of the back going dark.
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace(
        "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
        "float faceDirection = 1.0;"
      )
    );
  };
  return material;
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// yard: optional { x0, x1, z0, z1 } to carry on sparser grass past FIELD_REACH out
// to the fence.
export function addYardGrass(scene, sandbox, avoid, yard) {
  const time = { value: 0 };
  const material = windMaterial(time);
  const hx = sandbox.width / 2 + sandbox.wall;
  const hz = sandbox.depth / 2 + sandbox.wall;
  const meshes = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  function instanced(geometry, count, shadow) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.userData.skipOutline = true;
    // Bullets and rays pass straight through the grass.
    mesh.raycast = function () {};
    scene.add(mesh);
    meshes.push(mesh);
    return mesh;
  }

  function setBlade(mesh, index, x, z, yaw, scale) {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    if (Math.random() < 0.07) tint.setHSL(0.13 + Math.random() * 0.03, 0.45, 0.95 + Math.random() * 0.15);
    else tint.setHSL(0.22 + (Math.random() - 0.5) * 0.08, 0.3 + Math.random() * 0.2, 0.82 + Math.random() * 0.22);
    mesh.setColorAt(index, tint);
  }

  function outside(x, z) {
    return Math.max(Math.abs(x) - hx, Math.abs(z) - hz);
  }

  function blocked(x, z) {
    if (!avoid) return false;
    for (let i = 0; i < avoid.length; i++) {
      const a = avoid[i];
      if (a.r !== undefined ? Math.hypot(x - a.x, z - a.z) < a.r : x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) return true;
    }
    return false;
  }

  // A blade near the box can lean any way, as long as it doesn't pass through the
  // planks or dip into the sand.
  function fits(curve, x, z, yaw, scale) {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    for (let i = 0; i < curve.length; i++) {
      const px = x + dx * curve[i][1] * scale;
      const pz = z + dz * curve[i][1] * scale;
      const py = curve[i][0] * scale;
      const out = outside(px, pz);
      if (out >= 0) continue;
      if (out > -sandbox.wall - 0.006 ? py < sandbox.wallHeight + 0.006 : py < SAND_CLEARANCE) return false;
    }
    return true;
  }

  const shapes = [
    { lean: 0.05, end: 0.5, power: 2, twist: 0.5 },
    { lean: 0.1, end: 1.0, power: 2, twist: -0.6 },
    { lean: 0, end: 1.5, power: 3, twist: 0.4 }
  ];
  function field(total, minOut, maxOut, segments, shadow) {
    const list = shapes.map(function (s) {
      const geometry = bladeGeometry({ length: 1, width: 0.06, lean: s.lean, end: s.end, power: s.power, segments: segments, twist: s.twist, sway: 0.05 });
      return instanced(geometry, Math.ceil(total / shapes.length), shadow);
    });
    const used = list.map(function () { return 0; });
    let placed = 0;
    let guard = 0;
    while (placed < total && guard++ < total * 20) {
      const x = (Math.random() * 2 - 1) * (hx + maxOut);
      const z = (Math.random() * 2 - 1) * (hz + maxOut);
      const out = outside(x, z);
      if (out < minOut || out > maxOut || blocked(x, z)) continue;
      if (Math.random() > 1 - 0.6 * smoothstep(0.5, FIELD_REACH, out)) continue;
      const which = Math.floor(Math.random() * list.length);
      if (used[which] >= list[which].count) continue;
      const yaw = Math.random() * Math.PI * 2;
      const scale = BLADE_LENGTH * (0.96 + Math.random() * 0.08);
      if (out < BLADE_LENGTH && !fits(list[which].geometry.userData.curve, x, z, yaw, scale)) continue;
      setBlade(list[which], used[which]++, x, z, yaw, scale);
      placed += 1;
    }
    list.forEach(function (mesh, i) {
      mesh.count = used[i];
    });
  }

  // The rest of the yard, as thick as the far field's outer edge.
  function yardField(segments) {
    const tries = Math.ceil(YARD_BLADES_PER_M2 * (yard.x1 - yard.x0) * (yard.z1 - yard.z0) / shapes.length);
    shapes.forEach(function (s) {
      const geometry = bladeGeometry({ length: 1, width: 0.06, lean: s.lean, end: s.end, power: s.power, segments: segments, twist: s.twist, sway: 0.05 });
      const mesh = instanced(geometry, tries, false);
      let used = 0;
      for (let i = 0; i < tries; i++) {
        const x = yard.x0 + Math.random() * (yard.x1 - yard.x0);
        const z = yard.z0 + Math.random() * (yard.z1 - yard.z0);
        if (outside(x, z) <= FIELD_REACH || blocked(x, z)) continue;
        setBlade(mesh, used++, x, z, Math.random() * Math.PI * 2, BLADE_LENGTH * (0.96 + Math.random() * 0.08));
      }
      mesh.count = used;
    });
  }

  field(NEAR_BLADES, 0.002, NEAR_BAND, 8, true);
  field(FAR_BLADES, NEAR_BAND, FIELD_REACH, 4, false);
  if (yard) yardField(3);

  meshes.forEach(function (mesh) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = grassOn;
  });
  fields.push(meshes);

  return {
    update(elapsed) {
      time.value = elapsed;
    },
    dispose() {
      const index = fields.indexOf(meshes);
      if (index >= 0) fields.splice(index, 1);
      meshes.forEach(function (mesh) {
        mesh.geometry.dispose();
        mesh.dispose();
      });
      material.dispose();
    }
  };
}
