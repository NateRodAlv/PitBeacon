import { afterEach, describe, expect, it } from "vitest";
import { LayoutRenderer } from "../src/ui/layoutRenderer.js";

describe("LayoutRenderer card status dots", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    delete window._pitbeaconConfig;
    delete window._pitbeaconRender;
    delete window._pitbeaconNotify;
  });

  it("shows status dots by default and removes them when disabled", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const renderer = new LayoutRenderer(
      { get: () => ({ builtin: true }) },
      { validate: (layout) => ({ layout, errors: [], warnings: [] }) },
      { getState: () => ({}) },
      {},
      {},
    );
    const layout = { "test-card": { x: 0, y: 0, width: 1, height: 1 } };

    renderer.render({ layout }, container);
    expect(
      container.querySelector("#card-test-card").style.overflow,
    ).toBe("hidden");
    expect(container.style.overflow).toBe("auto");
    expect(container.querySelector(".card-status-dot")).not.toBeNull();

    renderer.render({ layout, showCardStatusDots: false }, container);
    expect(container.querySelector(".card-status-dot")).toBeNull();
  });

  it("limits the custom appearance scope to built-in cards", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const builtInIds = new Set(["builtin-card"]);
    const renderer = new LayoutRenderer(
      { get: (id) => ({ builtin: builtInIds.has(id) }) },
      { validate: (layout) => ({ layout, errors: [], warnings: [] }) },
      { getState: () => ({}) },
      {},
      {},
    );
    const layout = {
      "builtin-card": { x: 0, y: 0, width: 1, height: 1 },
      "custom-card": { x: 1, y: 0, width: 1, height: 1 },
    };

    renderer.render({ layout }, container);

    expect(
      container
        .querySelector("#card-builtin-card")
        .classList.contains("pb-custom-card-scope"),
    ).toBe(true);
    expect(
      container
        .querySelector("#card-custom-card")
        .classList.contains("pb-custom-card-scope"),
    ).toBe(false);
  });

  it("adds live card controls only while layout editing is enabled", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const renderer = new LayoutRenderer(
      {
        get: () => ({
          builtin: true,
          render: (element) => {
            element.innerHTML = "<p>Live card</p>";
          },
        }),
      },
      { validate: (layout) => ({ layout, errors: [], warnings: [] }) },
      { getState: () => ({}) },
      {},
      {},
    );
    const layout = { "test-card": { x: 0, y: 0, width: 1, height: 1 } };

    renderer.render({ layout }, container);
    expect(container.querySelector(".card-edit-controls")).toBeNull();

    renderer.setLayoutEditing(true);
    expect(container.querySelector(".card-edit-drag")).not.toBeNull();
    expect(container.querySelector(".card-edit-remove").dataset.cardId).toBe(
      "test-card",
    );
    const resizeHandle = container.querySelector(".card-edit-resize-handle");
    expect(resizeHandle.parentElement).toBe(container);
    expect(resizeHandle.style.gridColumn).toBe("1 / span 1");
    renderer.updateCards({});
    expect(container.querySelector(".card-edit-controls")).not.toBeNull();

    renderer.render({ layout: {} }, container);
    expect(container.querySelector(".card-edit-resize-handle")).toBeNull();

    renderer.setLayoutEditing(false);
    expect(container.querySelector(".card-edit-controls")).toBeNull();
    expect(container.querySelector(".card-edit-resize-handle")).toBeNull();
  });
});

describe("LayoutRenderer card edit controls", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    delete window._pitbeaconConfig;
    delete window._pitbeaconRender;
    delete window._pitbeaconNotify;
  });

  it("puts a settings button between Move and Remove only on cards that have settings", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const defs = {
      "with-settings": {
        label: "With settings",
        builtin: true,
        settings: { flag: { type: "checkbox", label: "Flag", default: false } },
      },
      "no-settings": { label: "No settings", builtin: true },
    };
    const renderer = new LayoutRenderer(
      { get: (id) => defs[id] },
      { validate: (layout) => ({ layout, errors: [], warnings: [] }) },
      { getState: () => ({}) },
      {},
      {},
    );
    const layout = {
      "with-settings": { x: 0, y: 0, width: 1, height: 1 },
      "no-settings": { x: 1, y: 0, width: 1, height: 1 },
    };

    renderer.render({ layout }, container);
    renderer.setLayoutEditing(true);

    const withSettings = container.querySelector("#card-with-settings .card-edit-controls");
    expect([...withSettings.children].map((el) => el.className)).toEqual([
      "card-edit-drag",
      "card-edit-settings",
      "card-edit-remove",
    ]);
    expect(withSettings.querySelector(".card-edit-settings").dataset.cardId).toBe("with-settings");
    expect(container.querySelector("#card-no-settings .card-edit-settings")).toBeNull();
  });
});
