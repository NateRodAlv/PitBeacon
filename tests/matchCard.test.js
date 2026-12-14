import { describe, expect, it } from "vitest";
import { createMatchCard } from "../src/cards/builtin/matchCard.js";

describe("match card layout editor controls", () => {
  it("preserves move and remove controls when the countdown updates", () => {
    let updateCard;
    const sdk = {
      getConfig: () => 1234,
      updateCard: (_element, _interval, update) => {
        updateCard = update;
      },
    };
    const match = {
      predicted_time: 1001,
      comp_level: "qm",
      match_number: 1,
      alliances: {
        red: { team_keys: ["frc1234", "frc5678"] },
        blue: { team_keys: ["frc9999", "frc1111"] },
      },
    };
    const state = {
      currentMatches: [match],
      fullDate: new Date(1000000),
    };
    const element = document.createElement("div");
    const controls = document.createElement("div");
    controls.className = "card-edit-controls";
    element.appendChild(controls);

    const card = createMatchCard();
    card.render(element, state, sdk);
    updateCard(element, { ...state, fullDate: new Date(1001000) }, sdk);

    expect(element.querySelector(":scope > .card-edit-controls")).toBe(controls);
  });
});
