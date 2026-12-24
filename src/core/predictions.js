// Predicted match outcomes, from Match13. GET /v1/events/{eventKey}/matches
// lists a forecast for each match under the same keys The Blue Alliance uses;
// this turns that into a flat lookup the match card can use. `winProb` is the
// chance that red wins.

function toNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeEntry(pred) {
  if (!pred || typeof pred !== "object") return null;
  const red = toNumber(pred.redScore);
  const blue = toNumber(pred.blueScore);
  const redChance = toNumber(pred.winProb);
  const prob = redChance !== null && redChance >= 0 && redChance <= 1 ? redChance : null;
  let winner = null;
  if (prob !== null && prob !== 0.5) winner = prob > 0.5 ? "red" : "blue";
  else if (red !== null && blue !== null && red !== blue) winner = red > blue ? "red" : "blue";
  if (!winner && red === null && blue === null) return null;
  return {
    red,
    blue,
    winner,
    // Chance that `winner` wins, as a fraction between 0.5 and 1.
    prob: prob === null ? null : Math.max(prob, 1 - prob),
  };
}

/** { [matchKey]: { red, blue, winner, prob } } from a Match13 event matches response. */
export function flattenPredictions(raw) {
  const flat = {};
  for (const match of Array.isArray(raw?.matches) ? raw.matches : []) {
    // A playoff bye has nobody to predict.
    if (!match || typeof match.key !== "string" || match.bye === true) continue;
    const normalized = normalizeEntry(match.pred);
    if (normalized) flat[match.key] = normalized;
  }
  return flat;
}

/**
 * How a prediction reads for one team: "win", "loss" or "toss-up", plus the
 * score line from that team's side. Returns null without a usable prediction.
 */
export function describePrediction(prediction, alliance) {
  if (!prediction || (alliance !== "red" && alliance !== "blue")) return null;
  const other = alliance === "red" ? "blue" : "red";
  const ours = toNumber(prediction[alliance]);
  const theirs = toNumber(prediction[other]);
  let outcome = "toss-up";
  if (prediction.winner) {
    outcome = prediction.winner === alliance ? "win" : "loss";
  }
  // A coin flip is not worth calling.
  if (prediction.prob !== null && prediction.prob < 0.55) outcome = "toss-up";
  return {
    outcome,
    chance: prediction.prob === null ? null : Math.round(prediction.prob * 100),
    ours: ours === null ? null : Math.round(ours),
    theirs: theirs === null ? null : Math.round(theirs),
    alliance,
  };
}
