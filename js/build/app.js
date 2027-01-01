import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "./sandbox.js?v=flag52";
import { drawToon } from "./toon.js?v=toon17";
import { createFlyCamera } from "./fly-camera.js?v=mp31";
import { createSandTools } from "./bucket.js?v=pk101";
import { createInventory } from "./inventory.js?v=pk15";

const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 180;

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

export function startBuild(root) {
  const canvas = root.querySelector("canvas");
  const hint = root.querySelector("[data-build-hint]");
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const world = createSandboxWorld(renderer, { fullYard: true });
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 40);
  if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.listen(camera);
  const fly = createFlyCamera(camera, canvas);
  const tools = createSandTools({
    canvas: canvas,
    camera: camera,
    sand: world.sand,
    sandMaterial: world.pieceMaterial,
    previewMaterial: world.previewMaterial,
    hillMaterial: world.hillMaterial,
    hillPreviewMaterial: world.hillPreviewMaterial,
    refreshSandContact: world.refreshSandContact,
    fly: fly
  });
  const clock = new THREE.Clock();
  const choice = window.Sandbox && window.Sandbox.buildChoice;
  let buildId = choice && choice.mode === "open" ? choice.id : null;
  let frame = 0;
  let running = true;
  let paused = false;
  // The inventory is open: the camera and tools wait.
  let browsing = false;
  const inventory = createInventory({
    root: root,
    tools: tools,
    canvas: canvas,
    onPause: function (next) {
      browsing = next;
      tools.setPaused(paused || browsing);
    }
  });

  function loadCastle() {
    if (!buildId || !window.Sandbox || !window.Sandbox.getBuild) return;
    const build = window.Sandbox.getBuild(buildId);
    if (build && build.sand) tools.importSand(build.sand);
    if (build && Array.isArray(build.pieces)) tools.importPieces(build.pieces);
    if (window.Sandbox.markBuildUsed) window.Sandbox.markBuildUsed(buildId);
  }

  // A small picture of the whole sandbox from a fixed spot, for the build lists.
  const thumbCamera = new THREE.PerspectiveCamera(40, THUMB_WIDTH / THUMB_HEIGHT, 0.05, 40);
  thumbCamera.position.set(0, 1.5, 2.0);
  thumbCamera.lookAt(0, SANDBOX.sandY, -0.05);

  function thumbnail() {
    try {
      const size = renderer.getSize(new THREE.Vector2());
      renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
      drawToon(renderer, world.scene, thumbCamera);
      const shot = document.createElement("canvas");
      shot.width = THUMB_WIDTH;
      shot.height = THUMB_HEIGHT;
      shot.getContext("2d").drawImage(canvas, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
      renderer.setSize(size.x, size.y, false);
      drawToon(renderer, world.scene, camera);
      return shot.toDataURL("image/jpeg", 0.78);
    } catch (err) {
      resize();
      return null;
    }
  }

  function saveCastle() {
    if (!window.Sandbox || !window.Sandbox.saveBuild) return;
    const saved = window.Sandbox.saveBuild(buildId, tools.exportPieces(), thumbnail(), undefined, tools.exportSand());
    buildId = saved.id;
    window.Sandbox.buildChoice = { mode: "open", id: buildId };
    if (window.Sandbox.markBuildUsed) window.Sandbox.markBuildUsed(buildId);
  }

  loadCastle();

  function resize() {
    const width = Math.max(1, root.clientWidth);
    const height = Math.max(1, root.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  canvas.focus();

  const undoButton = root.querySelector("[data-undo]");
  const redoButton = root.querySelector("[data-redo]");

  function onUndo() {
    if (!paused) tools.undo();
    canvas.focus();
  }

  function onRedo() {
    if (!paused) tools.redo();
    canvas.focus();
  }

  if (undoButton) undoButton.addEventListener("click", onUndo);
  if (redoButton) redoButton.addEventListener("click", onRedo);

  function syncHistoryButtons() {
    if (undoButton) undoButton.disabled = !tools.canUndo();
    if (redoButton) redoButton.disabled = !tools.canRedo();
  }

  let lastHint = "";
  const defaultHint = hint ? hint.textContent : "";

  function setHint(text) {
    if (!hint || text === lastHint) return;
    lastHint = text;
    hint.textContent = text;
  }

  function tick() {
    if (!running) return;
    frame = requestAnimationFrame(tick);
    try {
      const dt = Math.min(clock.getDelta(), 0.05);
      world.update(clock.elapsedTime);
      if (!paused && !browsing) {
        fly.update(dt);
        tools.update(dt);
      }
      syncHistoryButtons();
      inventory.sync();
      setHint(inventory.hint() || defaultHint);
      drawToon(renderer, world.scene, camera);
    } catch (err) {
      console.error(err);
    }
  }

  tick();

  return {
    setPaused: function (next) {
      paused = !!next;
      inventory.setBlocked(paused);
      tools.setPaused(paused || browsing);
    },
    // Esc: close the inventory if it's open (true if it was).
    closeInventory: function () {
      return inventory.close();
    },
    save: saveCastle,
    // What's in the sandbox right now (saved or not), for a map file.
    exportMap: function () {
      const build = buildId && window.Sandbox && window.Sandbox.getBuild ? window.Sandbox.getBuild(buildId) : null;
      return { name: build ? build.name : "New build", pieces: tools.exportPieces(), sand: tools.exportSand() };
    },
    stop: function () {
      if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.unlisten(camera);
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (undoButton) undoButton.removeEventListener("click", onUndo);
      if (redoButton) redoButton.removeEventListener("click", onRedo);
      inventory.dispose();
      fly.dispose();
      tools.dispose();
      disposeObject(world.scene);
      if (world.scene.background && world.scene.background.dispose) world.scene.background.dispose();
      if (world.scene.environment && world.scene.environment.dispose) world.scene.environment.dispose();
      if (world.dispose) world.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
