(function (Sandbox) {
  Sandbox.VERSION = "0.1";
  var mark = document.createElement("div");
  mark.className = "version-watermark";
  mark.textContent = "v" + Sandbox.VERSION;
  mark.setAttribute("aria-hidden", "true");
  document.body.appendChild(mark);

  var fps = document.createElement("div");
  fps.className = "fps-counter";
  fps.textContent = "-- FPS";
  fps.setAttribute("aria-hidden", "true");
  document.body.appendChild(fps);

  var frames = 0;
  var windowStart = performance.now();
  function tickFps(now) {
    frames += 1;
    var elapsed = now - windowStart;
    if (elapsed >= 500) {
      var rate = Math.round(frames * 1000 / elapsed);
      var ms = elapsed / frames;
      fps.textContent = rate + " FPS · " + ms.toFixed(1) + " ms";
      fps.classList.toggle("is-low", rate < 45);
      fps.classList.toggle("is-ok", rate >= 45 && rate < 55);
      frames = 0;
      windowStart = now;
    }
    requestAnimationFrame(tickFps);
  }
  requestAnimationFrame(tickFps);

  Sandbox.start();
})(window.Sandbox);
