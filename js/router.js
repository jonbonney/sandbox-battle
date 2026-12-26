(function () {
  var Sandbox = (window.Sandbox = window.Sandbox || {});
  var screens = {};
  var currentName = null;

  Sandbox.registerScreen = function (name, screen) {
    screens[name] = screen;
  };

  function hashParts() {
    return (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  }

  function hashName() {
    var name = hashParts()[0] || "menu";
    return screens[name] ? name : "menu";
  }

  function show(name) {
    if (!screens[name]) name = "menu";
    var root = document.getElementById("app");
    var previous = currentName ? screens[currentName] : null;
    if (previous && previous.leave) previous.leave(root.firstElementChild);
    var screen = screens[name];
    var node = screen.render();
    root.replaceChildren(node);
    currentName = name;
    document.title = screen.title ? screen.title() : "Sandbox Battle";
    document.body.dataset.screen = name;
    if (screen.enter) screen.enter(node);
  }

  Sandbox.go = function (name) {
    if (!screens[name]) name = "menu";
    if (name === currentName) return;
    // Set the screen hash first so the menu can replace it with the page it opens.
    if (hashName() !== name) history.pushState({ screen: name }, "", "#/" + name);
    show(name);
  };

  Sandbox.start = function () {
    var parts = hashParts();
    var name = hashName();
    show(name);
    // Keep a deeper menu path, such as #/menu/battle/ctf, so a refresh can restore it.
    if (!parts.length || !screens[parts[0]]) {
      var url = "#/" + name;
      if (location.hash !== url) history.replaceState({ screen: name }, "", url);
    }
  };

  window.addEventListener("popstate", function () {
    var name = hashName();
    if (name !== currentName) show(name);
  });
})();
