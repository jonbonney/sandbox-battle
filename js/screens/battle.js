(function (Sandbox) {
  var loadId = 0;
  var slots = [
    { icon: "gun", label: "Machine gun" },
    { icon: "shotgun", label: "Shotgun" },
    { icon: "rocket", label: "Rockets" },
    { icon: "ray", label: "Ray gun" },
    { icon: "bat", label: "Bat" }
  ];

  Sandbox.registerScreen("battle", {
    title: function () { return "Battle · Sandbox Battle"; },
    render: function () {
      var screen = document.createElement("div");
      screen.className = "build-screen battle-screen";
      screen.innerHTML =
        '<canvas tabindex="0" aria-label="Battle view"></canvas>' +
        '<div class="crosshair" aria-hidden="true"></div>' +
        '<div class="hurt-flash" data-hurt aria-hidden="true"></div>' +
        '<div class="health" aria-label="Health">' +
        '  <span class="health-label">Health</span>' +
        '  <span class="health-bar"><span class="health-fill" data-health-fill></span></span>' +
        '  <span class="health-value" data-health-value>100</span>' +
        "</div>" +
        '<div class="health flag-health" data-flag-health aria-label="Flag health">' +
        '  <span class="health-label">Flag</span>' +
        '  <span class="health-bar"><span class="health-fill" data-flag-fill></span></span>' +
        '  <span class="health-value" data-flag-value>150</span>' +
        "</div>" +
        '<p class="flag-hint" data-flag-hint hidden>Aim at open sand and click to plant your flag</p>' +
        '<p class="down-hint" data-down-hint hidden>You\'re down. Your squad brings you back by clearing the wave.</p>' +
        '<span class="bug-tracker flag-marker" data-flag-marker hidden aria-hidden="true"></span>' +
        '<div class="wave-pill" data-wave aria-live="polite">Get ready…</div>' +
        '<div class="kill-count" data-kills aria-label="Bugs squished">0 bugs</div>' +
        '<div class="bug-trackers" aria-hidden="true">' +
        '  <span class="bug-tracker" data-tracker hidden></span>' +
        '  <span class="bug-tracker" data-tracker hidden></span>' +
        '  <span class="bug-tracker" data-tracker hidden></span>' +
        "</div>" +
        '<div class="wave-banner" data-banner aria-live="assertive" hidden>' +
        '  <strong data-banner-title></strong>' +
        '  <span data-banner-text></span>' +
        "</div>" +
        '<div class="hotbar" role="toolbar" aria-label="Battle items">' +
        slots.map(function (slot, i) {
          return '  <div class="hotbar-slot" data-weapon-slot="' + i + '" aria-pressed="' + (i === 0) + '">' +
            '    <span class="hotbar-key">' + (i + 1) + "</span>" +
            '    <span class="hotbar-icon ' + slot.icon + '" aria-hidden="true"></span>' +
            "    <span>" + slot.label + "</span>" +
            "  </div>";
        }).join("") +
        "</div>" +
        '<div class="ammo" aria-live="polite">' +
        '  <span class="ammo-name" data-ammo-name>Machine gun</span>' +
        '  <span class="ammo-mag" data-ammo-mag>30</span>' +
        '  <span class="ammo-reserve">/ <span data-ammo-reserve>90</span></span>' +
        '  <span class="ammo-status" data-ammo-status></span>' +
        "</div>" +
        '<div class="build-menu" data-battle-menu>' +
        '  <div class="build-menu-card" role="dialog" aria-modal="true" aria-labelledby="battle-menu-title">' +
        '    <h2 id="battle-menu-title" data-battle-title>Battle</h2>' +
        '    <p class="battle-castle" data-battle-castle></p>' +
        '    <p class="battle-result" data-battle-result hidden></p>' +
        '    <label class="battle-pick" data-battle-pick-wrap hidden>' +
        "      <span>Castle</span>" +
        '      <select data-battle-pick></select>' +
        "    </label>" +
        '    <button type="button" class="build-back" data-battle-play>Play</button>' +
        '    <div class="coop" data-coop>' +
        '      <p class="coop-title">Co-op</p>' +
        '      <div class="coop-setup" data-coop-setup>' +
        '        <input type="text" data-coop-name maxlength="16" placeholder="Your name" aria-label="Name" autocomplete="off">' +
        '        <input type="text" class="coop-code" data-coop-code maxlength="5" placeholder="Room code" aria-label="Room code" autocomplete="off" spellcheck="false">' +
        '        <button type="button" class="build-back" data-coop-host>Host a room</button>' +
        '        <button type="button" class="build-back" data-coop-join>Join</button>' +
        "      </div>" +
        '      <div class="coop-lobby" data-coop-lobby hidden>' +
        '        <p class="coop-room">Room <strong data-coop-room></strong><button type="button" class="coop-copy" data-coop-copy>Copy invite link</button></p>' +
        '        <ul class="coop-players" data-coop-players></ul>' +
        '        <button type="button" class="build-back" data-coop-start hidden>Start</button>' +
        '        <p class="coop-wait" data-coop-wait hidden>Waiting for the host to start…</p>' +
        '        <button type="button" class="coop-leave" data-coop-leave>Leave room</button>' +
        "      </div>" +
        '      <p class="coop-status" data-coop-status hidden></p>' +
        "    </div>" +
        '    <button type="button" class="build-back" data-go="menu">Back to the yard</button>' +
        '    <div data-music></div>' +
        '    <p class="battle-goal" data-battle-goal>Plant your flag, then defend it. Bugs will go after you and the flag. If the flag falls or you do, it\'s over. Clearing a wave refills ammo and heals you.</p>' +
        '    <p class="battle-controls">WASD move · Mouse look · Space jump · Shift run · C crouch · Walk into a wall to climb · Left click shoot · R reload · 1–5 or scroll to switch weapons · Esc pause</p>' +
        '    <p class="build-menu-status" data-battle-status hidden></p>' +
        "  </div>" +
        "</div>" +
        '<p class="build-error" data-build-error hidden>The 3D sandbox could not start in this browser.</p>';
      return screen;
    },
    enter: function (root) {
      var id = ++loadId;
      Sandbox.bindGo(root);
      root._unbindMusic = Sandbox.bindMusic(root);

      var menu = root.querySelector("[data-battle-menu]");
      var title = root.querySelector("[data-battle-title]");
      var status = root.querySelector("[data-battle-status]");
      var playButton = root.querySelector("[data-battle-play]");
      var magText = root.querySelector("[data-ammo-mag]");
      var reserveText = root.querySelector("[data-ammo-reserve]");
      var ammoStatus = root.querySelector("[data-ammo-status]");
      var nameText = root.querySelector("[data-ammo-name]");
      var ammoBox = root.querySelector(".ammo");
      var healthFill = root.querySelector("[data-health-fill]");
      var healthValue = root.querySelector("[data-health-value]");
      var healthBox = root.querySelector(".health");
      var wavePill = root.querySelector("[data-wave]");
      var banner = root.querySelector("[data-banner]");
      var bannerTitle = root.querySelector("[data-banner-title]");
      var bannerText = root.querySelector("[data-banner-text]");
      var hurtFlash = root.querySelector("[data-hurt]");
      var result = root.querySelector("[data-battle-result]");
      var goal = root.querySelector("[data-battle-goal]");
      var trackerNodes = root.querySelectorAll("[data-tracker]");
      var flagBox = root.querySelector("[data-flag-health]");
      var flagFill = root.querySelector("[data-flag-fill]");
      var flagValue = root.querySelector("[data-flag-value]");
      var flagHint = root.querySelector("[data-flag-hint]");
      var flagMarker = root.querySelector("[data-flag-marker]");
      var downHint = root.querySelector("[data-down-hint]");
      var lastFlag = -1;
      var killCount = root.querySelector("[data-kills]");
      var placingState = "";
      var bannerTimer = 0;
      var started = false;
      var over = false;

      var castleText = root.querySelector("[data-battle-castle]");
      var pickWrap = root.querySelector("[data-battle-pick-wrap]");
      var pick = root.querySelector("[data-battle-pick]");
      var battleModule = null;
      var builds = (Sandbox.listBuilds ? Sandbox.listBuilds() : []).filter(function (b) {
        return Array.isArray(b.pieces) && b.pieces.length;
      });
      if (builds.length > 1) {
        builds.forEach(function (b) {
          var option = document.createElement("option");
          option.value = b.id;
          option.textContent = b.name || "Build";
          pick.appendChild(option);
        });
        pickWrap.hidden = false;
        castleText.hidden = true;
      }

      var hud = {
        setStatus: function (text) {
          wavePill.textContent = text;
        },
        setCastle: function (name, buildId) {
          castleText.textContent = "Castle: " + name;
          if (buildId) pick.value = buildId;
        },
        setWeapon: function (index) {
          var nodes = root.querySelectorAll("[data-weapon-slot]");
          for (var i = 0; i < nodes.length; i++) {
            nodes[i].setAttribute("aria-pressed", i === index ? "true" : "false");
          }
        },
        setAmmo: function (ammo) {
          nameText.textContent = ammo.name;
          ammoBox.classList.toggle("is-melee", ammo.melee);
          magText.textContent = ammo.mag;
          reserveText.textContent = ammo.reserve === Infinity ? "∞" : ammo.reserve;
          magText.classList.toggle("is-low", !ammo.melee && ammo.mag <= Math.floor(ammo.magSize / 5));
          if (ammo.melee) ammoStatus.textContent = "Click to swing";
          else if (ammo.reloading) ammoStatus.textContent = "Reloading…";
          else if (ammo.mag === 0 && ammo.reserve === 0) ammoStatus.textContent = "Out of ammo";
          else if (ammo.mag === 0) ammoStatus.textContent = "Press R to reload";
          else ammoStatus.textContent = "";
        },
        setPlaying: function (playing, message) {
          if (playing) started = true;
          menu.hidden = playing;
          flagHint.style.visibility = playing ? "" : "hidden";
          title.textContent = started ? "Paused" : "Battle";
          playButton.textContent = started ? "Resume" : "Play";
          result.hidden = true;
          goal.hidden = started;
          status.hidden = !message;
          status.textContent = message || "";
          if (!playing) playButton.focus();
        },
        setHealth: function (value, max) {
          var pct = Math.max(0, Math.min(1, value / max));
          healthFill.style.width = pct * 100 + "%";
          healthValue.textContent = Math.ceil(value);
          healthBox.classList.toggle("is-low", pct <= 0.3);
        },
        setTrackers: function (list) {
          for (var i = 0; i < trackerNodes.length; i++) {
            placeMarker(trackerNodes[i], list[i]);
          }
        },
        setKills: function (count) {
          killCount.textContent = count + (count === 1 ? " bug" : " bugs");
        },
        setFlagMarker: function (t) {
          placeMarker(flagMarker, t);
        },
        setFlag: function (value, max) {
          var pct = Math.max(0, Math.min(1, value / max));
          flagFill.style.width = pct * 100 + "%";
          flagValue.textContent = Math.ceil(value);
          flagBox.classList.toggle("is-low", pct <= 0.3);
          if (lastFlag >= 0 && value < lastFlag) {
            flagBox.classList.remove("is-hit");
            void flagBox.offsetWidth;
            flagBox.classList.add("is-hit");
          }
          lastFlag = value;
        },
        // ok: whether the spot under the crosshair can take the flag.
        setPlacing: function (placing, ok) {
          var next = placing ? (ok ? "ok" : "bad") : "";
          if (next === placingState) return;
          placingState = next;
          flagHint.hidden = !placing;
          flagHint.classList.toggle("is-ok", !!ok);
          flagHint.textContent = ok ? "Click to plant your flag here" : "Aim at open sand and click to plant your flag";
          wavePill.textContent = placing ? "Plant your flag" : wavePill.textContent;
        },
        hurt: function () {
          hurtFlash.classList.remove("is-on");
          void hurtFlash.offsetWidth;
          hurtFlash.classList.add("is-on");
        },
        setWave: function (info) {
          if (info.phase === "waiting") wavePill.textContent = "First wave in " + info.countdown + "…";
          else if (info.phase === "break") wavePill.textContent = "Wave " + (info.wave + 1) + " in " + info.countdown + "…";
          else wavePill.textContent = "Wave " + info.wave + " · " + info.remaining + (info.remaining === 1 ? " bug left" : " bugs left");
        },
        banner: function (heading, text) {
          bannerTitle.textContent = heading;
          bannerText.textContent = text || "";
          banner.hidden = false;
          banner.classList.remove("is-on");
          void banner.offsetWidth;
          banner.classList.add("is-on");
          clearTimeout(bannerTimer);
          bannerTimer = setTimeout(function () { banner.hidden = true; }, 2600);
        },
        setDown: function (down) {
          downHint.hidden = !down;
        },
        gameOver: function (stats) {
          over = true;
          menu.hidden = false;
          title.textContent = stats.reason === "flag" ? "Flag lost!" : stats.reason === "players" ? "Squad wiped out!" : "Overrun!";
          result.hidden = false;
          var why = stats.reason === "flag" ? "The bugs knocked down your flag. " : stats.reason === "players" ? "Your whole squad went down. " : "";
          result.textContent = why + (stats.coop ? "Your squad" : "You") + " made it to wave " + stats.wave + " and squished " + stats.kills + (stats.kills === 1 ? " bug." : " bugs.");
          goal.hidden = true;
          // In co-op only the host can start the next match.
          var waiting = stats.coop && !stats.host;
          status.hidden = !waiting;
          status.textContent = waiting ? "Waiting for the host to try again…" : "";
          playButton.hidden = waiting;
          downHint.hidden = true;
          playButton.textContent = "Try again";
          banner.hidden = true;
          hud.setTrackers([]);
          hud.setFlagMarker(null);
          flagHint.hidden = true;
          playButton.focus();
        }
      };

      // Off-screen spots get an arrow on the screen edge, placed in pixels so it lines up with its angle.
      function placeMarker(node, t) {
        if (!t) {
          node.hidden = true;
          return;
        }
        var width = root.clientWidth;
        var height = root.clientHeight;
        var margin = 34;
        node.hidden = false;
        var x;
        var y;
        if (t.onScreen) {
          x = t.x * width;
          y = t.y * height;
          node.classList.add("is-over");
          node.style.transform = "translate(" + x + "px," + y + "px)";
        } else {
          var c = Math.cos(t.angle);
          var s = -Math.sin(t.angle);
          var reach = Math.min((width / 2 - margin) / Math.max(Math.abs(c), 1e-6), (height / 2 - margin) / Math.max(Math.abs(s), 1e-6));
          x = width / 2 + c * reach;
          y = height / 2 + s * reach;
          node.classList.remove("is-over");
          node.style.transform = "translate(" + x + "px," + y + "px) rotate(" + Math.atan2(s, c) + "rad)";
        }
      }

      function start() {
        over = false;
        started = false;
        lastFlag = -1;
        placingState = "";
        flagHint.hidden = true;
        downHint.hidden = true;
        hud.setPlaying(false);
        hud.setHealth(100, 100);
        wavePill.textContent = "Get ready…";
        var coop = net && net.started();
        root._battle = battleModule.startBattle(root, hud, coop
          ? { net: net, castle: net.castle() }
          : { buildId: Sandbox.battleBuildId });
        syncCoop();
      }

      // A fresh canvas, since stopping a battle throws away its WebGL context.
      function restart() {
        if (root._battle) root._battle.stop();
        root._battle = null;
        var oldCanvas = root.querySelector("canvas");
        oldCanvas.replaceWith(oldCanvas.cloneNode(false));
        start();
      }

      playButton.addEventListener("click", function () {
        if (over && battleModule && net && net.started()) {
          // The host restarts everyone; the session's "start" rebuilds this battle.
          if (!net.isHost) return;
          net.start(net.castle());
          root._battle.play();
        } else if (over && battleModule) {
          restart();
          root._battle.play();
        } else if (root._battle) {
          root._battle.play();
        }
      });
      playButton.focus();

      pick.addEventListener("change", function () {
        if (!battleModule) return;
        Sandbox.battleBuildId = pick.value;
        restart();
        pick.focus();
      });

      // Co-op: host a room or join one by code, wait in the lobby, then the
      // host starts everyone on the host's castle.
      var NAME_KEY = "sandbox-battle.name";
      var local = /[?&]net=local\b/.test(location.search);
      var net = null;
      var netOff = [];
      var coopSetup = root.querySelector("[data-coop-setup]");
      var coopLobby = root.querySelector("[data-coop-lobby]");
      var coopStatus = root.querySelector("[data-coop-status]");
      var nameInput = root.querySelector("[data-coop-name]");
      var codeInput = root.querySelector("[data-coop-code]");
      var hostButton = root.querySelector("[data-coop-host]");
      var joinButton = root.querySelector("[data-coop-join]");
      var roomText = root.querySelector("[data-coop-room]");
      var copyButton = root.querySelector("[data-coop-copy]");
      var playerList = root.querySelector("[data-coop-players]");
      var startButton = root.querySelector("[data-coop-start]");
      var waitText = root.querySelector("[data-coop-wait]");
      var leaveButton = root.querySelector("[data-coop-leave]");
      var soloGoal = goal.textContent;
      var closedText = {
        "not-found": "Couldn't find that room. Check the code, and make sure the host is still in it.",
        blocked: "Found the room, but your network blocked the connection to the host. Try both being on the same Wi-Fi, or turning off a VPN.",
        full: "That room is full (4 players).",
        version: "That room is running a different version of the game. Everyone should refresh the page.",
        "host-left": "The host left, so the room closed."
      };

      try {
        nameInput.value = localStorage.getItem(NAME_KEY) || "";
      } catch (err) {
        // Storage can be blocked; the name just won't be remembered.
      }
      var invite = /[?&]room=([A-Za-z0-9]+)/.exec(location.search);
      if (invite) {
        codeInput.value = invite[1].toUpperCase().slice(0, 5);
        setCoopStatus("You were invited to room " + codeInput.value + ". Pick a name and click Join.");
      }

      function setCoopStatus(text) {
        coopStatus.hidden = !text;
        coopStatus.textContent = text || "";
      }

      function playerName() {
        var name = nameInput.value.trim().slice(0, 16);
        try {
          localStorage.setItem(NAME_KEY, name);
        } catch (err) {
          // Not remembered.
        }
        return name || "Soldier";
      }

      function setBusy(busy) {
        hostButton.disabled = busy;
        joinButton.disabled = busy;
      }

      function renderPlayers(list) {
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

      // Which co-op controls show: setup, the lobby, or the lobby during a match.
      function syncCoop() {
        var inRoom = !!net;
        var live = inRoom && net.started();
        coopSetup.hidden = inRoom;
        coopLobby.hidden = !inRoom;
        startButton.hidden = !inRoom || !net.isHost || live;
        waitText.hidden = !inRoom || net.isHost || live;
        playButton.hidden = inRoom && !live;
        pick.disabled = inRoom;
        goal.textContent = live
          ? (net.isHost ? "You're the host: plant the flag to start the waves. " : "The host plants the flag. ") +
            "Bugs go after whoever is closest, and the flag. If you go down, you're back when the wave is cleared. If the flag falls or the whole squad is down, it's over."
          : soloGoal;
        if (inRoom) roomText.textContent = net.code;
      }

      function attach(session) {
        net = session;
        setBusy(false);
        setCoopStatus("");
        renderPlayers(net.players());
        netOff.push(net.on("players", renderPlayers));
        netOff.push(net.on("blocked", function () {
          setCoopStatus("Someone found your room but couldn't connect: one of your networks is blocking it.");
        }));
        netOff.push(net.on("start", function () {
          if (!battleModule) return;
          restart();
          setCoopStatus(net.isHost ? "" : "The host started the match. Click Play to jump in.");
        }));
        netOff.push(net.on("closed", function (reason) {
          var wasLive = net && net.started();
          detach();
          setCoopStatus(closedText[reason] || "");
          if (wasLive && battleModule) restart();
        }));
        syncCoop();
        if (net.started() && battleModule) restart();
      }

      function detach() {
        netOff.forEach(function (off) { off(); });
        netOff = [];
        net = null;
        syncCoop();
      }

      function loadSession() {
        return import("../net/session.js?v=mp13");
      }

      hostButton.addEventListener("click", function () {
        setBusy(true);
        setCoopStatus("Opening a room…");
        loadSession().then(function (mod) {
          return mod.hostGame({ name: playerName(), local: local });
        }).then(attach).catch(function (err) {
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
            setBusy(false);
            setCoopStatus(closedText[reason] || "");
          }));
        }).catch(function (err) {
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
        if (!net || !battleModule) return;
        net.start(battleModule.loadCastle(Sandbox.battleBuildId));
      });

      leaveButton.addEventListener("click", function () {
        if (net) net.leave();
      });

      copyButton.addEventListener("click", function () {
        if (!net) return;
        var link = location.origin + location.pathname + "?room=" + net.code + (local ? "&net=local" : "") + "#/battle";
        function copied() {
          copyButton.textContent = "Copied!";
          setTimeout(function () { copyButton.textContent = "Copy invite link"; }, 1500);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(copied, function () { window.prompt("Copy this link:", link); });
        } else {
          window.prompt("Copy this link:", link);
        }
      });

      // Typing in the co-op fields shouldn't fire game hotkeys.
      [nameInput, codeInput].forEach(function (input) {
        input.addEventListener("keydown", function (event) { event.stopPropagation(); });
      });

      root._leaveNet = function () {
        if (net) net.leave();
      };

      import("../battle/app.js?v=mp12").then(function (mod) {
        if (id !== loadId) return;
        battleModule = mod;
        start();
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
      if (node && node._leaveNet) node._leaveNet();
      if (node && node._unbindMusic) node._unbindMusic();
      if (node && node._battle) node._battle.stop();
      if (node) node._battle = null;
    }
  });
})(window.Sandbox = window.Sandbox || {});
