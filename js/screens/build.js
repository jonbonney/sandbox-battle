(function (Sandbox) {
  var loadId = 0;

  Sandbox.registerScreen("build", {
    title: function () { return "Build · Sandbox Battle"; },
    render: function () {
      var screen = document.createElement("div");
      screen.className = "build-screen";
      screen.innerHTML =
        '<canvas tabindex="0" aria-label="Sandbox build view"></canvas>' +
        '<header class="build-bar">' +
        "  <p>Build</p>" +
        '  <div class="build-actions">' +
        '    <button type="button" class="build-back build-history" data-undo disabled title="Undo (Ctrl+Z)">↶ Undo</button>' +
        '    <button type="button" class="build-back build-history" data-redo disabled title="Redo (Ctrl+Y)">↷ Redo</button>' +
        '    <button type="button" class="build-back" data-go="menu">Back to the yard</button>' +
        "  </div>" +
        "</header>" +
        '<div class="hotbar" role="toolbar" aria-label="Build tools">' +
        '  <button type="button" class="hotbar-slot" data-tool="tower" aria-pressed="false">' +
        '    <span class="hotbar-key">1</span>' +
        '    <span class="hotbar-icon tower" aria-hidden="true"></span>' +
        "    <span>Tower</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="wall" aria-pressed="false">' +
        '    <span class="hotbar-key">2</span>' +
        '    <span class="hotbar-icon wall" aria-hidden="true"></span>' +
        "    <span>Wall</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="ramp" aria-pressed="false">' +
        '    <span class="hotbar-key">3</span>' +
        '    <span class="hotbar-icon ramp" aria-hidden="true"></span>' +
        "    <span>Ramp</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="hill" aria-pressed="false">' +
        '    <span class="hotbar-key">4</span>' +
        '    <span class="hotbar-icon hill" aria-hidden="true"></span>' +
        "    <span>Hill</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="fence" aria-pressed="false">' +
        '    <span class="hotbar-key">5</span>' +
        '    <span class="hotbar-icon fence" aria-hidden="true"></span>' +
        "    <span>Fence</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="npc" aria-pressed="false">' +
        '    <span class="hotbar-key">6</span>' +
        '    <span class="hotbar-icon npc" aria-hidden="true"></span>' +
        "    <span>NPC</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="hut" aria-pressed="false">' +
        '    <span class="hotbar-key">7</span>' +
        '    <span class="hotbar-icon hut" aria-hidden="true"></span>' +
        "    <span>Hut</span>" +
        "  </button>" +
        '  <button type="button" class="hotbar-slot" data-tool="bridge" aria-pressed="false">' +
        '    <span class="hotbar-key">8</span>' +
        '    <span class="hotbar-icon bridge" aria-hidden="true"></span>' +
        "    <span>Bridge</span>" +
        "  </button>" +
        "</div>" +
        '<p class="build-hint" data-build-hint>1 tower · 2 wall · 3 ramp · 4 hill · 5 fence · 6 NPC · 7 hut · 8 bridge · Ctrl+Z undo · Ctrl+Y redo · WASD move · Space up · Shift down · right-drag to look · Esc menu</p>' +
        '<div class="build-menu" data-build-menu hidden>' +
        '  <div class="build-menu-card" role="dialog" aria-modal="true" aria-labelledby="build-menu-title">' +
        '    <h2 id="build-menu-title">Paused</h2>' +
        '    <button type="button" class="build-back" data-menu-resume>Resume</button>' +
        '    <button type="button" class="build-back" data-menu-save>Save</button>' +
        '    <button type="button" class="build-back" data-menu-save-exit>Save & exit</button>' +
        '    <button type="button" class="build-back" data-menu-download>Download map</button>' +
        '    <p class="build-menu-status" data-menu-status hidden>Saved</p>' +
        '    <div data-music></div>' +
        "  </div>" +
        "</div>" +
        '<p class="build-error" data-build-error hidden>The 3D sandbox could not start in this browser.</p>';
      return screen;
    },
    enter: function (root) {
      var id = ++loadId;
      if (!Sandbox.buildChoice) {
        if (Sandbox.listBuilds && Sandbox.listBuilds().length) {
          Sandbox.openBuildFlow();
          return;
        }
        Sandbox.buildChoice = { mode: "new" };
      }
      Sandbox.bindGo(root);

      var menu = root.querySelector("[data-build-menu]");
      var status = root.querySelector("[data-menu-status]");
      var resumeButton = root.querySelector("[data-menu-resume]");

      function setMenuOpen(open) {
        if (!menu) return;
        menu.hidden = !open;
        if (status) status.hidden = true;
        if (root._build) root._build.setPaused(open);
        if (open && resumeButton) resumeButton.focus({ focusVisible: false });
        else {
          var canvas = root.querySelector("canvas");
          if (canvas) canvas.focus();
        }
      }

      function onKey(event) {
        if (event.key !== "Escape") return;
        if (document.pointerLockElement) return;
        event.preventDefault();
        setMenuOpen(menu.hidden);
      }

      function onResume() {
        setMenuOpen(false);
      }

      function showStatus(text) {
        if (!status) return;
        status.textContent = text;
        status.hidden = false;
      }

      function onSave() {
        if (!root._build) return;
        root._build.save();
        showStatus("Saved");
      }

      function onDownload() {
        if (!root._build) return;
        var map = root._build.exportMap();
        Sandbox.downloadText(Sandbox.mapFilename(map.name), Sandbox.mapText(map.name, map.pieces));
        showStatus("Map downloaded");
      }

      function onSaveExit() {
        if (root._build) root._build.save();
        Sandbox.go("menu");
      }

      resumeButton.addEventListener("click", onResume);
      root.querySelector("[data-menu-save]").addEventListener("click", onSave);
      root.querySelector("[data-menu-save-exit]").addEventListener("click", onSaveExit);
      root.querySelector("[data-menu-download]").addEventListener("click", onDownload);
      document.addEventListener("keydown", onKey);
      var unbindMusic = Sandbox.bindMusic(root);
      root._cleanup = function () {
        document.removeEventListener("keydown", onKey);
        unbindMusic();
      };

      import("../build/app.js?v=mp32").then(function (mod) {
        if (id !== loadId) return;
        root._build = mod.startBuild(root);
        if (menu && !menu.hidden) root._build.setPaused(true);
      }).catch(function (err) {
        if (id !== loadId) return;
        var error = root.querySelector("[data-build-error]");
        if (error) {
          error.hidden = false;
          error.textContent = "The 3D sandbox could not start. " + (err && err.message ? err.message : "");
        }
      });
    },
    leave: function (node) {
      loadId += 1;
      Sandbox.buildChoice = null;
      if (!node) return;
      if (node._cleanup) node._cleanup();
      if (node._build) node._build.stop();
    }
  });
})(window.Sandbox = window.Sandbox || {});
