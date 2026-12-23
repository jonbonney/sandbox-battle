(function (Sandbox) {
  var onKey = null;
  var cleanup = null;
  var backdrop = null;
  var backdropId = 0;
  var clockTimer = 0;
  var SELECTABLE = ".home-tile, .home-room, .room-join-cancel, .room-join-input, .room-join-go, .party-pill, .party-arrow, .party-start, .castle-pick, .home-back, .home-panel .build-back, .coop-copy, .coop-leave, .char-swatch, .home-chip";
  var NAME_KEY = "sandbox-battle.name";

  // Why a co-op room closed, shown wherever the player ends up.
  Sandbox.coopClosedText = {
    "not-found": "Couldn't find that room. Check the code, and make sure the host is still in it.",
    blocked: "Found the room, but your network blocked the connection to the host. Try both being on the same Wi-Fi, or turning off a VPN.",
    full: "That room is full (4 players).",
    version: "That room is running a different version of the game. Everyone should refresh the page.",
    "host-left": "The host left, so the room closed."
  };

  var ICON_BUILD =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 18h24l-3 22H15z" fill="currentColor" opacity=".9"/>' +
    '<path d="M15 18c0-9 18-9 18 0" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>' +
    '<path d="M9 42c5-3 10-3 15 0s10 3 15 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".6"/></svg>';
  var ICON_BATTLE =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="14" fill="none" stroke="currentColor" stroke-width="3.5"/>' +
    '<circle cx="24" cy="24" r="4" fill="currentColor"/>' +
    '<path d="M24 4v10M24 34v10M4 24h10M34 24h10" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>';
  var ICON_HELP =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="3.5"/>' +
    '<path d="M18.5 19a5.5 5.5 0 1 1 8 4.9c-1.6.8-2.5 2-2.5 3.6v1" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>' +
    '<circle cx="24" cy="34.5" r="2.4" fill="currentColor"/></svg>';
  var ICON_CHARACTER =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="16" r="8.5" fill="currentColor"/>' +
    '<path d="M9 42c0-9 6.5-15 15-15s15 6 15 15z" fill="currentColor" opacity=".9"/></svg>';
  var ICON_PLAY =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 10l22 14-22 14z" fill="currentColor"/></svg>';
  var ICON_NEW =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 10v28M10 24h28" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg>';
  var ICON_PREV =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_NEXT =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICON_JOIN =
    '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M27 9h10v30H27" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M8 24h20M20 15l9 9-9 9" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function tile(cls, attr, icon, kicker, name, hint, key) {
    return '<button type="button" class="home-tile ' + cls + '" ' + attr + ">" +
      '<span class="home-tile-icon">' + icon + "</span>" +
      '<span class="home-tile-text">' +
      (kicker ? '<span class="home-tile-kicker">' + kicker + "</span>" : "") +
      '<span class="home-tile-name">' + name + "</span>" +
      (hint ? '<span class="home-tile-hint">' + hint + "</span>" : "") +
      "</span>" +
      (key ? '<kbd class="home-tile-key">' + key + "</kbd>" : "") +
      "</button>";
  }

  function render() {
    var yard = document.createElement("div");
    yard.className = "home";
    yard.innerHTML =
      '<div class="home-shade" aria-hidden="true"></div>' +
      '<header class="home-top">' +
      '  <button type="button" class="home-chip" data-open-character aria-label="Edit character"><span class="home-avatar" aria-hidden="true"></span><span data-home-name>Soldier</span></button>' +
      '  <span class="home-clock" data-home-clock></span>' +
      "</header>" +
      '<main class="home-panel" aria-labelledby="game-title">' +
      '<div class="home-pane" data-pane="home">' +
      '<h1 id="game-title" class="home-title">' +
      '  <span class="home-title-sand">Sandbox</span>' +
      '  <span class="home-title-battle">Battle</span>' +
      "</h1>" +
      '<nav class="home-tiles" aria-label="Game menu">' +
      tile("battle", "data-open-battle", ICON_BATTLE, "Mode", "Battle", "Survive the waves in your castle", "1") +
      tile("build", "data-open-build", ICON_BUILD, "Mode", "Build", "Stamp towers with the bucket", "2") +
      tile("character", "data-open-character", ICON_CHARACTER, "Profile", "Character", "Your name and colors", "3") +
      tile("small", "data-open-help", ICON_HELP, "", "How to play", "", "?") +
      "</nav>" +
      "</div>" +
      '<div class="home-pane char-pane" data-pane="character" hidden>' +
      '  <p class="home-eyebrow">Profile</p>' +
      '  <h2 class="home-pane-title">Character</h2>' +
      '  <label class="char-field"><span class="char-label">Name</span>' +
      '    <input type="text" data-char-name maxlength="16" placeholder="Soldier" autocomplete="off" spellcheck="false">' +
      "  </label>" +
      '  <div class="char-colors" data-char-colors></div>' +
      '  <div class="char-actions">' +
      '    <button type="button" class="build-back" data-char-random>Randomize</button>' +
      '    <button type="button" class="build-back" data-char-reset>Reset colors</button>' +
      "  </div>" +
      '  <button type="button" class="home-back" data-close-character>‹ Back</button>' +
      "</div>" +
      '<div class="home-pane build-pane" data-pane="build" hidden>' +
      '  <p class="home-eyebrow">Build</p>' +
      '  <h2 class="home-pane-title" id="build-pane-title">Your builds</h2>' +
      '  <div class="castle-list" data-builds role="list" aria-labelledby="build-pane-title"></div>' +
      tile("build build-new", "data-new-build", ICON_NEW, "New", "New build", "Start with an empty sandbox", "") +
      '  <button type="button" class="home-back" data-close-build>‹ Back</button>' +
      "</div>" +
      '<div class="home-pane battle-pane" data-pane="battle" hidden>' +
      '  <p class="home-eyebrow">Battle</p>' +
      '  <h2 class="home-pane-title" id="battle-pane-title">Pick your castle</h2>' +
      '  <div class="battle-columns">' +
      '    <section class="battle-col" aria-labelledby="battle-pane-title">' +
      '      <div class="castle-list" data-castles role="listbox" aria-label="Castle"></div>' +
      '      <p class="castle-note" data-castle-note hidden>You\'ll play on the host\'s castle.</p>' +
      "    </section>" +
      '    <section class="coop" data-coop aria-label="Co-op">' +
      '      <p class="coop-title">Co-op</p>' +
      '      <div class="coop-setup" data-coop-setup>' +
      '        <input type="text" class="coop-code" data-coop-code maxlength="5" placeholder="Room code" aria-label="Room code" autocomplete="off" spellcheck="false">' +
      '        <button type="button" class="build-back" data-coop-host>Host a room</button>' +
      '        <button type="button" class="build-back" data-coop-join>Join</button>' +
      "      </div>" +
      '      <div class="coop-lobby" data-coop-lobby hidden>' +
      '        <p class="coop-room">Room <strong data-coop-room></strong><button type="button" class="coop-copy" data-coop-copy>Copy invite link</button></p>' +
      '        <ul class="coop-players" data-coop-players></ul>' +
      '        <button type="button" class="build-back" data-coop-start hidden>Start match</button>' +
      '        <p class="coop-wait" data-coop-wait hidden>Waiting for the host to start…</p>' +
      '        <button type="button" class="coop-leave" data-coop-leave>Leave room</button>' +
      "      </div>" +
      '      <p class="coop-status" data-coop-status hidden></p>' +
      "    </section>" +
      "  </div>" +
      '  <button type="button" class="home-back" data-close-battle>‹ Back</button>' +
      "</div>" +
      "</main>" +
      '<div class="char-stage" data-char-stage hidden>' +
      '  <div class="home-rooms" data-rooms>' +
      '    <div class="home-rooms-row" data-room-actions>' +
      '      <button type="button" class="home-room" data-create-room>' +
      '        <span class="home-room-icon" aria-hidden="true">' + ICON_NEW + "</span>Host a room" +
      "      </button>" +
      '      <button type="button" class="home-room is-join" data-join-room>' +
      '        <span class="home-room-icon" aria-hidden="true">' + ICON_JOIN + "</span>Join a room" +
      "      </button>" +
      "    </div>" +
      '    <form class="room-join" data-room-join hidden>' +
      '      <button type="button" class="room-join-cancel" data-room-cancel aria-label="Back">' + ICON_PREV + "</button>" +
      '      <input type="text" class="room-join-input" data-room-code maxlength="5" placeholder="Room code" aria-label="Room code" autocomplete="off" spellcheck="false">' +
      '      <button type="submit" class="room-join-go" data-room-go>Join</button>' +
      "    </form>" +
      '    <p class="room-join-status" data-room-status hidden></p>' +
      "  </div>" +
      "</div>" +
      '<section class="party" data-party hidden aria-label="Your co-op room">' +
      '  <header class="party-head">' +
      '    <div class="party-room">' +
      '      <span class="party-kicker">Co-op room</span>' +
      '      <span class="party-code" data-party-code>· · · · ·</span>' +
      "    </div>" +
      '    <button type="button" class="party-pill" data-party-copy>Copy invite</button>' +
      "  </header>" +
      '  <div class="party-castle" role="group" aria-label="Castle">' +
      '    <button type="button" class="party-arrow" data-party-prev aria-label="Previous castle">' + ICON_PREV + "</button>" +
      '    <div class="party-castle-card">' +
      '      <span class="party-castle-thumb build-pick-thumb" data-party-thumb aria-hidden="true"></span>' +
      '      <span class="party-castle-text">' +
      '        <span class="party-kicker">Castle <span data-party-count></span></span>' +
      '        <span class="party-castle-name" data-party-castle></span>' +
      '        <span class="party-castle-meta" data-party-meta></span>' +
      "      </span>" +
      "    </div>" +
      '    <button type="button" class="party-arrow" data-party-next aria-label="Next castle">' + ICON_NEXT + "</button>" +
      "  </div>" +
      '  <p class="party-status" data-party-status hidden></p>' +
      '  <div class="party-actions">' +
      '    <button type="button" class="party-start" data-party-start><span class="party-start-icon" aria-hidden="true">' + ICON_PLAY + "</span>Start match</button>" +
      '    <button type="button" class="party-pill party-leave" data-party-leave>Leave</button>' +
      "  </div>" +
      "</section>" +
      '<footer class="home-bar" aria-hidden="true">' +
      '  <span><kbd>↑</kbd><kbd>↓</kbd>Move</span>' +
      '  <span data-bar="character" hidden><kbd>←</kbd><kbd>→</kbd>Color</span>' +
      "  <span><kbd>Enter</kbd>Select</span>" +
      '  <span data-bar="home"><kbd>1</kbd>Battle</span>' +
      '  <span data-bar="home"><kbd>2</kbd>Build</span>' +
      '  <span data-bar="home"><kbd>3</kbd>Character</span>' +
      '  <span data-bar="home"><kbd>?</kbd>Help</span>' +
      '  <span data-bar="battle build character" hidden><kbd>Esc</kbd>Back</span>' +
      "</footer>";

    var shade = document.createElement("div");
    shade.className = "home-dialog";
    shade.hidden = true;
    shade.innerHTML =
      '<div class="home-card" role="dialog" aria-modal="true" aria-labelledby="help-title">' +
      '  <h2 id="help-title">How to play</h2>' +
      "  <p>One sandbox. Two ways to use it.</p>" +
      "  <p><strong>Battle.</strong> You play as a plastic soldier at toy size inside your castle. Ants, beetles and roly polies crawl in from the grass. Last through the waves, on your own or with up to three friends.</p>" +
      "  <p><strong>Build.</strong> Fly around the sandbox with WASD and the mouse. Stamp towers, walls and more with the bucket. Slopes that get too steep will slump, the way dry sand does.</p>" +
      '  <button type="button" class="home-tile small" data-close-help><span class="home-tile-text"><span class="home-tile-name">Back</span></span><kbd class="home-tile-key">Esc</kbd></button>' +
      "</div>";
    yard.appendChild(shade);
    return yard;
  }

  function enter(root) {
    Sandbox.bindGo(root);
    var home = root.querySelector("[data-pane='home']");
    var battlePane = root.querySelector("[data-pane='battle']");
    var buildPane = root.querySelector("[data-pane='build']");
    var buildButton = root.querySelector("[data-open-build]");
    var roomsNode = root.querySelector("[data-rooms]");
    var partyNode = root.querySelector("[data-party]");
    var shade = root.querySelector(".home-dialog");
    var helpButton = root.querySelector("[data-open-help]");
    var closeButton = root.querySelector("[data-close-help]");
    var dialog = root.querySelector("[role='dialog']");
    var battleButton = root.querySelector("[data-open-battle]");

    function openHelp() {
      shade.hidden = false;
      select(closeButton);
    }

    function closeHelp() {
      if (shade.hidden) return;
      shade.hidden = true;
      select(helpButton);
    }

    helpButton.addEventListener("click", openHelp);
    closeButton.addEventListener("click", closeHelp);
    shade.addEventListener("click", function (event) {
      if (event.target === shade) closeHelp();
    });
    dialog.addEventListener("keydown", function (event) {
      if (event.key !== "Tab") return;
      event.preventDefault();
      closeButton.focus();
    });

    var charPane = root.querySelector("[data-pane='character']");
    var charButton = root.querySelector(".home-tiles [data-open-character]");
    var panes = { home: home, battle: battlePane, build: buildPane, character: charPane };
    var current = "home";

    function showPane(name) {
      current = name;
      (root.classList.contains("home") ? root : root.querySelector(".home")).setAttribute("data-view", name);
      Object.keys(panes).forEach(function (key) { panes[key].hidden = key !== name; });
      character.show(name);
      var hints = root.querySelectorAll("[data-bar]");
      for (var i = 0; i < hints.length; i++) {
        hints[i].hidden = hints[i].getAttribute("data-bar").split(" ").indexOf(name) < 0;
      }
    }

    function openBattle() {
      showPane("battle");
      var first = battlePane.querySelector("[aria-selected='true']") || battlePane.querySelector("[data-castle-id]");
      select(first);
    }

    // With nothing saved yet there's nothing to pick, so go straight to building.
    function openBuild() {
      if (!fillBuilds(buildPane.querySelector("[data-builds]"))) {
        Sandbox.buildChoice = { mode: "new" };
        Sandbox.go("build");
        return;
      }
      showPane("build");
      select(buildPane.querySelector("[data-build-id]"));
    }

    function openCharacter() {
      if (!shade.hidden) closeHelp();
      showPane("character");
      select(charPane.querySelector("[data-char-name]"));
    }

    function backHome() {
      var from = current;
      showPane("home");
      select(from === "character" ? charButton : from === "build" ? buildButton : battleButton);
    }

    // One highlighted item at a time, like a console menu: hovering selects, and
    // the arrow keys step through what's on screen. A row of color swatches is a
    // single stop, entered at its chosen color.
    function focusables() {
      var scope = !shade.hidden ? shade : panes[current];
      var nodes = Array.prototype.slice.call(scope.querySelectorAll("button, input"));
      if (scope === home) {
        nodes = nodes.concat(Array.prototype.slice.call(roomsNode.querySelectorAll("button, input")));
        nodes = nodes.concat(Array.prototype.slice.call(partyNode.querySelectorAll("button")));
      }
      return nodes.filter(function (node) {
        if (node.disabled || node.offsetParent === null) return false;
        if (!node.classList.contains("char-swatch")) return true;
        var row = node.parentNode;
        if (row.contains(document.activeElement)) return node === document.activeElement;
        return node === (row.querySelector("[aria-checked='true']") || row.firstChild);
      });
    }

    function stepRow(by) {
      var active = document.activeElement;
      if (!active || !active.classList.contains("char-swatch")) return false;
      var row = Array.prototype.slice.call(active.parentNode.children);
      var next = row[(row.indexOf(active) + by + row.length) % row.length];
      select(next);
      return true;
    }

    function step(by) {
      var list = focusables();
      if (!list.length) return;
      var at = list.indexOf(document.activeElement);
      var next = at < 0 ? 0 : (at + by + list.length) % list.length;
      select(list[next]);
    }

    // Focus events don't fire while the window is in the background, so the
    // highlight is set directly as well as on focusin.
    function mark(node) {
      var old = root.querySelectorAll(".is-selected");
      for (var i = 0; i < old.length; i++) old[i].classList.remove("is-selected");
      var target = node && node.closest && node.closest(SELECTABLE);
      if (target) target.classList.add("is-selected");
    }

    function select(node) {
      if (!node) return;
      node.focus({ preventScroll: true });
      mark(node);
    }

    root.addEventListener("focusin", function (event) {
      mark(event.target);
    });

    root.addEventListener("mouseover", function (event) {
      var target = event.target.closest && event.target.closest(SELECTABLE);
      if (target && !target.classList.contains("is-selected") && !target.disabled) select(target);
    });

    var character = bindCharacter(root);
    var clockNode = root.querySelector("[data-home-clock]");
    function tickClock() {
      clockNode.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    tickClock();
    clockTimer = setInterval(tickClock, 15000);

    battleButton.addEventListener("click", openBattle);
    buildButton.addEventListener("click", openBuild);
    root.querySelector("[data-new-build]").addEventListener("click", function () {
      Sandbox.buildChoice = { mode: "new" };
      Sandbox.go("build");
    });
    root.querySelector("[data-close-battle]").addEventListener("click", backHome);
    root.querySelector("[data-close-build]").addEventListener("click", backHome);
    root.querySelector("[data-close-character]").addEventListener("click", backHome);
    Array.prototype.forEach.call(root.querySelectorAll("[data-open-character]"), function (button) {
      button.addEventListener("click", openCharacter);
    });

    var lobby = bindBattlePane(root);
    var party = bindParty(root, lobby, select);
    lobby.onChange(function () {
      var s = lobby.state();
      character.setSquad(s.net ? s.players : null, s.net && s.net.selfId);
    });
    cleanup = function () {
      lobby.dispose();
      character.show(null);
    };

    onKey = function (event) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        step(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") &&
          (stepRow(event.key === "ArrowRight" ? 1 : -1) || party.stepCastle(event.key === "ArrowRight" ? 1 : -1))) {
        event.preventDefault();
        return;
      }
      if (!shade.hidden) {
        if (event.key === "Escape") closeHelp();
        return;
      }
      if (current !== "home") {
        if (event.key === "Escape") backHome();
        return;
      }
      if (event.key === "2") openBuild();
      if (event.key === "1") openBattle();
      if (event.key === "3") openCharacter();
      if (event.key === "?") openHelp();
    };
    document.addEventListener("keydown", onKey);

    if (lobby.invited) {
      showPane("home");
      party.joinCode(lobby.invited);
    } else if (Sandbox.menuPane === "battle") openBattle();
    else if (Sandbox.menuPane === "build") openBuild();
    else {
      showPane("home");
      select(battleButton);
    }
    Sandbox.menuPane = null;

    var id = ++backdropId;
    var yard = root.classList.contains("home") ? root : root.querySelector(".home");
    import("../menu/backdrop.js?v=look2").then(function (mod) {
      if (id !== backdropId || !yard) return;
      backdrop = mod.startBackdrop(yard);
    }).catch(function (err) {
      // The painted yard stays as the backdrop.
      console.warn(err);
    });
  }

  function storedName() {
    try {
      return localStorage.getItem(NAME_KEY) || "";
    } catch (err) {
      return "";
    }
  }

  function formatWhen(stamp) {
    var date = new Date(stamp || 0);
    return stamp && !isNaN(date.getTime()) ? date.toLocaleString() : "";
  }

  // The saved castles as cards, newest first. Returns how many there are.
  function fillBuilds(list) {
    var builds = Sandbox.listBuilds();
    list.innerHTML = "";
    builds.forEach(function (b) {
      var count = Array.isArray(b.pieces) ? b.pieces.length : 0;
      var when = formatWhen(b.updated);
      var button = document.createElement("button");
      button.type = "button";
      button.className = "build-pick castle-pick has-thumb";
      button.setAttribute("role", "listitem");
      button.setAttribute("data-build-id", b.id);
      button.innerHTML =
        '<span class="build-pick-thumb" aria-hidden="true"></span>' +
        '<span class="build-pick-text"><span class="build-pick-name"></span><span class="build-pick-meta"></span></span>';
      Sandbox.showThumb(button.querySelector(".build-pick-thumb"), b.thumb);
      button.querySelector(".build-pick-name").textContent = b.name || "Build";
      button.querySelector(".build-pick-meta").textContent = (count === 1 ? "1 piece" : count + " pieces") + (when ? " · " + when : "");
      button.addEventListener("click", function () {
        Sandbox.buildChoice = { mode: "open", id: b.id };
        Sandbox.go("build");
      });
      list.appendChild(button);
    });
    return builds.length;
  }

  // The character screen: a name and avatar colors, saved as they change, with
  // the avatar turning on a stand beside the menu.
  function bindCharacter(root) {
    var nameInput = root.querySelector("[data-char-name]");
    var nameNode = root.querySelector("[data-home-name]");
    var avatarNode = root.querySelector(".home-avatar");
    var rows = root.querySelector("[data-char-colors]");
    var stage = root.querySelector("[data-char-stage]");
    var looks = null;
    var look = null;
    var preview = null;
    var loading = false;
    var isOpen = false;

    function showName() {
      nameNode.textContent = storedName() || "Soldier";
    }

    function paintChip() {
      avatarNode.style.setProperty("--shirt", look.shirt);
      avatarNode.style.setProperty("--cap", look.cap);
      avatarNode.style.setProperty("--skin", look.skin);
    }

    showName();
    nameInput.value = storedName();
    nameInput.addEventListener("input", function () {
      try {
        localStorage.setItem(NAME_KEY, nameInput.value.trim().slice(0, 16));
      } catch (err) {
        // Not remembered.
      }
      showName();
    });
    // Typing shouldn't fire menu hotkeys; Up and Down still move between rows.
    nameInput.addEventListener("keydown", function (event) {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") return;
      if (event.key === "Escape" || event.key === "Enter") nameInput.blur();
      event.stopPropagation();
    });

    var ready = import("../look.js?v=look1").then(function (mod) {
      looks = mod;
      look = mod.loadLook();
      paintChip();
      build();
      return mod;
    });

    function build() {
      rows.innerHTML = "";
      looks.LOOK_PARTS.forEach(function (part) {
        var row = document.createElement("div");
        row.className = "char-row";
        var label = document.createElement("span");
        label.className = "char-label";
        label.textContent = part.label;
        var swatches = document.createElement("div");
        swatches.className = "char-swatches";
        swatches.setAttribute("role", "radiogroup");
        swatches.setAttribute("aria-label", part.label);
        part.colors.forEach(function (color) {
          var swatch = document.createElement("button");
          swatch.type = "button";
          swatch.className = "char-swatch";
          swatch.setAttribute("role", "radio");
          swatch.setAttribute("aria-label", part.label + " " + color);
          swatch.setAttribute("data-part", part.key);
          swatch.setAttribute("data-color", color);
          swatch.style.setProperty("--swatch", color);
          swatch.addEventListener("click", function () {
            var next = Object.assign({}, look);
            next[part.key] = color;
            apply(next);
          });
          swatches.appendChild(swatch);
        });
        row.appendChild(label);
        row.appendChild(swatches);
        rows.appendChild(row);
      });
      refresh();
    }

    function refresh() {
      var swatches = rows.querySelectorAll(".char-swatch");
      for (var i = 0; i < swatches.length; i++) {
        var on = look[swatches[i].getAttribute("data-part")] === swatches[i].getAttribute("data-color");
        swatches[i].setAttribute("aria-checked", on ? "true" : "false");
      }
    }

    function apply(next) {
      look = looks.saveLook(next);
      refresh();
      paintChip();
      paint();
    }

    root.querySelector("[data-char-random]").addEventListener("click", function () {
      if (looks) apply(looks.randomLook());
    });
    root.querySelector("[data-char-reset]").addEventListener("click", function () {
      if (looks) apply(looks.DEFAULT_LOOK);
    });

    // The avatar stands beside the main menu, glancing toward it, and turns
    // slowly on the character screen.
    var REST_ANGLE = -0.4;
    var spinning = false;
    var squad = null;
    var selfId = "";

    // On the main menu during a co-op room, you stand in front with the rest of
    // the squad behind you in join order; the character screen only shows you.
    function lineup() {
      if (spinning || !squad || !squad.length || !looks) return [look];
      var me = squad.filter(function (p) { return p.id === selfId; })[0] || { name: storedName() || "Soldier", host: false };
      return [{ look: look, name: me.name, badge: me.host ? "Host" : "You" }].concat(
        squad.filter(function (p) { return p.id !== selfId; }).map(function (p) {
          return { look: looks.cleanLook(p.look), name: p.name, badge: p.host ? "Host" : "" };
        })
      );
    }

    var pose = "";
    function paint() {
      if (!preview) return;
      var row = lineup();
      preview.setLooks(row);
      var rest = row[0].name ? 0 : REST_ANGLE;
      if (pose === spinning + ":" + rest) return;
      pose = spinning + ":" + rest;
      preview.setSpin(spinning, rest);
    }

    function setSquad(players, id) {
      squad = players;
      selfId = id || "";
      paint();
    }

    function show(view) {
      if (view !== "home" && view !== "character") {
        close();
        return;
      }
      spinning = view === "character";
      paint();
      open();
    }

    function open() {
      isOpen = true;
      stage.hidden = false;
      if (preview || loading) return;
      loading = true;
      ready.then(function () {
        return import("../menu/avatar-preview.js?v=look31");
      }).then(function (mod) {
        loading = false;
        if (isOpen && !preview) {
          preview = mod.startAvatarPreview(stage, look, { spin: spinning, rest: REST_ANGLE });
          pose = spinning + ":" + REST_ANGLE;
          paint();
        }
      }).catch(function (err) {
        loading = false;
        console.warn(err);
      });
    }

    function close() {
      isOpen = false;
      stage.hidden = true;
      if (preview) preview.stop();
      preview = null;
    }

    return { show: show, setSquad: setSquad };
  }

  // The party card on the main menu: the host's room, squad, castle and start,
  // drawn from the battle pane's room so the two always agree.
  function bindParty(root, lobby, select) {
    var yard = root.classList.contains("home") ? root : root.querySelector(".home");
    var card = root.querySelector("[data-party]");
    var rooms = root.querySelector("[data-rooms]");
    var roomButton = root.querySelector("[data-create-room]");
    var joinRoomButton = root.querySelector("[data-join-room]");
    var actions = rooms.querySelector("[data-room-actions]");
    var joinForm = rooms.querySelector("[data-room-join]");
    var joinInput = rooms.querySelector("[data-room-code]");
    var joinGo = rooms.querySelector("[data-room-go]");
    var joinStatus = rooms.querySelector("[data-room-status]");
    var castleGroup = card.querySelector(".party-castle");
    var code = card.querySelector("[data-party-code]");
    var thumb = card.querySelector("[data-party-thumb]");
    var castleName = card.querySelector("[data-party-castle]");
    var castleMeta = card.querySelector("[data-party-meta]");
    var castleCount = card.querySelector("[data-party-count]");
    var status = card.querySelector("[data-party-status]");
    var startButton = card.querySelector("[data-party-start]");
    var copyButton = card.querySelector("[data-party-copy]");
    var prev = card.querySelector("[data-party-prev]");
    var next = card.querySelector("[data-party-next]");
    var shown = "";

    // Moves the highlight only when the party card is on screen, so hosting
    // from the battle pane doesn't steal its focus.
    function focusIfHome(node) {
      if (yard.getAttribute("data-view") === "home") select(node);
    }

    function castleIndex(s) {
      for (var i = 0; i < s.choices.length; i++) {
        if (s.choices[i].id === s.chosen) return i;
      }
      return 0;
    }

    function stepCastle(by) {
      var active = document.activeElement;
      if (card.hidden || !active || !active.closest || !active.closest(".party-castle")) return false;
      var s = lobby.state();
      var i = (castleIndex(s) + by + s.choices.length) % s.choices.length;
      lobby.choose(s.choices[i].id);
      return true;
    }

    function showJoin(on) {
      actions.hidden = on;
      joinForm.hidden = !on;
    }

    function render() {
      var s = lobby.state();
      var inRoom = !!s.net;
      var hosting = inRoom && s.net.isHost;
      var open = inRoom || s.opening;
      card.hidden = !open;
      rooms.hidden = open;
      yard.classList.toggle("is-hosting", open);
      joinInput.disabled = joinGo.disabled = s.joining;
      joinStatus.hidden = open || !s.status;
      joinStatus.textContent = s.status;
      var mode = hosting ? "hosting" : inRoom ? "guest" : open ? "opening" : "";
      var changed = mode !== shown;
      shown = mode;
      if (!open) {
        if (changed) {
          showJoin(false);
          focusIfHome(roomButton);
        }
        return;
      }

      code.textContent = inRoom ? s.net.code : "· · · · ·";
      card.classList.toggle("is-opening", !inRoom);
      castleGroup.hidden = inRoom && !hosting;
      startButton.hidden = inRoom && !hosting;


      var c = s.choices[castleIndex(s)];
      var pieces = Array.isArray(c.pieces) ? c.pieces.length : 0;
      castleName.textContent = c.name || "Build";
      castleMeta.textContent = c.id ? (pieces === 1 ? "1 piece" : pieces + " pieces") : "A keep with four towers";
      castleCount.textContent = s.choices.length > 1 ? castleIndex(s) + 1 + " / " + s.choices.length : "";
      thumb.style.backgroundImage = "";
      Sandbox.showThumb(thumb, c.thumb);
      prev.disabled = next.disabled = s.choices.length < 2;

      var waiting = s.players.length < 2;
      status.hidden = !(s.status || inRoom);
      status.textContent = s.status ||
        (!hosting ? "Waiting for the host to start the match." :
        waiting ? "Waiting for friends to join. Share the code, or start on your own." : "Everyone's in. Start when you're ready.");
      startButton.disabled = !hosting || s.starting;

      if (changed) focusIfHome(hosting ? startButton : card.querySelector("[data-party-leave]"));
    }

    roomButton.addEventListener("click", function () { lobby.host(); });
    joinRoomButton.addEventListener("click", function () {
      showJoin(true);
      select(joinInput);
    });
    rooms.querySelector("[data-room-cancel]").addEventListener("click", function () {
      if (lobby.state().joining) return;
      showJoin(false);
      select(joinRoomButton);
    });
    joinForm.addEventListener("submit", function (event) {
      event.preventDefault();
      lobby.join(joinInput.value);
    });
    joinInput.addEventListener("input", function () {
      joinInput.value = joinInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    });
    // Typing a code shouldn't fire menu hotkeys; up/down still move the highlight.
    joinInput.addEventListener("keydown", function (event) {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") return;
      event.stopPropagation();
      if (event.key === "Escape") rooms.querySelector("[data-room-cancel]").click();
    });
    prev.addEventListener("click", function () { stepFrom(-1); });
    next.addEventListener("click", function () { stepFrom(1); });
    function stepFrom(by) {
      var s = lobby.state();
      lobby.choose(s.choices[(castleIndex(s) + by + s.choices.length) % s.choices.length].id);
    }
    startButton.addEventListener("click", function () { lobby.start(); });
    card.querySelector("[data-party-leave]").addEventListener("click", function () { lobby.leave(); });
    copyButton.addEventListener("click", function () {
      lobby.copy(function () {
        copyButton.textContent = "Copied!";
        setTimeout(function () { copyButton.textContent = "Copy invite"; }, 1500);
      });
    });

    // An invite link joins straight away, shown in the join form so a failure can be retried.
    function joinCode(value) {
      showJoin(true);
      joinInput.value = value;
      select(joinInput);
      lobby.join(value);
    }

    lobby.onChange(render);
    render();
    return { stepCastle: stepCastle, joinCode: joinCode };
  }

  // The battle menu: pick a castle and play solo, or host or join a co-op room.
  // When the host starts the match, the room is handed to the battle screen.
  function bindBattlePane(root) {
    var local = /[?&]net=local\b/.test(location.search);
    var net = null;
    var netOff = [];
    var handedOff = false;
    var castleList = root.querySelector("[data-castles]");
    var castleNote = root.querySelector("[data-castle-note]");
    var coopSetup = root.querySelector("[data-coop-setup]");
    var coopLobby = root.querySelector("[data-coop-lobby]");
    var coopStatus = root.querySelector("[data-coop-status]");
    var codeInput = root.querySelector("[data-coop-code]");
    var hostButton = root.querySelector("[data-coop-host]");
    var joinButton = root.querySelector("[data-coop-join]");
    var roomText = root.querySelector("[data-coop-room]");
    var copyButton = root.querySelector("[data-coop-copy]");
    var playerList = root.querySelector("[data-coop-players]");
    var startButton = root.querySelector("[data-coop-start]");
    var waitText = root.querySelector("[data-coop-wait]");
    var leaveButton = root.querySelector("[data-coop-leave]");

    var builds = (Sandbox.listBuilds ? Sandbox.listBuilds() : []).filter(function (b) {
      return Array.isArray(b.pieces) && b.pieces.length;
    });
    var choices = builds.length ? builds : [{ id: "", name: "Default castle", pieces: [] }];
    var chosen = choices.some(function (b) { return b.id === Sandbox.battleBuildId; }) ? Sandbox.battleBuildId : choices[0].id;
    choices.forEach(function (b) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "build-pick castle-pick has-thumb";
      button.setAttribute("role", "option");
      button.setAttribute("data-castle-id", b.id);
      var thumb = document.createElement("span");
      thumb.className = "build-pick-thumb";
      thumb.setAttribute("aria-hidden", "true");
      Sandbox.showThumb(thumb, b.thumb);
      var text = document.createElement("span");
      text.className = "build-pick-text";
      var name = document.createElement("span");
      name.className = "build-pick-name";
      name.textContent = b.name || "Build";
      var meta = document.createElement("span");
      meta.className = "build-pick-meta";
      meta.textContent = builds.length ? (b.pieces.length === 1 ? "1 piece" : b.pieces.length + " pieces") : "A keep with four towers";
      text.appendChild(name);
      text.appendChild(meta);
      button.appendChild(thumb);
      button.appendChild(text);
      button.addEventListener("click", function () { pick(b.id); });
      castleList.appendChild(button);
    });

    // Others (the main menu's party card) redraw from the same room state.
    var listeners = [];
    var players = [];
    var opening = false;
    var joining = false;
    function notify() {
      listeners.forEach(function (fn) { fn(); });
    }

    function choose(id) {
      chosen = id;
      Sandbox.battleBuildId = id || null;
      var nodes = castleList.querySelectorAll("[data-castle-id]");
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].setAttribute("aria-selected", nodes[i].getAttribute("data-castle-id") === id ? "true" : "false");
      }
      notify();
    }
    choose(chosen);

    // Solo, picking a castle starts the battle. In a co-op room (or while one is
    // opening) it only picks the castle, and the host starts the match.
    function pick(id) {
      choose(id);
      if (net || hostButton.disabled) return;
      Sandbox.go("battle");
    }

    var invite = /[?&]room=([A-Za-z0-9]+)/.exec(location.search);
    if (invite) {
      codeInput.value = invite[1].toUpperCase().slice(0, 5);
      // Only use the invite once.
      history.replaceState(history.state, "", location.pathname + (local ? "?net=local" : "") + location.hash);
    }
    if (Sandbox.coopNotice) {
      setCoopStatus(Sandbox.coopNotice);
      Sandbox.coopNotice = null;
    }

    function setCoopStatus(text) {
      coopStatus.hidden = !text;
      coopStatus.textContent = text || "";
      notify();
    }

    function playerName() {
      return storedName().trim().slice(0, 16) || "Soldier";
    }

    function setBusy(busy) {
      hostButton.disabled = busy;
      joinButton.disabled = busy;
      notify();
    }

    function renderPlayers(list) {
      players = list;
      notify();
      playerList.innerHTML = "";
      list.forEach(function (p) {
        var item = document.createElement("li");
        var dot = document.createElement("span");
        dot.className = "coop-dot";
        dot.style.background = p.color;
        item.appendChild(dot);
        item.appendChild(document.createTextNode(p.name + (p.id === net.selfId ? " (you)" : "") + (p.host ? " · host" : "")));
        playerList.appendChild(item);
      });
    }

    function sync() {
      var inRoom = !!net;
      coopSetup.hidden = inRoom;
      coopLobby.hidden = !inRoom;
      startButton.hidden = !inRoom || !net.isHost;
      waitText.hidden = !inRoom || net.isHost;
      castleNote.hidden = !inRoom || net.isHost;
      castleList.hidden = inRoom && !net.isHost;
      root.querySelector("[data-pane='battle']").classList.toggle("in-room", inRoom);
      if (inRoom) roomText.textContent = net.code;
      notify();
    }

    // Into the match, taking the room along.
    function handOff() {
      handedOff = true;
      netOff.forEach(function (off) { off(); });
      netOff = [];
      Sandbox.coop = { net: net };
      Sandbox.go("battle");
    }

    function attach(session) {
      net = session;
      joining = false;
      setBusy(false);
      setCoopStatus("");
      renderPlayers(net.players());
      netOff.push(net.on("players", renderPlayers));
      netOff.push(net.on("blocked", function () {
        setCoopStatus("Someone found your room but couldn't connect: one of your networks is blocking it.");
      }));
      netOff.push(net.on("start", handOff));
      netOff.push(net.on("closed", function (reason) {
        detach();
        setCoopStatus(Sandbox.coopClosedText[reason] || "");
      }));
      sync();
      if (net.started()) handOff();
    }

    function detach() {
      netOff.forEach(function (off) { off(); });
      netOff = [];
      net = null;
      sync();
    }

    function loadSession() {
      return import("../net/session.js?v=look1");
    }

    hostButton.addEventListener("click", function () {
      opening = true;
      setBusy(true);
      setCoopStatus("Opening a room…");
      loadSession().then(function (mod) {
        return mod.hostGame({ name: playerName(), local: local });
      }).then(function (session) {
        opening = false;
        attach(session);
      }).catch(function (err) {
        opening = false;
        setBusy(false);
        setCoopStatus("Couldn't open a room. " + (err && err.message ? err.message : ""));
      });
    });

    function join() {
      var code = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (code.length !== 5) {
        setCoopStatus("Room codes are 5 letters and numbers.");
        codeInput.focus();
        return;
      }
      joining = true;
      setBusy(true);
      setCoopStatus("Looking for room " + code + "…");
      loadSession().then(function (mod) {
        return mod.joinGame(code, { name: playerName(), local: local });
      }).then(function (session) {
        // Stay in "looking" until the host's welcome or a failure arrives.
        var off = [];
        function done() { off.forEach(function (f) { f(); }); }
        off.push(session.on("players", function () { done(); attach(session); }));
        off.push(session.on("closed", function (reason) {
          done();
          joining = false;
          setBusy(false);
          setCoopStatus(Sandbox.coopClosedText[reason] || "");
        }));
      }).catch(function (err) {
        joining = false;
        setBusy(false);
        setCoopStatus("Couldn't join. " + (err && err.message ? err.message : ""));
      });
    }

    joinButton.addEventListener("click", join);
    codeInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") join();
    });
    codeInput.addEventListener("input", function () {
      codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    });

    startButton.addEventListener("click", function () {
      if (!net || !net.isHost) return;
      startButton.disabled = true;
      notify();
      import("../battle/app.js?v=look2").then(function (mod) {
        startButton.disabled = false;
        if (net) net.start(mod.loadCastle(chosen || null));
      }).catch(function (err) {
        startButton.disabled = false;
        setCoopStatus("Couldn't start. " + (err && err.message ? err.message : ""));
      });
    });

    leaveButton.addEventListener("click", function () {
      if (net) net.leave();
    });

    function copyInvite(copied) {
      if (!net) return;
      var link = location.origin + location.pathname + "?room=" + net.code + (local ? "&net=local" : "") + "#/menu";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(copied, function () { window.prompt("Copy this link:", link); });
      } else {
        window.prompt("Copy this link:", link);
      }
    }

    copyButton.addEventListener("click", function () {
      copyInvite(function () {
        copyButton.textContent = "Copied!";
        setTimeout(function () { copyButton.textContent = "Copy invite link"; }, 1500);
      });
    });

    // Typing in the co-op fields shouldn't fire menu hotkeys (Escape still leaves the field).
    codeInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape") codeInput.blur();
      event.stopPropagation();
    });

    sync();

    return {
      invited: invite ? codeInput.value : "",
      host: function () {
        if (!net && !hostButton.disabled) hostButton.click();
      },
      state: function () {
        return {
          net: net,
          opening: opening,
          joining: joining,
          players: net ? players : [],
          choices: choices,
          chosen: chosen,
          starting: startButton.disabled,
          status: coopStatus.hidden ? "" : coopStatus.textContent
        };
      },
      onChange: function (fn) { listeners.push(fn); },
      join: function (code) {
        if (net || joinButton.disabled) return;
        codeInput.value = code;
        join();
      },
      choose: choose,
      start: function () { startButton.click(); },
      leave: function () { leaveButton.click(); },
      copy: copyInvite,
      dispose: function () {
        if (net && !handedOff) net.leave();
        netOff.forEach(function (off) { off(); });
        netOff = [];
      }
    };
  }

  function leave() {
    clearInterval(clockTimer);
    backdropId += 1;
    if (backdrop) backdrop.stop();
    backdrop = null;
    if (onKey) document.removeEventListener("keydown", onKey);
    onKey = null;
    if (cleanup) cleanup();
    cleanup = null;
  }

  Sandbox.registerScreen("menu", {
    title: function () { return "Sandbox Battle"; },
    render: render,
    enter: enter,
    leave: leave
  });
})(window.Sandbox = window.Sandbox || {});
