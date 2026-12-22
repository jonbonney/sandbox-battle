(function (Sandbox) {
  Sandbox.shell = function (sandHtml) {
    var yard = document.createElement("div");
    yard.className = "yard";
    yard.innerHTML =
      '<div class="horizon" aria-hidden="true">' +
      '  <div class="sun"></div>' +
      '  <div class="cloud cloud-a"></div>' +
      '  <div class="cloud cloud-b"></div>' +
      '  <div class="cloud cloud-c"></div>' +
      "</div>" +
      '<section class="crate">' +
      '  <div class="plank back" aria-hidden="true"></div>' +
      '  <div class="plank side left" aria-hidden="true"></div>' +
      '  <div class="plank side right" aria-hidden="true"></div>' +
      '  <div class="plank front" aria-hidden="true"></div>' +
      '  <div class="soldier" aria-hidden="true">' +
      '    <span class="head"></span><span class="torso"></span><span class="arm"></span>' +
      '    <span class="leg left"></span><span class="leg right"></span><span class="rifle"></span>' +
      "  </div>" +
      '  <div class="bucket" aria-hidden="true">' +
      '    <span class="handle"></span><span class="body"></span><span class="spill"></span>' +
      "  </div>" +
      '  <div class="shovel" aria-hidden="true">' +
      '    <span class="grip"></span><span class="handle"></span><span class="blade"></span>' +
      "  </div>" +
      '  <div class="sand">' +
      sandHtml +
      "  </div>" +
      "</section>";
    return yard;
  };

  Sandbox.bindGo = function (root) {
    var buttons = root.querySelectorAll("[data-go]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function () {
        Sandbox.go(this.getAttribute("data-go"));
      });
    }
  };
})(window.Sandbox = window.Sandbox || {});
