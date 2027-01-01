import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneModel } from "three/addons/utils/SkeletonUtils.js";

// Drop .gltf files in models/. A .gltf may also need its .bin and texture files beside it.
export const MODEL_DIR = "models/";

const loader = new GLTFLoader();
const pending = new Map();

function prepare(root) {
  root.traverse(function (node) {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });
}

function loadSource(url) {
  if (!pending.has(url)) {
    pending.set(url, loader.loadAsync(url).then(function (gltf) {
      prepare(gltf.scene);
      return gltf;
    }).catch(function (err) {
      pending.delete(url);
      throw err;
    }));
  }
  return pending.get(url);
}

// Load a .gltf and return a fresh copy, so two soldiers can use the same file.
export function loadModel(url) {
  const path = url.indexOf("/") >= 0 ? url : MODEL_DIR + url;
  return loadSource(path).then(function (gltf) {
    return {
      scene: cloneModel(gltf.scene),
      animations: gltf.animations.slice(),
      cameras: gltf.cameras.slice(),
      asset: gltf.asset
    };
  });
}
