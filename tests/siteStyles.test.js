import { beforeEach, describe, expect, it } from "vitest";
import {
  getSiteStyle,
  loadSiteStyle,
  setupSiteStyleEditor,
} from "../src/app/siteStyles.js";

describe("site styles", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-appearance-style");
    document.getElementById("siteStylesTestModal")?.remove();
    loadSiteStyle();
  });

  it("applies and persists a selected website style", () => {
    const modal = document.createElement("div");
    modal.id = "siteStylesTestModal";
    modal.innerHTML = `
      <button data-site-style="classic"></button>
      <button data-site-style="competition"></button>
      <button data-site-style="broadcast"></button>
    `;
    document.body.append(modal);
    setupSiteStyleEditor(modal);

    const competition = modal.querySelector('[data-site-style="competition"]');
    competition.click();

    expect(document.documentElement.dataset.appearanceStyle).toBe("competition");
    expect(localStorage.getItem("siteStyle")).toBe("competition");
    expect(competition.getAttribute("aria-pressed")).toBe("true");
    expect(
      modal
        .querySelector('[data-site-style="classic"]')
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(getSiteStyle()).toBe("competition");
  });

  it("restores the saved style and returns to the unchanged default", () => {
    localStorage.setItem("siteStyle", "broadcast");
    expect(loadSiteStyle()).toBe("broadcast");
    expect(document.documentElement.dataset.appearanceStyle).toBe("broadcast");

    localStorage.setItem("siteStyle", "classic");
    expect(loadSiteStyle()).toBe("classic");
    expect(
      document.documentElement.hasAttribute("data-appearance-style"),
    ).toBe(false);
  });

  it("switches the appearance editor tabs", () => {
    const modal = document.createElement("div");
    modal.id = "siteStylesTestModal";
    modal.innerHTML = `
      <button class="appearance-tab active" aria-controls="colors" aria-selected="true"></button>
      <button class="appearance-tab" aria-controls="styles" aria-selected="false"></button>
      <div id="colors"></div>
      <div id="styles" hidden></div>
      <button data-site-style="classic"></button>
    `;
    document.body.append(modal);
    setupSiteStyleEditor(modal);

    modal.querySelectorAll(".appearance-tab")[1].click();

    expect(modal.querySelector("#colors").hidden).toBe(true);
    expect(modal.querySelector("#styles").hidden).toBe(false);
  });
});
