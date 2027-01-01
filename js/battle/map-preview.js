import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "../build/sandbox.js?v=flag52";
import { drawToon } from "../build/toon.js?v=toon17";
import { createSandTools } from "../build/bucket.js?v=pk101";
import { loadCastle } from "./app.js?v=pk315";

const ORBIT_RADIUS = 3.7;
const ORBIT_HEIGHT = 2.55;
const ORBIT_SPEED = 0.05;

function disposeObject(root) {
  root.traverse(function (node) {
    if (node.isInstancedMesh) node.dispose();
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach(function (material) {
        if (material.map) material.map.dispose();
        if (material.normalMap) material.normalMap.dispose();
        if (material.roughnessMap) material.roughnessMap.dispose();
        material.dispose();
      });
    }
  });
}

// A slow high orbit of the match map, used as the loadout backdrop.
export function startMapPreview(host, options) {
  const opts = options || {};
  const canvas = document.createElement("canvas");
  canvas.className = "loadout-map";
  canvas.setAttribute("aria-hidden", "true");
  host.insertBefore(canvas, host.firstChild);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const world = createSandboxWorld(renderer);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 40);
  if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.listen(camera);
  const castle = opts.castle && Array.isArray(opts.castle.pieces)
    ? opts.castle
    : loadCastle(opts.buildId);
  const pieces = createSandTools({
    readOnly: true,
    canvas: canvas,
    camera: camera,
    sand: world.sand,
    sandMaterial: world.pieceMaterial,
    previewMaterial: world.previewMaterial,
    hillMaterial: world.hillMaterial,
    hillPreviewMaterial: world.hillPreviewMaterial,
    refreshSandContact: world.refreshSandContact
  });
  pieces.importSand(castle.sand);
  pieces.importPieces(castle.pieces || []);

  function resize() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  const clock = new THREE.Clock();
  let frame = 0;
  function tick() {
    frame = requestAnimationFrame(tick);
    const t = clock.getElapsedTime();
    const angle = 0.55 + t * ORBIT_SPEED;
    camera.position.set(
      Math.sin(angle) * ORBIT_RADIUS,
      ORBIT_HEIGHT,
      Math.cos(angle) * ORBIT_RADIUS * 0.88
    );
    camera.lookAt(0, SANDBOX.sandY + 0.08, 0);
    world.update(t);
    drawToon(renderer, world.scene, camera);
  }
  tick();

  return {
    stop: function () {
      if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.unlisten(camera);
      cancelAnimationFrame(frame);
      observer.disconnect();
      pieces.dispose();
      disposeObject(world.scene);
      if (world.scene.background && world.scene.background.dispose) world.scene.background.dispose();
      if (world.scene.environment && world.scene.environment.dispose) world.scene.environment.dispose();
      if (world.dispose) world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    }
  };
}
