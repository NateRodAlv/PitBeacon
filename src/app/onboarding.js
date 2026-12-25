// First-run setup wizard and the one-time "What's new in 2027" card.
// Both are plain dialogs built with textContent; neither blocks the app.

import { ghostOut } from "../ui/motion.js";
import { config } from "./context.js";
import { applyBasicSettings } from "./settings.js";
import { saveCustomColors } from "./customColors.js";
import { applySiteStyle, getSiteStyle } from "./siteStyles.js";
import { hasRealTbaKey } from "../data/tba.js";
import { readModelFiles, saveRobotModel, MODEL_EXTENSIONS } from "../data/robotModel.js";
import { getNow, parseTestDate } from "../core/clock.js";
import { readString, writeString } from "../core/storage.js";

export const RUN_WIZARD_EVENT = "pitbeacon:run-wizard";
export const SHOW_WELCOME_EVENT = "pitbeacon:show-welcome";
const WIZARD_KEY = "setupWizardDone"; // "true" (finished) or "skipped"
// Bump the suffix when entries are added so the card is shown once more.
const WELCOME_KEY = "welcomeDismissed2027-2";
const TBA_API_BASE = "https://www.thebluealliance.com/api/v3";
const TBA_STATUS_URL = `${TBA_API_BASE}/status`;

const SITE_STYLE_CHOICES = [
  { value: "classic", name: "Classic", text: "Clean and balanced" },
  { value: "competition", name: "Competition", text: "Sports scoreboard with bold type" },
  { value: "broadcast", name: "Broadcast", text: "Minimal frosted glass" },
  { value: "whiteboard", name: "Whiteboard", text: "Dry-erase markers on white" },
  { value: "blueprint", name: "Blueprint", text: "Engineering drawing sheet" },
  { value: "bigboard", name: "Big Board", text: "Huge, high-contrast signage" },
];

const ACCENT_VARS = ["--accent", "--accent-hover", "--border-accent"];
const ACCENTS = [
  { name: "Indigo (default)", values: null },
  { name: "Blue", values: ["rgb(30, 90, 200)", "rgb(50, 110, 220)", "rgba(30, 90, 200, 0.6)"] },
  { name: "Green", values: ["rgb(22, 120, 70)", "rgb(30, 145, 88)", "rgba(22, 120, 70, 0.6)"] },
  { name: "Crimson", values: ["rgb(150, 30, 45)", "rgb(180, 45, 62)", "rgba(150, 30, 45, 0.6)"] },
  { name: "Amber", values: ["rgb(170, 105, 10)", "rgb(200, 128, 20)", "rgba(170, 105, 10, 0.6)"] },
  { name: "Violet", values: ["rgb(100, 50, 160)", "rgb(122, 70, 190)", "rgba(100, 50, 160, 0.6)"] },
];

function h(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? "" : value);
  }
  kids.forEach((kid) => kid != null && node.append(kid));
  return node;
}

async function fetchTbaJson(path, key) {
  const response = await fetch(`${TBA_API_BASE}${path}`, {
    headers: { "X-TBA-Auth-Key": key },
  });
  if (!response.ok) {
    const message = response.status === 401
      ? "TBA rejected the API key."
      : `TBA request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  return response.json();
}

function eventDays(event) {
  const start = parseTestDate(event.start_date);
  const end = parseTestDate(event.end_date);
  if (!start || !end) return [];
  const firstDay = new Date(start.year, start.month, start.day);
  const lastDay = new Date(end.year, end.month, end.day);
  if (
    firstDay.getFullYear() !== start.year
    || firstDay.getMonth() !== start.month
    || firstDay.getDate() !== start.day
    || lastDay.getFullYear() !== end.year
    || lastDay.getMonth() !== end.month
    || lastDay.getDate() !== end.day
    || firstDay > lastDay
  ) return [];

  const days = [];
  for (const date = firstDay; date <= lastDay; date.setDate(date.getDate() + 1)) {
    const value = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
    days.push({
      value,
      label: `${date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${value}`,
    });
  }
  return days;
}

/** A modal dialog with a backdrop. Returns { dialog, close }. Escape and `onDismiss` close it. */
function openDialog({ labelId, className, onDismiss }) {
  const backdrop = h("div", { class: "pb-dialog-backdrop" });
  const dialog = h("div", { class: `pb-dialog ${className}`, role: "dialog", "aria-modal": "true", "aria-labelledby": labelId });
  backdrop.appendChild(dialog);
  const previousFocus = document.activeElement;
  const close = () => {
    document.removeEventListener("keydown", onKey, true);
    ghostOut(backdrop);
    backdrop.remove();
    previousFocus?.focus?.();
  };
  const onKey = (event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onDismiss();
    }
  };
  document.addEventListener("keydown", onKey, true);
  document.body.appendChild(backdrop);
  return { dialog, close };
}

// ───────── What's new ─────────

const WHATS_NEW = [
  ["Match predictions", "Upcoming matches show a predicted winner and score. Match13 is used when you add a key; otherwise PitBeacon estimates from The Blue Alliance's results."],
  ["Three more themes", "Whiteboard, Blueprint and Big Board join Classic, Competition and Broadcast. Each has its own look and card animations."],
  ["Motion", "Cards, windows and the layout editor now animate as they appear and change. Turn it off in Settings > Appearance."],
  ["Tidier top bar", "The clock and buttons are arranged to fit wide, narrow and upright screens."],
  ["Try before you pick", "In the Appearance editor, hover a theme to preview it on your layout."],
  ["See what a color changes", "Edit a color, or pick something on the page, and everything using that color is outlined."],
  ["Guided setup", "Setup now explains each step and finishes with a summary you can check."],
  ["Setup wizard", "Team number, TBA key, robot model and colors in one short flow. Re-run it any time from Settings."],
  ["Note Cards", "Merged all pit notes into one comprehensive card. Integrated with the 3D viewer to pin notes to parts."],
  ["Next-match banner", "A slim strip with your next match, the countdown and your alliance color. It turns urgent near the alert time."],
  ["Card status dots", "A dot in each card's corner shows data freshness. Hover it for the last update time."],
  ["New 3D viewer", "A new 3D Robot Viewer card to import and view your robot model, pin repair notes to parts, and see the robot in different poses. Export your model from CAD as a .glb, .gltf or .urdf file (with its mesh files) and load it in the card. .urdf files have mate connectors imported with them."],
  ["New themes", "Three website themes: Classic, Competition (scoreboard) and Broadcast (frosted glass). Cards rearrange themselves to fit their shape in each. Pick one in the setup wizard or Settings > Appearance."],
  ["Updated layout editor", "Drag cards from the palette, resize them on the grid, and preview the result as you edit."],
  ["Smarter scrolling", "Scroll auto-scrolling cards by hand and they pause, then pick up again. The match card can also keep your next match pinned while the rest scrolls."],
  ["Helpful empty cards", "Cards with no data now say why and what to do next."],
];

let welcomeOpen = false;

export function showWelcome() {
  if (welcomeOpen) return;
  welcomeOpen = true;
  const dismiss = () => {
    writeString(WELCOME_KEY, "true");
    welcomeOpen = false;
    close();
  };
  const { dialog, close } = openDialog({ labelId: "welcomeTitle", className: "welcome-card", onDismiss: dismiss });
  dialog.append(
    h("button", { type: "button", class: "pb-dialog-x", "aria-label": "Dismiss", text: "×", onclick: dismiss }),
    h("p", { class: "pb-eyebrow", text: "PitBeacon · newest first" }),
    h("h2", { id: "welcomeTitle", class: "pb-dialog-title", text: "What's new in 2027" }),
    h("ul", { class: "welcome-list" }, ...WHATS_NEW.map(([title, text]) => h("li", {}, h("strong", { text: title }), h("span", { text })))),
    h("p", { class: "pb-dialog-note", text: "You can bring this back from Settings > Setup & what's new." }),
    h("div", { class: "pb-dialog-actions" }, h("button", { type: "button", class: "pb-btn pb-btn-primary", text: "Got it", onclick: dismiss })),
  );
  dialog.querySelector(".pb-btn-primary").focus();
}

function maybeShowWelcome() {
  if (readString(WELCOME_KEY) !== "true") showWelcome();
}

// ───────── Setup wizard ─────────

let wizardOpen = false;

export function openSetupWizard() {
  if (wizardOpen) return;
  wizardOpen = true;

  const draft = {
    team: readString("teamNumber", "") || "",
    key: hasRealTbaKey(config) ? config.tbaapikey : "",
    match13key: readString("match13apikey", "") || "",
    testMode: readString("testMode") === "true",
    testDate: readString("testDate", "") || "",
    testEvents: [],
    testEventKey: "",
    modelFiles: null,
    modelName: "",
    accent: 0,
    siteStyle: getSiteStyle(),
  };
  const originalSiteStyle = getSiteStyle();
  const original = Object.fromEntries(ACCENT_VARS.map((name) => [name, document.documentElement.style.getPropertyValue(name)]));
  let step = 0;

  const finish = (outcome) => {
    writeString(WIZARD_KEY, outcome);
    wizardOpen = false;
    close();
    maybeShowWelcome();
  };
  const skip = () => {
    if (getSiteStyle() !== originalSiteStyle) applySiteStyle(originalSiteStyle, false);
    ACCENT_VARS.forEach((name) => {
      if (original[name]) document.documentElement.style.setProperty(name, original[name]);
      else document.documentElement.style.removeProperty(name);
    });
    finish("skipped");
  };
  const { dialog, close } = openDialog({ labelId: "wizardTitle", className: "setup-wizard", onDismiss: skip });

  const STEPS = [stepTeam, stepPredictions, stepLook, stepModel, stepTestMode, stepReady];
  // Required things first, then what you see, then the extras.
  const INFO = [
    {
      title: "Your team", tab: "Team",
      lead: "Start here: everything on the display is about your team.",
      points: ["Your next matches and countdowns", "Event rankings and record", "Webcasts for the event you're at"],
    },
    {
      title: "Match predictions", tab: "Predictions", optional: true,
      lead: "Add a Match13 key for sharper predictions and season stats.",
      points: ["Predicted winner and score on each match", "The team stats card", "Without a key, predictions are estimated from TBA results"],
    },
    {
      title: "Theme & color", tab: "Look", optional: true,
      lead: "Pick how the display looks. It changes behind this window as you choose.",
      points: ["Each theme has its own type and card animations", "Cards rearrange to fit their size", "Fine-tune any color later in Settings > Appearance"],
    },
    {
      title: "Robot model", tab: "Robot", optional: true,
      lead: "Add your CAD export to see your robot in 3D.",
      points: ["Spin and pose it on the display", "Pin repair notes to individual parts", "Takes .glb, .gltf or .urdf"],
    },
    {
      title: "Test run", tab: "Test", optional: true,
      lead: "No event today? Replay a past one to check your layout.",
      points: ["The app treats that day as today", "The time of day stays the same", "Turn it off in Settings before your event"],
    },
    {
      title: "Ready to go", tab: "Finish",
      lead: "Check your choices, then finish to save them.",
      points: ["Layout editor: move and resize cards", "Cards: add more or make your own", "Settings: alerts, auto-hide and portrait mode"],
    },
  ];
  let reached = 0;

  const goTo = (index) => {
    step = index;
    render();
  };

  async function apply() {
    const team = draft.team.trim();
    const key = draft.key.trim();
    const match13key = draft.match13key.trim();
    applyBasicSettings({
      teamNumber: /^\d{1,5}$/.test(team) ? team : null,
      tbaKey: key || null,
      match13Key: match13key,
      testMode: draft.testMode,
      testDate: draft.testDate,
    });
    if (draft.modelFiles) {
      try {
        await saveRobotModel(draft.modelFiles);
      } catch (error) {
        console.warn("Could not save the robot model from setup:", error);
      }
    }
    saveCustomColors();
    try {
      applySiteStyle(draft.siteStyle);
    } catch (error) {
      console.warn("Could not save the theme from setup:", error);
    }
    finish("true");
  }

  function testDateMissing() {
    return draft.testMode && !parseTestDate(draft.testDate);
  }

  function advance() {
    if (STEPS[step] === stepTestMode && testDateMissing()) {
      const result = dialog.querySelector("#wizardTestModeResult");
      result.dataset.ok = "false";
      result.textContent = "Choose an event day before continuing with Test Mode enabled.";
      return;
    }
    if (step === STEPS.length - 1) apply();
    else goTo(step + 1);
  }

  function render() {
    const info = INFO[step];
    reached = Math.max(reached, step);
    const body = STEPS[step]();
    const last = step === STEPS.length - 1;
    const tabs = h("ol", { class: "wizard-steps", "aria-label": `Step ${step + 1} of ${STEPS.length}` }, ...INFO.map((entry, index) => h(
      "li",
      { class: index === step ? "active" : index < step ? "done" : "" },
      h("button", {
        type: "button",
        text: entry.tab,
        disabled: index > reached,
        "aria-current": index === step ? "step" : null,
        onclick: () => goTo(index),
      }),
    )));
    // Let the layout show through while its look is being chosen.
    dialog.parentElement.classList.toggle("see-through", STEPS[step] === stepLook);
    dialog.replaceChildren(
      h(
        "header",
        { class: "wizard-header" },
        tabs,
        h("p", { class: "pb-eyebrow", text: `Setup · step ${step + 1} of ${STEPS.length}${info.optional ? " · optional" : ""}` }),
        h("h2", { id: "wizardTitle", class: "pb-dialog-title", text: info.title }),
        h("p", { class: "wizard-lead", text: info.lead }),
      ),
      h(
        "div",
        { class: "wizard-layout" },
        body,
        h(
          "aside",
          { class: "wizard-info" },
          h("strong", { text: last ? "Good to know" : "What you get" }),
          h("ul", {}, ...info.points.map((point) => h("li", { text: point }))),
        ),
      ),
      h(
        "div",
        { class: "pb-dialog-actions" },
        h("button", { type: "button", class: "pb-btn pb-btn-link", text: "Skip setup", onclick: skip }),
        h("span", { class: "pb-spacer" }),
        step > 0 ? h("button", { type: "button", class: "pb-btn", text: "Back", onclick: () => goTo(step - 1) }) : null,
        h("button", { type: "button", class: "pb-btn pb-btn-primary", "data-wizard-next": "", text: last ? "Finish" : "Next", onclick: advance }),
      ),
    );
    (dialog.querySelector('.wizard-body input:is([type="text"], [type="password"])')
      || dialog.querySelector("[data-wizard-next]"))?.focus();
  }

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target.matches?.('input:is([type="text"], [type="password"])')) {
      event.preventDefault();
      advance();
    }
  });

  function field(labelText, input, hint) {
    return h("label", { class: "wizard-field" }, h("span", { text: labelText }), input, hint ? h("small", { text: hint }) : null);
  }

  function stepTeam() {
    const team = h("input", { type: "text", inputmode: "numeric", maxlength: "5", placeholder: "e.g. 7250", value: draft.team, autocomplete: "off" });
    const key = h("input", { type: "password", placeholder: "Paste your TBA read key", value: draft.key, autocomplete: "off" });
    const tbaResult = h("p", { class: "wizard-result", role: "status", "aria-live": "polite" });
    team.addEventListener("input", () => {
      if (draft.team !== team.value) {
        draft.testDate = "";
        draft.testEvents = [];
        draft.testEventKey = "";
      }
      draft.team = team.value;
      tbaResult.textContent = "";
    });
    key.addEventListener("input", () => { draft.key = key.value; tbaResult.textContent = ""; });
    const testTba = h("button", { type: "button", class: "pb-btn", text: "Test TBA key" });
    testTba.addEventListener("click", async () => {
      const value = key.value.trim();
      tbaResult.dataset.ok = "false";
      if (!hasRealTbaKey({ tbaapikey: value })) { tbaResult.textContent = "Paste a key first."; return; }
      tbaResult.textContent = "Checking…";
      try {
        const response = await fetch(TBA_STATUS_URL, { headers: { "X-TBA-Auth-Key": value } });
        tbaResult.dataset.ok = String(response.ok);
        tbaResult.textContent = response.ok ? "Key works." : response.status === 401 ? "TBA rejected that key. Check that it was copied completely." : `TBA answered with HTTP ${response.status}.`;
        const number = team.value.trim();
        if (response.ok && /^\d{1,5}$/.test(number)) {
          // A friendly confirmation that the number is the right team.
          const found = await fetchTbaJson(`/team/frc${number}`, value).catch(() => null);
          if (found?.nickname) tbaResult.textContent = `Key works. Hello, ${found.nickname}!`;
        }
      } catch {
        tbaResult.textContent = "Couldn't reach TBA. You can still continue and check later.";
      }
    });
    return h(
      "div",
      { class: "wizard-body" },
      field("Team number", team),
      field("TBA read API key", key, "Sign in at thebluealliance.com/account, then add a key under Read API Keys. Stored only in this browser."),
      h("div", { class: "wizard-inline" }, testTba, tbaResult),
    );
  }

  function stepPredictions() {
    const team = { value: draft.team };
    const match13key = h("input", { type: "password", placeholder: "Paste your Match13 read key", value: draft.match13key, autocomplete: "off" });
    const match13Result = h("p", { class: "wizard-result", role: "status", "aria-live": "polite" });
    match13key.addEventListener("input", () => { draft.match13key = match13key.value; match13Result.textContent = ""; });
    const testMatch13 = h("button", { type: "button", class: "pb-btn", text: "Test Match13 key" });
    testMatch13.addEventListener("click", async () => {
      const value = match13key.value.trim().replace(/^Bearer\s+/i, "");
      match13Result.dataset.ok = "false";
      if (!value) { match13Result.textContent = "Paste a key first."; return; }
      if (!value.startsWith("m13_live_")) {
        match13Result.textContent = "Match13 keys should start with m13_live_. Check that the complete key was copied.";
        return;
      }
      const teamNumber = team.value.trim();
      if (!/^\d{1,5}$/.test(teamNumber)) {
        match13Result.textContent = "Enter a valid team number to test this key.";
        return;
      }
      const proxyUrl = String(config.match13ProxyUrl || "").trim().replace(/\/+$/, "");
      if (!proxyUrl) {
        match13Result.textContent = "PitBeacon's Match13 proxy is not configured. You can still continue and check later.";
        return;
      }
      const year = getNow(config).getFullYear();
      match13Result.textContent = "Checking…";
      try {
        const response = await fetch(`${proxyUrl}/v1/teams/${teamNumber}/years/${year}`, {
          headers: { Authorization: `Bearer ${value}` },
        });
        match13Result.dataset.ok = String(response.ok);
        if (response.ok) {
          match13Result.textContent = "Key works.";
        } else if (response.status === 401 || response.status === 403) {
          match13Result.textContent = "Match13 rejected that key. Check that it was copied completely.";
        } else if (response.status === 404) {
          match13Result.textContent = "Match13 returned no data for this team and season. Check the team number and season.";
        } else {
          match13Result.textContent = `Match13 answered with HTTP ${response.status}.`;
        }
      } catch {
        match13Result.textContent = "Couldn't reach Match13 through PitBeacon's proxy. You can still continue and check later.";
      }
    });
    return h(
      "div",
      { class: "wizard-body" },
      field("Match13 read API key", match13key, "Create one at match13.com/account under Read API Keys. Stored only in this browser and sent through a Cloudflare worker."),
      h("div", { class: "wizard-inline" }, testMatch13, match13Result),
      h("p", { class: "wizard-skip-note", text: "No key? Press Next." }),
    );
  }

  function stepModel() {
    const status = h("p", { class: "wizard-result", role: "status", "aria-live": "polite", text: draft.modelName ? `Ready: ${draft.modelName}` : "" });
    status.dataset.ok = draft.modelName ? "true" : "";
    const onPick = async (input) => {
      const files = Array.from(input.files || []);
      if (!files.some((file) => MODEL_EXTENSIONS.test(file.name))) {
        status.dataset.ok = "false";
        status.textContent = "Choose a .urdf, .glb or .gltf file.";
        return;
      }
      draft.modelFiles = await readModelFiles(files);
      draft.modelName = files.find((file) => MODEL_EXTENSIONS.test(file.name)).name;
      status.dataset.ok = "true";
      status.textContent = `Ready: ${draft.modelName} (loads when you finish)`;
    };
    const file = h("input", { type: "file", multiple: true, accept: ".urdf,.glb,.gltf,.stl,.obj,.dae,.bin,.png,.jpg,.jpeg,.webp", class: "wizard-file" });
    const folder = h("input", { type: "file", multiple: true, webkitdirectory: true, class: "wizard-file" });
    file.addEventListener("change", () => onPick(file));
    folder.addEventListener("change", () => onPick(folder));
    return h(
      "div",
      { class: "wizard-body" },
      field("Model file (.glb, .gltf or .urdf)", file, "A URDF needs its mesh files too: pick them together, or choose the whole export folder below."),
      field("Or a whole URDF export folder", folder),
      status,
      h("p", { class: "wizard-skip-note", text: "No model yet? Just press Next. You can load one in the 3D Robot Viewer card any time." }),
    );
  }

  function stepTestMode() {
    const enabled = h("input", { type: "checkbox", checked: draft.testMode });
    const scan = h("button", { type: "button", class: "pb-btn", text: "Find attended events" });
    const eventsSelect = h("select", { disabled: true });
    const daySelect = h("select", { disabled: true });
    const result = h("p", { id: "wizardTestModeResult", class: "wizard-result", role: "status", "aria-live": "polite" });

    function updateDayOptions() {
      daySelect.replaceChildren();
      const event = draft.testEvents.find((entry) => entry.key === draft.testEventKey);
      if (!event) {
        daySelect.appendChild(h("option", { value: "", text: "Choose an event first" }));
        daySelect.disabled = true;
        return;
      }

      const days = eventDays(event);
      days.forEach(({ value, label }) => daySelect.appendChild(h("option", { value, text: label })));
      daySelect.disabled = !days.length;
      const selectedDate = days.some(({ value }) => value === draft.testDate)
        ? draft.testDate
        : days[0]?.value || "";
      daySelect.value = selectedDate;
      if (selectedDate) draft.testDate = selectedDate;
    }

    function updateEventOptions() {
      eventsSelect.replaceChildren(
        h("option", {
          value: "",
          text: draft.testEvents.length ? "Choose an event" : "Find events first",
        }),
        ...draft.testEvents.map((event) =>
          h("option", {
            value: event.key,
            text: `${event.name || event.key} · ${event.start_date}`,
          }),
        ),
      );
      eventsSelect.disabled = !draft.testEvents.length;
      if (draft.testEvents.some((event) => event.key === draft.testEventKey)) {
        eventsSelect.value = draft.testEventKey;
      } else {
        eventsSelect.value = "";
      }
      updateDayOptions();
    }

    enabled.addEventListener("change", () => {
      draft.testMode = enabled.checked;
      result.textContent = "";
    });
    eventsSelect.addEventListener("change", () => {
      draft.testEventKey = eventsSelect.value;
      updateDayOptions();
      result.textContent = "";
    });
    daySelect.addEventListener("change", () => {
      draft.testDate = daySelect.value;
      result.dataset.ok = "true";
      result.textContent = `Test date set to ${draft.testDate}.`;
    });
    scan.addEventListener("click", async () => {
      const teamNumber = draft.team.trim();
      if (!/^\d{1,5}$/.test(teamNumber)) {
        result.dataset.ok = "false";
        result.textContent = "Enter a valid team number on the Team step.";
        return;
      }
      const key = draft.key.trim();
      if (!hasRealTbaKey({ tbaapikey: key })) {
        result.dataset.ok = "false";
        result.textContent = "Enter a TBA read API key on the Team step to find events.";
        return;
      }

      scan.disabled = true;
      const navigationButtons = dialog.querySelectorAll(".pb-dialog-actions .pb-btn:not(.pb-btn-link), .wizard-steps button:not(:disabled)");
      navigationButtons.forEach((button) => { button.disabled = true; });
      draft.testEvents = [];
      draft.testEventKey = "";
      updateEventOptions();
      result.dataset.ok = "";
      result.textContent = "Finding attended events…";
      try {
        const years = await fetchTbaJson(`/team/frc${teamNumber}/years_participated`, key);
        if (!Array.isArray(years)) throw new Error("TBA returned an invalid event history.");
        if (years.some((year) => !Number.isInteger(year))) {
          throw new Error("TBA returned an invalid event history.");
        }
        const eventLists = await Promise.all(
          [...new Set(years)].map((year) =>
            fetchTbaJson(`/team/frc${teamNumber}/events/${year}/simple`, key),
          ),
        );
        if (eventLists.some((events) => !Array.isArray(events))) {
          throw new Error("TBA returned invalid event data.");
        }
        const today = new Date();
        const todayString = [
          today.getFullYear(),
          String(today.getMonth() + 1).padStart(2, "0"),
          String(today.getDate()).padStart(2, "0"),
        ].join("-");
        const seen = new Set();
        draft.testEvents = eventLists
          .flat()
          .filter((event) => {
            if (!event?.key || !event.start_date || event.start_date > todayString || !eventDays(event).length || seen.has(event.key)) return false;
            seen.add(event.key);
            return true;
          })
          .sort((a, b) => b.start_date.localeCompare(a.start_date));

        const matchingDate = draft.testEvents.find((event) =>
          eventDays(event).some(({ value }) => value === draft.testDate),
        );
        draft.testEventKey = matchingDate?.key || draft.testEvents[0]?.key || "";
        updateEventOptions();
        result.dataset.ok = draft.testEvents.length ? "true" : "false";
        result.textContent = draft.testEvents.length
          ? `Found ${draft.testEvents.length} events. Select an event and day.`
          : "No attended events with dates were found for this team.";
      } catch (error) {
        result.dataset.ok = "false";
        result.textContent = `Could not load team events: ${error.message}`;
      } finally {
        scan.disabled = false;
        navigationButtons.forEach((button) => { button.disabled = false; });
      }
    });

    updateEventOptions();
    return h(
      "div",
      { class: "wizard-body" },
      field("Enable Test Mode", enabled),
      h("div", { class: "wizard-inline" }, scan),
      field("Attended event", eventsSelect),
      field("Event day", daySelect),
      result,
    );
  }

  function themeChoices() {
    const group = h("div", { class: "wizard-themes", role: "radiogroup", "aria-label": "Theme" });
    const select = (value) => {
      draft.siteStyle = value;
      // Preview it right away; it is only saved when setup is finished.
      applySiteStyle(value, false);
      group.querySelectorAll("button").forEach((button) => button.setAttribute("aria-checked", String(button.dataset.siteStyle === value)));
    };
    SITE_STYLE_CHOICES.forEach(({ value, name, text }) => {
      const button = h(
        "button",
        { type: "button", role: "radio", class: "site-style-option", "data-site-style": value, "aria-checked": String(value === draft.siteStyle) },
        h("span", { class: `site-style-preview site-style-preview-${value}`, "aria-hidden": "true" },
          h("span", { class: "site-style-preview-header" }),
          h("span", { class: "site-style-preview-card" }, h("i"), h("i"), h("i"))),
        h("strong", { text: name }),
        h("span", { class: "site-style-description", text }),
      );
      button.addEventListener("click", () => select(value));
      group.appendChild(button);
    });
    return group;
  }

  function stepLook() {
    const group = h("div", { class: "wizard-swatches", role: "radiogroup", "aria-label": "Accent color" });
    const select = (index) => {
      draft.accent = index;
      const values = ACCENTS[index].values;
      ACCENT_VARS.forEach((name, i) => {
        if (values) document.documentElement.style.setProperty(name, values[i]);
        else document.documentElement.style.removeProperty(name);
      });
      group.querySelectorAll("button").forEach((button, i) => button.setAttribute("aria-checked", String(i === index)));
    };
    ACCENTS.forEach((accent, index) => {
      const swatch = h("button", { type: "button", role: "radio", class: "wizard-swatch", "aria-checked": String(index === draft.accent), title: accent.name, "aria-label": accent.name });
      swatch.style.background = accent.values ? accent.values[0] : "rgb(47, 48, 112)";
      swatch.addEventListener("click", () => select(index));
      group.appendChild(swatch);
    });
    return h(
      "div",
      { class: "wizard-body" },
      themeChoices(),
      h("p", { class: "wizard-subhead", text: "Accent color" }),
      group,
    );
  }

  function stepReady() {
    const team = draft.team.trim();
    const rows = [
      ["Team", /^\d{1,5}$/.test(team) ? team : "Not set", 0],
      ["TBA key", draft.key.trim() ? "Added" : "Missing: matches won't load", 0],
      ["Predictions", draft.match13key.trim() ? "Match13" : "Estimated from TBA", 1],
      ["Theme", `${SITE_STYLE_CHOICES.find(({ value }) => value === draft.siteStyle)?.name} · ${ACCENTS[draft.accent].name.replace(" (default)", "")}`, 2],
      ["Robot model", draft.modelName || "None yet", 3],
      ["Test mode", draft.testMode ? draft.testDate || "On, no day chosen" : "Off", 4],
    ];
    return h(
      "div",
      { class: "wizard-body" },
      h("ul", { class: "wizard-summary" }, ...rows.map(([label, value, index]) => h(
        "li",
        {},
        h("span", { text: label }),
        h("strong", { text: value }),
        h("button", { type: "button", class: "pb-btn wizard-change", text: "Change", "aria-label": `Change ${label.toLowerCase()}`, onclick: () => goTo(index) }),
      ))),
    );
  }

  render();
}

// ───────── Start-up ─────────

/** Replaces the old "open Settings when there is no key". Runs once per browser. */
export function startOnboarding() {
  window.addEventListener(RUN_WIZARD_EVENT, openSetupWizard);
  window.addEventListener(SHOW_WELCOME_EVENT, showWelcome);

  const done = readString(WIZARD_KEY);
  if (!done && !hasRealTbaKey(config)) {
    openSetupWizard(); // the welcome card follows once the wizard closes
    return;
  }
  // Already set up (an existing user, or finished before): no wizard, just the one-time card.
  if (!done) writeString(WIZARD_KEY, "true");
  maybeShowWelcome();
}
