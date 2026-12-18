// Stats for the Team Stats card that come from the event data PitBeacon already
// has (The Blue Alliance matches, rankings and team summary), so they show up
// alongside the season ratings without another request.

const dash = "–";

function isScore(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function oneDecimal(value) {
  return value.toFixed(1).replace(/\.0$/, "");
}

function signed(value) {
  const text = oneDecimal(Math.abs(value));
  if (value > 0) return `+${text}`;
  if (value < 0) return `−${text}`;
  return text;
}

function startOf(match) {
  return match.actual_time ?? match.predicted_time ?? match.time ?? 0;
}

/** The team's finished matches, oldest first, with scores seen from its side. */
export function playedMatches(matches, teamNumber) {
  const key = `frc${teamNumber}`;
  const played = [];
  for (const match of Array.isArray(matches) ? matches : []) {
    const alliance = match.alliances?.red?.team_keys?.includes(key)
      ? "red"
      : match.alliances?.blue?.team_keys?.includes(key)
        ? "blue"
        : null;
    if (!alliance) continue;
    const ours = match.alliances[alliance].score;
    const theirs = match.alliances[alliance === "red" ? "blue" : "red"].score;
    if (!isScore(ours) || !isScore(theirs)) continue;
    played.push({
      time: startOf(match),
      ours,
      theirs,
      result: ours > theirs ? "W" : ours < theirs ? "L" : "T",
    });
  }
  return played.sort((a, b) => a.time - b.time);
}

/** "W3" for three wins in a row, from the most recent match. */
export function currentStreak(played) {
  if (!played.length) return null;
  const last = played[played.length - 1].result;
  let count = 0;
  for (let i = played.length - 1; i >= 0 && played[i].result === last; i -= 1) {
    count += 1;
  }
  return `${last}${count}`;
}

function row(label, value, accent = false) {
  return { label, value, accent };
}

/**
 * Sections of label/value rows for the team at its current event.
 * Sections with nothing to show are left out.
 */
export function computeEventStats({ matches, rankings, summary, teamNumber }) {
  const sections = [];
  const played = playedMatches(matches, teamNumber);
  const ranking = Array.isArray(rankings)
    ? rankings.find((entry) => entry.team_key === `frc${teamNumber}`)
    : null;
  const teamMatches = (Array.isArray(matches) ? matches : []).filter(
    (match) =>
      match.alliances?.red?.team_keys?.includes(`frc${teamNumber}`) ||
      match.alliances?.blue?.team_keys?.includes(`frc${teamNumber}`),
  );

  const standing = [];
  const rank = ranking?.rank ?? summary?.eventRank;
  if (Number.isFinite(Number(rank)) && rank !== null && rank !== "") {
    const total = Array.isArray(rankings) ? rankings.length : 0;
    standing.push(row("Rank", total ? `#${rank} of ${total}` : `#${rank}`, true));
  }
  const record = ranking?.record ?? summary?.eventRecord;
  if (record) {
    standing.push(row("Record", `${record.wins}-${record.losses}-${record.ties}`));
  }
  if (summary?.winRate && summary.winRate !== dash) {
    standing.push(row("Win rate", summary.winRate));
  }
  if (teamMatches.length) {
    standing.push(row("Matches played", `${played.length} of ${teamMatches.length}`));
  }
  const rankingScore = ranking?.sort_orders?.[0];
  if (Number.isFinite(rankingScore)) {
    standing.push(row("Ranking score", oneDecimal(rankingScore)));
  }
  if (ranking?.dq > 0) standing.push(row("Disqualified", String(ranking.dq)));
  if (standing.length) {
    sections.push({ title: summary?.eventName ? "At this event" : "Event standing", rows: standing });
  }

  if (played.length) {
    const ours = played.map((match) => match.ours);
    const theirs = played.map((match) => match.theirs);
    const scoring = [
      row("Avg alliance score", oneDecimal(average(ours))),
      row("Avg opponent score", oneDecimal(average(theirs))),
      row("Avg margin", signed(average(ours) - average(theirs)), true),
      row("High score", String(Math.max(...ours))),
    ];
    const streak = currentStreak(played);
    if (streak) scoring.push(row("Current streak", streak));
    sections.push({ title: "Event scoring", rows: scoring });
  }

  if (summary?.seasonEventCount > 0) {
    sections.push({
      title: "This season",
      rows: [row("Events attended", String(summary.seasonEventCount))],
    });
  }
  return sections;
}
