import * as THREE from "three";

const PUFF_COUNT = 360;
const MARK_COUNT = 120;
const BEAM_COUNT = 6;
const TRACER_COUNT = 40;
const TRACER_SPEED = 6;
const TRACER_LENGTH = 0.05;
const TRACER_WIDTH = 0.0006;

function softDot() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.45, "rgba(255,255,255,0.8)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createEffects(scene) {
  const dummy = new THREE.Object3D();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const look = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const puffGeometry = new THREE.IcosahedronGeometry(0.0016, 0);
  const puffMaterial = new THREE.MeshLambertMaterial();
  const puffs = new THREE.InstancedMesh(puffGeometry, puffMaterial, PUFF_COUNT);
  puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  puffs.frustumCulled = false;
  const white = new THREE.Color("#ffffff");
  const puffState = [];
  for (let i = 0; i < PUFF_COUNT; i++) {
    puffs.setMatrixAt(i, hidden);
    puffs.setColorAt(i, white);
    puffState.push({ life: 0, size: 1, gravity: 0, drag: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  }
  scene.add(puffs);
  let nextPuff = 0;

  function puff(x, y, z, vx, vy, vz, color, life, size, gravity, drag) {
    const index = nextPuff;
    nextPuff = (nextPuff + 1) % PUFF_COUNT;
    const s = puffState[index];
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.life = life;
    s.size = size;
    s.gravity = gravity;
    s.drag = drag || 0;
    puffs.setColorAt(index, color);
    puffs.instanceColor.needsUpdate = true;
  }

  const markGeometry = new THREE.PlaneGeometry(0.005, 0.005);
  const markMaterial = new THREE.MeshBasicMaterial({
    map: softDot(),
    color: "#4a3a26",
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const marks = [];
  for (let i = 0; i < MARK_COUNT; i++) {
    const mark = new THREE.Mesh(markGeometry, markMaterial);
    mark.visible = false;
    scene.add(mark);
    marks.push(mark);
  }
  let nextMark = 0;

  const beamGeometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  beamGeometry.translate(0, 0.5, 0);
  const beams = [];
  for (let i = 0; i < BEAM_COUNT; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: "#6dfff0",
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false
    });
    const beam = new THREE.Mesh(beamGeometry, material);
    beam.visible = false;
    beam.userData.life = 0;
    scene.add(beam);
    beams.push(beam);
  }
  let nextBeam = 0;

  // Bullet streaks: a short bright dash that flies from the muzzle to where the shot landed.
  const tracerMaterial = new THREE.MeshBasicMaterial({
    color: "#ffe08a",
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false
  });
  const tracers = [];
  for (let i = 0; i < TRACER_COUNT; i++) {
    const tracer = new THREE.Mesh(beamGeometry, tracerMaterial);
    tracer.visible = false;
    tracer.userData = { from: new THREE.Vector3(), dir: new THREE.Vector3(), length: 0, travelled: 0 };
    scene.add(tracer);
    tracers.push(tracer);
  }
  let nextTracer = 0;

  const blast = new THREE.PointLight("#ffb357", 0, 0.6, 2);
  scene.add(blast);
  let blastTime = 0;

  return {
    // Hides scorch marks inside a sphere, for sand that has been blown away.
    clearMarks(center, radius) {
      marks.forEach(function (mark) {
        if (mark.visible && mark.position.distanceTo(center) < radius) mark.visible = false;
      });
    },
    clearAllMarks() {
      marks.forEach(function (mark) { mark.visible = false; });
    },
    mark(point, normal, size) {
      const mark = marks[nextMark];
      nextMark = (nextMark + 1) % MARK_COUNT;
      mark.position.copy(point).addScaledVector(normal, 0.0003);
      mark.lookAt(look.copy(mark.position).add(normal));
      mark.scale.setScalar(size || 1);
      mark.visible = true;
    },

    impact(point, normal, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const v = (speed || 1) * (0.08 + Math.random() * 0.14);
        puff(
          point.x, point.y, point.z,
          (normal.x + (Math.random() - 0.5) * 1.4) * v,
          (normal.y + Math.random() * 0.9) * v,
          (normal.z + (Math.random() - 0.5) * 1.4) * v,
          color, 0.35 + Math.random() * 0.3, 1, 0.9
        );
      }
    },

    explode(point, normal, sandColor) {
      const fire = new THREE.Color();
      for (let i = 0; i < 34; i++) {
        fire.setHSL(0.05 + Math.random() * 0.08, 1, 0.5 + Math.random() * 0.2);
        const v = 0.15 + Math.random() * 0.3;
        const a = Math.random() * Math.PI * 2;
        const tilt = Math.random();
        puff(
          point.x, point.y, point.z,
          Math.cos(a) * v * (1 - tilt * 0.5) + normal.x * v,
          tilt * v + normal.y * v * 0.6,
          Math.sin(a) * v * (1 - tilt * 0.5) + normal.z * v,
          fire, 0.25 + Math.random() * 0.25, 3 + Math.random() * 2, 0.3, 4
        );
      }
      const smoke = new THREE.Color();
      for (let i = 0; i < 18; i++) {
        smoke.setHSL(0.08, 0.08, 0.35 + Math.random() * 0.25);
        puff(
          point.x + (Math.random() - 0.5) * 0.02, point.y + Math.random() * 0.01, point.z + (Math.random() - 0.5) * 0.02,
          (Math.random() - 0.5) * 0.06, 0.03 + Math.random() * 0.05, (Math.random() - 0.5) * 0.06,
          smoke, 0.9 + Math.random() * 0.6, 5 + Math.random() * 3, -0.02, 1.5
        );
      }
      for (let i = 0; i < 22; i++) {
        const v = 0.2 + Math.random() * 0.25;
        const a = Math.random() * Math.PI * 2;
        puff(
          point.x, point.y, point.z,
          Math.cos(a) * v * 0.6 + normal.x * v * 0.5, v * (0.6 + Math.random() * 0.6), Math.sin(a) * v * 0.6 + normal.z * v * 0.5,
          sandColor, 0.6 + Math.random() * 0.4, 1.4, 0.9
        );
      }
      blast.position.copy(point).addScaledVector(normal, 0.02);
      blastTime = 0.3;
    },

    smoke(point) {
      const gray = new THREE.Color().setHSL(0.08, 0.05, 0.75 + Math.random() * 0.15);
      puff(
        point.x, point.y, point.z,
        (Math.random() - 0.5) * 0.01, 0.006, (Math.random() - 0.5) * 0.01,
        gray, 0.5 + Math.random() * 0.3, 1.6 + Math.random(), -0.02, 2
      );
    },

    beam(from, to) {
      const beam = beams[nextBeam];
      nextBeam = (nextBeam + 1) % BEAM_COUNT;
      look.subVectors(to, from);
      const length = look.length();
      beam.position.copy(from);
      beam.quaternion.setFromUnitVectors(up, look.normalize());
      beam.scale.set(0.0007, length, 0.0007);
      beam.userData.life = 0.12;
      beam.visible = true;
    },

    tracer(from, to) {
      const tracer = tracers[nextTracer];
      nextTracer = (nextTracer + 1) % TRACER_COUNT;
      const s = tracer.userData;
      s.from.copy(from);
      s.dir.subVectors(to, from);
      s.length = s.dir.length();
      if (s.length < 1e-5) return;
      s.dir.divideScalar(s.length);
      s.travelled = 0;
      tracer.position.copy(from);
      tracer.scale.set(TRACER_WIDTH, 1e-5, TRACER_WIDTH);
      tracer.quaternion.setFromUnitVectors(up, s.dir);
      tracer.visible = true;
    },

    update(dt) {
      for (let i = 0; i < PUFF_COUNT; i++) {
        const s = puffState[i];
        if (s.life <= 0) continue;
        s.life -= dt;
        if (s.life <= 0) {
          puffs.setMatrixAt(i, hidden);
          continue;
        }
        const keep = Math.max(0, 1 - s.drag * dt);
        s.vx *= keep;
        s.vz *= keep;
        s.vy = s.vy * keep - s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        dummy.position.set(s.x, s.y, s.z);
        dummy.scale.setScalar(s.size * Math.min(1, s.life * 3));
        dummy.updateMatrix();
        puffs.setMatrixAt(i, dummy.matrix);
      }
      puffs.instanceMatrix.needsUpdate = true;

      beams.forEach(function (beam) {
        if (!beam.visible) return;
        beam.userData.life -= dt;
        beam.visible = beam.userData.life > 0;
        beam.material.opacity = Math.max(0, beam.userData.life / 0.12);
        beam.scale.x = beam.scale.z = 0.0003 + 0.0006 * beam.material.opacity;
      });

      tracers.forEach(function (tracer) {
        if (!tracer.visible) return;
        const s = tracer.userData;
        s.travelled += TRACER_SPEED * dt;
        const head = Math.min(s.length, s.travelled);
        const tail = Math.max(0, s.travelled - TRACER_LENGTH);
        if (tail >= s.length) {
          tracer.visible = false;
          return;
        }
        tracer.position.copy(s.from).addScaledVector(s.dir, tail);
        tracer.scale.set(TRACER_WIDTH, Math.max(1e-5, head - tail), TRACER_WIDTH);
      });

      blastTime = Math.max(0, blastTime - dt);
      blast.intensity = (blastTime / 0.3) * 0.03;
    },

    dispose() {
      puffs.dispose();
      puffGeometry.dispose();
      puffMaterial.dispose();
      markGeometry.dispose();
      markMaterial.map.dispose();
      markMaterial.dispose();
      beamGeometry.dispose();
      tracerMaterial.dispose();
      beams.forEach(function (beam) {
        beam.material.dispose();
      });
    }
  };
}
