import { describe, expect, it } from "vitest";
import { createMatchCard, formatCountdown } from "../src/cards/builtin/matchCard.js";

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

  it("always shows the estimated match time and lets predictions be turned off", () => {
    const element = renderWith({ showPredictions: false });
    expect(element.querySelector(".match-time")).not.toBeNull();
    expect(element.querySelector(".match-prediction")).toBeNull();
  });

  it("no longer offers a setting for the match time", () => {
    expect(createMatchCard().settings.showMatchTime).toBeUndefined();
    const element = renderWith({ showMatchTime: false });
    expect(element.querySelector(".match-time")).not.toBeNull();
  });

  it("counts down in hours once an hour or more is left", () => {
    const element = renderWith({});
    // 1200 seconds out
    expect(element.querySelector(".countdown-warning").textContent).toBe(
      "Time Until: 20m 0s",
    );
    const later = renderWith({}, {
      ...state,
      currentMatches: [{ ...match, predicted_time: 1_000_000 + 3 * 3600 + 125 }],
    });
    expect(later.querySelector(".countdown-warning").textContent).toBe(
      "Time Until: 3h 2m 5s",
    );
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

describe("formatCountdown", () => {
  it("only adds hours when there are some", () => {
    expect(formatCountdown(59)).toBe("0m 59s");
    expect(formatCountdown(3599)).toBe("59m 59s");
    expect(formatCountdown(3600)).toBe("1h 0m 0s");
    expect(formatCountdown(211 * 60 + 40)).toBe("3h 31m 40s");
    expect(formatCountdown(-5)).toBe("0m 0s");
  });
});

describe("match card next-match pin", () => {
  const make = (number, offset) => ({
    key: `2026test_qm${number}`,
    predicted_time: 1_000_000 + offset,
    comp_level: "qm",
    match_number: number,
    alliances: {
      red: { team_keys: ["frc1234", "frc5678", "frc4321"] },
      blue: { team_keys: ["frc9999", "frc1111", "frc2222"] },
    },
  });
  const state = {
    currentMatches: [make(1, 1200), make(2, 2400), make(3, 3600)],
    fullDate: new Date(1_000_000_000),
  };

  function renderWith(settings) {
    const sdk = {
      getConfig: () => 1234,
      getCardSettings: (_id, defaults) => ({ ...defaults, ...settings }),
      updateCard: () => undefined,
    };
    const element = document.createElement("div");
    createMatchCard().render(element, state, sdk);
    return element;
  }

  it("keeps every match in one list by default", () => {
    const element = renderWith({});
    expect(element.querySelector(".match-pinned")).toBeNull();
    expect(element.querySelectorAll(".match-list > .upcomingmatch-card")).toHaveLength(3);
  });

  it("pins whether or not auto-scroll is on", () => {
    const element = renderWith({ pinNextMatch: true });
    expect(element.querySelector(".match-pinned")).not.toBeNull();
  });

  it("pins the very next match, compact, above the rest of the list", () => {
    const element = renderWith({ autoScroll: true, pinNextMatch: true });
    const pinned = element.querySelector(".match-stage > .match-pinned");
    expect(pinned.querySelector(".match-compact").textContent).toContain("QM 1");
    const rest = element.querySelectorAll(".match-stage > .match-list > .upcomingmatch-card");
    expect(rest).toHaveLength(2);
    expect(rest[0].textContent).toContain("QM 2");
  });
});
