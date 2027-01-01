import { PACKS, HOTBAR_KEYS, HOTBAR_SIZE, itemById, unlockedItems, unlockedPacks, loadHotbar, saveHotbar } from "./packs.js?v=pk13";

// Pictures for items that don't have a CSS-drawn hotbar icon.
const ICONS = {
  "dungeon-wall": '<path d="M2 26V9h4V4h5v5h3V4h4v5h3V4h5v5h4v17z" fill="#a7a9b3"/><path d="M2 22h28v4H2z" fill="#7f828e"/><rect x="9" y="12" width="2.5" height="6" fill="#2b2c33"/><rect x="20.5" y="12" width="2.5" height="6" fill="#2b2c33"/>',
  "dungeon-gate": '<path d="M2 26V7h4V3h4v4h4V3h4v4h4V3h4v4h4v19h-9v-8a5 5 0 0 0-10 0v8z" fill="#a7a9b3"/><path d="M13.5 13.5v3M16 13v3.5M18.5 13.5v3" stroke="#3c3f47" stroke-width="1.4"/><rect x="4" y="10" width="4" height="10" fill="#c8342b"/><rect x="24" y="10" width="4" height="10" fill="#c8342b"/>',
  "dungeon-stairs": '<path d="M3 26v-4h5v-4h5v-4h5v-4h5V6h6v20z" fill="#a7a9b3"/><path d="M3 22h5v-4h5v-4h5v-4h5V6" fill="none" stroke="#7f828e" stroke-width="1.5"/>',
  "dungeon-cell": '<rect x="4" y="7" width="24" height="19" fill="#3c3f47" opacity=".18"/><path d="M7.5 7v19M11.5 7v19M15.5 7v19M19.5 7v19M23.5 7v19" stroke="#3c3f47" stroke-width="2"/><rect x="3" y="3" width="26" height="4" fill="#7f828e"/><path d="M4 7v19M28 7v19" stroke="#a7a9b3" stroke-width="3"/>',
  "dungeon-torch": '<rect x="13" y="13" width="6" height="13" fill="#a7a9b3"/><rect x="11" y="10" width="10" height="3" fill="#7f828e"/><path d="M16 1c3 4 5 6 3 9h-6c-2-3 0-5 3-9z" fill="#ff9a2e"/><path d="M16 5c1.5 2 2 3 1 5h-2c-1-2-.5-3 1-5z" fill="#fff1a8"/>',
  "dungeon-throne": '<rect x="9" y="2" width="14" height="19" fill="#a7a9b3"/><rect x="11" y="5" width="10" height="12" fill="#c8342b"/><rect x="6" y="16" width="20" height="5" fill="#7f828e"/><rect x="8" y="21" width="16" height="5" fill="#a7a9b3"/><rect x="8" y="0" width="3" height="3" fill="#e2b23c"/><rect x="21" y="0" width="3" height="3" fill="#e2b23c"/>',
  "dungeon-chest": '<rect x="4" y="12" width="24" height="14" rx="1" fill="#93602f"/><path d="M4 12c0-5 3-7 12-7s12 2 12 7z" fill="#7a4c25"/><rect x="8" y="6" width="3" height="20" fill="#e2b23c"/><rect x="21" y="6" width="3" height="20" fill="#e2b23c"/><rect x="14" y="11" width="4" height="5" rx="1" fill="#e2b23c"/>',

  "western-saloon": '<path d="M3 26V6h7V2h12v4h7v20z" fill="#b5532f"/><rect x="7" y="4" width="18" height="3.2" fill="#2f2218"/><rect x="9" y="5" width="14" height="1.2" fill="#f2c14e"/><rect x="1" y="16" width="30" height="2" fill="#6b4a2e"/><rect x="12.5" y="18" width="7" height="8" fill="#3a2a1c"/><path d="M13 19h2.8v5H13zM16.2 19H19v5h-2.8z" fill="#d9a66b"/><rect x="5" y="9" width="5" height="4" fill="#33404a"/><rect x="22" y="9" width="5" height="4" fill="#33404a"/><rect x="5" y="18.5" width="5" height="4" fill="#33404a"/><rect x="22" y="18.5" width="5" height="4" fill="#33404a"/>',
  "western-tower": '<path d="M16 1 6 7h20z" fill="#6b4a2e"/><rect x="7" y="7" width="18" height="9" rx="2" fill="#d9a66b"/><path d="M7 9.5h18M7 13.5h18" stroke="#3c3f47" stroke-width="1.2"/><path d="M9 16 7 27M23 16l2 11M10 20h12M9 24h14" stroke="#6b4423" stroke-width="1.8"/>',
  "western-cactus": '<path d="M13 27V7a3 3 0 0 1 6 0v20z" fill="#4f9a3c"/><path d="M13 17H9a2.5 2.5 0 0 1-2.5-2.5V10a2 2 0 0 1 4 0v4H13zM19 14h3v-2.5a2 2 0 0 1 4 0V16a2.5 2.5 0 0 1-2.5 2.5H19z" fill="#4f9a3c"/><circle cx="16" cy="3.6" r="1.8" fill="#f27fa5"/>',
  "western-wagon": '<path d="M4 18V12C4 6 9 4 16 4s12 2 12 8v6z" fill="#efe6cf"/><path d="M10 5v13M16 4v14M22 5v13" stroke="#cfc3a4" stroke-width="1"/><rect x="3" y="16" width="26" height="5" fill="#b5532f"/><circle cx="8" cy="23" r="4" fill="none" stroke="#6b4423" stroke-width="1.8"/><circle cx="24" cy="23" r="4" fill="none" stroke="#6b4423" stroke-width="1.8"/>',
  "western-hay": '<rect x="2" y="15" width="13.5" height="11" fill="#e3c25a"/><rect x="16.5" y="15" width="13.5" height="11" fill="#e3c25a"/><rect x="9" y="4" width="14" height="11" fill="#ecd07a"/><path d="M6 15v11M11.5 15v11M20.5 15v11M26 15v11M13 4v11M19 4v11" stroke="#9b7a3a" stroke-width="1"/>',
  "western-fence": '<path d="M4 6v20M16 6v20M28 6v20" stroke="#6b4423" stroke-width="3"/><path d="M2 12h28M2 19h28" stroke="#d9a66b" stroke-width="2.6"/>',
  "western-sheriff": '<rect x="4" y="6" width="24" height="20" fill="#e0c29a"/><rect x="7" y="2" width="18" height="6" fill="#2f2218"/><path d="m16 2.6 1 2.2 2.3.2-1.8 1.5.6 2.3-2.1-1.3-2.1 1.3.6-2.3-1.8-1.5 2.3-.2z" fill="#f2c14e"/><rect x="7" y="16" width="7" height="10" fill="#3a2a1c"/><rect x="18" y="9" width="7" height="5" fill="#33404a"/><rect x="18" y="16" width="7" height="5" fill="#33404a"/><path d="M19.8 16v5M21.5 16v5M23.2 16v5" stroke="#3c3f47" stroke-width="1"/>',
  "western-store": '<rect x="3" y="8" width="26" height="18" fill="#6f8fb0"/><rect x="5" y="2" width="22" height="6" fill="#d9a66b"/><rect x="8" y="3.4" width="16" height="2.6" fill="#2f2218"/><path d="M3 14h26l-2 3.4H5z" fill="#e5483b"/><path d="M7 14 6.4 17.4M13 14v3.4M19 14v3.4M25 14l.6 3.4" stroke="#f4f1e8" stroke-width="2.2"/><rect x="13" y="18" width="6" height="8" fill="#3a2a1c"/><rect x="6" y="9" width="5" height="3.5" fill="#33404a"/><rect x="21" y="9" width="5" height="3.5" fill="#33404a"/>',
  "western-bank": '<rect x="4" y="7" width="24" height="18" fill="#9c4a35"/><rect x="2" y="4" width="28" height="3.4" fill="#a7a9b3"/><rect x="10" y="1.4" width="12" height="2.8" fill="#a7a9b3"/><rect x="9" y="9" width="14" height="2.4" fill="#e2b23c"/><rect x="8" y="8" width="3" height="17" fill="#c9cbd3"/><rect x="21" y="8" width="3" height="17" fill="#c9cbd3"/><rect x="13" y="16" width="6" height="9" fill="#3a2a1c"/><rect x="2" y="25" width="28" height="2" fill="#a7a9b3"/>',
  "western-chapel": '<path d="M3 26V13l13-8 13 8v13z" fill="#f4f1e8"/><path d="M1 14 16 4l15 10" fill="none" stroke="#6b4a2e" stroke-width="2.2"/><rect x="12.5" y="5" width="7" height="8" fill="#f4f1e8"/><path d="M11.5 5.4 16 1.2l4.5 4.2z" fill="#6b4a2e"/><rect x="13.5" y="18" width="5" height="8" fill="#6b4423"/><rect x="6" y="15" width="3" height="5" fill="#33404a"/><rect x="23" y="15" width="3" height="5" fill="#33404a"/><rect x="6" y="21" width="3" height="4" fill="#33404a"/><rect x="23" y="21" width="3" height="4" fill="#33404a"/>',
  "western-mine": '<path d="M1 27 6 9l6-5 7 3 6-2 6 22z" fill="#a07b58"/><path d="M10 27V15a6 6 0 0 1 12 0v12z" fill="#1d1712"/><path d="M9 27V13h14v14" fill="none" stroke="#6b4423" stroke-width="2.2"/><path d="M13 27l1-8M19 27l-1-8M12 25h8M12.6 22h6.8" stroke="#3c3f47" stroke-width="1"/>',

  "space-saucer": '<path d="M10 27 14 15h4l4 12z" fill="#7dff6a" opacity=".35"/><path d="M10 9a6 6 0 0 1 12 0z" fill="#8fe3ff"/><circle cx="16" cy="7.5" r="1.8" fill="#62d64f"/><ellipse cx="16" cy="11.5" rx="14" ry="3.6" fill="#c9d1dc"/><path d="M3 11.5h26" stroke="#5dff4a" stroke-width="1.2"/><circle cx="7" cy="12.5" r="1" fill="#ffe066"/><circle cx="16" cy="13.6" r="1" fill="#ffe066"/><circle cx="25" cy="12.5" r="1" fill="#ffe066"/>',
  "space-rocket": '<path d="M16 1c4 3 5 7 5 11v11H11V12c0-4 1-8 5-11z" fill="#eef2f6"/><path d="M16 1c2.6 2 3.9 4.4 4.5 7h-9C12.1 5.4 13.4 3 16 1z" fill="#e5483b"/><circle cx="16" cy="13" r="2.4" fill="#6fdcff"/><path d="M11 17 6 24h5zM21 17l5 7h-5z" fill="#e5483b"/><rect x="4" y="24" width="24" height="3" fill="#4a5059"/>',
  "space-dome": '<path d="M3 25a13 13 0 0 1 26 0z" fill="#eef2f6"/><path d="M3.6 22h24.8" stroke="#5dff4a" stroke-width="1.6"/><rect x="12" y="17" width="8" height="8" fill="#9aa3ad"/><rect x="14" y="18.5" width="4" height="5" fill="#6fdcff"/><path d="M16 12V4" stroke="#9aa3ad" stroke-width="1.2"/><circle cx="16" cy="3.5" r="1.6" fill="#ffe066"/>',
  "space-dish": '<path d="M5 6c4 10 14 14 22 10z" fill="#c9d1dc"/><path d="M16 11 24 4" stroke="#9aa3ad" stroke-width="1.4"/><circle cx="24.5" cy="3.5" r="2" fill="#7dff6a"/><path d="M16 14v9" stroke="#9aa3ad" stroke-width="2.5"/><rect x="10" y="23" width="12" height="4" fill="#4a5059"/>',
  "space-turret": '<rect x="7" y="21" width="18" height="6" rx="3" fill="#4a5059"/><rect x="9" y="11" width="14" height="10" fill="#7c4dd6"/><path d="M12 11a4 4 0 0 1 8 0z" fill="#8fe3ff"/><rect x="21" y="14" width="7" height="3" fill="#9aa3ad"/><circle cx="29" cy="15.5" r="2.4" fill="#7dff6a"/>',
  "space-rocks": '<ellipse cx="11" cy="22" rx="9" ry="5.5" fill="#b9b4c7"/><ellipse cx="23" cy="23" rx="7" ry="4" fill="#8f89a3"/><path d="M9 18 7 7l5 10zM13 17l3-12 1 12z" fill="#7dff6a"/><path d="M22 20l3-10 1 10z" fill="#c08bff"/>',
  "space-pods": '<ellipse cx="10" cy="15" rx="6" ry="9" fill="#86ff73" opacity=".85"/><ellipse cx="10" cy="15" rx="2.5" ry="4" fill="#1f4a1a"/><ellipse cx="23" cy="18" rx="5" ry="7" fill="#86ff73" opacity=".85"/><ellipse cx="23" cy="18" rx="2" ry="3" fill="#1f4a1a"/><rect x="3" y="24" width="14" height="3" rx="1" fill="#4a5059"/><rect x="17" y="24" width="12" height="3" rx="1" fill="#4a5059"/>',

  "army-sandbags": '<g fill="#c9b27a" stroke="#a8925c" stroke-width=".8"><rect x="1" y="20" width="10" height="6" rx="3"/><rect x="11" y="20" width="10" height="6" rx="3"/><rect x="21" y="20" width="10" height="6" rx="3"/><rect x="6" y="14" width="10" height="6" rx="3"/><rect x="16" y="14" width="10" height="6" rx="3"/><rect x="1" y="8" width="10" height="6" rx="3"/><rect x="11" y="8" width="10" height="6" rx="3"/><rect x="21" y="8" width="10" height="6" rx="3"/></g>',
  "army-tower": '<rect x="5" y="1" width="22" height="3" fill="#4a6630"/><path d="M7 4v8M25 4v8" stroke="#5f7f3a" stroke-width="1.5"/><rect x="5" y="9" width="22" height="5" fill="#5f7f3a"/><path d="M8 14 7 27M24 14l1 13M8 16l16 9M24 16 8 25" stroke="#5f7f3a" stroke-width="1.6"/><path d="M14 14v13M18 14v13M14 18h4M14 22h4M14 26h4" stroke="#4a6630" stroke-width="1.2"/>',
  "army-bunker": '<rect x="2" y="11" width="28" height="4" fill="#6f7464"/><rect x="3" y="14" width="26" height="13" fill="#8d927c"/><rect x="13" y="18.2" width="6" height="8.8" fill="#2a241c"/><ellipse cx="7.2" cy="11.1" rx="4.3" ry="2.2" fill="#c9b27a"/><ellipse cx="13.6" cy="10.6" rx="4.3" ry="2.2" fill="#c9b27a"/><ellipse cx="20.2" cy="11.1" rx="4.3" ry="2.2" fill="#c9b27a"/><ellipse cx="10.4" cy="8.8" rx="4" ry="2" fill="#c9b27a"/><ellipse cx="17" cy="8.8" rx="4" ry="2" fill="#c9b27a"/>',
  "army-wire": '<path d="M4 8v18M16 8v18M28 8v18" stroke="#4a5059" stroke-width="1.6"/><g fill="none" stroke="#8a8f96" stroke-width="1.1"><circle cx="6" cy="18" r="6"/><circle cx="11" cy="18" r="6"/><circle cx="16" cy="18" r="6"/><circle cx="21" cy="18" r="6"/><circle cx="26" cy="18" r="6"/></g>',
  "army-hedgehog": '<path d="M5 26 27 6M27 26 5 6M16 3v24" stroke="#6e5a4a" stroke-width="3.4" stroke-linecap="square"/>',
  "army-tent": '<path d="M16 4 2 26h28z" fill="#7d8a4c"/><path d="M16 12 10 26h12z" fill="#1d1712"/><path d="M16 4v-3" stroke="#6b4423" stroke-width="1.4"/>',
  "army-jeep": '<path d="M3 21v-6h6l3-6h2l-1 6h16v6z" fill="#5f7f3a"/><path d="M12 9l-2 6" stroke="#4a6630" stroke-width="1.4"/><circle cx="9" cy="22" r="4" fill="#2a2a2a"/><circle cx="24" cy="22" r="4" fill="#2a2a2a"/><path d="M21 16.2l.6 1.6h1.7l-1.4 1 .5 1.6-1.4-1-1.4 1 .5-1.6-1.4-1h1.7z" fill="#f4f1e8"/><circle cx="30" cy="16.5" r="1.2" fill="#ffe066"/>'
};

function escape(text) {
  return String(text).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c];
  });
}

export function iconHtml(id) {
  if (ICONS[id]) return '<span class="hotbar-icon is-svg" aria-hidden="true"><svg viewBox="0 0 32 28">' + ICONS[id] + "</svg></span>";
  return '<span class="hotbar-icon ' + escape(id) + '" aria-hidden="true"></span>';
}

// The build hotbar (ten slots on keys 1–0) and the inventory (I) for filling it
// from every unlocked pack. options: root, tools, canvas, onPause(paused).
export function createInventory(options) {
  const root = options.root;
  const tools = options.tools;
  const canvas = options.canvas;
  const bar = root.querySelector("[data-hotbar]");
  const panel = root.querySelector("[data-inventory]");
  const panelBar = root.querySelector("[data-inventory-hotbar]");
  const panelPacks = root.querySelector("[data-inventory-packs]");
  const closeButton = root.querySelector("[data-inventory-close]");
  let slots = loadHotbar();
  let selected = -1;
  let equipped = null;
  let blocked = false;

  function isOpen() {
    return !panel.hidden;
  }

  function firstEmpty() {
    return slots.indexOf(null);
  }

  function store() {
    saveHotbar(slots);
    if (equipped && slots.indexOf(equipped) < 0) tools.setActive(null);
    renderBar();
    renderPanel();
  }

  // Put an item in a slot; if it's already on the hotbar the two slots swap.
  function equip(id, slot) {
    if (slot < 0 || slot >= HOTBAR_SIZE) return;
    const from = slots.indexOf(id);
    if (from === slot) return;
    if (from >= 0) slots[from] = slots[slot];
    slots[slot] = id;
    selected = firstEmpty();
    store();
  }

  function swap(a, b) {
    const t = slots[a];
    slots[a] = slots[b];
    slots[b] = t;
    selected = -1;
    store();
  }

  function clear(slot) {
    slots[slot] = null;
    selected = slot;
    store();
  }

  function slotHtml(id, i, extra) {
    const item = id ? itemById(id) : null;
    const key = '<span class="hotbar-key">' + HOTBAR_KEYS[i] + "</span>";
    if (!item) return key + '<span class="hotbar-empty" aria-hidden="true">+</span><span class="hotbar-name">Empty</span>' + (extra || "");
    return key + iconHtml(id) + '<span class="hotbar-name">' + escape(item.name) + "</span>" + (extra || "");
  }

  function renderBar() {
    bar.innerHTML = slots.map(function (id, i) {
      return '<button type="button" class="hotbar-slot' + (id ? "" : " is-empty") + '" data-slot="' + i + '" aria-pressed="false"' +
        (id ? "" : ' title="Empty slot · open the inventory (I) to fill it"') + ">" + slotHtml(id, i) + "</button>";
    }).join("");
    equipped = undefined;
    sync();
  }

  function renderPanel() {
    if (!isOpen()) return;
    panelBar.innerHTML = slots.map(function (id, i) {
      const clearButton = id ? '<span class="inventory-clear" data-clear="' + i + '" role="button" aria-label="Empty slot ' + HOTBAR_KEYS[i] + '" title="Empty this slot">×</span>' : "";
      return '<button type="button" class="hotbar-slot inventory-slot' + (id ? "" : " is-empty") + (i === selected ? " is-selected" : "") +
        '" data-inv-slot="' + i + '"' + (id ? ' draggable="true"' : "") + ' aria-pressed="' + (i === selected) + '">' + slotHtml(id, i, clearButton) + "</button>";
    }).join("");
    const packs = unlockedPacks();
    const items = unlockedItems();
    panelPacks.innerHTML = PACKS.map(function (pack) {
      const open = packs.indexOf(pack.id) >= 0;
      const list = items.filter(function (item) { return item.pack === pack.id; });
      return '<section class="inventory-pack' + (open ? "" : " is-locked") + '">' +
        '<header><h3>' + escape(pack.name) + '</h3><span class="inventory-badge">' + (open ? "Unlocked" : "Locked") + "</span></header>" +
        '<p class="inventory-blurb">' + escape(pack.blurb) + "</p>" +
        '<div class="inventory-items">' + list.map(function (item) {
          const at = slots.indexOf(item.id);
          return '<button type="button" class="inventory-item' + (at >= 0 ? " is-equipped" : "") + '" data-item="' + item.id + '" draggable="true"' +
            ' title="' + (at >= 0 ? "On the hotbar (" + HOTBAR_KEYS[at] + ")" : "Add to the hotbar") + '">' +
            (at >= 0 ? '<span class="inventory-key">' + HOTBAR_KEYS[at] + "</span>" : "") +
            iconHtml(item.id) + '<span class="hotbar-name">' + escape(item.name) + "</span></button>";
        }).join("") + "</div></section>";
    }).join("");
  }

  // Keep the pressed slot in step with the tool in hand.
  function sync() {
    const now = tools.equippedName();
    if (now === equipped) return;
    equipped = now;
    Array.prototype.forEach.call(bar.querySelectorAll("[data-slot]"), function (button) {
      button.setAttribute("aria-pressed", slots[+button.dataset.slot] && slots[+button.dataset.slot] === now ? "true" : "false");
    });
  }

  function open(slot) {
    if (isOpen()) return;
    panel.hidden = false;
    selected = Number.isInteger(slot) ? slot : firstEmpty();
    tools.setActive(null);
    options.onPause(true);
    renderPanel();
    if (closeButton) closeButton.focus({ focusVisible: false });
  }

  function close() {
    if (!isOpen()) return false;
    panel.hidden = true;
    selected = -1;
    options.onPause(false);
    canvas.focus();
    return true;
  }

  function useSlot(i) {
    const id = slots[i];
    if (id) tools.toggle(id);
    else open(i);
    canvas.focus();
  }

  function onBarClick(event) {
    const button = event.target.closest("[data-slot]");
    if (button && !blocked) useSlot(+button.dataset.slot);
  }

  function onPanelClick(event) {
    const clearButton = event.target.closest("[data-clear]");
    if (clearButton) {
      clear(+clearButton.dataset.clear);
      return;
    }
    const slot = event.target.closest("[data-inv-slot]");
    if (slot) {
      const i = +slot.dataset.invSlot;
      selected = selected === i ? -1 : i;
      renderPanel();
      return;
    }
    const item = event.target.closest("[data-item]");
    if (item) {
      const target = selected >= 0 ? selected : firstEmpty();
      if (target < 0) {
        panelBar.classList.add("is-full");
        setTimeout(function () { panelBar.classList.remove("is-full"); }, 600);
        return;
      }
      equip(item.dataset.item, target);
    }
  }

  // Drag a toy (or a filled slot) onto a slot; drop a slot anywhere else to empty it.
  let dragging = null;
  function onDragStart(event) {
    const item = event.target.closest("[data-item]");
    const slot = event.target.closest("[data-inv-slot]");
    if (item) dragging = { item: item.dataset.item };
    else if (slot && slots[+slot.dataset.invSlot]) dragging = { slot: +slot.dataset.invSlot };
    else return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", dragging.item || String(dragging.slot));
  }

  function onDragOver(event) {
    if (!dragging) return;
    event.preventDefault();
    const slot = event.target.closest("[data-inv-slot]");
    Array.prototype.forEach.call(panelBar.querySelectorAll(".is-drop"), function (node) {
      if (node !== slot) node.classList.remove("is-drop");
    });
    if (slot) slot.classList.add("is-drop");
  }

  function onDrop(event) {
    if (!dragging) return;
    event.preventDefault();
    const slot = event.target.closest("[data-inv-slot]");
    const drag = dragging;
    dragging = null;
    if (slot) {
      const to = +slot.dataset.invSlot;
      if (drag.item) equip(drag.item, to);
      else if (drag.slot !== to) swap(drag.slot, to);
      else renderPanel();
    } else if (drag.slot !== undefined) {
      clear(drag.slot);
    }
  }

  function onDragEnd() {
    dragging = null;
    Array.prototype.forEach.call(panelBar.querySelectorAll(".is-drop"), function (node) { node.classList.remove("is-drop"); });
  }

  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === "i" && !event.repeat) {
      if (isOpen()) close();
      else if (!blocked) open();
      else return;
      event.preventDefault();
      return;
    }
    if (blocked || isOpen() || event.repeat) return;
    const digit = /^Digit(\d)$/.exec(event.code);
    if (!digit) return;
    const i = HOTBAR_KEYS.indexOf(digit[1]);
    if (i < 0) return;
    event.preventDefault();
    if (slots[i]) tools.toggle(slots[i]);
  }

  bar.addEventListener("click", onBarClick);
  panel.addEventListener("click", onPanelClick);
  panel.addEventListener("dragstart", onDragStart);
  panel.addEventListener("dragover", onDragOver);
  panel.addEventListener("drop", onDrop);
  panel.addEventListener("dragend", onDragEnd);
  if (closeButton) closeButton.addEventListener("click", close);
  window.addEventListener("keydown", onKey);
  renderBar();

  return {
    isOpen: isOpen,
    open: open,
    close: close,
    sync: sync,
    // The pause menu is up: no picking tools or opening the inventory.
    setBlocked: function (next) { blocked = !!next; },
    // How to use what's in hand, with the key that puts it away.
    hint: function () {
      const id = tools.equippedName();
      const item = id ? itemById(id) : null;
      if (!item) return null;
      const at = slots.indexOf(id);
      return item.name + " ready · " + item.hint + (at >= 0 ? " · " + HOTBAR_KEYS[at] + " put away" : "");
    },
    dispose: function () {
      bar.removeEventListener("click", onBarClick);
      panel.removeEventListener("click", onPanelClick);
      panel.removeEventListener("dragstart", onDragStart);
      panel.removeEventListener("dragover", onDragOver);
      panel.removeEventListener("drop", onDrop);
      panel.removeEventListener("dragend", onDragEnd);
      if (closeButton) closeButton.removeEventListener("click", close);
      window.removeEventListener("keydown", onKey);
    }
  };
}
