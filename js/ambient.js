(function (Sandbox) {
  var MAX_VOLUME = 1.5;
  var PLAYFORT = { x: 0.4, z: -2.65 };
  var HOUSE = { x: 0, z: 9.9 };
  var started = false;
  var ctx = null;
  var listener = null;
  var spatialBeds = [];
  var panFrame = 0;

  function context() {
    if (ctx) return ctx;
    var Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return null;
    ctx = new Context();
    return ctx;
  }

  // Same left/right pan as footsteps and shots: -1 is left, 1 is right.
  function stereoPan(x, z, camera) {
    if (!camera || !camera.position) return 0;
    var dx = x - camera.position.x;
    var dz = z - camera.position.z;
    var dist = Math.hypot(dx, dz);
    if (!(dist > 0.02)) return 0;
    var yaw = camera.rotation ? camera.rotation.y : 0;
    var pan = (dx * Math.cos(yaw) + dz * -Math.sin(yaw)) / dist;
    if (!isFinite(pan)) return 0;
    return Math.max(-1, Math.min(1, pan));
  }

  function panAt(point) {
    return point ? stereoPan(point.x, point.z, listener) : 0;
  }

  function applySpatialPan() {
    for (var i = 0; i < spatialBeds.length; i++) spatialBeds[i]();
  }

  function tickPan() {
    panFrame = requestAnimationFrame(tickPan);
    applySpatialPan();
  }

  function createBed(src, volumeKey, defaultVolume, panPoint) {
    var audio = new Audio();
    audio.preload = "auto";
    audio.loop = true;
    audio.src = src;
    var listeners = [];
    var gain = null;
    var panner = null;

    function readVolume() {
      try {
        var saved = parseFloat(localStorage.getItem(volumeKey));
        if (saved >= 0 && saved <= MAX_VOLUME) return saved;
      } catch (err) {}
      return defaultVolume;
    }

    var level = readVolume();

    function notify() {
      for (var i = 0; i < listeners.length; i++) listeners[i](level);
    }

    function applyPan() {
      if (panner) panner.pan.value = panAt(panPoint);
    }

    function wire() {
      var audioCtx = context();
      if (!audioCtx || gain) return;
      var source = audioCtx.createMediaElementSource(audio);
      gain = audioCtx.createGain();
      source.connect(gain);
      if (panPoint && audioCtx.createStereoPanner) {
        panner = audioCtx.createStereoPanner();
        panner.pan.value = panAt(panPoint);
        gain.connect(panner).connect(audioCtx.destination);
        spatialBeds.push(applyPan);
      } else {
        gain.connect(audioCtx.destination);
      }
    }

    function apply() {
      if (gain) gain.gain.value = level;
      else audio.volume = Math.max(0, Math.min(1, level));
      if (ctx && ctx.state === "suspended") ctx.resume().catch(function () {});
      if (!started) return;
      if (level > 0) {
        if (audio.paused) audio.play().catch(function () {});
      } else if (!audio.paused) {
        audio.pause();
      }
    }

    audio.addEventListener("ended", function () {
      if (started && level > 0) audio.play().catch(function () {});
    });

    return {
      wire: wire,
      apply: apply,
      setVolume: function (value, persist) {
        var n = Number(value);
        if (!isFinite(n)) n = defaultVolume;
        level = Math.max(0, Math.min(MAX_VOLUME, n));
        if (persist !== false) {
          try { localStorage.setItem(volumeKey, String(level)); } catch (err) {}
        }
        apply();
        notify();
        return level;
      },
      volume: function () { return level; },
      playing: function () { return started && !audio.paused && level > 0; },
      pan: function () { return panner ? panner.pan.value : panAt(panPoint); },
      onChange: function (fn) {
        listeners.push(fn);
        return function () {
          listeners = listeners.filter(function (f) { return f !== fn; });
        };
      }
    };
  }

  var MENU_MIX = { birds: 0.5, toronto: 0, traffic: 0, wind: 0 };
  var BATTLE_MIX = { birds: 0, toronto: 0.4, traffic: 0.1, wind: 0 };

  var birds = createBed("audio/ambient/morning-birds.mp3?v=amb1", "sandbox-battle.ambient-volume", MENU_MIX.birds, PLAYFORT);
  var toronto = createBed("audio/ambient/toronto-birds.mp3?v=amb4", "sandbox-battle.toronto-volume", BATTLE_MIX.toronto, PLAYFORT);
  var traffic = createBed("audio/ambient/traffic.mp3?v=amb5", "sandbox-battle.traffic-volume", BATTLE_MIX.traffic, HOUSE);
  var wind = createBed("audio/ambient/wind.mp3?v=amb2", "sandbox-battle.wind-volume", 0, null);

  function sceneMix() {
    var screen = document.body && document.body.dataset.screen;
    if (screen === "battle" || screen === "build") return BATTLE_MIX;
    return MENU_MIX;
  }

  function applySceneMix() {
    var mix = sceneMix();
    birds.setVolume(mix.birds, false);
    toronto.setVolume(mix.toronto, false);
    traffic.setVolume(mix.traffic, false);
    wind.setVolume(mix.wind, false);
  }

  function applyAll() {
    birds.apply();
    toronto.apply();
    traffic.apply();
    wind.apply();
  }

  function start() {
    if (started) return;
    started = true;
    window.removeEventListener("pointerdown", start, true);
    window.removeEventListener("keydown", start, true);
    birds.wire();
    toronto.wire();
    traffic.wire();
    wind.wire();
    applyAll();
    if (!panFrame) tickPan();
  }

  window.addEventListener("pointerdown", start, true);
  window.addEventListener("keydown", start, true);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) applyAll();
  });
  applySceneMix();
  if (document.body) {
    new MutationObserver(applySceneMix).observe(document.body, { attributes: true, attributeFilter: ["data-screen"] });
  }
  window.addEventListener("hashchange", applySceneMix);

  Sandbox.ambient = {
    setVolume: birds.setVolume,
    volume: birds.volume,
    playing: function () { return birds.playing() || toronto.playing() || traffic.playing() || wind.playing(); },
    onChange: birds.onChange,
    birds: birds,
    toronto: toronto,
    traffic: traffic,
    wind: wind,
    listen: function (camera) {
      listener = camera || null;
      applySpatialPan();
    },
    unlisten: function (camera) {
      if (!camera || listener === camera) listener = null;
      applySpatialPan();
    }
  };
})(window.Sandbox = window.Sandbox || {});
