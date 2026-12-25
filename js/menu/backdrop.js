import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "../build/sandbox.js?v=flag4";
import { createSandTools } from "../build/bucket.js?v=pk18";
import { loadCastle } from "../battle/app.js?v=pk19";

const ORBIT_RADIUS = 2.35;
const ORBIT_HEIGHT = 1.25;
const ORBIT_SPEED = 0.045;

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

// The most recently used castle, slowly circled from above behind the main menu.
export function startBackdrop(yard) {
  const canvas = document.createElement("canvas");
  canvas.className = "menu-backdrop";
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity 1.2s ease";
  yard.insertBefore(canvas, yard.firstChild);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const world = createSandboxWorld(renderer, { fullYard: true });
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 40);
  const lastId = window.Sandbox && window.Sandbox.lastBuildId ? window.Sandbox.lastBuildId() : null;
  const castle = loadCastle(lastId);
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
  pieces.importPieces(castle.pieces);

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(yard);
  resize();

  const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new THREE.Clock();
  let frame = 0;
  let shown = false;

  function tick() {
    frame = requestAnimationFrame(tick);
    const t = still ? 0 : clock.getElapsedTime();
    const angle = 0.6 + t * ORBIT_SPEED;
    camera.position.set(
      Math.sin(angle) * ORBIT_RADIUS,
      ORBIT_HEIGHT + Math.sin(t * 0.3) * 0.08,
      Math.cos(angle) * ORBIT_RADIUS * 0.85
    );
    camera.lookAt(0, SANDBOX.sandY + Math.sin(t * 0.21) * 0.02, 0);
    world.update(t);
    renderer.render(world.scene, camera);
    if (!shown) {
      shown = true;
      canvas.style.opacity = "1";
    }
  }
  tick();

  return {
    stop: function () {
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
