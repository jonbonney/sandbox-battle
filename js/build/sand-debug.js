import { getSandTuning, setSandTuning, resetSandTuning } from "./sand.js?v=mp36";
import {
  flagHoldSnapshot, setFlagHold, resetFlagHold, setDebugHold, debugHoldColor,
  debugTeamInfo, setDebugTeamSize, debugSpectateInfo, setDebugSpectate
} from "../battle/flag-hold.js?v=flag7";
import {
  SFX_BUSES, SFX_FOOT_MATERIALS, SFX_FOOT_MAX, SFX_FOOT_SELF, sfxMixSnapshot, setSfxMix, resetSfxMix
} from "../battle/sfx-mix.js?v=sfx5";
import { createSounds } from "../battle/sounds.js?v=foot12";
import { toonShadingOn, toonThreeOn, toonOutlinesOn, toonOutlinePlayersOn, toonOutlinePiecesOn, toonCut, toonCut2, toonInk, toonOutlineOpacity, setToonShading, setToonThreeShading, setToonOutlines, setToonOutlinePlayers, setToonOutlinePieces, setToonCut, setToonCut2, setToonInk, setToonOutlineOpacity } from "./toon.js?v=toon17";
import { grassVisible, setGrassVisible } from "./grass.js?v=grass2";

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
const RIPPLE_SLIDERS = [
  { key: "pattern", label: "Ripple pattern", min: 0, max: 2, step: 0.05 },
  { key: "drift", label: "Ripple drift", min: 0, max: 0.4, step: 0.005 },
  { key: "patternScale", label: "Pattern scale", min: 0.5, max: 16, step: 0.1 },
  { key: "rippleFreq", label: "Ripple frequency", min: 0.5, max: 24, step: 0.1 },
  { key: "warp", label: "Warp amount", min: 0, max: 2, step: 0.02 },
  { key: "warpScale", label: "Warp scale", min: 0.2, max: 8, step: 0.05 },
  { key: "bandWarp", label: "Band warp", min: 0, max: 6, step: 0.05 },
  { key: "bandSoft", label: "Band softness", min: 0.02, max: 0.5, step: 0.01 },
  { key: "grain", label: "Fine grain", min: 0, max: 1, step: 0.02 },
  { key: "grainFreq", label: "Fine grain size", min: 4, max: 80, step: 0.5 },
  { key: "angle", label: "Ripple angle", min: 0, max: 180, step: 1 }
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
  buildDisplaySection();
  buildToonSection();
  buildAmbientSection();
  buildSfxSection();
  buildFlagSection();
  buildTeamSection();
  buildMenuSection();
  buildAnimSection();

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

    const sliders = group.kind === "loose" ? SLIDERS.concat(RIPPLE_SLIDERS) : SLIDERS;
    sliders.forEach(function (s) {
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
const sfxInputs = [];
let previewSounds = null;

function sfxPlayer() {
  if (window.__sandboxSfx) return window.__sandboxSfx;
  if (!previewSounds) previewSounds = createSounds();
  return previewSounds;
}

function previewSfx(kind, material) {
  const sounds = sfxPlayer();
  if (!sounds) return;
  sounds.unlock();
  if (kind === "footsteps") sounds.footstep(material || "sand", 1);
  else if (kind === "guns") sounds.shot(1);
  else if (kind === "explosions") sounds.explode(0.7);
  else if (kind === "impacts") sounds.thunk(1);
  else if (kind === "insects") sounds.squish(1);
  else if (kind === "reloads") sounds.click();
  else if (kind === "hurt") sounds.hurt();
  else if (kind === "stingers") sounds.waveStart();
  else sounds.shot(1);
}

function addSfxRow(section, key, label, preview) {
  const row = document.createElement("label");
  row.className = "sand-debug-row sand-debug-sfx";
  row.innerHTML = "<span>" + label + '</span><input type="range" min="0" max="1.5" step="0.01"><output></output><button type="button">Play</button>';
  const input = row.querySelector("input");
  const output = row.querySelector("output");
  const button = row.querySelector("button");
  input.addEventListener("input", function () {
    setSfxMix(key, Number(input.value));
    output.textContent = Math.round(Number(input.value) * 100) + "%";
  });
  button.addEventListener("click", function (event) {
    event.preventDefault();
    preview();
  });
  sfxInputs.push({ key: key, input: input, output: output, kind: "level" });
  section.appendChild(row);
}

function addSfxDistRow(section) {
  const spec = SFX_FOOT_MAX;
  const row = document.createElement("label");
  row.className = "sand-debug-row sand-debug-sfx";
  row.innerHTML = "<span>" + spec.label + '</span><input type="range"><output></output><button type="button">Play</button>';
  const input = row.querySelector("input");
  const output = row.querySelector("output");
  const button = row.querySelector("button");
  input.min = spec.min;
  input.max = spec.max;
  input.step = spec.step;
  input.addEventListener("input", function () {
    setSfxMix(spec.key, Number(input.value));
    output.textContent = Number(input.value).toFixed(2);
  });
  button.addEventListener("click", function (event) {
    event.preventDefault();
    previewSfx("footsteps", "sand");
  });
  sfxInputs.push({ key: spec.key, input: input, output: output, kind: "dist" });
  section.appendChild(row);
}

function ambientBed(name) {
  const api = window.Sandbox && window.Sandbox.ambient;
  if (!api) return null;
  if (name === "wind") return api.wind || null;
  if (name === "toronto") return api.toronto || null;
  if (name === "traffic") return api.traffic || null;
  return api.birds || api;
}

function addAmbientRow(section, name, label, fallback) {
  const row = document.createElement("label");
  row.className = "sand-debug-row";
  row.innerHTML = "<span>" + label + '</span><input type="range" min="0" max="1.5" step="0.01"><output></output>';
  const input = row.querySelector("input");
  const output = row.querySelector("output");
  input.addEventListener("input", function () {
    const bed = ambientBed(name);
    if (bed) bed.setVolume(Number(input.value));
    output.textContent = Math.round(Number(input.value) * 100) + "%";
  });
  section.appendChild(row);
  return { name: name, input: input, output: output, fallback: fallback };
}

function buildDisplaySection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Display</h3><p class=\"sand-debug-note\">Grass draws the yard blades around the sandbox. Turn it off to compare FPS.</p>";
  panel._grass = addToonToggle(section, "Grass", function (on) { setGrassVisible(on); });
  panel.appendChild(section);
}

function syncDisplay() {
  if (!panel || !panel._grass) return;
  panel._grass.checked = grassVisible();
}

function buildToonSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Toon</h3><p class=\"sand-debug-note\">Two-tone and three-tone use smooth lighting and keep sand grain color. Outlines mark boundaries where loose sand is in front. Sand-only outlines use the cheaper pass. Player and piece outlines can be turned on separately.</p>";
  panel._toonShade = addToonToggle(section, "Two-tone shading", function (on) { setToonShading(on); syncToon(); });
  panel._toonThree = addToonToggle(section, "Three-tone shading", function (on) { setToonThreeShading(on); syncToon(); });
  panel._toonOutline = addToonToggle(section, "Outline pass", function (on) { setToonOutlines(on); });
  panel._toonOutlinePlayers = addToonToggle(section, "Outline players", function (on) { setToonOutlinePlayers(on); });
  panel._toonOutlinePieces = addToonToggle(section, "Outline building pieces", function (on) { setToonOutlinePieces(on); });
  const cutRow = document.createElement("label");
  cutRow.className = "sand-debug-row";
  cutRow.innerHTML = '<span>Threshold</span><input type="range" min="0" max="2.5" step="0.01"><output></output>';
  panel._toonCut = cutRow.querySelector("input");
  panel._toonCutOut = cutRow.querySelector("output");
  panel._toonCut.addEventListener("input", function () {
    setToonCut(Number(panel._toonCut.value));
    panel._toonCutOut.textContent = format(panel._toonCut.value, 0.01);
  });
  section.appendChild(cutRow);
  const cut2Row = document.createElement("label");
  cut2Row.className = "sand-debug-row";
  cut2Row.innerHTML = '<span>Shadow threshold</span><input type="range" min="0" max="2.5" step="0.01"><output></output>';
  panel._toonCut2 = cut2Row.querySelector("input");
  panel._toonCut2Out = cut2Row.querySelector("output");
  panel._toonCut2.addEventListener("input", function () {
    setToonCut2(Number(panel._toonCut2.value));
    panel._toonCut2Out.textContent = format(panel._toonCut2.value, 0.01);
  });
  section.appendChild(cut2Row);
  const inkRow = document.createElement("label");
  inkRow.className = "sand-debug-row";
  inkRow.innerHTML = '<span>Outline color</span><input type="color"><output></output>';
  panel._toonInk = inkRow.querySelector("input");
  panel._toonInkOut = inkRow.querySelector("output");
  panel._toonInk.addEventListener("input", function () {
    setToonInk(panel._toonInk.value);
    panel._toonInkOut.textContent = panel._toonInk.value;
  });
  section.appendChild(inkRow);
  const opacityRow = document.createElement("label");
  opacityRow.className = "sand-debug-row";
  opacityRow.innerHTML = '<span>Outline opacity</span><input type="range" min="0" max="1" step="0.01"><output></output>';
  panel._toonOpacity = opacityRow.querySelector("input");
  panel._toonOpacityOut = opacityRow.querySelector("output");
  panel._toonOpacity.addEventListener("input", function () {
    setToonOutlineOpacity(Number(panel._toonOpacity.value));
    panel._toonOpacityOut.textContent = format(panel._toonOpacity.value, 0.01);
  });
  section.appendChild(opacityRow);
  panel.appendChild(section);
}

function addToonToggle(section, label, onChange) {
  const row = document.createElement("label");
  row.className = "sand-debug-row sand-debug-check";
  row.innerHTML = "<span>" + label + '</span><input type="checkbox"><output></output>';
  const input = row.querySelector("input");
  input.addEventListener("change", function () {
    onChange(input.checked);
  });
  section.appendChild(row);
  return input;
}

function syncToon() {
  if (!panel || !panel._toonShade) return;
  panel._toonShade.checked = toonShadingOn();
  if (panel._toonThree) panel._toonThree.checked = toonThreeOn();
  panel._toonOutline.checked = toonOutlinesOn();
  if (panel._toonOutlinePlayers) panel._toonOutlinePlayers.checked = toonOutlinePlayersOn();
  if (panel._toonOutlinePieces) panel._toonOutlinePieces.checked = toonOutlinePiecesOn();
  if (panel._toonCut) {
    panel._toonCut.value = toonCut();
    panel._toonCutOut.textContent = format(toonCut(), 0.01);
  }
  if (panel._toonCut2) {
    panel._toonCut2.value = toonCut2();
    panel._toonCut2Out.textContent = format(toonCut2(), 0.01);
  }
  if (panel._toonInk) {
    panel._toonInk.value = toonInk();
    panel._toonInkOut.textContent = toonInk();
  }
  if (panel._toonOpacity) {
    panel._toonOpacity.value = toonOutlineOpacity();
    panel._toonOpacityOut.textContent = format(toonOutlineOpacity(), 0.01);
  }
}

function buildAmbientSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Ambient</h3><p class=\"sand-debug-note\">Birds, traffic, and wind loop the whole time, on the menu and in battle. Each slider is its own volume. Birds pan toward the play fort. Traffic pans toward the house.</p>";
  panel._ambientRows = [
    addAmbientRow(section, "birds", "Birds", 0.4),
    addAmbientRow(section, "toronto", "Toronto", 0.4),
    addAmbientRow(section, "traffic", "Traffic", 0.3),
    addAmbientRow(section, "wind", "Wind", 0.35)
  ];
  panel.appendChild(section);
}

function syncAmbient() {
  if (!panel || !panel._ambientRows) return;
  panel._ambientRows.forEach(function (entry) {
    const bed = ambientBed(entry.name);
    const value = bed ? bed.volume() : entry.fallback;
    entry.input.value = value;
    entry.output.textContent = Math.round(value * 100) + "%";
  });
}

function buildSfxSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>SFX mixer</h3><p class=\"sand-debug-note\">Slide a type to set its level. Play hears that type with the current mix. Footsteps fade out and stop at Max distance.</p>";
  SFX_BUSES.forEach(function (bus) {
    addSfxRow(section, bus.key, bus.label, function () {
      previewSfx(bus.key === "master" ? "guns" : bus.key);
    });
  });
  addSfxRow(section, SFX_FOOT_SELF.key, SFX_FOOT_SELF.label, function () {
    previewSfx("footsteps", "sand");
  });
  addSfxDistRow(section);
  const feet = document.createElement("p");
  feet.className = "sand-debug-note";
  feet.textContent = "Footstep materials";
  section.appendChild(feet);
  SFX_FOOT_MATERIALS.forEach(function (row) {
    addSfxRow(section, row.key, row.label, function () {
      previewSfx("footsteps", row.material);
    });
  });
  const actions = document.createElement("div");
  actions.className = "sand-debug-actions";
  actions.innerHTML = '<button type="button" data-copy-sfx>Copy mix</button><button type="button" data-reset-sfx>Reset mix</button>';
  actions.querySelector("[data-reset-sfx]").addEventListener("click", function () {
    resetSfxMix();
    syncSfx();
  });
  const copy = actions.querySelector("[data-copy-sfx]");
  copy.addEventListener("click", function () {
    const text = JSON.stringify(sfxMixSnapshot(), null, 2);
    const done = function () {
      copy.textContent = "Copied!";
      setTimeout(function () { copy.textContent = "Copy mix"; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { window.prompt("SFX mix:", text); });
    else window.prompt("SFX mix:", text);
  });
  section.appendChild(actions);
  panel.appendChild(section);
  panel._sfxSection = section;
}

function syncSfx() {
  const values = sfxMixSnapshot();
  sfxInputs.forEach(function (entry) {
    entry.input.value = values[entry.key];
    entry.output.textContent = entry.kind === "dist" ? Number(values[entry.key]).toFixed(2) : Math.round(values[entry.key] * 100) + "%";
  });
}

function buildFlagSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Flag hold</h3><p class=\"sand-debug-note\">Set Hold flag to Red or Blue. The gun goes away and the first-person flag appears. Sliders move it live. Copy flag values when the pose looks right.</p>";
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
  section.innerHTML = "<h3>Capture the flag</h3><p class=\"sand-debug-note\">Team size is how many soldiers each side fields. Extra slots are filled with bots. Spectate floats the camera free: WASD moves, Space rises, Shift lowers. E starts autocam. Close this panel and click to look around. The host sets this during a match.</p>";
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
  const spectate = document.createElement("div");
  spectate.className = "sand-debug-actions";
  spectate.innerHTML = '<button type="button" data-spectate>Spectate</button>';
  const spectateButton = spectate.querySelector("[data-spectate]");
  spectateButton.addEventListener("click", function () {
    const info = debugSpectateInfo();
    setDebugSpectate(!(info && info.on));
    syncSpectate();
  });
  section.appendChild(spectate);
  panel.appendChild(section);
  panel._teamSection = section;
  panel._teamInput = input;
  panel._teamOut = output;
  panel._spectateButton = spectateButton;
}

function buildMenuSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Menu match</h3><p class=\"sand-debug-note\">Play a 1v1 bot match on the main menu sandbox.</p>";
  const menuMatch = document.createElement("div");
  menuMatch.className = "sand-debug-actions";
  menuMatch.innerHTML = '<button type="button" data-menu-match>Play menu match</button>';
  const menuMatchButton = menuMatch.querySelector("[data-menu-match]");
  menuMatchButton.addEventListener("click", function () {
    const api = window.__sandboxBackdropMatch;
    if (!api) return;
    api.set(!api.on());
    syncMenuMatch();
  });
  section.appendChild(menuMatch);
  panel.appendChild(section);
  panel._menuSection = section;
  panel._menuMatchButton = menuMatchButton;
}

const PREVIEW_ANIMS = [
  { id: "idle", label: "Idle" },
  { id: "walk", label: "Walk" },
  { id: "run", label: "Run" },
  { id: "back", label: "Walk back" },
  { id: "left", label: "Strafe left" },
  { id: "right", label: "Strafe right" },
  { id: "diagFL", label: "Forward left" },
  { id: "diagFR", label: "Forward right" },
  { id: "diagBL", label: "Back left" },
  { id: "diagBR", label: "Back right" },
  { id: "crouch", label: "Crouch" },
  { id: "crouchWalk", label: "Crouch walk" },
  { id: "jump", label: "Jump" },
  { id: "reload", label: "Reload" }
];

function buildAnimSection() {
  const section = document.createElement("section");
  section.innerHTML = "<h3>Animations</h3><p class=\"sand-debug-note\">Play a soldier clip on the character preview.</p>";
  const grid = document.createElement("div");
  grid.className = "sand-debug-anims";
  PREVIEW_ANIMS.forEach(function (clip) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.anim = clip.id;
    button.textContent = clip.label;
    button.addEventListener("click", function () {
      const api = window.__sandboxAvatarPreview;
      if (!api || !api.setAnimation) return;
      api.setAnimation(clip.id);
      syncAnim();
    });
    grid.appendChild(button);
  });
  section.appendChild(grid);
  panel.appendChild(section);
  panel._animSection = section;
}

function currentScreen() {
  return document.body.dataset.screen || "menu";
}

function menuView() {
  const home = document.querySelector(".home");
  return (home && home.getAttribute("data-view")) || "home";
}

function characterScreen() {
  return currentScreen() === "menu" && menuView() === "character";
}

function showRelevant() {
  if (!panel) return;
  const screen = currentScreen();
  const battle = screen === "battle";
  const home = screen === "menu" && menuView() === "home";
  if (panel._flagSection) panel._flagSection.hidden = !battle;
  if (panel._teamSection) panel._teamSection.hidden = !battle;
  if (panel._menuSection) panel._menuSection.hidden = !home;
  if (panel._animSection) panel._animSection.hidden = !characterScreen();
}

function syncAnim() {
  if (!panel._animSection) return;
  const api = window.__sandboxAvatarPreview;
  const current = api && api.animation ? api.animation() : "idle";
  const ready = !!(api && api.setAnimation);
  panel._animSection.querySelectorAll("[data-anim]").forEach(function (button) {
    button.disabled = !ready;
    button.classList.toggle("on", button.dataset.anim === current);
  });
}

function syncMenuMatch() {
  if (!panel._menuMatchButton) return;
  const api = window.__sandboxBackdropMatch;
  panel._menuMatchButton.disabled = !api;
  panel._menuMatchButton.textContent = api && api.on() ? "Stop menu match" : "Play menu match";
}

function syncSpectate() {
  if (!panel._spectateButton) return;
  const info = debugSpectateInfo();
  const ready = !!(info && info.ctf && info.host);
  panel._spectateButton.disabled = !ready;
  panel._spectateButton.textContent = info && info.on ? "Stop spectating" : "Spectate";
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

let battleSyncTimer = 0;

function sync() {
  const tuning = getSandTuning();
  inputs.forEach(function (entry) {
    const value = tuning[entry.kind][entry.key];
    entry.input.value = value;
    entry.output.textContent = entry.key === "color" ? value : format(value, entry.step);
  });
  syncDisplay();
  syncToon();
  syncAmbient();
  syncSfx();
  syncFlag();
  syncTeam();
  syncSpectate();
  syncMenuMatch();
  syncAnim();
  showRelevant();
  // Battle and the menu backdrop finish loading after the screen changes.
  const waitingBattle = currentScreen() === "battle" && !debugTeamInfo();
  const waitingMenu = currentScreen() === "menu" && menuView() === "home" && !window.__sandboxBackdropMatch;
  const waitingCharacter = characterScreen() && !window.__sandboxAvatarPreview;
  if (!panel.hidden && (waitingBattle || waitingMenu || waitingCharacter) && !battleSyncTimer) {
    battleSyncTimer = setTimeout(function () {
      battleSyncTimer = 0;
      if (panel && !panel.hidden) sync();
    }, 200);
  }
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

new MutationObserver(function () {
  if (panel && !panel.hidden) sync();
}).observe(document.body, { attributes: true, attributeFilter: ["data-screen"] });
window.addEventListener("hashchange", function () {
  if (panel && !panel.hidden) sync();
});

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
