(function (Sandbox) {
  var SONGS = [
    { title: "Digya", src: "audio/music/digya.mp3" },
    { title: "Artifact", src: "audio/music/artifact.mp3" },
    { title: "Bumba Crossing", src: "audio/music/bumba-crossing.mp3" }
  ];
  var VOLUME_KEY = "sandbox-battle.music-volume";
  var DEFAULT_VOLUME = 0.5;

  var audio = new Audio();
  audio.preload = "auto";
  var order = [];
  var index = -1;
  var started = false;
  var listeners = [];

  function readVolume() {
    try {
      var saved = parseFloat(localStorage.getItem(VOLUME_KEY));
      if (saved >= 0 && saved <= 1) return saved;
    } catch (err) {}
    return DEFAULT_VOLUME;
  }

  audio.volume = readVolume();

  // Shuffled play order that never repeats the song that just finished.
  function shuffle() {
    var last = order[order.length - 1];
    order = SONGS.map(function (_, i) { return i; });
    for (var i = order.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = order[i];
      order[i] = order[j];
      order[j] = t;
    }
    if (order.length > 1 && order[0] === last) {
      order.push(order.shift());
    }
  }

  function current() {
    return index >= 0 ? SONGS[order[index]] : null;
  }

  function notify() {
    var song = current();
    for (var i = 0; i < listeners.length; i++) listeners[i](song, audio.volume);
  }

  function playNext() {
    index += 1;
    if (index >= order.length) {
      shuffle();
      index = 0;
    }
    audio.src = current().src;
    audio.play().catch(function () {});
    notify();
  }

  audio.addEventListener("ended", playNext);
  audio.addEventListener("error", function () {
    if (started) setTimeout(playNext, 500);
  });

  // Browsers block sound until the page gets a click or key press.
  function start() {
    if (started) return;
    started = true;
    window.removeEventListener("pointerdown", start, true);
    window.removeEventListener("keydown", start, true);
    if (audio.volume > 0) playNext();
  }

  window.addEventListener("pointerdown", start, true);
  window.addEventListener("keydown", start, true);

  function setVolume(value) {
    audio.volume = Math.max(0, Math.min(1, value));
    try { localStorage.setItem(VOLUME_KEY, String(audio.volume)); } catch (err) {}
    if (started && audio.volume > 0 && index < 0) playNext();
    else if (started && audio.volume > 0 && audio.paused) audio.play().catch(function () {});
    notify();
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn; });
    };
  }

  Sandbox.music = {
    setVolume: setVolume,
    volume: function () { return audio.volume; },
    next: function () {
      started = true;
      playNext();
    },
    current: current,
    onChange: onChange
  };

  // Volume slider, song name and skip button, filled into any [data-music] slot.
  Sandbox.bindMusic = function (root) {
    var slots = root.querySelectorAll("[data-music]");
    var offs = [];
    for (var i = 0; i < slots.length; i++) {
      offs.push(mount(slots[i]));
    }
    return function () {
      offs.forEach(function (off) { off(); });
    };
  };

  function mount(slot) {
    slot.className = "music-control";
    slot.innerHTML =
      '<label class="music-volume">' +
      "  <span>Music</span>" +
      '  <input type="range" min="0" max="100" step="1" aria-label="Music volume" data-music-volume>' +
      '  <span class="music-percent" data-music-percent></span>' +
      "</label>" +
      '<div class="music-now">' +
      '  <span class="music-title" data-music-title></span>' +
      '  <button type="button" class="music-skip" data-music-skip aria-label="Next song">Next ▸</button>' +
      "</div>";
    var slider = slot.querySelector("[data-music-volume]");
    var percent = slot.querySelector("[data-music-percent]");
    var title = slot.querySelector("[data-music-title]");

    function render(song, volume) {
      var pct = Math.round(volume * 100);
      if (document.activeElement !== slider) slider.value = pct;
      slider.style.setProperty("--fill", pct + "%");
      percent.textContent = pct + "%";
      title.textContent = song ? "♪ " + song.title : "♪ Click to start";
    }

    slider.addEventListener("input", function () {
      setVolume(slider.value / 100);
    });
    // Keep game hotkeys (WASD, numbers, Space) from firing while the slider has focus.
    slider.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") event.stopPropagation();
    });
    slot.querySelector("[data-music-skip]").addEventListener("click", function () {
      Sandbox.music.next();
    });

    render(current(), audio.volume);
    return onChange(render);
  }
})(window.Sandbox = window.Sandbox || {});
