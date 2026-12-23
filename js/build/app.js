import * as THREE from "three";
import { createSandboxWorld } from "./sandbox.js?v=mp10";
import { createFlyCamera } from "./fly-camera.js?v=mp10";
import { createSandTools } from "./bucket.js?v=mp10";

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

  const world = createSandboxWorld(renderer);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 40);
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
    fly: fly,
    towerButton: root.querySelector("[data-tool='tower']"),
    wallButton: root.querySelector("[data-tool='wall']"),
    rampButton: root.querySelector("[data-tool='ramp']"),
    hillButton: root.querySelector("[data-tool='hill']"),
    fenceButton: root.querySelector("[data-tool='fence']"),
    npcButton: root.querySelector("[data-tool='npc']"),
    hutButton: root.querySelector("[data-tool='hut']"),
    bridgeButton: root.querySelector("[data-tool='bridge']")
  });
  const clock = new THREE.Clock();
  const choice = window.Sandbox && window.Sandbox.buildChoice;
  let buildId = choice && choice.mode === "open" ? choice.id : null;
  let frame = 0;
  let running = true;
  let paused = false;

  function loadCastle() {
    if (!buildId || !window.Sandbox || !window.Sandbox.getBuild) return;
    const build = window.Sandbox.getBuild(buildId);
    if (build && Array.isArray(build.pieces)) tools.importPieces(build.pieces);
  }

  function saveCastle() {
    if (!window.Sandbox || !window.Sandbox.saveBuild) return;
    const saved = window.Sandbox.saveBuild(buildId, tools.exportPieces());
    buildId = saved.id;
    if (window.Sandbox) window.Sandbox.buildChoice = { mode: "open", id: buildId };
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
      if (!paused) {
        fly.update(dt);
        tools.update();
      }
      syncHistoryButtons();
      const equipped = tools.equippedName();
      if (equipped === "tower") {
        setHint("Tower ready · click or drag on the sand · right-drag to look · 1 put away");
      } else if (equipped === "wall") {
        setHint("Wall ready · click or drag on the sand · right-drag to look · 2 put away");
      } else if (equipped === "ramp") {
        setHint("Ramp ready · slopes up away from you to wall height · 3 put away");
      } else if (equipped === "hill") {
        setHint("Hill ready · scroll to change height · click or drag on the sand · 4 put away");
      } else if (equipped === "fence") {
        setHint("Fence ready · R rotates 45° · click to place or drag along the fence to extend · 5 put away");
      } else if (equipped === "npc") {
        setHint("NPC ready · click to place a standing figure · R rotates 45° · 6 put away");
      } else if (equipped === "hut") {
        setHint("Hut ready · door faces you · R rotates 45° · click to place · 7 put away");
      } else if (equipped === "bridge") {
        setHint("Bridge ready · drag from one spot to another to span it · ends land on towers, walls and hills · 8 put away");
      } else {
        setHint(defaultHint);
      }
      renderer.render(world.scene, camera);
    } catch (err) {
      console.error(err);
    }
  }

  tick();

  return {
    setPaused: function (next) {
      paused = !!next;
      tools.setPaused(paused);
    },
    save: saveCastle,
    stop: function () {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (undoButton) undoButton.removeEventListener("click", onUndo);
      if (redoButton) redoButton.removeEventListener("click", onRedo);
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
