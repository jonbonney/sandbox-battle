(function () {
  var Sandbox = (window.Sandbox = window.Sandbox || {});
  var screens = {};
  var currentName = null;

  Sandbox.registerScreen = function (name, screen) {
    screens[name] = screen;
  };

  function hashName() {
    var name = (location.hash || "").replace(/^#\/?/, "");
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
    show(name);
    var url = "#/" + name;
    if (location.hash !== url) history.pushState({ screen: name }, "", url);
  };

  Sandbox.start = function () {
    var name = hashName();
    show(name);
    var url = "#/" + name;
    if (location.hash !== url) history.replaceState({ screen: name }, "", url);
  };

  window.addEventListener("popstate", function () {
    var name = hashName();
    if (name !== currentName) show(name);
  });
})();
