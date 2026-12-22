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

  Sandbox.saveBuild = function (id, pieces) {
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
    writeStore(store);
    return build;
  };

  Sandbox.openBuildFlow = function () {
    if (Sandbox.listBuilds().length) {
      Sandbox.go("builds");
      return;
    }
    Sandbox.buildChoice = { mode: "new" };
    Sandbox.go("build");
  };
})(window.Sandbox = window.Sandbox || {});
