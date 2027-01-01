(function (Sandbox) {
  var loadId = 0;
  var kitSlots = {
    mg: { icon: "gun", label: "Machine gun" },
    shotgun: { icon: "shotgun", label: "Shotgun" },
    rocket: { icon: "rocket", label: "Rockets" },
    ray: { icon: "ray", label: "Ray gun" },
    bat: { icon: "bat", label: "Bat" },
    medkit: { icon: "medkit", label: "Medkit" },
    frag: { icon: "frag", label: "Frag" },
    smoke: { icon: "smoke", label: "Smoke" }
  };
  var weaponIds = ["mg", "shotgun", "rocket", "ray", "bat", "medkit", "frag", "smoke"];
  var defaultKit = ["mg", "shotgun", "bat", "medkit", "frag"];
  var ICON_HEART =
    '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.6 0 5.7 3.8 4.2 7.3C19.5 16.4 12 21 12 21z" fill="currentColor"/></svg>';
  var ICON_FLAG =
    '<svg viewBox="0 0 24 24"><path d="M6 3v18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M7 4h12l-3 4.5L19 13H7z" fill="currentColor"/></svg>';
  var ICON_BUG =
    '<svg viewBox="0 0 24 24"><path d="M6.5 10 3 8M6 14H2.5M6.5 18 3 20M17.5 10 21 8M18 14h3.5M17.5 18l3.5 2M10.5 4 9 2M13.5 4 15 2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
    '<circle cx="12" cy="6.5" r="3.2" fill="currentColor"/><ellipse cx="12" cy="14.5" rx="6" ry="6.8" fill="currentColor"/></svg>';
  var ICON_TARGET =
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="2.2"/>' +
    '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/>' +
    '<circle cx="12" cy="12" r="1.5" fill="currentColor"/>' +
    '<path d="M12 2.2v3.4M12 18.4v3.4M2.2 12h3.4M18.4 12h3.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  Sandbox.registerScreen("battle", {
    title: function () { return "Battle · Sandbox Battle"; },
    render: function () {
      var screen = document.createElement("div");
      screen.className = "build-screen battle-screen";
      screen.innerHTML =
        '<canvas tabindex="0" aria-label="Battle view"></canvas>' +
        '<div class="crosshair" aria-hidden="true"></div>' +
        '<p class="ammo-empty" data-ammo-empty hidden>OUT OF AMMO</p>' +
        '<div class="heal-ring" data-heal-ring hidden aria-hidden="true">' +
        '  <svg viewBox="0 0 64 64"><circle class="heal-ring-track" cx="32" cy="32" r="26"></circle>' +
        '  <circle class="heal-ring-fill" data-heal-fill cx="32" cy="32" r="26"></circle></svg>' +
        "</div>" +
        '<div class="heal-ring reload-ring" data-reload-ring hidden aria-hidden="true">' +
        '  <svg viewBox="0 0 64 64"><circle class="heal-ring-track" cx="32" cy="32" r="26"></circle>' +
        '  <circle class="heal-ring-fill reload-ring-fill" data-reload-fill cx="32" cy="32" r="26"></circle></svg>' +
        "</div>" +
        '<div class="hurt-flash" data-hurt aria-hidden="true"></div>' +
        '<div class="health" aria-label="Health">' +
        '  <span class="hud-badge heart" aria-hidden="true">' + ICON_HEART + "</span>" +
        '  <span class="health-body">' +
        '    <span class="health-top"><span class="health-label">Health</span><span class="health-value" data-health-value>100</span></span>' +
        '    <span class="health-bar"><span class="health-fill" data-health-fill></span></span>' +
        "  </span>" +
        "</div>" +
        '<div class="kill-feed" data-kill-feed aria-label="Takedowns" aria-live="polite"></div>' +
        '<div class="health flag-health" data-flag-health aria-label="Flag health">' +
        '  <span class="hud-badge flag" aria-hidden="true">' + ICON_FLAG + "</span>" +
        '  <span class="health-body">' +
        '    <span class="health-top"><span class="health-label">Flag</span><span class="health-value" data-flag-value>150</span></span>' +
        '    <span class="health-bar"><span class="health-fill" data-flag-fill></span></span>' +
        "  </span>" +
        "</div>" +
        '<p class="flag-hint" data-flag-hint hidden>Aim at open sand and click to plant your flag</p>' +
        '<p class="down-hint" data-down-hint hidden>You\'re down. Your squad brings you back by clearing the wave.</p>' +
        '<p class="down-hint" data-start-hint hidden>Click to start</p>' +
        '<p class="spectate-tip" data-spectate-tip hidden><kbd>E</kbd> Autocam · <kbd>V</kbd> View · <kbd>Tab</kbd> Scores</p>' +
        '<div class="scoreboard" data-scoreboard hidden>' +
        '  <div class="scoreboard-card" role="dialog" aria-label="Scoreboard">' +
        '    <div class="scoreboard-teams" data-scoreboard-teams></div>' +
        '    <p class="scoreboard-hold">Hold <kbd>Tab</kbd></p>' +
        "  </div>" +
        "</div>" +
        '<span class="bug-tracker flag-marker" data-flag-marker hidden aria-hidden="true"><span class="marker-label" data-marker-label></span></span>' +
        '<span class="bug-tracker flag-marker" data-enemy-marker hidden aria-hidden="true"><span class="marker-label" data-marker-label></span></span>' +
        '<div class="wave-pill" data-wave aria-live="polite">Get ready…</div>' +
        '<div class="team-chip" data-team hidden></div>' +
        '<div class="kill-count" aria-label="Bugs squished">' +
        '  <span class="hud-badge bug" aria-hidden="true">' + ICON_BUG + "</span>" +
        '  <span class="kill-num" data-kills>0</span><span class="kill-label" data-kills-label>bugs</span>' +
        "</div>" +
        '<div class="bug-trackers" aria-hidden="true">' +
        '  <span class="bug-tracker" data-tracker hidden><span class="marker-label" data-marker-label></span></span>' +
        '  <span class="bug-tracker" data-tracker hidden><span class="marker-label" data-marker-label></span></span>' +
        '  <span class="bug-tracker" data-tracker hidden><span class="marker-label" data-marker-label></span></span>' +
        "</div>" +
        '<div class="wave-banner" data-banner aria-live="assertive" hidden>' +
        '  <strong data-banner-title></strong>' +
        '  <span data-banner-text></span>' +
        "</div>" +
        '<div class="hotbar" role="toolbar" aria-label="Battle items">' +
        defaultKit.map(function (id, i) {
          var slot = kitSlots[id];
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
        '<div class="build-menu" data-battle-menu hidden>' +
        '  <div class="build-menu-card" role="dialog" aria-modal="true" aria-labelledby="battle-menu-title">' +
        '    <h2 id="battle-menu-title" data-battle-title>Battle</h2>' +
        '    <p class="battle-castle" data-battle-castle></p>' +
        '    <p class="battle-result" data-battle-result hidden></p>' +
        '    <button type="button" class="build-back" data-battle-play>Play</button>' +
        '    <button type="button" class="build-back" data-battle-loadout hidden>Change loadout</button>' +
        '    <button type="button" class="build-back" data-ctf-team hidden>Change teams</button>' +
        '    <button type="button" class="build-back" data-ctf-spectate hidden>Spectate</button>' +
        '    <div class="coop" data-coop hidden>' +
        '      <p class="coop-title">Co-op</p>' +
        '      <p class="coop-room">Room <strong data-coop-room></strong><button type="button" class="coop-copy" data-coop-copy>Copy invite link</button></p>' +
        '      <ul class="coop-players" data-coop-players></ul>' +
        '      <p class="coop-status" data-coop-status hidden></p>' +
        '      <button type="button" class="coop-leave" data-coop-leave>Leave room</button>' +
        "    </div>" +
        '    <button type="button" class="build-back" data-go="menu">Exit Battle</button>' +
        '    <div data-music></div>' +
        '    <div data-sfx></div>' +
        '    <p class="battle-goal" data-battle-goal>Plant your flag, then defend it. Bugs will go after you and the flag. If the flag falls or you do, it\'s over. Clearing a wave refills ammo and heals you.</p>' +
        '    <p class="battle-controls">WASD move · Mouse look · Space jump · Shift run · C crouch · Walk into a wall to climb · Left click shoot · R reload · 1–5 or scroll to switch weapons · Tab scoreboard · Esc pause</p>' +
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
      root._unbindSfx = Sandbox.bindSfx(root);

      var menu = root.querySelector("[data-battle-menu]");
      var title = root.querySelector("[data-battle-title]");
      var status = root.querySelector("[data-battle-status]");
      var playButton = root.querySelector("[data-battle-play]");
      var loadoutButton = root.querySelector("[data-battle-loadout]");
      var teamButton = root.querySelector("[data-ctf-team]");
      var spectateButton = root.querySelector("[data-ctf-spectate]");
      var magText = root.querySelector("[data-ammo-mag]");
      var reserveText = root.querySelector("[data-ammo-reserve]");
      var ammoStatus = root.querySelector("[data-ammo-status]");
      var ammoEmpty = root.querySelector("[data-ammo-empty]");
      var nameText = root.querySelector("[data-ammo-name]");
      var ammoBox = root.querySelector(".ammo");
      var healRing = root.querySelector("[data-heal-ring]");
      var healFill = root.querySelector("[data-heal-fill]");
      var reloadRing = root.querySelector("[data-reload-ring]");
      var reloadFill = root.querySelector("[data-reload-fill]");
      var healLength = 2 * Math.PI * 26;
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
      var enemyMarker = root.querySelector("[data-enemy-marker]");
      var downHint = root.querySelector("[data-down-hint]");
      var startHint = root.querySelector("[data-start-hint]");
      var spectateTip = root.querySelector("[data-spectate-tip]");
      var spectateTipTimer = 0;
      var autoStart = true;
      var waitingForClick = false;
      var lastFlag = -1;
      var killCount = root.querySelector("[data-kills]");
      var killLabel = root.querySelector("[data-kills-label]");
      var killBadge = root.querySelector(".kill-count .hud-badge");
      var killBox = root.querySelector(".kill-count");
      var teamChip = root.querySelector("[data-team]");
      var killFeed = root.querySelector("[data-kill-feed]");
      var scoreboard = root.querySelector("[data-scoreboard]");
      var scoreboardTeams = root.querySelector("[data-scoreboard-teams]");
      var feedTimers = [];
      var downText = downHint.textContent;
      var mode = "survival";
      var teamNames = { red: "Shovelers", blue: "Bucketheads" };
      var clockText = document.createElement("span");
      clockText.className = "ctf-clock";
      var clockLeft = 600;
      function paintClock() {
        var m = Math.floor(clockLeft / 60);
        var s = clockLeft % 60;
        clockText.textContent = m + ":" + (s < 10 ? "0" : "") + s;
        clockText.classList.toggle("is-low", clockLeft <= 30);
      }
      var placingState = "";
      var bannerTimer = 0;
      var started = false;
      var over = false;
      var resumeSpectate = null;
      var CTF_REMATCH = 30;
      var rematchTimer = 0;
      var rematchLeft = 0;

      function clearRematch() {
        if (rematchTimer) {
          clearInterval(rematchTimer);
          rematchTimer = 0;
        }
        rematchLeft = 0;
      }

      function rematchStatus(guest) {
        var unit = rematchLeft === 1 ? "second" : "seconds";
        var text = rematchLeft > 0
          ? "Next match in " + rematchLeft + " " + unit + "."
          : "Starting the next match…";
        if (guest) text += " Waiting for the host.";
        status.hidden = false;
        status.textContent = text;
      }

      function startCtfRematch() {
        if (!over || !battleModule) return;
        if (net && net.started()) {
          if (!net.isHost) return;
          net.start(net.castle());
          if (root._battle) root._battle.play();
          return;
        }
        restart();
        if (root._battle) root._battle.play();
      }

      function beginCtfRematch(guest) {
        clearRematch();
        rematchLeft = CTF_REMATCH;
        rematchStatus(guest);
        rematchTimer = setInterval(function () {
          rematchLeft -= 1;
          if (rematchLeft > 0) {
            rematchStatus(guest);
            return;
          }
          clearRematch();
          rematchStatus(guest);
          startCtfRematch();
        }, 1000);
      }

      var castleText = root.querySelector("[data-battle-castle]");
      var battleModule = null;
      var loadedMapId = "";
      var loadoutUi = null;
      var loadoutReady = false;
      var matchStarted = false;

      function readBattleRoute() {
        var parts = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
        if (parts[0] !== "battle") return null;
        var mode = parts[1] === "ctf" || parts[1] === "survival" ? parts[1] : "";
        var map = "";
        if (parts[2]) {
          try { map = decodeURIComponent(parts[2]); } catch (err) { map = parts[2]; }
        }
        return { mode: mode, map: map, hasMap: parts.length > 2 };
      }

      function writeBattleUrl() {
        var map = loadedMapId ? encodeURIComponent(loadedMapId) : "default";
        var hash = "#/battle/" + (mode === "ctf" ? "ctf" : "survival") + "/" + map;
        var url = location.pathname + location.search + hash;
        if (location.pathname + location.search + location.hash === url) return;
        history.replaceState({ screen: "battle" }, "", url);
      }

      var kitIds = defaultKit.slice();
      var hud = {
        setStatus: function (text) {
          wavePill.textContent = text;
        },
        setCastle: function (name, id) {
          castleText.textContent = "Castle: " + name;
          loadedMapId = id || "";
        },
        setKit: function (ids) {
          kitIds = (ids && ids.length ? ids : defaultKit).slice();
          var bar = root.querySelector(".hotbar");
          if (!bar) return;
          bar.innerHTML = kitIds.map(function (id, i) {
            var slot = kitSlots[id] || kitSlots.mg;
            return '  <div class="hotbar-slot" data-weapon-slot="' + i + '" aria-pressed="' + (i === 0) + '">' +
              '    <span class="hotbar-key">' + (i + 1) + "</span>" +
              '    <span class="hotbar-icon ' + slot.icon + '" aria-hidden="true"></span>' +
              "    <span>" + slot.label + "</span>" +
              "  </div>";
          }).join("");
        },
        setWeapon: function (index) {
          var at = kitIds.indexOf(weaponIds[index]);
          var nodes = root.querySelectorAll("[data-weapon-slot]");
          for (var i = 0; i < nodes.length; i++) {
            nodes[i].setAttribute("aria-pressed", i === at ? "true" : "false");
          }
        },
        setAmmo: function (ammo) {
          nameText.textContent = ammo.name;
          ammoBox.classList.toggle("is-melee", ammo.melee);
          magText.textContent = ammo.mag;
          reserveText.textContent = ammo.reserve === Infinity ? "∞" : ammo.reserve;
          magText.classList.toggle("is-low", !ammo.melee && ammo.mag <= Math.floor(ammo.magSize / 5));
          if (ammo.heal) ammoStatus.textContent = "Hold click to heal";
          else if (ammo.melee) ammoStatus.textContent = "Click to swing";
          else if (ammo.thrown && ammo.mag > 0) ammoStatus.textContent = (ammo.overhand ? "Overhand" : "Underhand") + " · Click to throw · Right click to swap";
          else if (ammo.reloading) ammoStatus.textContent = "Reloading…";
          else if (ammo.mag === 0 && ammo.reserve === 0) ammoStatus.textContent = "Out of ammo";
          else if (ammo.mag === 0) ammoStatus.textContent = "Press R to reload";
          else ammoStatus.textContent = "";
          ammoEmpty.hidden = ammo.melee || ammo.heal || ammo.mag > 0 || ammo.reserve > 0;
        },
        setPlaying: function (playing, message) {
          // Jumping straight in: if the browser wouldn't grab the mouse yet, wait for a click
          // on the battle instead of opening the menu.
          if (waitingForClick && !playing) {
            startHint.hidden = false;
            return;
          }
          waitingForClick = false;
          startHint.hidden = true;
          if (playing) started = true;
          menu.hidden = playing;
          flagHint.style.visibility = playing ? "" : "hidden";
          title.textContent = started ? "Paused" : "Battle";
          playButton.textContent = started ? "Resume" : "Play";
          result.hidden = true;
          goal.hidden = started;
          status.hidden = !message;
          status.textContent = message || "";
          if (!playing) playButton.focus({ focusVisible: false });
          teamButton.hidden = mode !== "ctf" || over;
          loadoutButton.hidden = !started || over || !!(root._battle && root._battle.spectating && root._battle.spectating());
          syncSpectateButton();
        },
        setHealProgress: function (amount) {
          if (amount == null) {
            healRing.hidden = true;
            healFill.style.strokeDashoffset = healLength;
            return;
          }
          healRing.hidden = false;
          healFill.style.strokeDasharray = healLength;
          healFill.style.strokeDashoffset = healLength * (1 - Math.max(0, Math.min(1, amount)));
        },
        setReloadProgress: function (amount) {
          if (amount == null) {
            reloadRing.hidden = true;
            reloadFill.style.strokeDashoffset = healLength;
            return;
          }
          reloadRing.hidden = false;
          reloadFill.style.strokeDasharray = healLength;
          reloadFill.style.strokeDashoffset = healLength * (1 - Math.max(0, Math.min(1, amount)));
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
        // noun: what's being counted, plural (bugs by default).
        setKills: function (count, noun) {
          var plural = noun || "bugs";
          killCount.textContent = count;
          killLabel.textContent = count === 1 ? plural.replace(/s$/, "") : plural;
        },
        // Newest takedown on top. Entries fade out on their own.
        addTakedown: function (entry) {
          if (mode !== "ctf" || !entry) return;
          var row = document.createElement("div");
          row.className = "kill-feed-row";
          var killer = document.createElement("span");
          killer.className = "kill-feed-name" + (entry.killerTeam ? " is-" + entry.killerTeam : "");
          killer.textContent = entry.killer || "Someone";
          var mark = document.createElement("span");
          mark.className = "kill-feed-mark";
          mark.textContent = "took out";
          var victim = document.createElement("span");
          victim.className = "kill-feed-name" + (entry.victimTeam ? " is-" + entry.victimTeam : "");
          victim.textContent = entry.victim || "Someone";
          row.appendChild(killer);
          row.appendChild(mark);
          row.appendChild(victim);
          killFeed.insertBefore(row, killFeed.firstChild);
          while (killFeed.children.length > 5) killFeed.removeChild(killFeed.lastChild);
          var fade = setTimeout(function () {
            row.classList.add("is-out");
            var drop = setTimeout(function () {
              if (row.parentNode) row.parentNode.removeChild(row);
            }, 400);
            feedTimers.push(drop);
          }, 6000);
          feedTimers.push(fade);
        },
        clearTakedowns: function () {
          feedTimers.forEach(function (timer) { clearTimeout(timer); });
          feedTimers = [];
          killFeed.innerHTML = "";
        },
        // Capture the flag: which team we're on, the score, and what E would do here.
        setTeam: function (team, info) {
          teamChip.hidden = false;
          teamChip.className = "team-chip is-" + team;
          teamChip.textContent = "You're a " + info.name.replace(/s$/, "");
          if (mode === "ctf") killBadge.className = "hud-badge target is-" + (team === "red" ? "blue" : "red");
        },
        setScoreboard: function (board) {
          if (!scoreboardTeams || !board) return;
          scoreboardTeams.innerHTML = "";
          [board.left, board.right].forEach(function (side) {
            if (!side) return;
            var col = document.createElement("div");
            col.className = "scoreboard-team is-" + side.team;
            var head = document.createElement("div");
            head.className = "scoreboard-head";
            var title = document.createElement("strong");
            title.textContent = side.name;
            var tally = document.createElement("span");
            tally.textContent = String(side.score || 0);
            head.appendChild(title);
            head.appendChild(tally);
            col.appendChild(head);
            var labels = document.createElement("div");
            labels.className = "scoreboard-row is-labels";
            labels.innerHTML = "<span>Soldier</span><span>Cap</span><span>TD</span><span>Dmg</span>";
            col.appendChild(labels);
            (side.rows || []).forEach(function (row) {
              var line = document.createElement("div");
              line.className = "scoreboard-row" + (row.self ? " is-self" : "");
              var name = document.createElement("span");
              name.textContent = row.name || "Soldier";
              var cap = document.createElement("span");
              cap.textContent = String(row.captures || 0);
              var td = document.createElement("span");
              td.textContent = String(row.takedowns || 0);
              var dmg = document.createElement("span");
              dmg.textContent = String(row.damage || 0);
              line.appendChild(name);
              line.appendChild(cap);
              line.appendChild(td);
              line.appendChild(dmg);
              col.appendChild(line);
            });
            scoreboardTeams.appendChild(col);
          });
        },
        setScoreboardOpen: function (on) {
          if (scoreboard) scoreboard.hidden = !on;
        },
        setScore: function (score, team) {
          // Local player's team stays on the left; colors and names stay with each side.
          var order = team === "blue" ? ["blue", "red"] : ["red", "blue"];
          wavePill.innerHTML = "";
          order.forEach(function (id, i) {
            if (i) wavePill.appendChild(document.createTextNode(" – "));
            var side = document.createElement("span");
            side.className = "team-score is-" + id + (id === team ? " is-mine" : "");
            side.textContent = i ? score[id] + " " + teamNames[id] : teamNames[id] + " " + score[id];
            wavePill.appendChild(side);
          });
          wavePill.appendChild(clockText);
          paintClock();
        },
        // Seconds left in the match.
        setClock: function (seconds) {
          clockLeft = Math.max(0, Math.ceil(seconds));
          paintClock();
        },
        setHint: function (text) {
          flagHint.hidden = !text;
          flagHint.classList.remove("is-ok");
          flagHint.textContent = text || "";
        },
        setSpectating: function (on) {
          root.classList.toggle("is-spectating", !!on);
          if (!on) hud.setSpectateView(0);
          clearTimeout(spectateTipTimer);
          if (on) {
            spectateTip.hidden = false;
            spectateTipTimer = setTimeout(function () { spectateTip.hidden = true; }, 4500);
          } else {
            spectateTip.hidden = true;
          }
        },
        // 0 all, 1 no nameplates, 2 also no flag markers, 3 no remaining HUD.
        setSpectateView: function (step) {
          var view = step >= 0 && step <= 3 ? step : 0;
          root.dataset.spectateView = String(view);
          root.classList.toggle("is-spectate-markers-off", view >= 2);
          root.classList.toggle("is-spectate-clean", view >= 3);
        },
        setFlagMarker: function (t) {
          placeMarker(flagMarker, t);
        },
        setEnemyMarker: function (t) {
          placeMarker(enemyMarker, t);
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
        setDown: function (down, text) {
          downHint.hidden = !down;
          downHint.textContent = text || downText;
          if (loadoutUi && loadoutUi.setTimer) loadoutUi.setTimer(down ? (text || downText) : "");
        },
        openLoadout: function (kind) {
          if (kind === "pause") showPauseLoadout();
          else showDeathLoadout();
        },
        gameOver: function (stats) {
          over = true;
          closeLoadout();
          if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(false);
          menu.hidden = false;
          var ctfOver = stats.reason === "time";
          title.textContent = ctfOver
            ? (stats.spectating
              ? (stats.winner ? teamNames[stats.winner] + " win!" : "Draw!")
              : (stats.winner === stats.team ? "You win!" : stats.winner ? "You lose!" : "Draw!"))
            : stats.reason === "flag" ? "Flag lost!" : stats.reason === "players" ? "Squad wiped out!" : "Overrun!";
          result.hidden = false;
          var why = stats.reason === "flag" ? "The bugs knocked down your flag. " : stats.reason === "players" ? "Your whole squad went down. " : "";
          var left = stats.team === "blue" ? "blue" : "red";
          var right = left === "blue" ? "red" : "blue";
          result.textContent = ctfOver
            ? "Time's up. " + teamNames[left] + " " + stats.score[left] + " – " + stats.score[right] + " " + teamNames[right] + "."
            : why + (stats.coop ? "Your squad" : "You") + " made it to wave " + stats.wave + " and squished " + stats.kills + (stats.kills === 1 ? " bug." : " bugs.");
          goal.hidden = true;
          // In co-op only the host can start the next match.
          var waiting = stats.coop && !stats.host;
          playButton.hidden = waiting;
          if (ctfOver) beginCtfRematch(waiting);
          else {
            clearRematch();
            status.hidden = !waiting;
            status.textContent = waiting ? "Waiting for the host to try again…" : "";
          }
          downHint.hidden = true;
          playButton.textContent = ctfOver ? "Play again" : "Try again";
          teamButton.hidden = true;
          loadoutButton.hidden = true;
          spectateButton.hidden = true;
          banner.hidden = true;
          hud.setTrackers([]);
          hud.setFlagMarker(null);
          if (hud.setEnemyMarker) hud.setEnemyMarker(null);
          flagHint.hidden = true;
          playButton.focus({ focusVisible: false });
        }
      };

      // Off-screen spots get an arrow on the screen edge, placed in pixels so it lines up with its angle.
      function placeMarker(node, t) {
        if (!t) {
          node.hidden = true;
          return;
        }
        if (t.color) node.style.setProperty("--marker", t.color);
        else node.style.removeProperty("--marker");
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
          node.style.setProperty("--arrow", "0rad");
          node.style.transform = "translate(" + x + "px," + y + "px)";
        } else {
          var c = Math.cos(t.angle);
          var s = -Math.sin(t.angle);
          var reach = Math.min((width / 2 - margin) / Math.max(Math.abs(c), 1e-6), (height / 2 - margin) / Math.max(Math.abs(s), 1e-6));
          x = width / 2 + c * reach;
          y = height / 2 + s * reach;
          node.classList.remove("is-over");
          // Turn the arrow only, so a label above it stays upright.
          node.style.setProperty("--arrow", Math.atan2(s, c) + "rad");
          node.style.transform = "translate(" + x + "px," + y + "px)";
        }
        var label = node.querySelector("[data-marker-label]");
        if (label) label.textContent = t.label || "";
      }

      function closeLoadout() {
        if (loadoutUi) loadoutUi.stop();
        loadoutUi = null;
      }

      function showLoadout() {
        if (loadoutUi || matchStarted) return;
        menu.hidden = true;
        startHint.hidden = true;
        root.classList.add("is-loadout");
        import("../battle/loadout-ui.js?v=load48").then(function (mod) {
          if (id !== loadId || matchStarted || loadoutUi) return;
          loadoutUi = mod.mountLoadout(root, {
            onReady: function () {
              loadoutReady = true;
              closeLoadout();
              beginMatch();
            },
            onBack: function () {
              Sandbox.go("menu");
            }
          });
        }).catch(function (err) {
          if (id !== loadId) return;
          root.classList.remove("is-loadout");
          menu.hidden = false;
          var error = root.querySelector("[data-build-error]");
          if (error) {
            error.hidden = false;
            error.textContent = "The loadout screen could not start. " + (err && err.message ? err.message : "");
          }
        });
      }

      function showDeathLoadout() {
        if (loadoutUi || !matchStarted || over) return;
        import("../battle/loadout-ui.js?v=load48").then(function (mod) {
          if (id !== loadId || loadoutUi || over || !root._battle) return;
          loadoutUi = mod.mountLoadout(root, {
            live: true,
            onReady: function () {
              closeLoadout();
              if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(true);
            },
            onBack: function () {
              closeLoadout();
              if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(false);
            }
          });
          if (!downHint.hidden && loadoutUi.setTimer) loadoutUi.setTimer(downHint.textContent);
        }).catch(function () {
          if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(false);
        });
      }

      function showPauseLoadout() {
        if (loadoutUi || !matchStarted || over) return;
        menu.hidden = true;
        import("../battle/loadout-ui.js?v=load48").then(function (mod) {
          if (id !== loadId || loadoutUi || over || !root._battle) return;
          loadoutUi = mod.mountLoadout(root, {
            pause: true,
            onReady: function () {
              closeLoadout();
              if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(true);
            },
            onBack: function () {
              closeLoadout();
              if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(false);
            }
          });
        }).catch(function () {
          if (root._battle && root._battle.finishLoadout) root._battle.finishLoadout(false);
        });
      }

      function beginMatch() {
        if (matchStarted || !root._battle) return;
        matchStarted = true;
        closeLoadout();
        if (root._battle.setLoadoutView) root._battle.setLoadoutView(false);
        autoStart = false;
        waitingForClick = true;
        startHint.hidden = false;
        root._battle.play();
      }

      function start(holdLoadout) {
        clearRematch();
        over = false;
        started = false;
        lastFlag = -1;
        placingState = "";
        flagHint.hidden = true;
        downHint.hidden = true;
        // Co-op guests hide Play on the results screen; the next match needs it back.
        playButton.hidden = false;
        if (holdLoadout) {
          waitingForClick = false;
          startHint.hidden = true;
          menu.hidden = true;
        } else if (autoStart) {
          // Straight in on arrival: the menu never shows unless the player asks for it.
          autoStart = false;
          waitingForClick = true;
          startHint.hidden = false;
        } else {
          // A rematch leaves the results up unless the menu is allowed to refresh.
          waitingForClick = false;
          startHint.hidden = true;
          hud.setPlaying(false);
        }
        hud.setHealth(100, 100);
        hud.clearTakedowns();
        if (scoreboard) scoreboard.hidden = true;
        wavePill.textContent = "Get ready…";
        teamChip.hidden = true;
        var coop = net && net.started();
        mode = coop ? net.castle().mode || "survival" : Sandbox.battleMode === "ctf" ? "ctf" : "survival";
        root.classList.toggle("is-ctf", mode === "ctf");
        killBadge.innerHTML = mode === "ctf" ? ICON_TARGET : ICON_BUG;
        killBadge.className = "hud-badge " + (mode === "ctf" ? "target" : "bug");
        killBox.setAttribute("aria-label", mode === "ctf" ? "Takedowns" : "Bugs squished");
        teamButton.hidden = mode !== "ctf";
        loadoutButton.hidden = true;
        spectateButton.hidden = true;
        var battleOpts = coop
          ? { net: net, castle: net.castle(), mode: mode, teams: net.castle().teams }
          : { buildId: Sandbox.battleBuildId, mode: mode };
        if (holdLoadout) battleOpts.loadout = true;
        if (resumeSpectate) {
          battleOpts.spectate = true;
          battleOpts.autocam = resumeSpectate.autocam;
          battleOpts.spectateView = resumeSpectate.view;
        }
        resumeSpectate = null;
        root.classList.remove("is-spectating", "is-spectate-markers-off", "is-spectate-clean");
        delete root.dataset.spectateView;
        spectateTip.hidden = true;
        root._battle = battleModule.startBattle(root, hud, battleOpts);
        if (coop && net.castle().id) loadedMapId = net.castle().id;
        writeBattleUrl();
        syncCoop();
        if (waitingForClick) root._battle.play();
      }

      // A fresh canvas, since stopping a battle throws away its WebGL context.
      function restart() {
        resumeSpectate = root._battle && root._battle.spectating && root._battle.spectating()
          ? {
            autocam: !!(root._battle.autocam && root._battle.autocam()),
            view: root._battle.spectateView ? root._battle.spectateView() : 0
          }
          : null;
        if (root._battle) root._battle.stop();
        root._battle = null;
        var oldCanvas = root.querySelector("canvas");
        oldCanvas.replaceWith(oldCanvas.cloneNode(false));
        start();
      }

      function syncSpectateButton() {
        var battle = root._battle;
        var can = mode === "ctf" && started && !over && battle && battle.canSpectate && battle.canSpectate();
        spectateButton.hidden = !can;
        if (can) spectateButton.textContent = battle.spectating() ? "Stop spectating" : "Spectate";
      }
      loadoutButton.addEventListener("click", function () {
        if (over || !started || !root._battle || !root._battle.openPauseLoadout) return;
        root._battle.openPauseLoadout();
      });
      teamButton.addEventListener("click", function () {
        if (over || mode !== "ctf" || !root._battle || !root._battle.changeTeam) return;
        root._battle.changeTeam();
      });
      spectateButton.addEventListener("click", function () {
        if (over || mode !== "ctf" || !root._battle || !root._battle.toggleSpectate) return;
        // Grab the mouse while this click is still the user gesture, then close
        // the pause menu. If the grab fails, stay in the battle and wait for a
        // click instead of putting the menu back up.
        root._battle.play();
        root._battle.toggleSpectate();
        syncSpectateButton();
        hud.setPlaying(true);
        waitingForClick = true;
      });
      playButton.addEventListener("click", function () {
        if (over && battleModule && net && net.started()) {
          // The host restarts everyone; the session's "start" rebuilds this battle.
          if (!net.isHost) return;
          clearRematch();
          net.start(net.castle());
          root._battle.play();
        } else if (over && battleModule) {
          clearRematch();
          restart();
          root._battle.play();
        } else if (root._battle) {
          root._battle.play();
        }
      });
      playButton.focus({ focusVisible: false });

      // Esc before the first click opens the menu as usual.
      function onKey(event) {
        if (event.key !== "Escape" || !waitingForClick) return;
        waitingForClick = false;
        hud.setPlaying(false);
      }
      document.addEventListener("keydown", onKey);
      root._unbindKeys = function () { document.removeEventListener("keydown", onKey); };

      // Co-op: the room handed over by the battle menu once the host started the match.
      var local = /[?&]net=local\b/.test(location.search);
      var net = Sandbox.coop && Sandbox.coop.net && Sandbox.coop.net.started() ? Sandbox.coop.net : null;
      Sandbox.coop = null;
      // A refresh lands on #/battle/<mode>/<map>. Restore those before the match starts.
      if (!net) {
        var route = readBattleRoute();
        if (route && route.mode) {
          Sandbox.battleMode = route.mode;
          try { localStorage.setItem("sandbox-battle.mode", route.mode); } catch (err) {}
        }
        if (route && route.hasMap) Sandbox.battleBuildId = route.map && route.map !== "default" ? route.map : null;
      }
      var netOff = [];
      var coopBox = root.querySelector("[data-coop]");
      var coopStatus = root.querySelector("[data-coop-status]");
      var roomText = root.querySelector("[data-coop-room]");
      var copyButton = root.querySelector("[data-coop-copy]");
      var playerList = root.querySelector("[data-coop-players]");
      var leaveButton = root.querySelector("[data-coop-leave]");
      var soloGoal = goal.textContent;

      function setCoopStatus(text) {
        coopStatus.hidden = !text;
        coopStatus.textContent = text || "";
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

      function syncCoop() {
        coopBox.hidden = !net;
        goal.textContent = mode === "ctf"
          ? "Capture the flag: Shovelers (red) against Bucketheads (blue). Find the other team's flag (it isn't marked), touch it to grab it, and carry it back to your end of the sandbox to score. Press E to put a flag down, or to pick up and move your own. If you're taken out you drop what you're carrying and come back at your end. The match lasts ten minutes, and the team with more captures wins."
          : net
          ? (net.isHost ? "You're the host: plant the flag to start the waves. " : "The host plants the flag. ") +
            "Bugs go after whoever is closest, and the flag. If you go down, you're back when the wave is cleared. If the flag falls or the whole squad is down, it's over."
          : soloGoal;
        if (net) roomText.textContent = net.code;
      }

      // Back to the battle menu, with a note on why if the room closed.
      function toBattleMenu(notice) {
        Sandbox.menuPane = "battle";
        Sandbox.coopNotice = notice || null;
        Sandbox.go("menu");
      }

      if (net) {
        renderPlayers(net.players());
        netOff.push(net.on("players", renderPlayers));
        netOff.push(net.on("blocked", function () {
          setCoopStatus("Someone found your room but couldn't connect: one of your networks is blocking it.");
        }));
        // The host started the next match.
        netOff.push(net.on("start", function () {
          if (!battleModule) return;
          restart();
          setCoopStatus(net.isHost ? "" : "The host started a new match. Click Play to jump in.");
        }));
        netOff.push(net.on("closed", function (reason) {
          netOff.forEach(function (off) { off(); });
          netOff = [];
          net = null;
          toBattleMenu(Sandbox.coopClosedText[reason]);
        }));
      }
      syncCoop();

      leaveButton.addEventListener("click", function () {
        if (net) net.leave();
      });

      copyButton.addEventListener("click", function () {
        if (!net) return;
        var link = location.origin + location.pathname + "?room=" + net.code + (local ? "&net=local" : "") + "#/menu";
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

      root._closeLoadout = closeLoadout;
      root._clearRematch = clearRematch;
      root._leaveNet = function () {
        netOff.forEach(function (off) { off(); });
        netOff = [];
        if (net) net.leave();
        net = null;
      };

      import("../battle/app.js?v=pk315").then(function (mod) {
        if (id !== loadId) return;
        battleModule = mod;
        start(true);
        showLoadout();
      }).catch(function (err) {
        if (id !== loadId) return;
        // Still offer a way out.
        menu.hidden = false;
        var error = root.querySelector("[data-build-error]");
        if (error) {
          error.hidden = false;
          error.textContent = "The 3D sandbox could not start. " + (err && err.message ? err.message : "");
        }
      });
    },
    leave: function (node) {
      loadId += 1;
      if (node && node._clearRematch) node._clearRematch();
      if (node && node._leaveNet) node._leaveNet();
      if (node && node._unbindMusic) node._unbindMusic();
      if (node && node._unbindSfx) node._unbindSfx();
      if (node && node._unbindKeys) node._unbindKeys();
      if (node && node._battle) node._battle.stop();
      if (node && node._closeLoadout) node._closeLoadout();
      if (node) node._battle = null;
    }
  });
})(window.Sandbox = window.Sandbox || {});
