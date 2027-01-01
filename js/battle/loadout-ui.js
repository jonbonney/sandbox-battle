import { loadLook } from "../look.js?v=look9";
import { startAvatarPreview } from "../menu/avatar-preview.js?v=look137";
import { startItemPreview } from "./item-preview.js?v=load31";
import {
  LOADOUT_SLOTS,
  equipLoadout,
  itemName,
  loadLoadout,
  saveLoadout,
  slotOptions
} from "./loadout.js?v=load3";

export function mountLoadout(root, handlers) {
  const host = document.createElement("div");
  host.className = "loadout";
  host.innerHTML =
    '<div class="loadout-shade" aria-hidden="true"></div>' +
    '<div class="loadout-panel">' +
    '  <div class="loadout-main" data-loadout-main>' +
    '    <p class="loadout-eyebrow">Battle</p>' +
    '    <h2 class="loadout-title">Loadout</h2>' +
    (handlers.pause ? '    <p class="loadout-note">Takes effect next respawn</p>' : "") +
    (handlers.live ? '    <p class="loadout-timer" data-loadout-timer hidden></p>' : "") +
    '    <div class="loadout-slots" data-loadout-slots></div>' +
    '    <div class="loadout-foot">' +
    '      <button type="button" class="loadout-back" data-loadout-leave>' + (handlers.live || handlers.pause ? "‹ Cancel" : "‹ Back") + "</button>" +
    '      <button type="button" class="loadout-ready" data-loadout-ready>' + (handlers.live ? "Spawn" : handlers.pause ? "Save" : "Ready") + "</button>" +
    "    </div>" +
    "  </div>" +
    '  <div class="loadout-pick" data-loadout-pick hidden>' +
    '    <button type="button" class="loadout-back" data-loadout-back>‹ Loadout</button>' +
    '    <p class="loadout-eyebrow" data-loadout-pick-kicker>Primary</p>' +
    '    <h2 class="loadout-title" data-loadout-pick-title>Machine gun</h2>' +
    '    <button type="button" class="loadout-hero" data-loadout-hero>' +
    '      <span class="loadout-hero-stage" data-loadout-hero-stage></span>' +
    '      <span class="loadout-hero-copy">' +
    '        <span class="loadout-slot-label">Equipped</span>' +
    '        <span class="loadout-hero-name" data-loadout-hero-name>Machine gun</span>' +
    "      </span>" +
    "    </button>" +
    '    <p class="loadout-gallery-label">Other options</p>' +
    '    <div class="loadout-gallery" data-loadout-gallery></div>' +
    "  </div>" +
    "</div>" +
    '<div class="loadout-stage" data-loadout-stage></div>';
  root.appendChild(host);
  root.classList.add("is-loadout");

  const main = host.querySelector("[data-loadout-main]");
  const pick = host.querySelector("[data-loadout-pick]");
  const slotsNode = host.querySelector("[data-loadout-slots]");
  const gallery = host.querySelector("[data-loadout-gallery]");
  const stage = host.querySelector("[data-loadout-stage]");
  const heroStage = host.querySelector("[data-loadout-hero-stage]");
  const opened = loadLoadout();
  let loadout = opened;
  let look = loadLook();
  let picking = "";
  let preview = null;
  const itemViews = [];
  let heroView = null;

  function stopItems() {
    itemViews.forEach(function (view) { view.stop(); });
    itemViews.length = 0;
    if (heroView) {
      heroView.stop();
      heroView = null;
    }
  }

  function paintAvatar() {
    const next = Object.assign({}, look, { gun: loadout.primary });
    if (!preview) return;
    preview.setLook(next);
    if (preview.render) preview.render();
  }

  function slotButton(slot, compact) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "loadout-slot" + (compact ? " is-compact" : "");
    button.setAttribute("data-loadout-slot", slot.key);
    button.innerHTML =
      '<span class="loadout-slot-label">' + slot.label + "</span>" +
      '<span class="loadout-slot-stage" data-loadout-stage-item></span>' +
      '<span class="loadout-slot-name"></span>';
    button.addEventListener("click", function () { openPick(slot.key); });
    return button;
  }

  function fillSlot(button, id) {
    button.querySelector(".loadout-slot-name").textContent = itemName(id);
    const stageItem = button.querySelector("[data-loadout-stage-item]");
    itemViews.push(startItemPreview(stageItem, id));
  }

  function paintMain() {
    paintAvatar();
    stopItems();
    slotsNode.innerHTML = "";
    const primary = LOADOUT_SLOTS[0];
    const secondary = LOADOUT_SLOTS[1];
    const primaryBtn = slotButton(primary, false);
    const secondaryBtn = slotButton(secondary, false);
    slotsNode.appendChild(primaryBtn);
    slotsNode.appendChild(secondaryBtn);
    const row = document.createElement("div");
    row.className = "loadout-row";
    LOADOUT_SLOTS.slice(2).forEach(function (slot) {
      row.appendChild(slotButton(slot, true));
    });
    slotsNode.appendChild(row);
    fillSlot(primaryBtn, loadout.primary);
    fillSlot(secondaryBtn, loadout.secondary);
    LOADOUT_SLOTS.slice(2).forEach(function (slot) {
      fillSlot(row.querySelector('[data-loadout-slot="' + slot.key + '"]'), loadout[slot.key]);
    });
  }

  function paintPick() {
    stopItems();
    const slot = LOADOUT_SLOTS.find(function (entry) { return entry.key === picking; });
    const equipped = loadout[picking];
    host.querySelector("[data-loadout-pick-kicker]").textContent = slot.label;
    host.querySelector("[data-loadout-pick-title]").textContent = itemName(equipped);
    host.querySelector("[data-loadout-hero-name]").textContent = itemName(equipped);
    heroView = startItemPreview(heroStage, equipped);
    gallery.innerHTML = "";
    const others = slotOptions(picking).filter(function (id) { return id !== equipped; });
    if (!others.length) {
      const empty = document.createElement("p");
      empty.className = "loadout-empty";
      empty.textContent = "No other " + slot.label.toLowerCase() + " options yet.";
      gallery.appendChild(empty);
    } else {
      others.forEach(function (id) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "loadout-choice";
        button.innerHTML =
          '<span class="loadout-slot-stage" data-loadout-stage-item></span>' +
          '<span class="loadout-slot-name">' + itemName(id) + "</span>";
        button.addEventListener("click", function () {
          loadout = equipLoadout(loadout, picking, id);
          closePick();
        });
        gallery.appendChild(button);
        itemViews.push(startItemPreview(button.querySelector("[data-loadout-stage-item]"), id));
      });
    }
  }

  function openPick(key) {
    picking = key;
    main.hidden = true;
    pick.hidden = false;
    paintPick();
  }

  function closePick() {
    picking = "";
    pick.hidden = true;
    main.hidden = false;
    paintMain();
  }

  function leaveLoadout() {
    if (handlers.live || handlers.pause) saveLoadout(opened);
    if (handlers.onBack) handlers.onBack();
  }

  function onKey(event) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (picking) closePick();
    else leaveLoadout();
  }

  host.querySelector("[data-loadout-back]").addEventListener("click", closePick);
  host.querySelector("[data-loadout-leave]").addEventListener("click", leaveLoadout);
  host.querySelector("[data-loadout-ready]").addEventListener("click", function () {
    saveLoadout(loadout);
    if (handlers.onReady) handlers.onReady(loadout);
  });
  document.addEventListener("keydown", onKey);

  preview = startAvatarPreview(stage, Object.assign({}, look, { gun: loadout.primary }), { spin: false, drag: false, rest: -0.28, anchor: 2 / 3, preserveDrawingBuffer: true });
  paintMain();

  return {
    setTimer: function (text) {
      const node = host.querySelector("[data-loadout-timer]");
      if (!node) return;
      node.hidden = !text;
      node.textContent = text || "";
    },
    stop: function () {
      document.removeEventListener("keydown", onKey);
      stopItems();
      if (preview) preview.stop();
      preview = null;
      host.remove();
      root.classList.remove("is-loadout");
    }
  };
}
