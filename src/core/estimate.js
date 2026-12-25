// A match forecast worked out from nothing but the scores The Blue Alliance has
// for the event, for when neither Match13 nor TBA publishes one.
//
// Each team gets a contribution (an OPR: the least-squares share of alliance
// scores), pulled towards the event average so a team with one or two matches is
// not taken at face value. An alliance's score is the sum of its three.

const PRIOR_WEIGHT = 2; // how many matches' worth of "average team" each starts with

function playedAlliances(matches) {
  const played = [];
  for (const match of matches) {
    for (const color of ["red", "blue"]) {
      const alliance = match.alliances?.[color];
      // TBA marks an unplayed match with a score of -1.
      if (Number.isFinite(alliance?.score) && alliance.score >= 0 && alliance.team_keys?.length) {
        played.push({ teams: alliance.team_keys, score: alliance.score });
      }
    }
  }
  return played;
}

/** Gaussian elimination; the matrix is symmetric positive definite, so no pivoting. */
function solve(matrix, vector) {
  const n = vector.length;
  for (let col = 0; col < n; col += 1) {
    for (let row = col + 1; row < n; row += 1) {
      const factor = matrix[row][col] / matrix[col][col];
      if (!factor) continue;
      for (let k = col; k < n; k += 1) matrix[row][k] -= factor * matrix[col][k];
      vector[row] -= factor * vector[col];
    }
  }
  const out = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row -= 1) {
    let sum = vector[row];
    for (let k = row + 1; k < n; k += 1) sum -= matrix[row][k] * out[k];
    out[row] = sum / matrix[row][row];
  }
  return out;
}

// Standard normal cumulative distribution (Zelen & Severo approximation).
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    Math.exp((-z * z) / 2) * 0.3989423 *
    t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z >= 0 ? 1 - tail : tail;
}

/**
 * { [matchKey]: { red, blue, winner, prob } } for every match at the event whose
 * teams have all played at least once.
 */
export function estimatePredictions(matches) {
  if (!Array.isArray(matches)) return {};
  const played = playedAlliances(matches);
  if (!played.length) return {};

  const teams = [...new Set(played.flatMap((alliance) => alliance.teams))];
  const index = new Map(teams.map((team, i) => [team, i]));
  const average = played.reduce((sum, a) => sum + a.score, 0) / played.length;
  const share = (alliance) => average / alliance.length;

  // Ridge regression on each team's difference from an average team.
  const matrix = teams.map((_, i) => teams.map((__, j) => (i === j ? PRIOR_WEIGHT : 0)));
  const vector = new Array(teams.length).fill(0);
  const games = new Array(teams.length).fill(0);
  for (const { teams: alliance, score } of played) {
    const residual = score - share(alliance) * alliance.length;
    for (const team of alliance) {
      const i = index.get(team);
      games[i] += 1;
      vector[i] += residual;
      for (const other of alliance) matrix[i][index.get(other)] += 1;
    }
  }
  const delta = solve(matrix, vector);
  const rating = (team) => average / 3 + delta[index.get(team)];
  const total = (alliance) => alliance.reduce((sum, team) => sum + rating(team), 0);

  // How far real scores stray from the model, never assumed to be very little.
  const squared = played.reduce((sum, a) => sum + (a.score - total(a.teams)) ** 2, 0);
  const spread = Math.max(Math.sqrt(squared / played.length), average * 0.15, 1);

  const out = {};
  for (const match of matches) {
    const red = match.alliances?.red?.team_keys;
    const blue = match.alliances?.blue?.team_keys;
    if (!red?.length || !blue?.length) continue;
    if (![...red, ...blue].every((team) => index.has(team))) continue;
    const redScore = Math.max(0, total(red));
    const blueScore = Math.max(0, total(blue));
    // Less certain while these teams have only played a little.
    const fewest = Math.min(...[...red, ...blue].map((team) => games[index.get(team)]));
    const uncertainty = spread * Math.SQRT2 * (1 + 2 / fewest);
    const redChance = normalCdf((redScore - blueScore) / uncertainty);
    out[match.key] = {
      red: redScore,
      blue: blueScore,
      winner: redScore === blueScore ? null : redScore > blueScore ? "red" : "blue",
      prob: Math.min(0.95, Math.max(redChance, 1 - redChance)),
    };
  }
  return out;
}
