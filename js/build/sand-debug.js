import { getSandTuning, setSandTuning, resetSandTuning } from "./sand.js?v=mp31";
import {
  flagHoldSnapshot, setFlagHold, resetFlagHold, setDebugHold, debugHoldColor,
  debugTeamInfo, setDebugTeamSize
} from "../battle/flag-hold.js?v=flag5";

const FLAG_SLIDERS = [
  { key: "x", label: "Position X", min: -0.8, max: 0.8, step: 0.005 },
  { key: "y", label: "Position Y", min: -0.8, max: 0.4, step: 0.005 },
  { key: "z", label: "Distance", min: -0.9, max: -0.12, step: 0.005 },
  { key: "rotX", label: "Tilt X", min: -1.6, max: 1.6, step: 0.01 },
  { key: "rotY", label: "Turn Y", min: -3.14, max: 3.14, step: 0.01 },
  { key: "rotZ", label: "Angle Z", min: -3.14, max: 3.14, step: 0.01 },
  { key: "scale", label: "Scale", min: 2, max: 16, step: 0.1 },
  { key: "clothYaw", label: "Cloth turn", min: -3.14, max: 3.14, step: 0.01 }
];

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
  document.querySelectorAll(".sand-debug").forEach(function (node) { node.remove(); });
  panel = document.createElement("div");
  panel.className = "sand-debug";
  panel.hidden = true;
  panel.innerHTML = '<div class="sand-debug-head"><strong>Debug</strong><span>` to close</span></div>';
  buildFlagSection();
  buildTeamSection();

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

  const sandHead = document.createElement("h3");
  sandHead.textContent = "Sand";
  panel.appendChild(sandHead);

  const actions = document.createElement("div");
  actions.className = "sand-debug-actions";
  actions.innerHTML = '<button type="button" data-copy>Copy sand values</button><button type="button" data-reset>Reset sand</button>';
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

const flagInputs = [];

function buildFlagSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Flag hold</h3><p class=\"sand-debug-note\">Start a battle, then set Hold flag to Red or Blue. The gun goes away and the first-person flag appears. Sliders move it live. Copy flag values when the pose looks right.</p>";
  const holdRow = document.createElement("label");
  holdRow.className = "sand-debug-row";
  holdRow.innerHTML = '<span>Hold flag</span><select><option value="">Off</option><option value="#e5483b">Red</option><option value="#3f7de0">Blue</option></select><output></output>';
  const holdSelect = holdRow.querySelector("select");
  holdSelect.addEventListener("change", function () {
    setDebugHold(holdSelect.value);
  });
  section.appendChild(holdRow);

  FLAG_SLIDERS.forEach(function (s) {
    const row = document.createElement("label");
    row.className = "sand-debug-row";
    row.innerHTML = "<span>" + s.label + '</span><input type="range"><output></output>';
    const input = row.querySelector("input");
    const output = row.querySelector("output");
    input.min = s.min;
    input.max = s.max;
    input.step = s.step;
    input.addEventListener("input", function () {
      setFlagHold(s.key, Number(input.value));
      output.textContent = format(input.value, s.step);
    });
    flagInputs.push({ key: s.key, input: input, output: output, step: s.step });
    section.appendChild(row);
  });

  const actions = document.createElement("div");
  actions.className = "sand-debug-actions";
  actions.innerHTML = '<button type="button" data-copy-flag>Copy flag values</button><button type="button" data-reset-flag>Reset flag</button>';
  actions.querySelector("[data-reset-flag]").addEventListener("click", function () {
    resetFlagHold();
    syncFlag();
  });
  const copy = actions.querySelector("[data-copy-flag]");
  copy.addEventListener("click", function () {
    const text = JSON.stringify(flagHoldSnapshot(), null, 2);
    const done = function () {
      copy.textContent = "Copied!";
      setTimeout(function () { copy.textContent = "Copy flag values"; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { window.prompt("Flag hold values:", text); });
    else window.prompt("Flag hold values:", text);
  });
  section.appendChild(actions);
  panel.appendChild(section);
  section._holdSelect = holdSelect;
  panel._flagSection = section;
}

function buildTeamSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Capture the flag</h3><p class=\"sand-debug-note\">Team size is how many soldiers each side fields. Extra slots are filled with bots. The host sets this during a match.</p>";
  const row = document.createElement("label");
  row.className = "sand-debug-row";
  row.innerHTML = '<span>Team size</span><input type="number" min="1" max="50" step="1"><output></output>';
  const input = row.querySelector("input");
  const output = row.querySelector("output");
  input.addEventListener("change", function () {
    const applied = setDebugTeamSize(input.value);
    if (applied != null) input.value = applied;
    output.textContent = applied == null ? "" : String(applied);
  });
  section.appendChild(row);
  panel.appendChild(section);
  panel._teamInput = input;
  panel._teamOut = output;
}

function syncTeam() {
  if (!panel._teamInput) return;
  const info = debugTeamInfo();
  const ready = !!(info && info.ctf && info.host);
  panel._teamInput.disabled = !ready;
  panel._teamInput.value = info && info.ctf ? info.size : 1;
  panel._teamOut.textContent = ready ? String(info.size) : info && info.ctf ? "Host" : "CTF";
}

function syncFlag() {
  const values = flagHoldSnapshot();
  flagInputs.forEach(function (entry) {
    entry.input.value = values[entry.key];
    entry.output.textContent = format(values[entry.key], entry.step);
  });
  if (panel._flagSection) panel._flagSection._holdSelect.value = debugHoldColor();
}

function sync() {
  const tuning = getSandTuning();
  inputs.forEach(function (entry) {
    const value = tuning[entry.kind][entry.key];
    entry.input.value = value;
    entry.output.textContent = entry.key === "color" ? value : format(value, entry.step);
  });
  syncFlag();
  syncTeam();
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

// One panel and one ` handler, even if an older cached module also loaded.
if (window.__sandboxDebugToggle) window.removeEventListener("keydown", window.__sandboxDebugToggle);
window.__sandboxDebugToggle = function (event) {
  if (event.key !== "`" || event.repeat) return;
  const target = event.target;
  const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA") && target.type !== "range" && target.type !== "color" && target.type !== "number";
  if (typing) return;
  event.preventDefault();
  toggle();
};
window.addEventListener("keydown", window.__sandboxDebugToggle);
