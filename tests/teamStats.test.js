import { describe, expect, it } from "vitest";
import { computeEventStats, currentStreak, playedMatches } from "../src/core/teamStats.js";

function match(time, redKeys, blueKeys, red, blue) {
  return {
    predicted_time: time,
    alliances: {
      red: { team_keys: redKeys, score: red },
      blue: { team_keys: blueKeys, score: blue },
    },
  };
}

const us = ["frc1234", "frc2", "frc3"];
const them = ["frc4", "frc5", "frc6"];

const matches = [
  match(300, them, us, 40, 70), // win, on blue
  match(100, us, them, 80, 60), // win
  match(200, us, them, 50, 90), // loss
  match(400, us, them, -1, -1), // not played yet
  match(500, them, ["frc7", "frc8", "frc9"], 10, 20), // not our match
];

describe("playedMatches", () => {
  it("lists only finished matches of the team, oldest first, from its side", () => {
    const played = playedMatches(matches, 1234);
    expect(played.map((m) => m.result)).toEqual(["W", "L", "W"]);
    expect(played[2]).toMatchObject({ ours: 70, theirs: 40 });
  });

  it("handles missing data", () => {
    expect(playedMatches(null, 1234)).toEqual([]);
  });
});

describe("currentStreak", () => {
  it("counts the run of identical results at the end", () => {
    expect(currentStreak([{ result: "L" }, { result: "W" }, { result: "W" }])).toBe("W2");
    expect(currentStreak([{ result: "W" }, { result: "T" }])).toBe("T1");
    expect(currentStreak([])).toBeNull();
  });
});

describe("computeEventStats", () => {
  const rankings = [
    { team_key: "frc9", rank: 1, record: { wins: 3, losses: 0, ties: 0 } },
    { team_key: "frc1234", rank: 2, record: { wins: 2, losses: 1, ties: 0 }, sort_orders: [2.4, 10], dq: 0 },
  ];
  const summary = { eventRank: 2, winRate: "66.7%", seasonEventCount: 2, eventName: "Test Event" };

  it("builds standing, scoring and season sections", () => {
    const sections = computeEventStats({ matches, rankings, summary, teamNumber: 1234 });
    const byTitle = Object.fromEntries(sections.map((s) => [s.title, s.rows]));

    expect(Object.keys(byTitle)).toEqual(["At this event", "Event scoring", "This season"]);
    const standing = Object.fromEntries(byTitle["At this event"].map((r) => [r.label, r.value]));
    expect(standing).toMatchObject({
      Rank: "#2 of 2",
      Record: "2-1-0",
      "Win rate": "66.7%",
      "Matches played": "3 of 4",
      "Ranking score": "2.4",
    });
    const scoring = Object.fromEntries(byTitle["Event scoring"].map((r) => [r.label, r.value]));
    expect(scoring).toMatchObject({
      "Avg alliance score": "66.7",
      "Avg opponent score": "63.3",
      "Avg margin": "+3.3",
      "High score": "80",
      "Current streak": "W1",
    });
  });

  it("leaves out sections it has nothing for", () => {
    expect(computeEventStats({ matches: null, rankings: null, summary: null, teamNumber: 1234 })).toEqual([]);
  });
});
