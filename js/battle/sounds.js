// Guns, impacts, and most effects are synthesized with Web Audio.
// Wood, stick, loose sand, and packed sand footsteps use Kenney CC0 samples.
import { sfxLevel, sfxMaterialLevel, onSfxMix } from "./sfx-mix.js?v=sfx5";

const FOOT_ROOT = "audio/footsteps/";
const FOOT_VER = "?v=kenney1";
const FOOT_TAKES = {
  sand: ["sand_0.ogg", "sand_1.ogg", "sand_2.ogg", "sand_3.ogg", "sand_4.ogg"],
  castle: ["castle_0.ogg", "castle_1.ogg", "castle_2.ogg", "castle_3.ogg", "castle_4.ogg"],
  wood: ["wood_0.ogg", "wood_1.ogg", "wood_2.ogg", "wood_3.ogg", "wood_4.ogg"]
};
const FOOT_ALIAS = { stick: "wood" };

// Left/right pan for a world point, from the camera's facing. -1 is left, 1 is right.
export function stereoPan(x, z, camera) {
  if (!camera) return 0;
  const dx = x - camera.position.x;
  const dz = z - camera.position.z;
  const dist = Math.hypot(dx, dz);
  if (!(dist > 0.02)) return 0;
  const yaw = camera.rotation.y;
  const pan = (dx * Math.cos(yaw) + dz * -Math.sin(yaw)) / dist;
  if (!isFinite(pan)) return 0;
  return Math.max(-1, Math.min(1, pan));
}

function clampPan(pan) {
  const n = Number(pan);
  if (!isFinite(n)) return 0;
  return Math.max(-1, Math.min(1, n));
}

export function createSounds() {
  let ctx = null;
  let noise = null;
  let masterGain = null;
  const buses = {};
  let mixOut = null;
  let mixPan = 0;
  let stopMix = null;
  const footBank = {};
  const footLast = {};
  let footLoad = null;

  function dest() {
    return mixOut || masterGain || ctx.destination;
  }

  function route(node) {
    if (!mixPan || !ctx.createStereoPanner) {
      node.connect(dest());
      return;
    }
    const panner = ctx.createStereoPanner();
    panner.pan.value = mixPan;
    node.connect(panner).connect(dest());
  }

  function applyMix() {
    if (!masterGain) return;
    masterGain.gain.value = sfxLevel("master");
    Object.keys(buses).forEach(function (name) {
      buses[name].gain.value = sfxLevel(name);
    });
  }

  function bus(name) {
    if (!buses[name]) {
      const gain = ctx.createGain();
      gain.gain.value = sfxLevel(name);
      gain.connect(masterGain);
      buses[name] = gain;
    }
    return buses[name];
  }

  function ready() {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      ctx = new Context();
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
      applyMix();
      stopMix = onSfxMix(applyMix);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function loadFootsteps() {
    if (footLoad) return footLoad;
    const audio = ready();
    if (!audio || !window.fetch) return Promise.resolve();
    const jobs = [];
    Object.keys(FOOT_TAKES).forEach(function (kind) {
      footBank[kind] = [];
      FOOT_TAKES[kind].forEach(function (name) {
        jobs.push(
          fetch(FOOT_ROOT + name + FOOT_VER)
            .then(function (res) { return res.ok ? res.arrayBuffer() : Promise.reject(); })
            .then(function (data) { return audio.decodeAudioData(data.slice(0)); })
            .then(function (buffer) { footBank[kind].push(buffer); })
            .catch(function () {})
        );
      });
    });
    footLoad = Promise.all(jobs);
    return footLoad;
  }

  function playFootSample(time, kind, level) {
    const takes = footBank[kind];
    if (!takes || !takes.length) {
      loadFootsteps();
      return false;
    }
    let i = Math.floor(Math.random() * takes.length);
    if (takes.length > 1 && footLast[kind] === i) i = (i + 1) % takes.length;
    footLast[kind] = i;
    const source = ctx.createBufferSource();
    source.buffer = takes[i];
    source.playbackRate.setValueAtTime(0.94 + Math.random() * 0.12, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(1.15, 0.46 * level), time);
    source.connect(gain);
    route(gain);
    source.start(time);
    return true;
  }

  function burst(time, length, type, frequency, volume, endFrequency) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, time);
    if (endFrequency) filter.frequency.exponentialRampToValueAtTime(endFrequency, time + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + length);
    source.connect(filter).connect(gain);
    route(gain);
    source.start(time, Math.random() * 0.1, length);
  }

  function tone(time, length, type, from, to, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + length);
    osc.connect(gain);
    route(gain);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }

  function play(draw, busName) {
    return function () {
      if (!ready()) return;
      mixOut = bus(busName);
      mixPan = 0;
      draw.apply(null, [ctx.currentTime].concat(Array.prototype.slice.call(arguments)));
      mixOut = null;
      mixPan = 0;
    };
  }

  const api = {
    unlock: function () {
      ready();
      loadFootsteps();
    },
    shot: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.09, "bandpass", 1500 + Math.random() * 300, 0.32 * v);
      tone(t, 0.08, "sine", 170, 55, 0.28 * v);
    }, "guns"),
    shotgun: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.28, "lowpass", 2600, 0.5 * v, 400);
      tone(t, 0.18, "sine", 120, 40, 0.45 * v);
    }, "guns"),
    pump: play(function (t, delay) {
      burst(t + delay, 0.05, "bandpass", 1300, 0.2);
      burst(t + delay + 0.16, 0.06, "bandpass", 900, 0.24);
    }, "guns"),
    launch: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.5, "bandpass", 500, 0.32 * v, 2400);
      tone(t, 0.12, "sine", 90, 50, 0.3 * v);
    }, "guns"),
    explode: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      burst(t, 0.9, "lowpass", 1400, 0.7 * volume, 90);
      tone(t, 0.5, "sine", 80, 28, 0.6 * volume);
    }, "explosions"),
    ray: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      tone(t, 0.16, "sawtooth", 1500, 260, 0.12 * v);
      tone(t, 0.16, "square", 2200, 500, 0.05 * v);
    }, "guns"),
    swing: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.18, "bandpass", 500, 0.22 * v, 1600);
    }, "impacts"),
    thunk: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      tone(t, 0.1, "triangle", 260, 110, 0.4 * v);
      burst(t, 0.06, "lowpass", 900, 0.3 * v);
    }, "impacts"),
    click: play(function (t) {
      burst(t, 0.03, "highpass", 3200, 0.16);
    }, "reloads"),
    reload: play(function (t, duration) {
      burst(t + 0.05, 0.04, "highpass", 2400, 0.18);
      burst(t + duration * 0.62, 0.05, "bandpass", 1800, 0.22);
      burst(t + duration * 0.9, 0.04, "highpass", 2800, 0.2);
    }, "reloads"),
    charge: play(function (t, duration) {
      tone(t + 0.05, duration * 0.8, "sine", 200, 1400, 0.08);
      burst(t + duration * 0.9, 0.05, "highpass", 3000, 0.16);
    }, "guns"),
    squish: play(function (t, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.14, "lowpass", 900, 0.4 * v, 140);
      tone(t, 0.09, "triangle", 320, 90, 0.22 * v);
    }, "insects"),
    bite: play(function (t, pan) {
      mixPan = clampPan(pan);
      burst(t, 0.04, "bandpass", 2600, 0.28);
      burst(t + 0.07, 0.04, "bandpass", 2100, 0.24);
    }, "insects"),
    clank: play(function (t, pan) {
      mixPan = clampPan(pan);
      tone(t, 0.07, "square", 1900 + Math.random() * 500, 1300, 0.05);
      burst(t, 0.04, "highpass", 3600, 0.16);
    }, "impacts"),
    crack: play(function (t, pan) {
      mixPan = clampPan(pan);
      burst(t, 0.22, "bandpass", 1800, 0.45, 500);
      tone(t, 0.12, "triangle", 600, 160, 0.2);
      burst(t + 0.05, 0.08, "highpass", 2600, 0.2);
    }, "impacts"),
    // One step. Wood, stick, loose sand, and packed sand use recorded samples.
    // Other surfaces stay synthesized. `volume` already includes speed and distance.
    footstep: play(function (t, material, volume, pan) {
      mixPan = clampPan(pan);
      const v = volume === undefined ? 1 : volume;
      if (!(v > 0.015)) return;
      const kind = material || "sand";
      const level = v * sfxMaterialLevel(kind);
      const sampleKind = FOOT_ALIAS[kind] || kind;
      if (FOOT_TAKES[sampleKind] && playFootSample(t, sampleKind, level)) return;
      const jitter = 0.92 + Math.random() * 0.16;
      if (kind === "sand") {
        burst(t, 0.09, "lowpass", 760 * jitter, 0.24 * level, 170);
        burst(t + 0.012, 0.05, "highpass", 2300, 0.07 * level);
      } else if (kind === "castle") {
        burst(t, 0.055, "lowpass", 430 * jitter, 0.28 * level);
        tone(t, 0.05, "triangle", 128 * jitter, 68, 0.13 * level);
      } else if (kind === "wood") {
        tone(t, 0.07, "triangle", 230 * jitter, 105, 0.2 * level);
        burst(t, 0.045, "bandpass", 880 * jitter, 0.17 * level);
      } else if (kind === "stick") {
        tone(t, 0.038, "triangle", 640 * jitter, 270, 0.15 * level);
        burst(t, 0.028, "highpass", 2700, 0.15 * level);
      } else if (kind === "plastic") {
        tone(t, 0.032, "square", 1880 * jitter, 1080, 0.045 * level);
        burst(t, 0.026, "highpass", 3400, 0.16 * level);
      } else if (kind === "metal") {
        tone(t, 0.13, "sine", 2180 * jitter, 1480, 0.1 * level);
        burst(t, 0.022, "highpass", 4100, 0.12 * level);
      } else if (kind === "stone") {
        tone(t, 0.048, "triangle", 168 * jitter, 78, 0.17 * level);
        burst(t, 0.04, "lowpass", 680, 0.18 * level);
      } else if (kind === "grass") {
        burst(t, 0.08, "bandpass", 1550 * jitter, 0.18 * level, 680);
        burst(t + 0.01, 0.055, "highpass", 3000, 0.07 * level);
      } else {
        burst(t, 0.08, "lowpass", 700, 0.22 * level, 180);
      }
    }, "footsteps"),
    rev: play(function (t, pan) {
      mixPan = clampPan(pan);
      burst(t, 0.75, "bandpass", 300, 0.28, 1800);
      tone(t, 0.75, "triangle", 90, 260, 0.08);
    }, "insects"),
    hurt: play(function (t) {
      tone(t, 0.2, "sawtooth", 230, 110, 0.1);
      burst(t, 0.16, "lowpass", 700, 0.25);
    }, "hurt"),
    waveStart: play(function (t) {
      tone(t, 0.14, "square", 440, 440, 0.05);
      tone(t + 0.16, 0.14, "square", 554, 554, 0.05);
      tone(t + 0.32, 0.3, "square", 659, 659, 0.06);
    }, "stingers"),
    waveClear: play(function (t) {
      tone(t, 0.12, "triangle", 523, 523, 0.12);
      tone(t + 0.12, 0.12, "triangle", 659, 659, 0.12);
      tone(t + 0.24, 0.35, "triangle", 784, 784, 0.14);
    }, "stingers"),
    lose: play(function (t) {
      tone(t, 0.3, "triangle", 392, 392, 0.12);
      tone(t + 0.3, 0.3, "triangle", 330, 330, 0.12);
      tone(t + 0.6, 0.7, "triangle", 262, 200, 0.14);
    }, "stingers"),
    dispose() {
      if (stopMix) stopMix();
      stopMix = null;
      if (window.__sandboxSfx === api) window.__sandboxSfx = null;
      masterGain = null;
      Object.keys(buses).forEach(function (name) { delete buses[name]; });
      if (ctx) ctx.close();
      ctx = null;
      footLoad = null;
      Object.keys(footBank).forEach(function (kind) { footBank[kind] = []; });
    }
  };
  window.__sandboxSfx = api;
  loadFootsteps();
  return api;
}
