import { describe, expect, it } from "vitest";
import { estimatePredictions } from "../src/core/estimate.js";

const match = (key, red, blue, redScore = -1, blueScore = -1) => ({
  key,
  alliances: {
    red: { team_keys: red, score: redScore },
    blue: { team_keys: blue, score: blueScore },
  },
});
const strong = ["frc1", "frc2", "frc3"];
const weak = ["frc4", "frc5", "frc6"];

describe("estimatePredictions", () => {
  it("favours the alliance that has been scoring more", () => {
    const out = estimatePredictions([
      match("a", strong, weak, 120, 60),
      match("b", weak, strong, 55, 115),
      match("next", weak, strong),
    ]);
    expect(out.next.winner).toBe("blue");
    expect(out.next.blue).toBeGreaterThan(out.next.red);
    expect(out.next.prob).toBeGreaterThan(0.55);
    expect(out.next.prob).toBeLessThanOrEqual(0.95);
  });

  it("is more sure after more matches", () => {
    const once = [match("a", strong, weak, 120, 60)];
    const often = [...once, ...["b", "c", "d", "e"].map((k) => match(k, strong, weak, 120, 60))];
    const next = match("next", strong, weak);
    expect(estimatePredictions([...often, next]).next.prob)
      .toBeGreaterThan(estimatePredictions([...once, next]).next.prob);
  });

  it("says nothing without results for every team", () => {
    expect(estimatePredictions(null)).toEqual({});
    expect(estimatePredictions([match("next", strong, weak)])).toEqual({});
    const out = estimatePredictions([match("a", strong, weak, 10, 20), match("next", strong, ["frc7", "frc8", "frc9"])]);
    expect(out.next).toBeUndefined();
  });
});
