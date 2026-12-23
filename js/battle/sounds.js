// Every weapon sound is synthesized with Web Audio, so there are no sound files.
export function createSounds() {
  let ctx = null;
  let noise = null;

  function ready() {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return null;
      ctx = new Context();
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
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
    source.connect(filter).connect(gain).connect(ctx.destination);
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
    osc.connect(gain).connect(ctx.destination);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }

  function play(draw) {
    return function () {
      if (!ready()) return;
      draw.apply(null, [ctx.currentTime].concat(Array.prototype.slice.call(arguments)));
    };
  }

  return {
    unlock: ready,
    shot: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.09, "bandpass", 1500 + Math.random() * 300, 0.32 * v);
      tone(t, 0.08, "sine", 170, 55, 0.28 * v);
    }),
    shotgun: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.28, "lowpass", 2600, 0.5 * v, 400);
      tone(t, 0.18, "sine", 120, 40, 0.45 * v);
    }),
    pump: play(function (t, delay) {
      burst(t + delay, 0.05, "bandpass", 1300, 0.2);
      burst(t + delay + 0.16, 0.06, "bandpass", 900, 0.24);
    }),
    launch: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.5, "bandpass", 500, 0.32 * v, 2400);
      tone(t, 0.12, "sine", 90, 50, 0.3 * v);
    }),
    explode: play(function (t, volume) {
      burst(t, 0.9, "lowpass", 1400, 0.7 * volume, 90);
      tone(t, 0.5, "sine", 80, 28, 0.6 * volume);
    }),
    ray: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      tone(t, 0.16, "sawtooth", 1500, 260, 0.12 * v);
      tone(t, 0.16, "square", 2200, 500, 0.05 * v);
    }),
    swing: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.18, "bandpass", 500, 0.22 * v, 1600);
    }),
    thunk: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      tone(t, 0.1, "triangle", 260, 110, 0.4 * v);
      burst(t, 0.06, "lowpass", 900, 0.3 * v);
    }),
    click: play(function (t) {
      burst(t, 0.03, "highpass", 3200, 0.16);
    }),
    reload: play(function (t, duration) {
      burst(t + 0.05, 0.04, "highpass", 2400, 0.18);
      burst(t + duration * 0.62, 0.05, "bandpass", 1800, 0.22);
      burst(t + duration * 0.9, 0.04, "highpass", 2800, 0.2);
    }),
    charge: play(function (t, duration) {
      tone(t + 0.05, duration * 0.8, "sine", 200, 1400, 0.08);
      burst(t + duration * 0.9, 0.05, "highpass", 3000, 0.16);
    }),
    squish: play(function (t, volume) {
      const v = volume === undefined ? 1 : volume;
      burst(t, 0.14, "lowpass", 900, 0.4 * v, 140);
      tone(t, 0.09, "triangle", 320, 90, 0.22 * v);
    }),
    bite: play(function (t) {
      burst(t, 0.04, "bandpass", 2600, 0.28);
      burst(t + 0.07, 0.04, "bandpass", 2100, 0.24);
    }),
    clank: play(function (t) {
      tone(t, 0.07, "square", 1900 + Math.random() * 500, 1300, 0.05);
      burst(t, 0.04, "highpass", 3600, 0.16);
    }),
    crack: play(function (t) {
      burst(t, 0.22, "bandpass", 1800, 0.45, 500);
      tone(t, 0.12, "triangle", 600, 160, 0.2);
      burst(t + 0.05, 0.08, "highpass", 2600, 0.2);
    }),
    rev: play(function (t) {
      burst(t, 0.75, "bandpass", 300, 0.28, 1800);
      tone(t, 0.75, "triangle", 90, 260, 0.08);
    }),
    hurt: play(function (t) {
      tone(t, 0.2, "sawtooth", 230, 110, 0.1);
      burst(t, 0.16, "lowpass", 700, 0.25);
    }),
    waveStart: play(function (t) {
      tone(t, 0.14, "square", 440, 440, 0.05);
      tone(t + 0.16, 0.14, "square", 554, 554, 0.05);
      tone(t + 0.32, 0.3, "square", 659, 659, 0.06);
    }),
    waveClear: play(function (t) {
      tone(t, 0.12, "triangle", 523, 523, 0.12);
      tone(t + 0.12, 0.12, "triangle", 659, 659, 0.12);
      tone(t + 0.24, 0.35, "triangle", 784, 784, 0.14);
    }),
    lose: play(function (t) {
      tone(t, 0.3, "triangle", 392, 392, 0.12);
      tone(t + 0.3, 0.3, "triangle", 330, 330, 0.12);
      tone(t + 0.6, 0.7, "triangle", 262, 200, 0.14);
    }),
    dispose() {
      if (ctx) ctx.close();
    }
  };
}
