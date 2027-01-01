import * as THREE from "three";
import { createViewModels } from "./viewmodels.js?v=arsenal21";
import { drawToon } from "../build/toon.js?v=toon17";

let kit = null;
let kitUsers = 0;

function sharedKit() {
  if (!kit) kit = createViewModels();
  kitUsers += 1;
  return kit;
}

function releaseKit() {
  kitUsers = Math.max(0, kitUsers - 1);
  if (kitUsers === 0 && kit) {
    kit.dispose();
    kit = null;
  }
}

// One still 3D item, framed to fill the panel it sits in.
export function startItemPreview(host, itemId) {
  const models = sharedKit();
  const canvas = document.createElement("canvas");
  canvas.className = "loadout-item-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight("#fff9f0", "#6d5a42", 1.7));
  const key = new THREE.DirectionalLight("#fff3e0", 2.1);
  key.position.set(-0.6, 1.1, 0.8);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#9fd2ff", 0.8);
  rim.position.set(0.8, 0.3, -0.7);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
  const pivot = new THREE.Group();
  scene.add(pivot);

  let current = "";
  let frame = 0;
  let fitted = null;

  function fit(group) {
    fitted = group;
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    group.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(group);
    let size = box.getSize(new THREE.Vector3());
    // Long guns are modeled down -z. Turn them so the side faces the camera.
    if (size.z > size.x * 1.35 && size.z >= size.y) group.rotation.y = Math.PI / 2;
    group.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    group.position.sub(center);
    pivot.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(pivot);
    size = box.getSize(new THREE.Vector3());
    const aspect = Math.max(0.35, host.clientWidth / Math.max(1, host.clientHeight));
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const fitH = size.y / (2 * Math.tan(vFov / 2));
    const fitW = size.x / (2 * Math.tan(vFov / 2) * aspect);
    let dist = Math.max(fitH, fitW, size.z * 0.7, 0.08) * 1.08;
    if (current === "medkit") dist /= 0.7;
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
  }

  function show(id) {
    if (id === current) return;
    current = id;
    while (pivot.children.length) pivot.remove(pivot.children[0]);
    const model = models.models[id];
    if (!model) return;
    const copy = model.group.clone(true);
    copy.visible = true;
    copy.rotation.set(0, 0, 0);
    copy.traverse(function (node) {
      if (node.isMesh) {
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });
    pivot.add(copy);
    fit(copy);
  }

  function resize() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (fitted) fit(fitted);
  }

  function draw() {
    frame = 0;
    resize();
    drawToon(renderer, scene, camera);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  const observer = new ResizeObserver(schedule);
  observer.observe(host);
  pivot.rotation.set(0, 0, 0);
  show(itemId);
  schedule();

  return {
    show: show,
    stop: function () {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      releaseKit();
    }
  };
}
