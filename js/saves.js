(function (Sandbox) {
  var saveKey = "sandbox-battle/v1";

  function readRaw() {
    try {
      var raw = localStorage.getItem(saveKey);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeStore(store) {
    localStorage.setItem(saveKey, JSON.stringify(store));
  }

  function migrate(data) {
    if (data && Array.isArray(data.builds)) {
      return { version: 2, builds: data.builds };
    }
    if (data && Array.isArray(data.pieces)) {
      return {
        version: 2,
        builds: [{
          id: "build-1",
          name: "Build 1",
          updated: Date.now(),
          pieces: data.pieces
        }]
      };
    }
    return { version: 2, builds: [] };
  }

  function readStore() {
    var raw = readRaw();
    var store = migrate(raw);
    if (raw && !Array.isArray(raw.builds)) writeStore(store);
    return store;
  }

  function nextName(store) {
    return "Build " + (store.builds.length + 1);
  }

  function newId() {
    return "build-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 10000).toString(36);
  }

  Sandbox.listBuilds = function () {
    return readStore().builds.slice().sort(function (a, b) {
      return (b.updated || 0) - (a.updated || 0);
    });
  };

  // A saved build, or an official map by its id.
  Sandbox.getBuild = function (id) {
    var builds = readStore().builds.concat(Sandbox.officialMaps || []);
    for (var i = 0; i < builds.length; i++) {
      if (builds[i].id === id) return builds[i];
    }
    return null;
  };

  // thumb: a small JPEG data URL of the castle, or null to keep the old one.
  // name: only used when this makes a new build.
  Sandbox.saveBuild = function (id, pieces, thumb, name, sand) {
    var store = readStore();
    var build = null;
    for (var i = 0; i < store.builds.length; i++) {
      if (store.builds[i].id === id) build = store.builds[i];
    }
    if (!build) {
      build = {
        id: id || newId(),
        name: name || nextName(store),
        updated: Date.now(),
        pieces: pieces || []
      };
      if (sand) build.sand = sand;
      store.builds.push(build);
    } else {
      build.pieces = pieces || [];
      if (sand) build.sand = sand;
      else delete build.sand;
      build.updated = Date.now();
    }
    if (thumb) build.thumb = thumb;
    try {
      writeStore(store);
    } catch (err) {
      // Out of room: keep the castle and drop the pictures.
      store.builds.forEach(function (b) { delete b.thumb; });
      writeStore(store);
    }
    return build;
  };

  // Map files: a build's pieces as JSON in a .txt, one piece per line so it
  // stays readable. Pictures aren't included; they're redrawn on the next save.
  // Sand is the sculpt height map: 145 by 109 offsets from the default bed.
  var MAP_KIND = "sandbox-battle-map";
  var SAND_COLS = 145;
  var SAND_ROWS = 109;
  var SAND_COUNT = SAND_COLS * SAND_ROWS;
  var PIECE_TYPES = [
    "tower", "wall", "ramp", "hill", "fence", "npc", "hut", "bridge",
    "dungeon-wall", "dungeon-gate", "dungeon-stairs", "dungeon-cell",
    "dungeon-torch", "dungeon-throne", "dungeon-chest",
    "western-saloon", "western-tower", "western-cactus", "western-wagon",
    "western-hay", "western-fence", "western-mine", "western-sheriff",
    "western-store", "western-bank", "western-chapel",
    "space-saucer", "space-rocket", "space-dome", "space-dish",
    "space-turret", "space-rocks", "space-pods",
    "army-sandbags", "army-tower", "army-bunker", "army-wire",
    "army-hedgehog", "army-tent", "army-jeep"
  ];

  function sandList(sand) {
    if (!sand) return null;
    var list = Array.isArray(sand) ? sand : Array.isArray(sand.h) ? sand.h : null;
    if (!list && typeof sand.length === "number" && sand.length) {
      list = Array.prototype.slice.call(sand);
    }
    if (list && list.length && Array.isArray(list[0])) {
      var flat = [];
      for (var r = 0; r < list.length; r++) {
        if (!Array.isArray(list[r])) return null;
        for (var c = 0; c < list[r].length; c++) flat.push(list[r][c]);
      }
      list = flat;
    }
    if (!list || !list.length) return null;
    var out = [];
    var any = false;
    for (var i = 0; i < list.length; i++) {
      var v = Number(list[i]);
      if (!Number.isFinite(v)) v = 0;
      out.push(v);
      if (Math.abs(v) > 0.0005) any = true;
    }
    return any ? out : null;
  }

  function sandText(list) {
    if (list.length !== SAND_COUNT) return JSON.stringify(list);
    var rows = [];
    for (var z = 0; z < SAND_ROWS; z++) {
      rows.push("      " + JSON.stringify(list.slice(z * SAND_COLS, (z + 1) * SAND_COLS)));
    }
    return "{\n" +
      '    "cols": ' + SAND_COLS + ",\n" +
      '    "rows": ' + SAND_ROWS + ",\n" +
      '    "h": [\n' + rows.join(",\n") + "\n    ]\n" +
      "  }";
  }

  Sandbox.mapText = function (name, pieces, sand) {
    var list = (pieces || []).map(function (p) { return "    " + JSON.stringify(p); });
    var heights = sandList(sand);
    var sandLine = heights ? ',\n  "sand": ' + sandText(heights) : "";
    return "{\n" +
      '  "kind": "' + MAP_KIND + '",\n' +
      '  "version": 2,\n' +
      '  "name": ' + JSON.stringify(name || "Build") + ",\n" +
      '  "pieces": [' + (list.length ? "\n" + list.join(",\n") + "\n  " : "") + "]" + sandLine + "\n" +
      "}\n";
  };

  Sandbox.downloadText = function (filename, text) {
    var url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };

  Sandbox.mapFilename = function (name) {
    var slug = String(name || "build").trim().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
    return (slug || "build") + ".txt";
  };

  // Saves a map file's text as a new build. Throws an Error with a message
  // fit to show the player when the text isn't a map.
  Sandbox.importMap = function (text) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      throw new Error("That file isn't a Sandbox Battle map.");
    }
    var pieces = Array.isArray(data) ? data : data && Array.isArray(data.pieces) ? data.pieces : null;
    if (!pieces) throw new Error("That file isn't a Sandbox Battle map.");
    var valid = pieces.filter(function (p) {
      return p && typeof p === "object" && PIECE_TYPES.indexOf(p.type) >= 0 &&
        Number.isFinite(p.x) && Number.isFinite(p.z);
    });
    var sand = sandList(data && data.sand);
    if (sand && sand.length !== SAND_COUNT) sand = null;
    if (pieces.length && !valid.length && !sand) throw new Error("That map has no pieces this game knows how to build.");
    var name = data && typeof data.name === "string" && data.name.trim() ? data.name.trim().slice(0, 40) : "";
    var taken = readStore().builds.map(function (b) { return b.name; });
    if (name && taken.indexOf(name) >= 0) {
      var n = 2;
      while (taken.indexOf(name + " (" + n + ")") >= 0) n++;
      name = name + " (" + n + ")";
    }
    return Sandbox.saveBuild(null, valid, null, name || null, sand);
  };

  // The build last opened in build mode or played in battle.
  var lastKey = "sandbox-battle.lastBuild";
  Sandbox.markBuildUsed = function (id) {
    try {
      if (id) localStorage.setItem(lastKey, id);
    } catch (err) {
      // Storage can be blocked; the menu falls back to the newest save.
    }
  };

  Sandbox.lastBuildId = function () {
    try {
      return localStorage.getItem(lastKey);
    } catch (err) {
      return null;
    }
  };

  // A build's picture in a list, or a plain sand tile if it was saved before pictures.
  Sandbox.showThumb = function (node, thumb) {
    if (!node) return;
    if (typeof thumb === "string" && (thumb.indexOf("data:image/") === 0 || /^img\/[\w\/.-]+$/.test(thumb))) {
      node.style.backgroundImage = "url(\"" + thumb + "\")";
    }
  };

  Sandbox.openBuildFlow = function () {
    if (Sandbox.listBuilds().length) {
      Sandbox.menuPane = "build";
      Sandbox.go("menu");
      return;
    }
    Sandbox.buildChoice = { mode: "new" };
    Sandbox.go("build");
  };
})(window.Sandbox = window.Sandbox || {});
