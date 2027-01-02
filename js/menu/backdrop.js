import * as THREE from "three";
import { createSandboxWorld, SANDBOX } from "../build/sandbox.js?v=flag57";
import { drawToon } from "../build/toon.js?v=toon17";
import { createSandTools } from "../build/bucket.js?v=pk107";
import { loadCastle } from "../battle/app.js?v=pk326";
import { createTerrain } from "../battle/terrain.js?v=foot68";
import { createCtf, TEAMS } from "../battle/ctf.js?v=pk77";
import { createBots } from "../battle/bots.js?v=pk139";
import { createRemotePlayers } from "../battle/remote-players.js?v=pk210";
import { createArsenal } from "../battle/weapons.js?v=ctf96";
import { STAND_TIME } from "../battle/ragdoll.js?v=rag96";

const ORBIT_RADIUS = 2.35;
const ORBIT_HEIGHT = 1.25;
const ORBIT_SPEED = 0.045;
const PVP_SCALE = 8;
const RESPAWN_TIME = 3;
const POSE_RATE = 1 / 20;
const TEAM_SIZE = 1;

function silentSounds() {
  const noop = function () {};
  return {
    unlock: noop, shot: noop, shotgun: noop, launch: noop, ray: noop, swing: noop,
    thunk: noop, explode: noop, charge: noop, reload: noop, pump: noop, click: noop,
    clank: noop, dispose: noop
  };
}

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
  if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.listen(camera);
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
  pieces.importSand(castle.sand);
  pieces.importPieces(castle.pieces);

  let match = null;

  function startMatch() {
    if (match) return;
    const terrain = createTerrain(pieces.exportPieces(), pieces.exportSand());
    const lookTargets = world.scene.children.slice();
    const teammates = createRemotePlayers({ scene: world.scene, terrain: terrain, targets: lookTargets });
    const viewer = {
      setRunBlocked: function () {},
      kick: function () {},
      state: function () { return { moving: false, grounded: true, running: false }; }
    };
    const gun = createArsenal({
      camera: camera,
      scene: world.scene,
      targets: [],
      player: viewer,
      sounds: silentSounds(),
      enemies: {
        hitTest: function () { return null; },
        damage: function () { return "hit"; },
        blast: function () {},
        colorAt: function (point) { return teammates.colorAt(point); }
      }
    });
    gun.setEnabled(false);
    let bots = null;
    const ctf = createCtf({
      scene: world.scene,
      terrain: terrain,
      host: true,
      selfId: "backdrop",
      teams: {},
      positionOf: function (id) { return bots ? bots.position(id) : null; },
      onChange: function (state) {
        if (bots) bots.sync(state);
        const list = [];
        Object.keys(state.bots).forEach(function (id) {
          const team = state.teams[id];
          const look = team === "blue" ? { hat: "bucket", cap: TEAMS.blue.color } : null;
          list.push({
            id: id,
            name: state.bots[id].name,
            color: team ? TEAMS[team].color : "#888888",
            hideTag: true,
            look: Object.assign({}, look || {}, { shirt: team ? TEAMS[team].color : "#888888" })
          });
        });
        teammates.setRoster(list, "");
      }
    });
    ctf.setRoster([]);
    bots = createBots({
      terrain: terrain,
      ctf: ctf,
      respawnTime: RESPAWN_TIME,
      humans: function () { return []; },
      damage: function (to, power, by, knock) {
        if (knock) teammates.setKnock(to, knock);
        bots.hit(to, power * PVP_SCALE, by, knock);
      },
      blast: function (at) {
        gun.blastEffects(new THREE.Vector3(at.x, at.y, at.z), null, false);
      },
      knockedOut: function () {},
      fired: function (id, shot) {
        gun.remoteShot(shot, teammates.fired(id, shot));
      }
    });
    ctf.setTeamSize(TEAM_SIZE);
    bots.sync(ctf.state());

    const botStun = new Map();
    const botDown = new Map();
    let poseTimer = 0;
    function pushPoses(dt) {
      poseTimer -= dt;
      if (poseTimer > 0) return;
      poseTimer = POSE_RATE;
      bots.poses().forEach(function (entry) {
        const pose = entry[1].slice();
        if (pose[6]) pose[14] = bots.stunned(entry[0]) ? 1 : 0;
        pose[15] = bots.reloading(entry[0]) ? 1 : 0;
        teammates.setPose(entry[0], pose);
      });
    }
    function recoverBots(dt) {
      bots.stunnedIds().forEach(function (id) {
        if (bots.rising(id)) {
          const waited = (botStun.get(id) || 0) + dt;
          botStun.set(id, waited);
          if ((waited >= STAND_TIME && !teammates.ragdollState(id)) || waited >= STAND_TIME + 1.2) {
            bots.recover(id);
            botStun.delete(id);
            botDown.delete(id);
            teammates.setKnock(id, null);
          }
          return;
        }
        const rag = teammates.ragdollState(id);
        if (!rag) {
          botStun.set(id, 0);
          botDown.set(id, 0);
          return;
        }
        const downFor = (botDown.get(id) || 0) + dt;
        botDown.set(id, downFor);
        if (!rag.settled) botStun.set(id, 0);
        else botStun.set(id, (botStun.get(id) || 0) + dt);
        if ((botStun.get(id) || 0) >= 1 || downFor >= 3.5) {
          bots.rise(id, { x: rag.x, z: rag.z });
          botStun.set(id, 0);
          botDown.set(id, 0);
        }
      });
    }
    pushPoses(POSE_RATE);
    match = { bots: bots, ctf: ctf, teammates: teammates, gun: gun, pushPoses: pushPoses, recoverBots: recoverBots };
  }

  function stopMatch() {
    if (!match) return;
    match.bots.dispose();
    match.ctf.dispose();
    match.teammates.dispose();
    match.gun.dispose();
    match = null;
  }

  window.__sandboxBackdropMatch = {
    on: function () { return !!match; },
    set: function (next) {
      if (next) startMatch();
      else stopMatch();
      return !!match;
    }
  };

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
  let last = 0;

  function tick() {
    frame = requestAnimationFrame(tick);
    const t = still ? 0 : clock.getElapsedTime();
    const dt = still ? 0 : Math.min(0.05, last ? t - last : 0.016);
    last = t;
    const angle = 0.6 + t * ORBIT_SPEED;
    camera.position.set(
      Math.sin(angle) * ORBIT_RADIUS,
      ORBIT_HEIGHT + Math.sin(t * 0.3) * 0.08,
      Math.cos(angle) * ORBIT_RADIUS * 0.85
    );
    camera.lookAt(0, SANDBOX.sandY + Math.sin(t * 0.21) * 0.02, 0);
    world.update(t);
    if (match) {
      if (!still) {
        match.bots.update(dt);
        match.ctf.update(dt);
        match.pushPoses(dt);
        match.recoverBots(dt);
        match.gun.update(dt);
      }
      match.teammates.update(dt);
    }
    drawToon(renderer, world.scene, camera);
    if (!shown) {
      shown = true;
      canvas.style.opacity = "1";
    }
  }
  tick();

  return {
    stop: function () {
      if (window.Sandbox && window.Sandbox.ambient) window.Sandbox.ambient.unlisten(camera);
      cancelAnimationFrame(frame);
      observer.disconnect();
      stopMatch();
      if (window.__sandboxBackdropMatch) delete window.__sandboxBackdropMatch;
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
