(function (Sandbox) {
  Sandbox.VERSION = "0.1";
  var mark = document.createElement("div");
  mark.className = "version-watermark";
  mark.textContent = "v" + Sandbox.VERSION;
  mark.setAttribute("aria-hidden", "true");
  document.body.appendChild(mark);
  Sandbox.start();
})(window.Sandbox);
