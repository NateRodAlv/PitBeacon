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

describe("match card settings", () => {
  const match = {
    key: "2026test_qm1",
    predicted_time: 1_000_000 + 1200,
    comp_level: "qm",
    match_number: 1,
    alliances: {
      red: { team_keys: ["frc1234", "frc5678", "frc4321"] },
      blue: { team_keys: ["frc9999", "frc1111", "frc2222"] },
    },
  };
  const state = {
    currentMatches: [match],
    currentPredictions: {
      "2026test_qm1": { red: 71.4, blue: 58.2, winner: "red", prob: 0.74 },
    },
    fullDate: new Date(1_000_000_000),
  };

  function renderWith(settings, nextState = state) {
    const sdk = {
      getConfig: () => 1234,
      getCardSettings: (_id, defaults) => ({ ...defaults, ...settings }),
      updateCard: () => undefined,
    };
    const element = document.createElement("div");
    createMatchCard().render(element, nextState, sdk);
    return element;
  }

  it("shows the match time and hides predictions by default", () => {
    const element = renderWith({});
    expect(element.querySelector(".match-time")).not.toBeNull();
    expect(element.querySelector(".match-prediction")).toBeNull();
  });

  it("can hide the match time", () => {
    const element = renderWith({ showMatchTime: false });
    expect(element.querySelector(".match-time")).toBeNull();
    expect(element.querySelector(".upcoming-basicinfo")).not.toBeNull();
  });

  it("shows the predicted outcome from our team's side", () => {
    const element = renderWith({ showPredictions: true });
    const line = element.querySelector(".match-prediction");
    expect(line.classList.contains("match-prediction-win")).toBe(true);
    expect(line.textContent).toContain("Predicted win (74%)");
    expect(line.textContent).toContain("71–58");
  });

  it("flips the prediction when our team is on the losing alliance", () => {
    const element = renderWith(
      { showPredictions: true },
      {
        ...state,
        currentPredictions: {
          "2026test_qm1": { red: 40, blue: 66, winner: "blue", prob: 0.8 },
        },
      },
    );
    const line = element.querySelector(".match-prediction");
    expect(line.classList.contains("match-prediction-loss")).toBe(true);
    expect(line.textContent).toContain("40–66");
  });

  it("says so when there is no prediction for the match", () => {
    const element = renderWith(
      { showPredictions: true },
      { ...state, currentPredictions: null },
    );
    expect(element.querySelector(".match-prediction-none")).not.toBeNull();
  });
});
