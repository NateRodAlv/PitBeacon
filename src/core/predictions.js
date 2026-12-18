// Predicted match outcomes. The Blue Alliance publishes them per event at
// /event/{key}/predictions; this turns that response into a flat lookup the
// match card can use. Every field is optional because TBA only has predictions
// for some events and only once enough matches have been played.

function toNumber(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const red = toNumber(entry.red?.score);
  const blue = toNumber(entry.blue?.score);
  let winner = entry.winning_alliance === "red" || entry.winning_alliance === "blue"
    ? entry.winning_alliance
    : null;
  if (!winner && red !== null && blue !== null && red !== blue) {
    winner = red > blue ? "red" : "blue";
  }
  if (!winner && red === null && blue === null) return null;
  const prob = toNumber(entry.prob);
  return {
    red,
    blue,
    winner,
    // Chance that `winner` wins, as a fraction between 0.5 and 1.
    prob: prob !== null && prob >= 0 && prob <= 1 ? Math.max(prob, 1 - prob) : null,
  };
}

/** { [matchKey]: { red, blue, winner, prob } } from a TBA event predictions response. */
export function flattenPredictions(raw) {
  const groups = raw?.match_predictions;
  const flat = {};
  if (!groups || typeof groups !== "object") return flat;
  for (const group of Object.values(groups)) {
    if (!group || typeof group !== "object") continue;
    for (const [matchKey, entry] of Object.entries(group)) {
      const normalized = normalizeEntry(entry);
      if (normalized) flat[matchKey] = normalized;
    }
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
