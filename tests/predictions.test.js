import { describe, expect, it } from "vitest";
import { describePrediction, flattenPredictions } from "../src/core/predictions.js";

describe("flattenPredictions", () => {
  it("merges qualification and playoff predictions by match key", () => {
    const flat = flattenPredictions({
      match_predictions: {
        qual: { "e_qm1": { red: { score: 60 }, blue: { score: 50 }, winning_alliance: "red", prob: 0.7 } },
        playoff: { "e_sf1m1": { red: { score: 80 }, blue: { score: 90 }, winning_alliance: "blue", prob: 0.6 } },
      },
    });
    expect(Object.keys(flat).sort()).toEqual(["e_qm1", "e_sf1m1"]);
    expect(flat.e_qm1).toEqual({ red: 60, blue: 50, winner: "red", prob: 0.7 });
  });

  it("tolerates missing, empty and malformed responses", () => {
    expect(flattenPredictions(null)).toEqual({});
    expect(flattenPredictions({})).toEqual({});
    expect(flattenPredictions({ match_predictions: { qual: { a: "nope", b: {} } } })).toEqual({});
  });

  it("derives a winner from the scores and folds probabilities above one half", () => {
    const flat = flattenPredictions({
      match_predictions: { qual: { a: { red: { score: 30 }, blue: { score: 45 }, prob: 0.2 } } },
    });
    expect(flat.a.winner).toBe("blue");
    expect(flat.a.prob).toBe(0.8);
  });
});

describe("describePrediction", () => {
  const prediction = { red: 61.6, blue: 50.2, winner: "red", prob: 0.73 };

  it("reads the same prediction from either alliance", () => {
    expect(describePrediction(prediction, "red")).toMatchObject({ outcome: "win", chance: 73, ours: 62, theirs: 50 });
    expect(describePrediction(prediction, "blue")).toMatchObject({ outcome: "loss", chance: 73, ours: 50, theirs: 62 });
  });

  it("calls near coin flips a toss-up", () => {
    expect(describePrediction({ ...prediction, prob: 0.52 }, "red").outcome).toBe("toss-up");
  });

  it("returns null without a prediction or an alliance", () => {
    expect(describePrediction(undefined, "red")).toBeNull();
    expect(describePrediction(prediction, null)).toBeNull();
  });
});
