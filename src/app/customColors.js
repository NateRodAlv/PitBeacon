import { displayMessage } from "../core/notifications.js";

const BASE_COLOR_VARS = [
  "--bg-base",
  "--bg-surface",
  "--bg-raised",
  "--bg-input",
  "--accent",
  "--accent-hover",
  "--border",
  "--border-accent",
  "--text-primary",
  "--text-muted",
  "--text-dim",
  "--scrollbar-track",
  "--scrollbar-thumb",
  "--scrollbar-thumb-hover",
];

// The three soft patches of colour behind the Broadcast style's frosted glass.
export const BROADCAST_COLOR_VARS = [
  "--broadcast-glow-1",
  "--broadcast-glow-2",
  "--broadcast-glow-3",
];

const COLOR_VARS = [...BASE_COLOR_VARS, ...BROADCAST_COLOR_VARS];


export function saveCustomColors() {
  const overrides = {};
  COLOR_VARS.forEach((v) => {
    const val = document.documentElement.style.getPropertyValue(v).trim();
    if (val) overrides[v] = val;
  });
  localStorage.setItem("customColors", JSON.stringify(overrides));
}

export function loadCustomColors() {
  try {
    const saved = JSON.parse(localStorage.getItem("customColors") || "{}");
    Object.entries(saved).forEach(([k, v]) =>
      document.documentElement.style.setProperty(k, v),
    );
  } catch {}
}

export function getCustomColors() {
  const result = {};
  COLOR_VARS.forEach((v) => {
    const val = document.documentElement.style.getPropertyValue(v).trim();
    if (val) result[v] = val;
  });
  return result;
}

export function rgbToHex(rgb) {
  const match = rgb.match(/\d+/g);
  if (!match) return rgb;
  return (
    "#" +
    match
      .slice(0, 3)
      .map((value) => parseInt(value).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function updateCustomColorPicker() {
  const colorEl = document.getElementById("customColorVariable");
  const colorPick = document.getElementById("customColorPicker");
  const colorHex = document.getElementById("customColorHex");
  if (!colorEl || !colorPick || !colorHex) return;

  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(colorEl.value)
    .trim();
  const hex = value.startsWith("rgb") ? rgbToHex(value) : value;
  colorHex.textContent = hex;
  if (hex.startsWith("#")) colorPick.value = hex;
}

/**
 * The Broadcast background colors only mean something in the Broadcast style,
 * so their entries are in the color list only while that style is active.
 */
const broadcastGroups = new WeakMap();

export function syncBroadcastColorOptions(modal, style) {
  const select = modal.querySelector("#customColorVariable");
  if (!select) return;
  // The group leaves the document while hidden, so keep hold of it.
  const group =
    broadcastGroups.get(select) ?? modal.querySelector("#broadcastColorOptions");
  if (!group) return;
  broadcastGroups.set(select, group);
  if (style === "broadcast") {
    if (!group.isConnected) select.append(group);
    return;
  }
  if (group.isConnected) {
    if (BROADCAST_COLOR_VARS.includes(select.value)) {
      select.value = "--bg-base";
      updateCustomColorPicker();
    }
    group.remove();
  }
}

export function setupCustomColorsEditor(modal) {
  const colorEl = modal.querySelector("#customColorVariable");
  const colorPick = modal.querySelector("#customColorPicker");
  const colorReset = modal.querySelector("#customColorReset");
  const closeButton = modal.querySelector("#customColorsClose");

  colorEl.addEventListener("change", updateCustomColorPicker);
  colorPick.addEventListener("input", () => {
    document.documentElement.style.setProperty(colorEl.value, colorPick.value);
    document.getElementById("customColorHex").textContent = colorPick.value;
    saveCustomColors();
  });

  colorReset.addEventListener("click", () => {
    // Every default lives in a stylesheet (and differs per website style), so
    // dropping the override restores it.
    const variable = colorEl.value;
    document.documentElement.style.removeProperty(variable);
    saveCustomColors();
    updateCustomColorPicker();
    displayMessage(`Reset ${variable} to default`, "message");
  });

  const close = () => {
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("openAppearanceEditorBtn").focus();
  };
  closeButton.addEventListener("click", close);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("active")) close();
  });
}

