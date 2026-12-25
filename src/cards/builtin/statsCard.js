import { setCardAutoScroll } from "./autoScroll.js";
import { renderEmptyInfo } from "../../ui/emptyState.js";
import { computeEventStats } from "../../core/teamStats.js";

function formatValue(value, digits = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "–";
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

function appendRow(container, label, value, accent = false) {
  const row = document.createElement("div");
  row.className = "stats-row";

  const labelElement = document.createElement("span");
  labelElement.className = "stats-label";
  labelElement.textContent = label;

  const valueElement = document.createElement("span");
  valueElement.className = accent ? "stats-value stats-accent" : "stats-value";
  valueElement.textContent = value;

  row.dataset.motionKey = `${container.firstChild?.textContent}:${label}`;
  row.dataset.motionValue = valueElement.textContent;

  row.append(labelElement, valueElement);
  container.appendChild(row);
}

// Each section is its own box so themes can arrange them in rows or columns.
function appendSection(container, title) {
  const section = document.createElement("section");
  section.className = "stats-section";
  const heading = document.createElement("h3");
  heading.className = "stats-section-title";
  heading.textContent = title;
  section.appendChild(heading);
  container.appendChild(section);
  return section;
}

function setMessage(container, message, isError = false) {
  setCardAutoScroll(container, false);
  container.replaceChildren();
  const text = document.createElement("p");
  text.className = isError ? "stats-error" : "stats-message";
  text.textContent = message;
  container.appendChild(text);
}

function setEmpty(container, info) {
  setCardAutoScroll(container, false);
  renderEmptyInfo(container, info);
}

// Team Stats fetches its own data, so it reports its own freshness to the status dot.
function reportStatus(element, state, lastUpdate = null) {
  const colors = { fresh: "green", failed: "red", offline: "red", none: "grey" };
  element._cardStatus = { state, color: colors[state], lastUpdate };
  window.dispatchEvent(new CustomEvent("pitbeacon:card-status"));
}

function renderSeason(container, data, teamNumber, year, eventSections = []) {
  container.replaceChildren();

  const heading = document.createElement("div");
  heading.className = "stats-team-heading";
  const team = document.createElement("strong");
  team.textContent = `Team ${teamNumber}`;
  const season = document.createElement("span");
  season.className = "stats-year";
  season.textContent = String(data.year || year);
  heading.append(team, season);
  const hero = document.createElement("div");
  hero.className = "stats-hero";
  hero.appendChild(heading);
  container.appendChild(hero);

  const primary = document.createElement("div");
  primary.className = "stats-primary";
  const primaryLabel = document.createElement("span");
  primaryLabel.className = "stats-label";
  primaryLabel.textContent = "Match13 expected points (xP)";
  const primaryValue = document.createElement("strong");
  primaryValue.className = "stats-primary-value";
  primaryValue.textContent = formatValue(data.xp);
  primaryValue.dataset.motionKey = "xp";
  primaryValue.dataset.motionValue = primaryValue.textContent;
  primary.append(primaryLabel, primaryValue);
  hero.appendChild(primary);

  for (const section of eventSections) {
    const box = appendSection(container, section.title);
    for (const entry of section.rows) {
      appendRow(box, entry.label, entry.value, entry.accent);
    }
  }

  const ranking = appendSection(container, "Season ranking");
  appendRow(ranking, "Normalized xP", formatValue(data.normXp));
  appendRow(ranking, "Match13 rank", data.rank ? `#${data.rank}` : "–", true);
  appendRow(
    ranking,
    "Percentile",
    typeof data.percentile === "number"
      ? `${formatValue(data.percentile)}%`
      : "–",
    true,
  );

  const scoring = appendSection(container, "Expected scoring");
  appendRow(scoring, "Autonomous", formatValue(data.xAuto));
  appendRow(scoring, "Teleoperated", formatValue(data.xTele));
  appendRow(scoring, "Endgame", formatValue(data.xEnd));

  const ratings = appendSection(container, "Comparison ratings");
  appendRow(ratings, "EPA", formatValue(data.epa));
  appendRow(ratings, "OPR", formatValue(data.opr));
  appendRow(ratings, "DPR", formatValue(data.dpr));

  const components = Object.entries(data.components || {});
  if (components.length) {
    const pieces = appendSection(container, "Estimated game pieces");
    for (const [name, value] of components) {
      appendRow(pieces, name, formatValue(value));
    }
  }

  const footer = document.createElement("div");
  footer.className = "stats-footer";
  const link = document.createElement("a");
  link.className = "stats-link";
  link.href = "https://www.match13.com/docs/api";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "About Match13 ratings ↗";
  footer.appendChild(link);
  container.appendChild(footer);
}

export function createStatsCard() {
  return {
    id: "stats-card",
    label: "Team Stats",
    icon: "chart-bar",
    builtin: true,
    statusSource: "match13",
    settings: {
      autoScroll: {
        type: "checkbox",
        label: "Auto-scroll team stats",
        default: false,
      },
      autoScrollSpeed: {
        type: "number",
        label: "Scroll speed",
        default: 30,
        min: 5,
        max: 120,
        step: 1,
      },
      showEventStats: {
        type: "checkbox",
        label: "Show event standing and scoring",
        default: true,
      },
    },
    render: async (element, state, sdk) => {
      if (!element._statsCardInitialized) {
        element.innerHTML = `
          <div class="stats-shell">
            <div class="stats-body"></div>
          </div>
        `;
        element._statsCardInitialized = true;
      }

      const body = element.querySelector(".stats-body");
      const teamNumber = String(sdk.getConfig("teamNumber") || "").trim();
      const cardSettings = sdk.getCardSettings("stats-card", {
        autoScroll: false,
        autoScrollSpeed: 30,
        showEventStats: true,
      });
      const eventSections = () =>
        cardSettings.showEventStats === false
          ? []
          : computeEventStats({
              matches: state.currentMatches,
              rankings: state.currentRankings,
              summary: state.currentTeamSummaryData?.teamSummary,
              teamNumber,
            });
      setCardAutoScroll(
        body,
        cardSettings.autoScroll,
        cardSettings.autoScrollSpeed,
      );
      const match13ApiKey = String(sdk.getConfig("match13apikey") || "")
        .trim()
        .replace(/^Bearer\s+/i, "");
      const match13ProxyUrl = String(sdk.getConfig("match13ProxyUrl") || "")
        .trim()
        .replace(/\/+$/, "");
      const year = state.fullDate instanceof Date
        ? state.fullDate.getFullYear()
        : new Date().getFullYear();

      const loadData = async () => {
        if (!/^\d+$/.test(teamNumber)) {
          setEmpty(body, { reason: "no-team", title: "Enter your team number", body: "Team stats need a valid team number. Set it in Settings.", action: "settings" });
          reportStatus(element, "none");
          return;
        }
        if (!match13ApiKey) {
          setEmpty(body, { reason: "no-key", title: "Add your Match13 key", body: "Team stats come from Match13. Create an API key at match13.com/account and paste it in Settings.", action: "settings" });
          reportStatus(element, "none");
          return;
        }
        if (navigator.onLine === false) {
          setEmpty(body, { reason: "offline", title: "You're offline", body: "Team stats need a connection. Press Refresh once you're back online.", action: null });
          reportStatus(element, "offline", element._cardStatus?.lastUpdate ?? null);
          return;
        }
        if (!match13ApiKey.startsWith("m13_live_")) {
          setMessage(body, "Match13 API keys should start with m13_live_. Check that the complete key was copied into Settings.", true);
          return;
        }
        if (!match13ProxyUrl) {
          setMessage(body, "PitBeacon's Match13 proxy has not been configured yet. Please try again later.", true);
          return;
        }

        setMessage(body, "Loading Match13 team stats…");
        try {
          const response = await fetch(
            `${match13ProxyUrl}/v1/teams/${teamNumber}/years/${year}`,
            { headers: { Authorization: `Bearer ${match13ApiKey}` } },
          );
          const responseText = await response.text();
          let responseData = null;
          if (responseText) {
            try {
              responseData = JSON.parse(responseText);
            } catch {
              if (response.ok) {
                throw new Error("Match13 returned an invalid response.");
              }
            }
          }
          const apiDetail =
            responseData?.detail || responseData?.title || responseData?.message;

          if (response.status === 404) {
            throw new Error(`Match13 has no season data for team ${teamNumber} in ${year}.`);
          }
          if (response.status === 401 || response.status === 403) {
            throw new Error(
              `Match13 rejected the API key (HTTP ${response.status}). The request uses the required Bearer authorization format. Verify the complete, active Match13 key from match13.com/account and save Settings.${apiDetail ? ` API detail: ${apiDetail}` : ""}`,
            );
          }
          if (response.status === 429) {
            throw new Error("Match13 rate limit reached. Try again later.");
          }
          if (!response.ok) {
            throw new Error(
              `Match13 request failed (HTTP ${response.status}).${apiDetail ? ` ${apiDetail}` : ""}`,
            );
          }

          if (!responseData || typeof responseData !== "object" || Array.isArray(responseData)) {
            throw new Error("Match13 returned an invalid team stats response.");
          }
          element._statsSeason = responseData;
          const sections = eventSections();
          element._statsSectionsKey = JSON.stringify(sections);
          renderSeason(body, responseData, teamNumber, year, sections);
          reportStatus(element, "fresh", Date.now());
          setCardAutoScroll(
            body,
            cardSettings.autoScroll,
            cardSettings.autoScrollSpeed,
          );
        } catch (error) {
          const message = error instanceof TypeError
            ? `Could not reach Match13 through PitBeacon's proxy. Please try again later. ${error.message}`
            : error.message || "An unexpected error occurred.";
          setMessage(body, message, true);
          reportStatus(element, "failed", element._cardStatus?.lastUpdate ?? null);
        }
      };

      const loadKey = `${teamNumber}:${year}:${match13ApiKey}:${match13ProxyUrl}`;
      if (element._statsLoadKey !== loadKey) {
        element._statsLoadKey = loadKey;
        element._statsSeason = null;
        await loadData();
        return;
      }

      // Event standing and scoring change as matches finish, so redraw the card
      // from the loaded season data when they do (and only then, so a scrolling
      // card is not disturbed).
      if (element._statsSeason) {
        const sections = eventSections();
        const sectionsKey = JSON.stringify(sections);
        if (sectionsKey !== element._statsSectionsKey) {
          element._statsSectionsKey = sectionsKey;
          renderSeason(body, element._statsSeason, teamNumber, year, sections);
        }
      }
    },
  };
}
