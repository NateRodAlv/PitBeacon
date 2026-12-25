import { displayMessage } from "../core/notifications.js";
import { setupAppearanceTools } from "./colorInspector.js";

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

// <input type="color"> only accepts #rrggbb.
function toInputColor(value) {
  const hex = value.startsWith("rgb") ? rgbToHex(value) : value;
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex.toLowerCase();
  const short = hex.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase() : null;
}

/** Show the colors in use, and offer a reset on the ones that were changed. */
export function updateCustomColorPicker() {
  const styles = getComputedStyle(document.documentElement);
  for (const input of document.querySelectorAll("input[data-color-var]")) {
    const color = toInputColor(styles.getPropertyValue(input.dataset.colorVar).trim());
    if (color) input.value = color;
  }
  for (const button of document.querySelectorAll("[data-reset-var]")) {
    button.hidden = !document.documentElement.style.getPropertyValue(button.dataset.resetVar);
  }
}

/** The Broadcast background colors only mean something in the Broadcast style. */
export function syncBroadcastColorOptions(modal, style) {
  const group = modal.querySelector("#broadcastColorOptions");
  if (group) group.hidden = style !== "broadcast";
}

export function setupCustomColorsEditor(modal) {
  const set = (variable, value) => {
    document.documentElement.style.setProperty(variable, value);
    saveCustomColors();
    updateCustomColorPicker();
  };
  modal.addEventListener("input", (event) => {
    const variable = event.target.dataset?.colorVar;
    if (variable) set(variable, event.target.value);
  });

  // Every default lives in a stylesheet (and differs per website style), so
  // dropping the override restores it.
  const reset = (variables) => {
    variables.forEach((v) => document.documentElement.style.removeProperty(v));
    saveCustomColors();
    updateCustomColorPicker();
  };
  modal.querySelector("#customColorReset").addEventListener("click", () => {
    reset(COLOR_VARS);
    displayMessage("Colors reset to the theme's defaults", "message");
  });
  modal.addEventListener("click", (event) => {
    const button = event.target.closest("[data-reset-var]");
    if (button) reset([button.dataset.resetVar]);
  });

  setupAppearanceTools(modal, {
    set,
    reset: (variable) => reset([variable]),
    valueOf: (variable) =>
      toInputColor(getComputedStyle(document.documentElement).getPropertyValue(variable).trim()),
  });

  const close = () => {
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("openAppearanceEditorBtn").focus();
  };
  modal.querySelector("#customColorsClose").addEventListener("click", close);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal.classList.contains("active")) close();
  });
}
