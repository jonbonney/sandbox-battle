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
        '<div class="hotbar" role="toolbar" aria-label="Build tools" data-hotbar></div>' +
        '<p class="build-hint" data-build-hint>1–0 pick from the hotbar · I inventory · Ctrl+Z undo · Ctrl+Y redo · WASD move · Space up · Shift down · right-drag to look · Esc menu</p>' +
        '<div class="inventory" data-inventory hidden>' +
        '  <div class="inventory-card" role="dialog" aria-modal="true" aria-labelledby="inventory-title">' +
        '    <header class="inventory-head">' +
        '      <div>' +
        '        <h2 id="inventory-title">Inventory</h2>' +
        '        <p>Drag a toy onto the hotbar, or pick a slot and then a toy. Drag a slot off the hotbar to empty it.</p>' +
        '      </div>' +
        '      <button type="button" class="build-back" data-inventory-close>Done</button>' +
        '    </header>' +
        '    <div class="inventory-hotbar" data-inventory-hotbar aria-label="Hotbar"></div>' +
        '    <div class="inventory-packs" data-inventory-packs></div>' +
        '  </div>' +
        '</div>' +
        '<div class="build-menu" data-build-menu hidden>' +
        '  <div class="build-menu-card" role="dialog" aria-modal="true" aria-labelledby="build-menu-title">' +
        '    <h2 id="build-menu-title">Paused</h2>' +
        '    <button type="button" class="build-back" data-menu-resume>Resume</button>' +
        '    <button type="button" class="build-back" data-menu-save>Save</button>' +
        '    <button type="button" class="build-back" data-menu-save-exit>Save & exit</button>' +
        '    <button type="button" class="build-back" data-menu-download>Download map</button>' +
        '    <p class="build-menu-status" data-menu-status hidden>Saved</p>' +
        '    <div data-music></div>' +
        '    <div data-sfx></div>' +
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
        if (root._build && root._build.closeInventory()) {
          event.preventDefault();
          return;
        }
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
        Sandbox.downloadText(Sandbox.mapFilename(map.name), Sandbox.mapText(map.name, map.pieces, map.sand));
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
      var unbindSfx = Sandbox.bindSfx(root);
      root._cleanup = function () {
        document.removeEventListener("keydown", onKey);
        unbindMusic();
        unbindSfx();
      };

      import("../build/app.js?v=pk103").then(function (mod) {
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
