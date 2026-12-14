import { beforeEach, describe, expect, it } from "vitest";
import {
  applyCardStyleToAll,
  getCardAppearance,
  loadCardAppearance,
  normalizeCardAppearance,
  saveCardStyle,
  setupCardAppearanceEditor,
} from "../src/app/cardAppearance.js";

describe("card appearance", () => {
  beforeEach(() => {
    localStorage.clear();
    document.getElementById("appearanceTestModal")?.remove();
    document.getElementById("appearanceTestSourceStyles")?.remove();
    document.getElementById("card-match-card")?.remove();
    document.getElementById("card-leaderboard-card")?.remove();
    document.documentElement.removeAttribute("style");
    document.getElementById("pitbeacon-custom-card-css")?.remove();
    loadCardAppearance();
  });

  it("creates per-card defaults and rejects values outside the visual-control ranges", () => {
    const defaults = normalizeCardAppearance({});
    expect(defaults.cards["match-card"]).toEqual({
      radiusScale: 100,
      borderWidth: 1,
      css: "",
    });
    expect(defaults.cards["robot-viewer-card"].borderWidth).toBe(0);
    expect(() => normalizeCardAppearance({ radiusScale: 201 })).toThrow(/0 and 200/);
    expect(() => normalizeCardAppearance({ borderWidth: -1 })).toThrow(/0 and 4/);
  });

  it("edits one card without changing the others", () => {
    saveCardStyle("match-card", {
      radiusScale: 0,
      borderWidth: 2,
      css: ".match-card, .webcast-card { padding: 18px; }",
    });

    const appearance = getCardAppearance();
    expect(appearance.cards["match-card"]).toEqual({
      radiusScale: 0,
      borderWidth: 2,
      css: ".match-card, .webcast-card { padding: 18px; }",
    });
    expect(appearance.cards["leaderboard-card"]).toEqual({
      radiusScale: 100,
      borderWidth: 1,
      css: "",
    });
    expect(document.getElementById("pitbeacon-custom-card-css").textContent).toContain(
      "#card-match-card.pb-custom-card-scope :is(.match-card)",
    );
    expect(document.getElementById("pitbeacon-custom-card-css").textContent).toContain(
      "#cardStylePreviewCard.pb-custom-card-scope :is(.match-card)",
    );
  });

  it("applies the selected card's styles to all built-in card types", () => {
    saveCardStyle("webcast-card", {
      radiusScale: 40,
      borderWidth: 3,
      css: ".webcast-card { padding: 18px; }",
    });
    applyCardStyleToAll("webcast-card");

    const { cards } = getCardAppearance();
    expect(cards["match-card"]).toEqual(cards["webcast-card"]);
    expect(cards["leaderboard-card"]).toEqual(cards["webcast-card"]);
    expect(cards["robot-viewer-card"]).toEqual(cards["webcast-card"]);
    expect(localStorage.getItem("cardAppearance")).toContain('"radiusScale":40');
  });

  it("restores saved per-card styles", () => {
    saveCardStyle("leaderboard-card", {
      radiusScale: 0,
      borderWidth: 2,
      css: ".leaderboard-table { padding: 18px; }",
    });

    document.getElementById("pitbeacon-custom-card-css").remove();
    loadCardAppearance();

    expect(getCardAppearance().cards["leaderboard-card"].radiusScale).toBe(0);
    expect(document.getElementById("pitbeacon-custom-card-css").textContent).toContain(
      "#cardStylePreviewCard.pb-custom-card-scope :is(.leaderboard-table)",
    );
  });

  it("switches to advanced CSS mode and loads built-in and saved CSS for the selected card", () => {
    const matchCss = ".match-card { color: red; }";
    const leaderboardCss = ".leaderboard-table { padding: 18px; }";
    saveCardStyle("match-card", {
      radiusScale: 100,
      borderWidth: 1,
      css: matchCss,
    });
    saveCardStyle("leaderboard-card", {
      radiusScale: 100,
      borderWidth: 1,
      css: leaderboardCss,
    });
    const sourceStyles = document.createElement("style");
    sourceStyles.id = "appearanceTestSourceStyles";
    sourceStyles.textContent = `
      #card-match-card .match-card { background-color: rgb(1, 2, 3); }
      #card-match-card .match-card h3 { margin: 0; }
      .countdown-urgent { color: rgb(255, 80, 80); }
      #card-leaderboard-card .leaderboard-table { width: 100%; }
    `;
    document.head.append(sourceStyles);
    const matchCard = document.createElement("div");
    matchCard.id = "card-match-card";
    matchCard.innerHTML = '<div class="match-card"><h3>Match</h3></div>';
    document.body.append(matchCard);
    const leaderboardCard = document.createElement("div");
    leaderboardCard.id = "card-leaderboard-card";
    leaderboardCard.innerHTML = '<table class="leaderboard-table"></table>';
    document.body.append(leaderboardCard);

    const modal = document.createElement("div");
    modal.id = "appearanceTestModal";
    modal.innerHTML = `
      <select id="cardStyleSelector">
        <option value="match-card">Matches</option>
        <option value="leaderboard-card">Leaderboard</option>
      </select>
      <div id="cardStylePreviewCard"></div>
      <div id="cardStyleLayout">
        <div id="cardStyleControls"></div>
        <p id="cardStyleHint"></p>
        <input id="cardCornerRadius" type="range">
        <output id="cardCornerRadiusValue"></output>
        <input id="cardBorderWidth" type="range">
        <output id="cardBorderWidthValue"></output>
        <input id="advancedCardCssToggle" type="checkbox">
        <div id="advancedCardCssPanel" hidden>
          <textarea id="cardCssEditor"></textarea>
          <output id="cardCssStatus"></output>
        </div>
      </div>
      <button id="cardStylesReset"></button>
      <button id="applyCardStylesToAll"></button>
    `;
    document.body.append(modal);
    setupCardAppearanceEditor(modal);

    const advancedToggle = modal.querySelector("#advancedCardCssToggle");
    const controls = modal.querySelector("#cardStyleControls");
    const hint = modal.querySelector("#cardStyleHint");
    const panel = modal.querySelector("#advancedCardCssPanel");
    const editor = modal.querySelector("#cardCssEditor");
    const selector = modal.querySelector("#cardStyleSelector");
    const layout = modal.querySelector("#cardStyleLayout");

    expect(editor.value).toContain(":host .match-card {");
    expect(editor.value).toContain("background-color: rgb(1, 2, 3)");
    expect(editor.value).toContain(":host .match-card h3 {");
    expect(editor.value).toContain("margin:");
    expect(editor.value).toContain(".countdown-urgent {");
    expect(editor.value).toContain(matchCss);
    advancedToggle.checked = true;
    advancedToggle.dispatchEvent(new Event("change", { bubbles: true }));
    expect(layout.classList.contains("advanced-mode")).toBe(true);
    expect(controls.hidden).toBe(true);
    expect(hint.hidden).toBe(true);
    expect(panel.hidden).toBe(false);

    selector.value = "leaderboard-card";
    selector.dispatchEvent(new Event("change", { bubbles: true }));
    expect(editor.value).toContain(":host .leaderboard-table {");
    expect(editor.value).toContain("width: 100%");
    expect(editor.value).toContain(leaderboardCss);

    advancedToggle.checked = false;
    advancedToggle.dispatchEvent(new Event("change", { bubbles: true }));
    expect(layout.classList.contains("advanced-mode")).toBe(false);
    expect(controls.hidden).toBe(false);
    expect(hint.hidden).toBe(false);
    expect(panel.hidden).toBe(true);
  });

  it("migrates the former shared style to each card type", () => {
    const appearance = normalizeCardAppearance({
      radiusScale: 50,
      borderWidth: 2,
      css: ".match-card { padding: 18px; }",
    });

    expect(appearance.cards["match-card"].radiusScale).toBe(50);
    expect(appearance.cards["leaderboard-card"].borderWidth).toBe(2);
    expect(appearance.cards["webcast-card"].css).toContain(".match-card");
  });

  it("rejects CSS that can load external resources or use at-rules", () => {
    expect(() => normalizeCardAppearance({ css: "@import url(https://example.com/a.css);" })).toThrow(
      /URLs, escapes, or at-rules/,
    );
    expect(() => normalizeCardAppearance({ css: ".match-card { background: url(https://example.com/a.png); }" })).toThrow(
      /URLs, escapes, or at-rules/,
    );
    expect(() => normalizeCardAppearance({ css: ".match-card { background-image: u\\72l(https://example.com/a.png); }" })).toThrow(
      /URLs, escapes, or at-rules/,
    );
  });
});
