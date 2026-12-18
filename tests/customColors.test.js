import { beforeEach, describe, expect, it } from "vitest";
import {
  BROADCAST_COLOR_VARS,
  getCustomColors,
  loadCustomColors,
  saveCustomColors,
  setupCustomColorsEditor,
  syncBroadcastColorOptions,
} from "../src/app/customColors.js";

function buildModal() {
  document.body.innerHTML = `
    <div id="modal">
      <select id="customColorVariable">
        <option value="--bg-base">Page background</option>
        <optgroup id="broadcastColorOptions" label="Broadcast background">
          <option value="--broadcast-glow-1">One</option>
          <option value="--broadcast-glow-2">Two</option>
        </optgroup>
      </select>
      <input type="color" id="customColorPicker" value="#ffffff" />
      <output id="customColorHex"></output>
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

  it("lists the glow colors only while the Broadcast style is active", () => {
    const modal = buildModal();
    const select = modal.querySelector("#customColorVariable");

    syncBroadcastColorOptions(modal, "classic");
    expect(select.querySelector("#broadcastColorOptions")).toBeNull();

    syncBroadcastColorOptions(modal, "broadcast");
    expect(select.querySelector("#broadcastColorOptions")).not.toBeNull();

    select.value = BROADCAST_COLOR_VARS[0];
    syncBroadcastColorOptions(modal, "competition");
    expect(select.querySelector("#broadcastColorOptions")).toBeNull();
    expect(select.value).toBe("--bg-base");
  });

  it("resets a glow color by dropping the override", () => {
    const modal = buildModal();
    setupCustomColorsEditor(modal);
    document.documentElement.style.setProperty("--broadcast-glow-1", "#ff0000");
    saveCustomColors();

    modal.querySelector("#customColorVariable").value = "--broadcast-glow-1";
    modal.querySelector("#customColorReset").click();

    expect(document.documentElement.style.getPropertyValue("--broadcast-glow-1")).toBe("");
    expect(JSON.parse(localStorage.getItem("customColors"))["--broadcast-glow-1"]).toBeUndefined();
  });
});
