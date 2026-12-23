import { getSandTuning, setSandTuning, resetSandTuning } from "./sand.js?v=mp12";

// A debug panel for dialing in the sand, toggled with the ` key.
const SLIDERS = [
  { key: "roughness", label: "Roughness", min: 0, max: 1, step: 0.01 },
  { key: "normal", label: "Grain bumps", min: 0, max: 0.6, step: 0.005 },
  { key: "grainScale", label: "Grain size (higher = finer)", min: 0.5, max: 16, step: 0.1 },
  { key: "grainTint", label: "Grain speckle", min: 0, max: 0.4, step: 0.005 },
  { key: "grainRough", label: "Grain roughness variation", min: 0, max: 0.4, step: 0.005 },
  { key: "wash", label: "Color patches", min: 0, max: 3, step: 0.05 },
  { key: "rim", label: "Edge glow", min: 0, max: 4, step: 0.05 },
  { key: "detailFar", label: "Grain fade distance", min: 0.4, max: 6, step: 0.05 },
  { key: "baseShade", label: "Damp base shading", min: 0, max: 3, step: 0.05 }
];
const KINDS = [
  { kind: "loose", title: "Loose sand (bed and hills)" },
  { kind: "packed", title: "Packed sand (towers, walls, ramps)" }
];

let panel = null;
const inputs = [];

function format(value, step) {
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  return Number(value).toFixed(digits);
}

function build() {
  panel = document.createElement("div");
  panel.className = "sand-debug";
  panel.hidden = true;
  panel.innerHTML = '<div class="sand-debug-head"><strong>Sand debug</strong><span>` to close</span></div>';

  KINDS.forEach(function (group) {
    const section = document.createElement("section");
    section.innerHTML = "<h3>" + group.title + "</h3>";
    const colorRow = document.createElement("label");
    colorRow.className = "sand-debug-row";
    colorRow.innerHTML = '<span>Color</span><input type="color"><output></output>';
    const colorInput = colorRow.querySelector("input");
    const colorOut = colorRow.querySelector("output");
    colorInput.addEventListener("input", function () {
      setSandTuning(group.kind, "color", colorInput.value);
      colorOut.textContent = colorInput.value;
    });
    inputs.push({ kind: group.kind, key: "color", input: colorInput, output: colorOut });
    section.appendChild(colorRow);

    SLIDERS.forEach(function (s) {
      const row = document.createElement("label");
      row.className = "sand-debug-row";
      row.innerHTML = "<span>" + s.label + '</span><input type="range"><output></output>';
      const input = row.querySelector("input");
      const output = row.querySelector("output");
      input.min = s.min;
      input.max = s.max;
      input.step = s.step;
      input.addEventListener("input", function () {
        setSandTuning(group.kind, s.key, Number(input.value));
        output.textContent = format(input.value, s.step);
      });
      inputs.push({ kind: group.kind, key: s.key, input: input, output: output, step: s.step });
      section.appendChild(row);
    });
    panel.appendChild(section);
  });

  const actions = document.createElement("div");
  actions.className = "sand-debug-actions";
  actions.innerHTML = '<button type="button" data-copy>Copy values</button><button type="button" data-reset>Reset to defaults</button>';
  actions.querySelector("[data-reset]").addEventListener("click", function () {
    resetSandTuning();
    sync();
  });
  const copy = actions.querySelector("[data-copy]");
  copy.addEventListener("click", function () {
    const text = JSON.stringify(getSandTuning(), null, 2);
    const done = function () {
      copy.textContent = "Copied!";
      setTimeout(function () { copy.textContent = "Copy values"; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { window.prompt("Sand values:", text); });
    else window.prompt("Sand values:", text);
  });
  panel.appendChild(actions);

  // Keep game hotkeys and clicks from reacting to the panel.
  ["keydown", "mousedown", "pointerdown", "wheel"].forEach(function (type) {
    panel.addEventListener(type, function (event) {
      if (type === "keydown" && event.key === "`") return;
      event.stopPropagation();
    });
  });
  document.body.appendChild(panel);
}

function sync() {
  const tuning = getSandTuning();
  inputs.forEach(function (entry) {
    const value = tuning[entry.kind][entry.key];
    entry.input.value = value;
    entry.output.textContent = entry.key === "color" ? value : format(value, entry.step);
  });
}

function toggle() {
  if (!panel) build();
  panel.hidden = !panel.hidden;
  if (!panel.hidden) {
    sync();
    // Free the mouse in Battle so the sliders can be used.
    if (document.pointerLockElement) document.exitPointerLock();
  }
}

window.addEventListener("keydown", function (event) {
  if (event.key !== "`" || event.repeat) return;
  const target = event.target;
  const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA") && target.type !== "range" && target.type !== "color";
  if (typing) return;
  event.preventDefault();
  toggle();
});
