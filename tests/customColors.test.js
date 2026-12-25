import { beforeEach, describe, expect, it } from "vitest";
import {
  getCustomColors,
  loadCustomColors,
  saveCustomColors,
  setupCustomColorsEditor,
  syncBroadcastColorOptions,
} from "../src/app/customColors.js";

function buildModal() {
  const swatch = (name) =>
    `<input type="color" data-color-var="${name}" /><button data-reset-var="${name}"></button>`;
  document.body.innerHTML = `
    <div id="modal">
      ${swatch("--bg-base")}
      <div id="broadcastColorOptions">${swatch("--broadcast-glow-1")}</div>
      <button id="customColorReset"></button>
      <button id="customColorsClose"></button>
    </div>
    <button id="openAppearanceEditorBtn"></button>`;
  return document.getElementById("modal");
}

describe("Broadcast background colors", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("style");
  });

  it("saves, restores and exports the glow colors with the other custom colors", () => {
    document.documentElement.style.setProperty("--broadcast-glow-2", "#ff8800");
    document.documentElement.style.setProperty("--accent", "#123456");
    saveCustomColors();

    expect(JSON.parse(localStorage.getItem("customColors"))).toEqual({
      "--accent": "#123456",
      "--broadcast-glow-2": "#ff8800",
    });

    document.documentElement.removeAttribute("style");
    loadCustomColors();
    expect(getCustomColors()["--broadcast-glow-2"]).toBe("#ff8800");
  });

  it("shows the glow colors only while the Broadcast style is active", () => {
    const modal = buildModal();
    const group = modal.querySelector("#broadcastColorOptions");

    syncBroadcastColorOptions(modal, "classic");
    expect(group.hidden).toBe(true);
    syncBroadcastColorOptions(modal, "broadcast");
    expect(group.hidden).toBe(false);
  });

  it("resets one color, or all of them, by dropping the override", () => {
    const modal = buildModal();
    setupCustomColorsEditor(modal);
    const root = document.documentElement.style;
    root.setProperty("--broadcast-glow-1", "#ff0000");
    root.setProperty("--bg-base", "#00ff00");
    saveCustomColors();

    modal.querySelector('[data-reset-var="--broadcast-glow-1"]').click();
    expect(root.getPropertyValue("--broadcast-glow-1")).toBe("");
    expect(root.getPropertyValue("--bg-base")).toBe("#00ff00");

    modal.querySelector("#customColorReset").click();
    expect(JSON.parse(localStorage.getItem("customColors"))).toEqual({});
  });
});
