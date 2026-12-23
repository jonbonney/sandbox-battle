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

  Sandbox.getBuild = function (id) {
    var builds = readStore().builds;
    for (var i = 0; i < builds.length; i++) {
      if (builds[i].id === id) return builds[i];
    }
    return null;
  };

  // thumb: a small JPEG data URL of the castle, or null to keep the old one.
  Sandbox.saveBuild = function (id, pieces, thumb) {
    var store = readStore();
    var build = null;
    for (var i = 0; i < store.builds.length; i++) {
      if (store.builds[i].id === id) build = store.builds[i];
    }
    if (!build) {
      build = {
        id: id || newId(),
        name: nextName(store),
        updated: Date.now(),
        pieces: pieces || []
      };
      store.builds.push(build);
    } else {
      build.pieces = pieces || [];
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
    if (typeof thumb === "string" && thumb.indexOf("data:image/") === 0) {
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
