(function (Sandbox) {
  var onKey = null;

  function render() {
    var yard = Sandbox.shell(
      '<p class="eyebrow">Backyard · single player</p>' +
      '<h1 id="game-title">' +
      '  <span class="word-sand">Sandbox</span>' +
      '  <span class="word-battle">Battle</span>' +
      "</h1>" +
      '<p class="tagline">Pack a castle in the sand, then hold the box as a plastic soldier.</p>' +
      '<nav class="modes" aria-label="Game menu">' +
      '  <button type="button" class="toy-btn build" data-open-build>' +
      '    <span class="toy-kicker">Mode</span>' +
      '    <span class="toy-name">Build</span>' +
      '    <span class="toy-hint">Stamp towers with the bucket</span>' +
      "  </button>" +
      '  <button type="button" class="toy-btn battle" data-go="battle">' +
      '    <span class="toy-kicker">Mode</span>' +
      '    <span class="toy-name">Battle</span>' +
      '    <span class="toy-hint">Survive the waves in your castle</span>' +
      "  </button>" +
      "</nav>" +
      '<div class="menu-foot">' +
      '  <button type="button" class="linkish" data-open-help>How to play</button>' +
      '  <p class="keys"><span><kbd>1</kbd>Build</span><span><kbd>2</kbd>Battle</span><span><kbd>?</kbd>Help</span></p>' +
      "</div>"
    );

    var shade = document.createElement("div");
    shade.className = "shade";
    shade.hidden = true;
    shade.innerHTML =
      '<div class="card" role="dialog" aria-modal="true" aria-labelledby="help-title">' +
      '  <h2 id="help-title">How to play</h2>' +
      "  <p>One sandbox. Two ways to use it.</p>" +
      "  <p><strong>Build.</strong> Fly around the sandbox with WASD and the mouse. Later, the bucket will stamp towers of packed sand. Slopes that get too steep will slump, the way dry sand does.</p>" +
      "  <p><strong>Battle.</strong> You play as a plastic soldier at toy size inside that castle. Ants, beetles and roly polies crawl in from the grass. Last through the waves.</p>" +
      "  <p>This version stays on this computer. There is no multiplayer yet.</p>" +
      '  <button type="button" class="toy-btn back" data-close-help>Back to the yard</button>' +
      "</div>";
    yard.appendChild(shade);
    yard.querySelector(".crate").setAttribute("aria-labelledby", "game-title");
    return yard;
  }

  function enter(root) {
    Sandbox.bindGo(root);
    root.querySelector("[data-open-build]").addEventListener("click", function () {
      Sandbox.openBuildFlow();
    });
    var shade = root.querySelector(".shade");
    var helpButton = root.querySelector("[data-open-help]");
    var closeButton = root.querySelector("[data-close-help]");
    var dialog = root.querySelector("[role='dialog']");

    function openHelp() {
      shade.hidden = false;
      closeButton.focus();
    }

    function closeHelp() {
      if (shade.hidden) return;
      shade.hidden = true;
      helpButton.focus();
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

    onKey = function (event) {
      var helpOpen = !shade.hidden;
      if (event.key === "Escape") {
        closeHelp();
        return;
      }
      if (helpOpen) return;
      if (event.key === "1") Sandbox.openBuildFlow();
      if (event.key === "2") Sandbox.go("battle");
      if (event.key === "?") openHelp();
    };
    document.addEventListener("keydown", onKey);
  }

  function leave() {
    if (onKey) document.removeEventListener("keydown", onKey);
    onKey = null;
  }

  Sandbox.registerScreen("menu", {
    title: function () { return "Sandbox Battle"; },
    render: render,
    enter: enter,
    leave: leave
  });
})(window.Sandbox = window.Sandbox || {});
