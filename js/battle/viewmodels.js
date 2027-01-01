import * as THREE from "three";

function flashTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, "rgba(255,255,230,1)");
  glow.addColorStop(0.3, "rgba(255,210,110,0.9)");
  glow.addColorStop(1, "rgba(255,150,40,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 12 : 32;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Held weapons live in their own scene, drawn over the world after a depth clear.
export function createViewModels() {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff9f0", "#8c7356", 1.6));
  const sun = new THREE.DirectionalLight("#fff3e0", 1.8);
  sun.position.set(-0.6, 1, 0.4);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);

  const materials = [];
  function mat(color, extra) {
    const material = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.5 }, extra));
    materials.push(material);
    return material;
  }
  const olive = mat("#56702c");
  const oliveDark = mat("#3d4f1f", { roughness: 0.55 });
  const oliveShell = mat("#3d4f1f", { roughness: 0.55, side: THREE.DoubleSide });
  const metal = mat("#2c2f2a", { roughness: 0.4, metalness: 0.4 });
  const orange = mat("#c8792f", { roughness: 0.6 });
  const red = mat("#d8392b", { roughness: 0.45 });
  const teal = mat("#2fb3a6", { roughness: 0.35, metalness: 0.15 });
  const purple = mat("#6c3fb4", { roughness: 0.45 });
  const brass = mat("#e6a73a", { roughness: 0.35, metalness: 0.5 });
  const glow = mat("#7dffea", { emissive: "#55ffe0", emissiveIntensity: 1.4 });
  const wood = mat("#d6a061", { roughness: 0.7 });
  const tape = mat("#2b2b33", { roughness: 0.8 });

  const flashMap = flashTexture();
  function flashMaterial(color) {
    const material = new THREE.MeshBasicMaterial({
      map: flashMap,
      color: color,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    materials.push(material);
    return material;
  }
  const flashFire = flashMaterial("#ffd36a");
  const flashRay = flashMaterial("#6dfff0");

  function part(group, geometry, material, x, y, z, rx, ry, rz) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0);
    group.add(mesh);
    return mesh;
  }

  function tube(radius, length, segments) {
    return new THREE.CylinderGeometry(radius, radius, length, segments || 14);
  }

  function addFlash(group, material, z, size) {
    const flash = part(group, new THREE.PlaneGeometry(size, size), material, 0, 0.015, z);
    flash.visible = false;
    return flash;
  }

  const X = Math.PI / 2;

  function machineGun() {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.09, 0.11, 0.42), olive, 0, 0, 0);
    part(g, new THREE.BoxGeometry(0.07, 0.03, 0.3), oliveDark, 0, 0.07, 0.02);
    part(g, tube(0.018, 0.34, 12), metal, 0, 0.015, -0.37, X);
    part(g, tube(0.034, 0.2, 12), oliveDark, 0, 0.015, -0.28, X);
    part(g, new THREE.BoxGeometry(0.06, 0.14, 0.07), oliveDark, 0, -0.1, 0.1, -0.3);
    part(g, new THREE.BoxGeometry(0.07, 0.1, 0.22), olive, 0, -0.02, 0.3, 0.08);
    part(g, new THREE.BoxGeometry(0.02, 0.04, 0.02), metal, 0, 0.1, -0.13);
    part(g, new THREE.BoxGeometry(0.05, 0.035, 0.03), metal, 0, 0.1, 0.12);
    const mag = part(g, new THREE.BoxGeometry(0.055, 0.17, 0.08), metal, 0, -0.12, -0.08, 0.22);
    const flash = addFlash(g, flashFire, -0.56, 0.16);
    g.scale.setScalar(0.8);
    return { group: g, base: new THREE.Vector3(0.2, -0.2, -0.62), flash: flash, moving: mag, home: mag.position.clone() };
  }

  function shotgun() {
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(0.08, 0.1, 0.3), metal, 0, 0, 0);
    part(g, tube(0.022, 0.62, 14), metal, 0, 0.025, -0.45, X);
    part(g, tube(0.018, 0.46, 12), oliveDark, 0, -0.025, -0.38, X);
    const pump = part(g, new THREE.BoxGeometry(0.07, 0.06, 0.17), orange, 0, -0.03, -0.38);
    part(g, new THREE.BoxGeometry(0.07, 0.12, 0.32), orange, 0, -0.06, 0.28, 0.16);
    part(g, new THREE.BoxGeometry(0.05, 0.12, 0.06), orange, 0, -0.08, 0.1, -0.35);
    part(g, new THREE.SphereGeometry(0.012, 8, 6), brass, 0, 0.055, -0.74);
    const flash = addFlash(g, flashFire, -0.8, 0.26);
    g.scale.setScalar(0.8);
    return { group: g, base: new THREE.Vector3(0.2, -0.2, -0.6), flash: flash, moving: pump, home: pump.position.clone() };
  }

  function rocketLauncher() {
    const g = new THREE.Group();
    part(g, tube(0.07, 0.9, 18), olive, 0, 0, -0.1, X);
    // Open exhaust bell. Double-sided so the inner wall stays visible from behind.
    part(g, new THREE.CylinderGeometry(0.075, 0.1, 0.12, 18, 1, true), oliveShell, 0, 0, 0.41, X);
    // Fill the ring between the tube cap and the wider exhaust bell.
    part(g, new THREE.RingGeometry(0.055, 0.102, 24), oliveShell, 0, 0, 0.352);
    part(g, new THREE.TorusGeometry(0.078, 0.01, 8, 20), oliveDark, 0, 0, 0.47);
    part(g, new THREE.TorusGeometry(0.07, 0.012, 8, 20), oliveDark, 0, 0, -0.55);
    part(g, new THREE.TorusGeometry(0.072, 0.01, 8, 20), brass, 0, 0, -0.1);
    part(g, new THREE.BoxGeometry(0.05, 0.14, 0.07), oliveDark, 0, -0.12, -0.05, -0.25);
    part(g, new THREE.BoxGeometry(0.05, 0.12, 0.06), oliveDark, 0, -0.11, -0.3);
    part(g, new THREE.BoxGeometry(0.03, 0.06, 0.1), metal, -0.08, 0.06, -0.2);
    const rocket = new THREE.Group();
    part(rocket, new THREE.ConeGeometry(0.05, 0.14, 16), red, 0, 0, -0.07, -X);
    part(rocket, tube(0.05, 0.04, 16), brass, 0, 0, 0.02, X);
    rocket.position.z = -0.58;
    g.add(rocket);
    const flash = addFlash(g, flashFire, -0.7, 0.32);
    g.scale.setScalar(0.8);
    return { group: g, base: new THREE.Vector3(0.22, -0.17, -0.5), flash: flash, moving: rocket, home: rocket.position.clone(), rocket: rocket };
  }

  function rayGun() {
    const g = new THREE.Group();
    const body = part(g, new THREE.SphereGeometry(0.07, 18, 14), teal, 0, 0, 0);
    body.scale.set(0.9, 0.9, 1.5);
    part(g, new THREE.CylinderGeometry(0.018, 0.04, 0.24, 14), teal, 0, 0, -0.18, X);
    for (let i = 0; i < 3; i++) {
      part(g, new THREE.TorusGeometry(0.036 - i * 0.006, 0.008, 8, 18), brass, 0, 0, -0.12 - i * 0.06);
    }
    const tip = part(g, new THREE.SphereGeometry(0.024, 14, 10), glow, 0, 0, -0.32);
    part(g, new THREE.BoxGeometry(0.05, 0.14, 0.06), purple, 0, -0.1, 0.06, -0.35);
    part(g, new THREE.BoxGeometry(0.01, 0.035, 0.09), purple, 0, 0.065, 0.04);
    const cell = part(g, tube(0.022, 0.1, 12), glow, 0, -0.01, 0.13, X);
    const flash = addFlash(g, flashRay, -0.34, 0.2);
    flash.position.y = 0;
    g.scale.setScalar(0.85);
    return { group: g, base: new THREE.Vector3(0.18, -0.17, -0.45), flash: flash, moving: cell, home: cell.position.clone(), tip: tip };
  }

  function grenade(bodyColor, bandColor) {
    const g = new THREE.Group();
    const body = mat(bodyColor, { roughness: 0.55 });
    const band = mat(bandColor, { roughness: 0.45 });
    const steel = mat("#c5c9ce", { roughness: 0.35, metalness: 0.55 });
    const nade = new THREE.Group();
    part(nade, new THREE.SphereGeometry(0.042, 16, 12), body, 0, 0, 0);
    part(nade, new THREE.CylinderGeometry(0.026, 0.03, 0.018, 12), band, 0, 0.036, 0);
    part(nade, new THREE.BoxGeometry(0.01, 0.034, 0.006), steel, 0.02, 0.02, 0.028);
    part(nade, new THREE.TorusGeometry(0.014, 0.0035, 8, 14), steel, 0.028, 0.048, 0);
    g.add(nade);
    g.rotation.z = 0.25;
    g.scale.setScalar(0.95);
    return { group: g, base: new THREE.Vector3(0.13, -0.15, -0.36), nade: nade };
  }

  // Red IFAK pouch. The patch is a white cross on red, never a red cross on white.
  function medkit() {
    const g = new THREE.Group();
    const pouch = mat("#c81e16", { roughness: 0.55 });
    const flap = mat("#a81612", { roughness: 0.5 });
    const patch = mat("#e1261c", { roughness: 0.42 });
    const cross = mat("#f7f7f7", { roughness: 0.35 });
    const strap = mat("#7a1210", { roughness: 0.6 });
    part(g, new THREE.BoxGeometry(0.12, 0.086, 0.052), pouch, 0, 0, 0);
    part(g, new THREE.BoxGeometry(0.124, 0.028, 0.056), flap, 0, 0.03, 0);
    part(g, new THREE.BoxGeometry(0.048, 0.012, 0.012), strap, 0, 0.052, 0);
    part(g, new THREE.BoxGeometry(0.012, 0.022, 0.012), strap, -0.018, 0.046, 0);
    part(g, new THREE.BoxGeometry(0.012, 0.022, 0.012), strap, 0.018, 0.046, 0);
    part(g, new THREE.BoxGeometry(0.078, 0.078, 0.008), patch, 0, -0.006, 0.03);
    part(g, new THREE.BoxGeometry(0.018, 0.056, 0.01), cross, 0, -0.006, 0.036);
    part(g, new THREE.BoxGeometry(0.056, 0.018, 0.01), cross, 0, -0.006, 0.036);
    g.rotation.y = -0.35;
    g.rotation.x = 0.12;
    g.scale.setScalar(0.72);
    return { group: g, base: new THREE.Vector3(0.12, -0.16, -0.4) };
  }

  function bat() {
    const g = new THREE.Group();
    const stick = new THREE.Group();
    part(stick, new THREE.CylinderGeometry(0.045, 0.02, 0.5, 16), wood, 0, 0.4, 0);
    part(stick, new THREE.SphereGeometry(0.045, 16, 10), wood, 0, 0.65, 0);
    part(stick, tube(0.021, 0.16, 12), tape, 0, 0.08, 0);
    part(stick, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 14), wood, 0, -0.005, 0);
    g.add(stick);
    g.scale.setScalar(0.8);
    return { group: g, base: new THREE.Vector3(0.26, -0.3, -0.5), stick: stick };
  }

  // The carried flag, same shape as the flags on the ground: cloth at the top
  // of the pole. Held across the body, pole running lower left to upper right.
  function flagHold() {
    const g = new THREE.Group();
    const pole = mat("#c9ccd2", { roughness: 0.35, metalness: 0.6 });
    const gold = mat("#e2b53c", { roughness: 0.3, metalness: 0.7 });
    const clothMat = mat("#e5483b", { roughness: 0.8, side: THREE.DoubleSide });
    const poleH = 0.075;
    const clothW = 0.034;
    const clothH = 0.022;
    part(g, new THREE.CylinderGeometry(0.0011, 0.0013, poleH, 8), pole, 0, poleH / 2, 0);
    part(g, new THREE.SphereGeometry(0.0022, 10, 8), gold, 0, poleH, 0);
    const clothGeo = new THREE.PlaneGeometry(clothW, clothH, 10, 4);
    clothGeo.translate(clothW / 2, 0, 0);
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.y = poleH - clothH / 2 - 0.002;
    cloth.rotation.y = 0.06;
    g.add(cloth);
    g.scale.setScalar(9);
    g.rotation.z = -0.68;
    g.rotation.y = -0.49;
    return {
      group: g,
      base: new THREE.Vector3(-0.11, -0.27, -0.34),
      cloth: cloth,
      clothMat: clothMat,
      rest: clothGeo.attributes.position.array.slice(),
      clothW: clothW
    };
  }

  const models = {
    mg: machineGun(),
    shotgun: shotgun(),
    rocket: rocketLauncher(),
    ray: rayGun(),
    bat: bat(),
    medkit: medkit(),
    frag: grenade("#3f4a28", "#2a321c"),
    smoke: grenade("#8d9398", "#d8dde0")
  };
  const flag = flagHold();

  const rig = new THREE.Group();
  scene.add(rig);
  Object.keys(models).forEach(function (key) {
    models[key].group.visible = false;
    rig.add(models[key].group);
  });
  flag.group.visible = false;
  rig.add(flag.group);

  return {
    scene: scene,
    camera: camera,
    rig: rig,
    models: models,
    flag: flag,
    dispose() {
      scene.traverse(function (node) {
        if (node.geometry) node.geometry.dispose();
      });
      materials.forEach(function (material) {
        material.dispose();
      });
      flashMap.dispose();
    }
  };
}
