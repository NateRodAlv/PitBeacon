import { describe, expect, it } from "vitest";
import { describePrediction, flattenPredictions } from "../src/core/predictions.js";

describe("flattenPredictions", () => {
  const match = (key, pred, extra) => ({ key, pred, ...extra });

  it("indexes Match13 forecasts by match key", () => {
    const flat = flattenPredictions({
      eventKey: "e",
      matches: [
        match("e_qm1", { redScore: 60, blueScore: 50, winProb: 0.7 }),
        match("e_sf1m1", { redScore: 80, blueScore: 90, winProb: 0.2 }),
      ],
    });
    expect(flat.e_qm1).toEqual({ red: 60, blue: 50, winner: "red", prob: 0.7 });
    expect(flat.e_sf1m1).toEqual({ red: 80, blue: 90, winner: "blue", prob: 0.8 });
  });

  it("tolerates missing, empty and malformed responses", () => {
    expect(flattenPredictions(null)).toEqual({});
    expect(flattenPredictions({})).toEqual({});
    expect(flattenPredictions({ matches: [null, "nope", match("a", {}), match("b", { winProb: 0.9 }, { bye: true })] })).toEqual({});
  });

  it("falls back to the scores for a winner when there is no probability", () => {
    const flat = flattenPredictions({ matches: [match("a", { redScore: 30, blueScore: 45 })] });
    expect(flat.a).toEqual({ red: 30, blue: 45, winner: "blue", prob: null });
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
