(function (Sandbox) {
  var mixUrl = new URL("battle/sfx-mix.js?v=sfx5", (document.currentScript && document.currentScript.src) || location.href).href;

  // Volume slider for battle sound effects, filled into any [data-sfx] slot.
  Sandbox.bindSfx = function (root) {
    var slots = root.querySelectorAll("[data-sfx]");
    var offs = [];
    for (var i = 0; i < slots.length; i++) offs.push(mount(slots[i]));
    return function () {
      offs.forEach(function (off) { off(); });
    };
  };

  function mount(slot) {
    var cancelled = false;
    var stopMix = null;
    slot.className = "music-control sfx-control";
    slot.innerHTML =
      '<label class="music-volume">' +
      "  <span>SFX</span>" +
      '  <input type="range" min="0" max="100" step="1" aria-label="SFX volume" data-sfx-volume>' +
      '  <span class="music-percent" data-sfx-percent></span>' +
      "</label>";
    var slider = slot.querySelector("[data-sfx-volume]");
    var percent = slot.querySelector("[data-sfx-percent]");

    function render(level) {
      var pct = Math.round(Math.max(0, Math.min(1, level)) * 100);
      if (document.activeElement !== slider) slider.value = pct;
      slider.style.setProperty("--fill", pct + "%");
      percent.textContent = pct + "%";
    }

    slider.addEventListener("input", function () {
      render(slider.value / 100);
      if (slot._setMaster) slot._setMaster(slider.value / 100);
    });
    // Keep game hotkeys (WASD, numbers, Space) from firing while the slider has focus.
    slider.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") event.stopPropagation();
    });

    render(1);
    import(mixUrl).then(function (mod) {
      if (cancelled) return;
      slot._setMaster = function (value) { mod.setSfxMix("master", value); };
      render(mod.sfxLevel("master"));
      stopMix = mod.onSfxMix(function () { render(mod.sfxLevel("master")); });
    }).catch(function () {});

    return function () {
      cancelled = true;
      if (stopMix) stopMix();
      slot._setMaster = null;
    };
  }
})(window.Sandbox = window.Sandbox || {});
