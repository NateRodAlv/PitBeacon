import { config, registry, renderer, renderLayout, stateManager } from "./context.js";
import { displayMessage } from "../core/notifications.js";
import { DEFAULT_LAYOUT } from "../../config.js";
import { getCustomColors } from "./customColors.js";
import {
  getCardAppearance,
  normalizeCardAppearance,
  saveCardAppearance,
} from "./cardAppearance.js";
import {
  getCardSettingValues,
  getCardSettingsDefinition,
  renderCardSettingsControls,
} from "./cardSettings.js";
import {
  closeFloatingModals,
  openFloatingModal,
} from "../ui/floatingModal.js";
import { icon } from "../lib/icons.js";
import {
  saveCurrentAsProfile,
  saveActiveProfileLayout,
  switchToProfile,
  deleteLayoutProfile,
} from "./profiles.js";
import {
  findOpenPosition,
  getOverlappingCardIds,
  resolveCardMove,
} from "./layoutPlacement.js";

// Layout editor

// Layout editor state
let layoutEditorState = {
  modal: null,
  shell: null,
  cancelPointer: null,
};

export function openLayoutEditor() {
  const modal = document.getElementById("layoutEditorModal");
  const header = document.getElementById("header");
  if (!modal || !header || layoutEditorState.modal) return;
  // Clear existing content
  closeFloatingModals(modal);
  modal.innerHTML = "";
  modal.classList.add("active");
  header.classList.add("layout-editor-active");
  layoutEditorState.modal = modal;
  document.body.classList.add("layout-editor-open");
  document
    .getElementById("container")
    ?.classList.add("layout-editing");
  renderer.setLayoutEditing(true);
  if (config.portraitLayout) renderLayout();
  renderLayoutEditor(modal);
}

export function getCardIconMarkup(cardId, cardDef) {
  const defaultCardDef = Array.isArray(config.defaultCards)
    ? config.defaultCards.find((entry) => entry.id === cardId)
    : null;
  const iconName = cardDef?.icon || defaultCardDef?.icon || "square";
  const normalized = String(iconName).trim().toLowerCase();

  const svgMap = {
    "device-tv": `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="14" rx="2"></rect><path d="M8 21h8"></path><path d="M12 18v3"></path></svg>`,
    tournament: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v4"></path><path d="M16 4v4"></path><path d="M4 8h16"></path><path d="M8 8v4"></path><path d="M16 8v4"></path><path d="M8 12h8"></path><path d="M6 12h2"></path><path d="M16 12h2"></path><path d="M4 16h16"></path><path d="M8 16v4"></path><path d="M16 16v4"></path></svg>`,
    trophy: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10"></path><path d="M8 4v3a4 4 0 0 0 4 4 4 4 0 0 0 4-4V4"></path><path d="M8 12H6a2 2 0 0 0-2 2v1a2 2 0 0 0 2 2h1"></path><path d="M16 12h2a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-1"></path><path d="M12 17v3"></path></svg>`,
    tool: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4a2 2 0 0 1 2.8 2.8L9.6 12 8 10.4l7.2-7.2Z"></path><path d="m6 12 6 6"></path><path d="m10 16 4 4"></path></svg>`,
    battery: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="14" height="12" rx="2"></rect><path d="M19 10h1"></path><path d="M17 8v8"></path></svg>`,
    package: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z"></path><path d="m4 7 8 4 8-4"></path><path d="m12 11 8-4"></path><path d="M12 11v10"></path></svg>`,
    checklist: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11"></path><path d="M9 12h11"></path><path d="M9 18h11"></path><path d="m4 5 1.5 1.5L8 3"></path><path d="m4 11 1.5 1.5L8 9"></path><path d="m4 17 1.5 1.5L8 15"></path></svg>`,
    "chart-bar": `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9"></path><path d="M10 19V5"></path><path d="M16 19v-7"></path><path d="M22 19v-3"></path></svg>`,
    "alert-circle": `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 8v5"></path><path d="M12 16h.01"></path></svg>`,
    code: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 8-4 4 4 4"></path><path d="m16 8 4 4-4 4"></path><path d="m13 4-2 16"></path></svg>`,
  };

  const iconSvg =
    svgMap[normalized] ||
    svgMap.square ||
    `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"></rect></svg>`;
  return `<span class="le-card-icon" data-icon-name="${iconName}" aria-hidden="true">${iconSvg}</span>`;
}

function renderProfileActions(shell, modal) {
  const profileNames = [
    "Default",
    ...Object.keys(config.layoutProfiles || {}).filter((name) => name !== "Default"),
  ];

  for (const name of profileNames) {
    const button = document.createElement("button");
    button.className = `le-profile-button${name === (config.activeProfileName || "Default") ? " active" : ""}`;
    button.type = "button";
    button.textContent = name;
    button.title = `Switch to ${name}`;
    button.setAttribute("aria-label", `Switch to layout profile ${name}`);
    button.setAttribute(
      "aria-pressed",
      String(name === (config.activeProfileName || "Default")),
    );
    button.addEventListener("click", () => {
      switchToProfile(name);
      refreshLayoutEditor(modal);
    });
    shell.querySelector("#leProfileActions").append(button);
  }

  const saveButton = shell.querySelector("#leSaveProfile");
  const deleteButton = shell.querySelector("#leDeleteProfile");
  const activeProfile = config.activeProfileName || "Default";
  deleteButton.disabled = activeProfile === "Default";
  deleteButton.addEventListener("click", () => {
    const name = config.activeProfileName || "Default";
    if (name === "Default") return;
    if (!window.confirm(`Delete the "${name}" profile? This cannot be undone.`)) return;
    if (deleteLayoutProfile(name)) refreshLayoutEditor(modal);
  });

  saveButton.addEventListener("click", () => {
    const enteredName = window.prompt(
      "Save this layout as a profile:",
      config.activeProfileName === "Default" ? "" : config.activeProfileName,
    );
    if (enteredName === null) return;
    const name = enteredName.trim();
    if (!name) {
      displayMessage("Enter a profile name to save.", "error");
      return;
    }
    saveCurrentAsProfile(name);
    refreshLayoutEditor(modal);
  });
}

function renderCardRail(rail) {
  if (!rail) return;
  const cardIds = registry.listCards().filter((id) => id !== "__fallback__");
  if (!cardIds.length) {
    const empty = document.createElement("span");
    empty.className = "le-card-rail-empty";
    empty.textContent = "No cards";
    rail.appendChild(empty);
    return;
  }

  for (const cardId of cardIds) {
    const def = registry.get(cardId);
    const inLayout = config.layout[cardId] !== undefined;
    const hasSettings =
      Object.keys(getCardSettingsDefinition(def)).length > 0;
    const entry = document.createElement("div");
    entry.className = "le-card-rail-entry";

    const cardButton = document.createElement("button");
    cardButton.className = "le-card-source le-card-rail-button le-card-toggle";
    cardButton.classList.add("le-action-btn");
    cardButton.classList.add(inLayout ? "in-layout" : "le-action-primary");
    if (inLayout) cardButton.classList.add("le-action-remove");
    cardButton.type = "button";
    cardButton.dataset.cardId = cardId;
    cardButton.title = def.label;
    cardButton.setAttribute(
      "aria-label",
      `${inLayout ? "Remove" : "Add"} ${def.label}`,
    );
    cardButton.setAttribute("aria-pressed", String(inLayout));
    cardButton.innerHTML = getCardIconMarkup(cardId, def);

    const label = document.createElement("span");
    label.className = "le-card-rail-label";
    label.textContent = def.label;
    cardButton.appendChild(label);
    entry.appendChild(cardButton);

    if (hasSettings) {
      const settingsButton = document.createElement("button");
      settingsButton.className = "le-settings-btn le-card-rail-settings";
      settingsButton.type = "button";
      settingsButton.dataset.cardId = cardId;
      settingsButton.setAttribute("aria-label", `Settings for ${def.label}`);
      settingsButton.title = `Configure ${def.label}`;
      settingsButton.innerHTML = icon("settings", 14);
      entry.appendChild(settingsButton);
    }

    rail.appendChild(entry);
  }
}

function setupHorizontalWheel(scroller) {
  if (!scroller) return;
  scroller.addEventListener(
    "wheel",
    (event) => {
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (!delta) return;
      scroller.scrollLeft += delta;
      event.preventDefault();
    },
    { passive: false },
  );
}

// Opens the settings window for one card. Used by the card rail in the editor
// bar and by the settings button on each card in the grid.
function openCardSettings(cardId, opener, modal) {
  const card = registry.get(cardId);
  if (!card) return;

  const settings = getCardSettingsDefinition(card);
  if (!Object.keys(settings).length) return;
  const content = document.createElement("div");
  content.className = "le-card-settings-content";

  const hint = document.createElement("p");
  hint.className = "le-card-settings-hint";
  hint.textContent = "Changes are saved automatically and apply immediately.";
  content.appendChild(hint);

  const values = getCardSettingValues(card);
  renderCardSettingsControls(content, card, values, (nextValues) => {
    card.settingsValues = nextValues;
    if (card.developer && config.developerCards[card.id]) {
      config.developerCards[card.id].settingsValues = nextValues;
      localStorage.setItem(
        "developerCards",
        JSON.stringify(config.developerCards),
      );
    }
    renderer.updateCards(stateManager.getState());
  });
  openFloatingModal({
    parent: modal,
    id: `layout-card-settings:${card.id}`,
    title: `${card.label} settings`,
    content,
    opener: opener?.isConnected ? opener : null,
    width: 460,
    height: 380,
  });
}

export function renderLayoutEditor(modal) {
  const cols = config.gridCols || 3;
  const rows = config.gridRows || 3;

  // Create shell
  const shell = document.createElement("div");
  shell.className = "le-shell le-header-shell";
  shell.id = "leShell";
  shell.setAttribute("role", "region");
  shell.setAttribute("aria-labelledby", "leTitle");
  shell.innerHTML = `
        <header class="le-header">
            <div class="le-header-copy">
                <h2 class="le-title" id="leTitle">Edit layout</h2>
                <p class="le-description">Drag cards on the display to arrange them.</p>
            </div>
            <div class="le-header-actions">
                <div class="le-group le-group-profiles">
                <span class="le-group-label" aria-hidden="true">Profile</span>
                <div class="le-profile-actions" id="leProfileActions" role="group" aria-label="Layout profiles">
                    
                </div>
                <button class="le-profile-save" id="leSaveProfile" type="button" aria-label="Add layout profile" title="Add layout profile">${icon("plus", 14)}</button>
                <button class="le-profile-save le-profile-delete" id="leDeleteProfile" type="button" aria-label="Delete active layout profile" title="Delete active profile">${icon("trash-2", 14)}</button>
                </div>
                <div class="le-group le-group-cards">
                <span class="le-group-label" aria-hidden="true">Cards</span>
                <div class="le-card-rail" id="leCardRail" role="group" aria-label="Available cards">
                </div>
                </div>
                <div class="le-grid-actions" role="group" aria-label="Grid size and layout actions">
                    <div class="le-grid-stepper" role="group" aria-label="Columns">
                        <span title="Columns">Cols</span>
                        <button class="le-grid-step-button" id="leColsDown" type="button" aria-label="Decrease columns">−</button>
                        <output id="leGridColsValue">${cols}</output>
                        <button class="le-grid-step-button" id="leColsUp" type="button" aria-label="Increase columns">+</button>
                    </div>
                    <div class="le-grid-stepper" role="group" aria-label="Rows">
                        <span title="Rows">Rows</span>
                        <button class="le-grid-step-button" id="leRowsDown" type="button" aria-label="Decrease rows">−</button>
                        <output id="leGridRowsValue">${rows}</output>
                        <button class="le-grid-step-button" id="leRowsUp" type="button" aria-label="Increase rows">+</button>
                    </div>
                    <button class="le-grid-action-button" id="leExport" type="button" aria-label="Export layout" title="Export layout">${icon("file", 14)}</button>
                    <button class="le-grid-action-button" id="leImport" type="button" aria-label="Import layout" title="Import layout">${icon("upload", 14)}</button>
                    <button class="le-grid-action-button" id="leReset" type="button" aria-label="Reset layout" title="Reset layout">${icon("reset", 14)}</button>
                </div>
                <button class="le-close-btn" id="leClose" type="button" aria-label="Close layout editor" title="Done editing">Done</button>
            </div>
        </header>
    `;
  const header = document.getElementById("header");
  if (!header) {
    throw new Error("Cannot render the layout editor without the site header.");
  }
  header.appendChild(shell);
  layoutEditorState.shell = shell;
  const profileActions = shell.querySelector("#leProfileActions");
  renderProfileActions(shell, modal);
  renderCardRail(shell.querySelector("#leCardRail"));

  // Grid controls
  const grid = document.getElementById("container");
  const cardRail = shell.querySelector("#leCardRail");
  setupCardSourceDrag(cardRail, grid);
  setupHorizontalWheel(cardRail);
  setupHorizontalWheel(profileActions);

  const colsValue = shell.querySelector("#leGridColsValue");
  const rowsValue = shell.querySelector("#leGridRowsValue");
  const colsDown = shell.querySelector("#leColsDown");
  const colsUp = shell.querySelector("#leColsUp");
  const rowsDown = shell.querySelector("#leRowsDown");
  const rowsUp = shell.querySelector("#leRowsUp");

  function updateGrid(newCols, newRows) {
    newCols = Math.max(2, Math.min(12, newCols));
    newRows = Math.max(2, Math.min(12, newRows));
    config.gridCols = newCols;
    config.gridRows = newRows;
    grid.style.gridTemplateColumns = `repeat(${newCols},1fr)`;
    grid.style.gridTemplateRows = `repeat(${newRows},1fr)`;
    grid.style.setProperty("--grid-cols", newCols);
    grid.style.setProperty("--grid-rows", newRows);
    localStorage.setItem("gridCols", newCols);
    localStorage.setItem("gridRows", newRows);
    saveActiveProfileLayout();
    colsValue.textContent = String(newCols);
    rowsValue.textContent = String(newRows);
    colsDown.disabled = newCols <= 2;
    colsUp.disabled = newCols >= 12;
    rowsDown.disabled = newRows <= 2;
    rowsUp.disabled = newRows >= 12;
    renderLayout();
  }

  colsDown.addEventListener("click", () =>
    updateGrid(Number(config.gridCols || 3) - 1, Number(config.gridRows || 3)),
  );
  colsUp.addEventListener("click", () =>
    updateGrid(Number(config.gridCols || 3) + 1, Number(config.gridRows || 3)),
  );
  rowsDown.addEventListener("click", () =>
    updateGrid(Number(config.gridCols || 3), Number(config.gridRows || 3) - 1),
  );
  rowsUp.addEventListener("click", () =>
    updateGrid(Number(config.gridCols || 3), Number(config.gridRows || 3) + 1),
  );
  colsDown.disabled = cols <= 2;
  colsUp.disabled = cols >= 12;
  rowsDown.disabled = rows <= 2;
  rowsUp.disabled = rows >= 12;

  // Close
  shell.querySelector("#leClose").addEventListener("click", () => {
    closeLayoutEditor();
  });

  shell.querySelectorAll(".le-settings-btn").forEach((button) => {
    button.addEventListener("mousedown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openCardSettings(button.dataset.cardId, button, modal);
    });
  });

  shell.querySelectorAll(".le-card-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const cardId = button.dataset.cardId;
      if (config.layout[cardId]) {
        delete config.layout[cardId];
      } else {
        const position = findOpenPosition(
          config.layout,
          1,
          1,
          config.gridCols,
          config.gridRows,
        );
        if (!position) {
          displayMessage(
            "There is no room in this layout. Increase the grid size first.",
            "error",
          );
          return;
        }
        config.layout[cardId] = position;
      }
      localStorage.setItem("layout", JSON.stringify(config.layout));
      saveActiveProfileLayout();
      renderLayout();
      animateCardDrop(cardId);
      refreshLayoutEditor(modal);
    });
  });

  setupCardRemove(grid);
  setupCardSettings(grid);
  setupCardDrag(grid);
  setupCardResize(grid);

  // ─── Export ────────────────────────────────────────────────────────────
  shell.querySelector("#leExport").addEventListener("click", () => {
    const exportData = {
      version: "26.10.24",
      gridCols: config.gridCols,
      gridRows: config.gridRows,
      layout: config.layout,
      hiddenCards: config.hiddenSections,
      customColors: getCustomColors(),
      cardAppearance: getCardAppearance(),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pitbeacon-layout-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    displayMessage("Layout exported!", "message");
  });

  // ─── Import ────────────────────────────────────────────────────────────
  shell.querySelector("#leImport").addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          const importedCardAppearance =
            data.cardAppearance === undefined
              ? null
              : normalizeCardAppearance(data.cardAppearance);
          if (data.gridCols) config.gridCols = data.gridCols;
          if (data.gridRows) config.gridRows = data.gridRows;
          if (data.layout) config.layout = data.layout;
          if (data.hiddenCards) config.hiddenSections = data.hiddenCards;
          if (data.customColors) {
            Object.entries(data.customColors).forEach(([k, v]) => {
              document.documentElement.style.setProperty(k, v);
            });
            localStorage.setItem(
              "customColors",
              JSON.stringify(data.customColors),
            );
          }
          if (importedCardAppearance) saveCardAppearance(importedCardAppearance);
          localStorage.setItem("gridCols", config.gridCols);
          localStorage.setItem("gridRows", config.gridRows);
          localStorage.setItem("layout", JSON.stringify(config.layout));
          saveActiveProfileLayout();
          localStorage.setItem(
            "hiddenCards",
            JSON.stringify(config.hiddenSections),
          );
          renderLayout();
          displayMessage("Layout imported!", "message");
          refreshLayoutEditor(modal);
        } catch (err) {
          displayMessage("Import failed: " + err.message, "error");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  });

  // ─── Reset ─────────────────────────────────────────────────────────────
  shell.querySelector("#leReset").addEventListener("click", () => {
    if (!confirm("Reset layout to default?")) return;
    config.layout = structuredClone(DEFAULT_LAYOUT);
    config.gridCols = 3;
    config.gridRows = 3;
    config.gridSize = 3;
    config.hiddenSections = [];
    ["gridCols", "gridRows", "gridSize"].forEach((key) => localStorage.setItem(key, "3"));
    localStorage.setItem("layout", JSON.stringify(config.layout));
    localStorage.setItem("hiddenCards", JSON.stringify(config.hiddenSections));
    saveActiveProfileLayout();
    renderLayout();
    displayMessage("Layout reset to default", "message");
    refreshLayoutEditor(modal);
  });
}

// ─── Helper to get custom colors ──────────────────────────────────────────

function refreshLayoutEditor(modal) {
  closeFloatingModals(modal);
  layoutEditorState.shell?.remove();
  renderLayoutEditor(modal);
}

export function closeLayoutEditor() {
  if (layoutEditorState.modal) {
    layoutEditorState.cancelPointer?.();
    closeFloatingModals(layoutEditorState.modal);
    layoutEditorState.modal.classList.remove("active");
    layoutEditorState.modal.innerHTML = "";
    layoutEditorState.shell?.remove();
    document
      .getElementById("header")
      ?.classList.remove("layout-editor-active");
    document.body.classList.remove("layout-editor-open");
    document
      .getElementById("container")
      ?.classList.remove("layout-editing");
    renderer.setLayoutEditing(false);
    layoutEditorState.modal = null;
    layoutEditorState.shell = null;
    if (config.portraitLayout) renderLayout();
  }
}

// ─── Card Drag Functionality ─────────────────────────────────────────────

const dragGrids = new WeakSet();
const resizeGrids = new WeakSet();
const removeGrids = new WeakSet();
const settingsGrids = new WeakSet();

export function setupCardDrag(grid) {
  if (!grid || dragGrids.has(grid)) return;
  dragGrids.add(grid);

  grid.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.isPrimary === false) return;
    if (!layoutEditorState.modal) return;
    const item = e.target.closest(".card-container");
    if (!item) return;
    if (e.target.closest(".card-edit-remove, .card-edit-settings, .card-edit-resize-handle")) return;
    const dragHandle = e.target.closest(".card-edit-drag");
    if (
      !dragHandle &&
      e.target.closest(
        "button, a, input, select, textarea, iframe, [contenteditable='true']",
      )
    ) return;

    const cols = config.gridCols || 3;
    const rows = config.gridRows || 3;
    const { cellW, cellH, gap, rowGap } = getGridMetrics(grid, cols, rows);
    if (cellW <= 0 || cellH <= 0) return;

    const cardId = item.id.slice("card-".length);
    const pos = config.layout[cardId];
    if (!pos) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startGridX = pos.x;
    const startGridY = pos.y;
    const startLayout = structuredClone(config.layout);
    let moved = false;
    let layoutChanged = false;
    let settle = 0;

    const onMove = (ev) => {
      const pointerDx = ev.clientX - startX;
      const pointerDy = ev.clientY - startY;
      if (!moved && Math.abs(pointerDx) + Math.abs(pointerDy) < 4) return;
      moved = true;
      item.classList.add("dragging");
      item.dataset.gridSize = `${pos.width} × ${pos.height}`;
      // Lean into the direction of travel, then settle.
      const tilt = Math.max(-4, Math.min(4, (ev.movementX || 0) * 0.35));
      item.style.setProperty("--drag-tilt", `${tilt}deg`);
      clearTimeout(settle);
      settle = setTimeout(() => item.style.setProperty("--drag-tilt", "0deg"), 90);
      ev.preventDefault();
      const dx = Math.round((ev.clientX - startX) / (cellW + gap));
      const dy = Math.round((ev.clientY - startY) / (cellH + rowGap));
      const newX = Math.max(0, Math.min(startGridX + dx, cols - pos.width));
      const newY = Math.max(0, Math.min(startGridY + dy, rows - pos.height));
      const updateDragOffset = () => {
        item.style.setProperty(
          "--drag-offset-x",
          `${pointerDx - (pos.x - startGridX) * (cellW + gap)}px`,
        );
        item.style.setProperty(
          "--drag-offset-y",
          `${pointerDy - (pos.y - startGridY) * (cellH + rowGap)}px`,
        );
      };
      const target = { x: newX, y: newY, width: pos.width, height: pos.height };
      const collisions = getOverlappingCardIds(startLayout, cardId, target);
      const proposed = resolveCardMove(
        startLayout,
        cardId,
        newX,
        newY,
        cols,
        rows,
      );
      updateDropTargets(grid, collisions, !proposed);

      if (!proposed) {
        updateDragOffset();
        item.classList.remove("drop-rejected");
        void item.offsetWidth;
        item.classList.add("drop-rejected");
        return;
      }

      item.classList.remove("drop-rejected");
      const previousRects = captureCardRects(grid);
      updateLayoutObject(config.layout, proposed);
      applyLayoutToGrid(grid, config.layout);
      updateDragOffset();
      animateLayoutMovement(previousRects, grid, cardId);
      layoutChanged = !layoutsEqual(startLayout, config.layout);
    };

    const onUp = () => {
      item.classList.remove("dragging");
      item.style.removeProperty("--drag-offset-x");
      item.style.removeProperty("--drag-offset-y");
      clearTimeout(settle);
      item.style.removeProperty("--drag-tilt");
      item.classList.remove("drop-rejected");
      clearDropTargets(grid);
      if (item.contains(document.activeElement)) document.activeElement.blur();
      if (layoutChanged) {
        localStorage.setItem("layout", JSON.stringify(config.layout));
        saveActiveProfileLayout();
        getChangedCardIds(startLayout, config.layout).forEach(animateCardDrop);
      }
    };

    layoutEditorState.cancelPointer?.();
    layoutEditorState.cancelPointer = trackPointer(item, e, onMove, onUp);
  });
}

function setupCardSourceDrag(rail, grid) {
  if (!rail || !grid) return;
  const suppressClick = new WeakSet();

  rail.querySelectorAll(".le-card-source").forEach((source) => {
    source.addEventListener("click", (event) => {
      if (!suppressClick.has(source)) return;
      suppressClick.delete(source);
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  });

  rail.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    if (!layoutEditorState.modal) return;
    if (event.target.closest(".le-settings-btn")) return;

    const item = event.target.closest(".le-card-source");
    if (
      !item ||
      !rail.contains(item) ||
      item.classList.contains("in-layout") ||
      !item.dataset.cardId ||
      config.layout[item.dataset.cardId]
    ) return;

    const cardId = item.dataset.cardId;
    const label = item.title || "Add card";
    const preview = document.createElement("div");
    preview.className = "le-card-drop-preview";
    preview.textContent = label;
    preview.setAttribute("aria-hidden", "true");

    let gesture = null;
    let dropTarget = null;
    let proposedLayout = null;
    let lastX = event.clientX;

    const updatePreview = (pointerEvent) => {
      dropTarget = getPaletteDropTarget(grid, pointerEvent);
      proposedLayout = null;
      if (!dropTarget) {
        preview.remove();
        clearDropTargets(grid);
        return;
      }

      const position = {
        x: dropTarget.x,
        y: dropTarget.y,
        width: 1,
        height: 1,
      };
      const collisions = getOverlappingCardIds(config.layout, cardId, position);
      const candidate = {
        ...structuredClone(config.layout),
        [cardId]: position,
      };
      proposedLayout = resolveCardMove(
        candidate,
        cardId,
        position.x,
        position.y,
        config.gridCols || 3,
        config.gridRows || 3,
      );
      updateDropTargets(grid, collisions, !proposedLayout);

      preview.style.left = `${dropTarget.left}px`;
      preview.style.top = `${dropTarget.top}px`;
      preview.style.width = `${dropTarget.width}px`;
      preview.style.height = `${dropTarget.height}px`;
      preview.classList.toggle("blocked", !proposedLayout);
      if (!preview.isConnected) document.body.appendChild(preview);
    };

    const onMove = (pointerEvent) => {
      const deltaX = pointerEvent.clientX - event.clientX;
      const deltaY = pointerEvent.clientY - event.clientY;
      if (!gesture) {
        if (Math.abs(deltaX) + Math.abs(deltaY) < 4) return;
        gesture =
          Math.abs(deltaX) > Math.abs(deltaY) * 1.5 ? "scroll" : "drag";
      }
      if (gesture === "scroll") {
        rail.scrollLeft -= pointerEvent.clientX - lastX;
        lastX = pointerEvent.clientX;
        pointerEvent.preventDefault();
        return;
      }
      item.classList.add("le-card-source-dragging");
      pointerEvent.preventDefault();
      updatePreview(pointerEvent);
    };

    const onUp = (pointerEvent) => {
      item.classList.remove("le-card-source-dragging");
      preview.remove();
      clearDropTargets(grid);
      if (gesture) {
        suppressClick.add(item);
        setTimeout(() => suppressClick.delete(item), 0);
      }
      if (gesture !== "drag" || pointerEvent?.type !== "pointerup") return;

      updatePreview(pointerEvent);
      preview.remove();
      clearDropTargets(grid);
      if (!dropTarget) return;
      if (!proposedLayout) {
        displayMessage(
          "There is no room in this layout. Increase the grid size first.",
          "error",
        );
        return;
      }

      const previousRects = captureCardRects(grid);
      updateLayoutObject(config.layout, proposedLayout);
      localStorage.setItem("layout", JSON.stringify(config.layout));
      saveActiveProfileLayout();
      renderLayout();
      animateLayoutMovement(previousRects, grid, cardId);
      animateCardDrop(cardId);
      item.classList.add("in-layout");
      item.setAttribute("aria-label", `Remove ${label}`);
      item.setAttribute("aria-pressed", "true");
      item.classList.remove("le-action-primary");
      item.classList.add("le-action-remove");
    };

    layoutEditorState.cancelPointer?.();
    layoutEditorState.cancelPointer = trackPointer(item, event, onMove, onUp);
  });
}

// ─── Card Resize Functionality ────────────────────────────────────────────

export function setupCardResize(grid) {
  if (!grid || resizeGrids.has(grid)) return;
  resizeGrids.add(grid);

  grid.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.isPrimary === false) return;
    if (!layoutEditorState.modal) return;
    const handle = e.target.closest(".card-edit-resize-handle");
    if (!handle) return;

    const cardId = handle.dataset.cardId;
    const item = document.getElementById(`card-${cardId}`);
    if (!item || item.parentElement !== grid) return;

    const cols = config.gridCols || 3;
    const rows = config.gridRows || 3;
    const { cellW, cellH, gap, rowGap } = getGridMetrics(grid, cols, rows);
    if (cellW <= 0 || cellH <= 0) return;

    const pos = config.layout[cardId];
    if (!pos) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const startW = pos.width;
    const startH = pos.height;
    let resized = false;

    item.classList.add("resizing");
    item.dataset.gridSize = `${startW} × ${startH}`;
    e.preventDefault();

    const onMove = (ev) => {
      if (
        Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) <
        4
      ) return;
      resized = true;
      ev.preventDefault();
      const dx = Math.round((ev.clientX - startX) / (cellW + gap));
      const dy = Math.round((ev.clientY - startY) / (cellH + rowGap));

      const newW = Math.max(1, Math.min(startW + dx, cols - pos.x));
      const newH = Math.max(1, Math.min(startH + dy, rows - pos.y));

      if (newW !== pos.width || newH !== pos.height) {
        pos.width = newW;
        pos.height = newH;
        item.style.gridColumn = `${pos.x + 1} / span ${pos.width}`;
        item.style.gridRow = `${pos.y + 1} / span ${pos.height}`;
        item.dataset.gridSize = `${pos.width} × ${pos.height}`;
        syncStatusDot(cardId, pos);
      }
    };

    const onUp = () => {
      item.classList.remove("resizing");
      if (item.contains(document.activeElement)) document.activeElement.blur();
      if (resized) {
        localStorage.setItem("layout", JSON.stringify(config.layout));
        saveActiveProfileLayout();
      }
    };

    layoutEditorState.cancelPointer?.();
    layoutEditorState.cancelPointer = trackPointer(item, e, onMove, onUp);
  });
}

function trackPointer(item, startEvent, onMove, onEnd) {
  const pointerId = startEvent.pointerId;
  let finished = false;
  const cleanup = () => {
    document.removeEventListener("pointermove", handleMove, true);
    document.removeEventListener("pointerup", finish, true);
    document.removeEventListener("pointercancel", finish, true);
    window.removeEventListener("blur", finish);
    item.removeEventListener("lostpointercapture", finish);
    if (layoutEditorState.cancelPointer === finish) {
      layoutEditorState.cancelPointer = null;
    }
  };
  const handleMove = (event) => {
    if (event.pointerId === pointerId) onMove(event);
  };
  const finish = (event) => {
    if (
      finished ||
      (typeof event?.pointerId === "number" && event.pointerId !== pointerId)
    ) return;
    finished = true;
    cleanup();
    if (item.hasPointerCapture?.(pointerId)) item.releasePointerCapture(pointerId);
    onEnd(event);
  };

  document.addEventListener("pointermove", handleMove, true);
  document.addEventListener("pointerup", finish, true);
  document.addEventListener("pointercancel", finish, true);
  window.addEventListener("blur", finish);
  item.addEventListener("lostpointercapture", finish);
  item.setPointerCapture?.(pointerId);
  return finish;
}

function getPaletteDropTarget(grid, event) {
  const rect = grid.getBoundingClientRect();
  if (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  ) return null;

  const elementUnderPointer = document.elementFromPoint?.(
    event.clientX,
    event.clientY,
  );
  if (elementUnderPointer && !grid.contains(elementUnderPointer)) return null;

  const cols = config.gridCols || 3;
  const rows = config.gridRows || 3;
  const styles = getComputedStyle(grid);
  const metrics = getGridMetrics(grid, cols, rows);
  if (metrics.cellW <= 0 || metrics.cellH <= 0) return null;

  const contentLeft =
    rect.left +
    (parseFloat(styles.borderLeftWidth) || 0) +
    (parseFloat(styles.paddingLeft) || 0);
  const contentTop =
    rect.top +
    (parseFloat(styles.borderTopWidth) || 0) +
    (parseFloat(styles.paddingTop) || 0);
  const x = Math.max(
    0,
    Math.min(
      cols - 1,
      Math.floor((event.clientX - contentLeft) / (metrics.cellW + metrics.gap)),
    ),
  );
  const y = Math.max(
    0,
    Math.min(
      rows - 1,
      Math.floor(
        (event.clientY - contentTop) / (metrics.cellH + metrics.rowGap),
      ),
    ),
  );

  return {
    x,
    y,
    left: contentLeft + x * (metrics.cellW + metrics.gap),
    top: contentTop + y * (metrics.cellH + metrics.rowGap),
    width: metrics.cellW,
    height: metrics.cellH,
  };
}

function getGridMetrics(grid, cols, rows) {
  const styles = getComputedStyle(grid);
  const horizontalPadding =
    (parseFloat(styles.paddingLeft) || 0) +
    (parseFloat(styles.paddingRight) || 0);
  const verticalPadding =
    (parseFloat(styles.paddingTop) || 0) +
    (parseFloat(styles.paddingBottom) || 0);
  const gap = parseFloat(styles.columnGap || styles.gap) || 12;
  const rowGap = parseFloat(styles.rowGap || styles.gap) || gap;
  const width = grid.clientWidth - horizontalPadding;
  const height = grid.clientHeight - verticalPadding;
  return {
    gap,
    rowGap,
    cellW: (width - gap * (cols - 1)) / cols,
    cellH: (height - rowGap * (rows - 1)) / rows,
  };
}

function updateLayoutObject(current, next) {
  for (const id of Object.keys(current)) {
    if (!(id in next)) delete current[id];
  }
  for (const [id, position] of Object.entries(next)) {
    if (current[id]) Object.assign(current[id], position);
    else current[id] = { ...position };
  }
}

function applyLayoutToGrid(grid, layout) {
  for (const [cardId, position] of Object.entries(layout)) {
    const element = document.getElementById(`card-${cardId}`);
    if (!element || element.parentElement !== grid) continue;
    element.style.gridColumn = `${position.x + 1} / span ${position.width}`;
    element.style.gridRow = `${position.y + 1} / span ${position.height}`;
    syncStatusDot(cardId, position);
  }
}

function captureCardRects(grid) {
  return new Map(
    [...grid.querySelectorAll(".card-container")].map((element) => [
      element.id.slice("card-".length),
      element.getBoundingClientRect(),
    ]),
  );
}

function animateLayoutMovement(previousRects, grid, movingCardId) {
  if (
    config.motionEffects === false ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  ) return;
  for (const [cardId, previousRect] of previousRects) {
    if (cardId === movingCardId) continue;
    const element = document.getElementById(`card-${cardId}`);
    if (!element || element.parentElement !== grid || !element.animate) continue;
    const currentRect = element.getBoundingClientRect();
    const deltaX = previousRect.left - currentRect.left;
    const deltaY = previousRect.top - currentRect.top;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
    element.getAnimations?.().forEach((animation) => animation.cancel());
    element.animate(
      [
        { transform: `translate(${deltaX}px, ${deltaY}px)` },
        { transform: "translate(0, 0)" },
      ],
      { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }
}

function layoutsEqual(first, second) {
  const firstIds = Object.keys(first);
  const secondIds = Object.keys(second);
  return (
    firstIds.length === secondIds.length &&
    firstIds.every(
      (id) =>
        second[id] &&
        first[id].x === second[id].x &&
        first[id].y === second[id].y &&
        first[id].width === second[id].width &&
        first[id].height === second[id].height,
    )
  );
}

function getChangedCardIds(first, second) {
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].filter(
    (id) =>
      !first[id] ||
      !second[id] ||
      first[id].x !== second[id].x ||
      first[id].y !== second[id].y ||
      first[id].width !== second[id].width ||
      first[id].height !== second[id].height,
  );
}

const dropAnimationTimers = new WeakMap();

function animateCardDrop(cardId) {
  const element = document.getElementById(`card-${cardId}`);
  if (
    !element ||
    config.motionEffects === false ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  ) return;
  const timer = dropAnimationTimers.get(element);
  if (timer) clearTimeout(timer);
  element.classList.remove("drop-success");
  void element.offsetWidth;
  element.classList.add("drop-success");
  dropAnimationTimers.set(
    element,
    setTimeout(() => {
      element.classList.remove("drop-success");
      dropAnimationTimers.delete(element);
    }, 420),
  );
}

function updateDropTargets(grid, cardIds, blocked) {
  clearDropTargets(grid);
  for (const cardId of cardIds) {
    const element = document.getElementById(`card-${cardId}`);
    if (!element || element.parentElement !== grid) continue;
    element.classList.add("drop-target");
    if (blocked) element.classList.add("drop-target-blocked");
  }
}

function clearDropTargets(grid) {
  grid
    .querySelectorAll(".drop-target")
    .forEach((element) =>
      element.classList.remove("drop-target", "drop-target-blocked"),
    );
}

function syncStatusDot(cardId, position) {
  const grid = document.getElementById("container");
  const dot = renderer.getDots().find(([id]) => id === cardId)?.[1];
  if (dot) {
    dot.style.gridColumn = `${position.x + 1} / span ${position.width}`;
    dot.style.gridRow = `${position.y + 1} / span ${position.height}`;
  }
  const resizeHandle = [...(grid?.querySelectorAll(".card-edit-resize-handle") || [])]
    .find((handle) => handle.dataset.cardId === cardId);
  if (resizeHandle) {
    resizeHandle.style.gridColumn = `${position.x + 1} / span ${position.width}`;
    resizeHandle.style.gridRow = `${position.y + 1} / span ${position.height}`;
  }
}

function setupCardRemove(grid) {
  if (!grid || removeGrids.has(grid)) return;
  removeGrids.add(grid);
  grid.addEventListener("click", (event) => {
    const button = event.target.closest(".card-edit-remove");
    if (!button || !layoutEditorState.modal) return;
    event.preventDefault();
    event.stopPropagation();
    delete config.layout[button.dataset.cardId];
    localStorage.setItem("layout", JSON.stringify(config.layout));
    saveActiveProfileLayout();
    renderLayout();
    refreshLayoutEditor(layoutEditorState.modal);
  });
}

function setupCardSettings(grid) {
  if (!grid || settingsGrids.has(grid)) return;
  settingsGrids.add(grid);
  grid.addEventListener("click", (event) => {
    const button = event.target.closest(".card-edit-settings");
    if (!button || !layoutEditorState.modal) return;
    event.preventDefault();
    event.stopPropagation();
    // Cards rebuild their contents as they update, which can replace this
    // button, so the window is not tied to it for returning focus.
    openCardSettings(button.dataset.cardId, null, layoutEditorState.modal);
  });
}

// ─── Card Manager ──────────────────────────────────────────────────────────

