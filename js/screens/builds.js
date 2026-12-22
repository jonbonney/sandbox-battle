(function (Sandbox) {
  function formatWhen(stamp) {
    if (!stamp) return "";
    var date = new Date(stamp);
    if (isNaN(date.getTime())) return "";
    return date.toLocaleString();
  }

  function render() {
    var screen = document.createElement("div");
    screen.className = "builds-screen";
    var builds = Sandbox.listBuilds();
    var items = builds.map(function (build) {
      var count = Array.isArray(build.pieces) ? build.pieces.length : 0;
      var label = count === 1 ? "1 piece" : count + " pieces";
      return (
        '<button type="button" class="build-pick">' +
        "  <span class=\"build-pick-name\"></span>" +
        '  <span class="build-pick-meta">' + label + (build.updated ? " · " + formatWhen(build.updated) : "") + "</span>" +
        "</button>"
      );
    }).join("");

    screen.innerHTML =
      '<div class="builds-panel">' +
      "  <h1>Your builds</h1>" +
      "  <p>Open a castle you already saved, or start a new one.</p>" +
      '  <div class="builds-list">' + items + "</div>" +
      '  <button type="button" class="build-back builds-new" data-new-build>New build</button>' +
      '  <button type="button" class="build-back" data-go="menu">Back to the yard</button>' +
      "</div>";

    var buttons = screen.querySelectorAll(".build-pick");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("data-build-id", builds[i].id);
      buttons[i].querySelector(".build-pick-name").textContent = builds[i].name || "Build";
    }
    return screen;
  }

  function enter(root) {
    Sandbox.bindGo(root);
    root.querySelector("[data-new-build]").addEventListener("click", function () {
      Sandbox.buildChoice = { mode: "new" };
      Sandbox.go("build");
    });
    var picks = root.querySelectorAll("[data-build-id]");
    for (var i = 0; i < picks.length; i++) {
      picks[i].addEventListener("click", function () {
        Sandbox.buildChoice = { mode: "open", id: this.getAttribute("data-build-id") };
        Sandbox.go("build");
      });
    }
  }

  Sandbox.registerScreen("builds", {
    title: function () { return "Builds · Sandbox Battle"; },
    render: render,
    enter: enter
  });
})(window.Sandbox = window.Sandbox || {});
