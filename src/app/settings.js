// Settings: loading saved values into config and the form, saving them back,
// and the small amount of wiring the Settings panel needs.

import {
  config,
  stateManager,
  dataSources,
  registry,
  devCardRuntime,
  renderLayout,
} from "./context.js";
import { displayMessage } from "../core/notifications.js";
import { readString, readJson, writeString, removeKey } from "../core/storage.js";
import { getNow, parseTestDate } from "../core/clock.js";
import { migrateHiddenList, migrateLayout } from "../core/layoutMigration.js";
import { detectConfigurableSettings } from "../data/cardCatalog.js";
import { getCardSettingValues } from "./cardSettings.js";
import { getData } from "./polling.js";
import {
  refreshProfileUI,
  restartAutoSwap,
  saveCurrentAsProfile,
  switchToProfile,
} from "./profiles.js";
import {
  loadCustomColors,
  setupCustomColorsEditor,
  syncBroadcastColorOptions,
  updateCustomColorPicker,
} from "./customColors.js";
import { loadCardAppearance } from "./cardAppearance.js";
import { getSiteStyle, loadSiteStyle, setupSiteStyleEditor } from "./siteStyles.js";
import { updateTimeDisplay } from "./clock.js";
import { OPEN_SETTINGS_EVENT } from "../ui/emptyState.js";
import { updateNextMatchBanner } from "./nextMatchBanner.js";
import { loadOrientation, setPortraitMode } from "./orientation.js";
import { clearApplicationData } from "../core/resetApplication.js";

const $ = (id) => document.getElementById(id);

function applyMotionPreference(enabled) {
  document.documentElement.classList.toggle("motion-effects-disabled", !enabled);
}

function parseJson(key, fallback) {
  return readJson(key, fallback);
}

function registerDeveloperCards() {
  const stored = parseJson("developerCards", null);
  if (!stored || typeof stored !== "object") return;
  config.developerCards = stored;
  for (const [id, def] of Object.entries(stored)) {
    def.settings = def.settings && Object.keys(def.settings).length ? def.settings : detectConfigurableSettings(def.js || "");
    def.settingsValues = getCardSettingValues({ id, ...def });
    registry.register(id, devCardRuntime.createCardDefinition(id, def));
  }
}

export function loadSettings() {
  const teamNumber = readString("teamNumber");
  if (teamNumber) {
    config.teamNumber = teamNumber;
    $("teamNumber").value = teamNumber;
    stateManager.update({ teamNumber: Number.parseInt(teamNumber, 10) });
  }
  const tbaKey = readString("tbaapikey");
  if (tbaKey) {
    config.tbaapikey = tbaKey;
    $("tbaapikey").value = tbaKey;
  }
  const match13Key = readString("match13apikey");
  if (match13Key) {
    config.match13apikey = match13Key;
    $("match13apikey").value = match13Key;
  }

  config.theme = readString("theme", "dark");
  document.documentElement.setAttribute("data-theme", config.theme);

  config.noteAlarmToggle = readString("noteAlarmToggle") === "true";
  config.noteAlarmSound = readString("noteAlarmSound", "alarm1");
  $("noteAlarmToggle").checked = config.noteAlarmToggle;
  $("noteAlarmSound").value = config.noteAlarmSound;

  config.matchAlarmToggle = readString("matchAlarmToggle") !== "false";
  config.matchAlertThreshold = Number.parseInt(readString("matchAlertThreshold", "300"), 10) || 300;
  config.matchAlarmSound = readString("matchAlarmSound", "alarm1");
  $("matchAlarmToggle").checked = config.matchAlarmToggle;
  $("matchAlertThreshold").value = config.matchAlertThreshold;
  $("matchAlarmSound").value = config.matchAlarmSound;

  config.showNextMatchBanner = readString("showNextMatchBanner") !== "false";
  $("showNextMatchBanner").checked = config.showNextMatchBanner;

  config.showCardStatusDots = readString("showCardStatusDots") !== "false";
  $("showCardStatusDots").checked = config.showCardStatusDots;

  config.motionEffects = readString("motionEffects") !== "false";
  $("motionEffects").checked = config.motionEffects;
  applyMotionPreference(config.motionEffects);

  config.autoHideTopBar = readString("autoHideTopBar") === "true";
  config.autoHideTopBarDelay = Math.min(
    300,
    Math.max(1, Number.parseInt(readString("autoHideTopBarDelay", "5"), 10) || 5),
  );
  $("autoHideTopBar").checked = config.autoHideTopBar;
  $("autoHideTopBarDelay").value = config.autoHideTopBarDelay;
  $("autoHideTopBarDelay").disabled = !config.autoHideTopBar;

  config.gridCols = Number.parseInt(readString("gridCols", config.gridCols), 10) || config.gridCols;
  config.gridRows = Number.parseInt(readString("gridRows", config.gridRows), 10) || config.gridRows;
  config.gridSize = config.gridCols;

  const layout = parseJson("layout", null);
  if (layout && typeof layout === "object") config.layout = migrateLayout(layout);

  const hidden = parseJson("hiddenCards", null);
  config.hiddenSections = Array.isArray(hidden) ? migrateHiddenList(hidden) : [];

  const profiles = parseJson("layoutProfiles", null);
  config.layoutProfiles = profiles && typeof profiles === "object" ? profiles : {};
  for (const profile of Object.values(config.layoutProfiles)) {
    if (!profile || typeof profile !== "object") continue;
    migrateLayout(profile.layout);
    if (Array.isArray(profile.hiddenCards)) profile.hiddenCards = migrateHiddenList(profile.hiddenCards);
  }
  config.activeProfileName = readString("activeProfileName", "Default");

  registerDeveloperCards();

  config.testMode = readString("testMode") === "true";
  config.testDate = readString("testDate", "");
  $("testMode").checked = config.testMode;
  if (config.testDate) $("testDate").value = config.testDate;
  $("testDate").style.display = config.testMode ? "block" : "none";
  const now = getNow(config);
  stateManager.update({ fullDate: now, isTestMode: config.testMode && now !== null });

  config.autoSwapEnabled = readString("autoSwapEnabled") === "true";
  config.autoSwapInterval = Number.parseInt(readString("autoSwapInterval", "30"), 10) || 30;
  $("autoSwapEnabled").checked = config.autoSwapEnabled;
  $("autoSwapInterval").value = config.autoSwapInterval;

  loadOrientation();

  refreshProfileUI();
  loadCustomColors();
  loadCardAppearance();
  loadSiteStyle();
}

function saveSettings() {
  const previousShowCardStatusDots = config.showCardStatusDots;
  config.teamNumber = $("teamNumber").value.trim();
  config.tbaapikey = $("tbaapikey").value.trim();
  config.match13apikey = $("match13apikey").value.trim();
  config.noteAlarmToggle = $("noteAlarmToggle").checked;
  config.noteAlarmSound = $("noteAlarmSound").value;
  config.matchAlarmToggle = $("matchAlarmToggle").checked;
  config.matchAlertThreshold = Number.parseInt($("matchAlertThreshold").value, 10) || 300;
  config.matchAlarmSound = $("matchAlarmSound").value;
  config.autoSwapEnabled = $("autoSwapEnabled").checked;
  config.autoSwapInterval = Number.parseInt($("autoSwapInterval").value, 10) || 30;
  config.showNextMatchBanner = $("showNextMatchBanner").checked;
  config.showCardStatusDots = $("showCardStatusDots").checked;
  config.motionEffects = $("motionEffects").checked;
  config.autoHideTopBar = $("autoHideTopBar").checked;
  config.autoHideTopBarDelay = Math.min(
    300,
    Math.max(1, Number.parseInt($("autoHideTopBarDelay").value, 10) || 5),
  );
  $("autoHideTopBarDelay").value = config.autoHideTopBarDelay;

  const testMode = $("testMode").checked;
  const testDate = $("testDate").value.trim();
  if (testMode && !parseTestDate(testDate)) {
    displayMessage("Test Mode needs a date like 2026-04-26.", "error");
    return false;
  }
  config.testMode = testMode;
  config.testDate = testMode ? testDate : "";

  stateManager.update({ teamNumber: Number.parseInt(config.teamNumber, 10) || config.teamNumber });

  writeString("teamNumber", config.teamNumber);
  writeString("tbaapikey", config.tbaapikey);
  writeString("match13apikey", config.match13apikey);
  writeString("theme", config.theme);
  writeString("noteAlarmToggle", config.noteAlarmToggle);
  writeString("noteAlarmSound", config.noteAlarmSound);
  writeString("matchAlarmToggle", config.matchAlarmToggle);
  writeString("matchAlertThreshold", config.matchAlertThreshold);
  writeString("matchAlarmSound", config.matchAlarmSound);
  writeString("showNextMatchBanner", config.showNextMatchBanner);
  writeString("showCardStatusDots", config.showCardStatusDots);
  writeString("motionEffects", config.motionEffects);
  writeString("autoHideTopBar", config.autoHideTopBar);
  writeString("autoHideTopBarDelay", config.autoHideTopBarDelay);
  writeString("autoSwapEnabled", config.autoSwapEnabled);
  writeString("autoSwapInterval", config.autoSwapInterval);
  writeString("testMode", config.testMode);
  if (config.testMode) writeString("testDate", config.testDate);
  else removeKey("testDate");

  document.documentElement.setAttribute("data-theme", config.theme);
  applyMotionPreference(config.motionEffects);
  restartAutoSwap();
  setPortraitMode($("portraitMode").value);
  dataSources.updateConfig(config);
  if (config.showCardStatusDots !== previousShowCardStatusDots) renderLayout();
  updateTimeDisplay();
  updateNextMatchBanner();
  return true;
}

export function setupSettingsListeners() {
  const panel = $("settingscontainer");
  const header = $("header");
  const testMode = $("testMode");
  const testDate = $("testDate");
  const hideTopButton = $("hideTopBtn");
  const autoHideTopBar = $("autoHideTopBar");
  const autoHideTopBarDelay = $("autoHideTopBarDelay");
  let autoHideTimer = null;
  const syncHeaderPosition = (measureWhenHidden = false) => {
    const hidden = header.classList.contains("hidden");
    if (hidden && !measureWhenHidden) {
      document.documentElement.style.setProperty("--header-height", "0px");
      return;
    }

    if (hidden) header.classList.remove("hidden");
    const height = header.offsetHeight;
    const spacer = header.querySelector(".spacer");
    const spacerRect = spacer.getBoundingClientRect();
    const center = new DOMPoint(
      spacerRect.left + spacerRect.width / 2,
      spacerRect.top + spacerRect.height / 2,
    );
    const bodyTransform = getComputedStyle(document.body).transform;
    const position = bodyTransform === "none"
      ? center
      : center.matrixTransform(new DOMMatrix(bodyTransform).inverse());

    document.documentElement.style.setProperty("--hide-top-btn-left", `${position.x}px`);
    document.documentElement.style.setProperty("--hide-top-btn-top", `${position.y}px`);

    if (hidden) header.classList.add("hidden");
    document.documentElement.style.setProperty("--header-height", hidden ? "0px" : `${height}px`);
  };
  syncHeaderPosition();
  if ("ResizeObserver" in window) new ResizeObserver(() => syncHeaderPosition()).observe(header);
  window.addEventListener("resize", () => syncHeaderPosition(true));
  new MutationObserver(() => syncHeaderPosition(true)).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  const setTopBarHidden = (hidden) => {
    if (hidden && header.classList.contains("layout-editor-active")) return;
    if (header.classList.contains("hidden") === hidden) return;
    header.classList.toggle("hidden", hidden);
    const label = hidden ? "Show Top Bar" : "Hide Top Bar";
    hideTopButton.title = label;
    hideTopButton.setAttribute("aria-label", label);
    syncHeaderPosition();
  };
  const scheduleAutoHide = () => {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
    if (
      !config.autoHideTopBar ||
      header.classList.contains("hidden") ||
      header.classList.contains("layout-editor-active")
    ) return;
    autoHideTimer = setTimeout(
      () => setTopBarHidden(true),
      config.autoHideTopBarDelay * 1000,
    );
  };
  const onTopBarActivity = (event) => {
    if (!config.autoHideTopBar) return;
    if (event.target instanceof Element && event.target.closest("#hideTopBtn")) return;
    setTopBarHidden(false);
    scheduleAutoHide();
  };
  ["pointermove", "pointerdown", "keydown", "wheel"].forEach((eventName) => {
    document.addEventListener(eventName, onTopBarActivity, { passive: true });
  });
  autoHideTopBar.addEventListener("change", () => {
    autoHideTopBarDelay.disabled = !autoHideTopBar.checked;
  });

  testMode.addEventListener("change", () => {
    testDate.style.display = testMode.checked ? "block" : "none";
  });

  // Escape belongs to whatever is on top: only windows and dialogs count, not
  // every element that happens to be marked "active" (such as a selected tab).
  const isDialogOpen = () => Boolean(document.querySelector(
    '[class*="-modal"].active, .floating-modal-window, .pb-dialog-backdrop, dialog[open]',
  ));
  // The gear toggles the panel; Escape closes it without saving.
  $("settings").addEventListener("click", () => {
    panel.style.display = panel.style.display === "flex" ? "none" : "flex";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.style.display === "flex" && !isDialogOpen()) {
      panel.style.display = "none";
    }
  });

  $("savebutton").addEventListener("click", () => {
    if (!saveSettings()) return;
    scheduleAutoHide();
    displayMessage("Settings saved.", "message");
    panel.style.display = "none";
    getData();
  });

  window.addEventListener(OPEN_SETTINGS_EVENT, () => {
    panel.style.display = "flex";
  });
  $("runWizardBtn")?.addEventListener("click", () => {
    panel.style.display = "none";
    window.dispatchEvent(new CustomEvent("pitbeacon:run-wizard"));
  });
  $("showWelcomeBtn")?.addEventListener("click", () => {
    panel.style.display = "none";
    window.dispatchEvent(new CustomEvent("pitbeacon:show-welcome"));
  });
  $("resetApplicationBtn")?.addEventListener("click", async (event) => {
    const confirmed = confirm(
      "This permanently clears local storage, saved models, event data, and offline caches for this site. Continue?",
    );
    if (!confirmed) return;
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await clearApplicationData();
      window.location.reload();
    } catch (error) {
      button.disabled = false;
      displayMessage(`Application reset was incomplete: ${error.message}`, "error");
    }
  });

  hideTopButton.addEventListener("click", () => {
    setTopBarHidden(!header.classList.contains("hidden"));
    scheduleAutoHide();
  });
  scheduleAutoHide();

  setupCustomColorsEditor($("customColorsModal"));
  setupSiteStyleEditor($("customColorsModal"));
  syncBroadcastColorOptions($("customColorsModal"), getSiteStyle());
  window.addEventListener("pitbeacon:site-style", (event) => {
    syncBroadcastColorOptions($("customColorsModal"), event.detail);
    updateCustomColorPicker();
  });
  $("openAppearanceEditorBtn")?.addEventListener("click", () => {
    const modal = $("customColorsModal");
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");
    updateCustomColorPicker();
    const themeTab = modal.querySelector("#appearanceSiteStyleTab");
    themeTab?.click();
    themeTab?.focus();
  });

  $("saveProfileBtn")?.addEventListener("click", () => {
    const input = $("newProfileName");
    saveCurrentAsProfile(input.value.trim() || config.activeProfileName || "Default");
    input.value = "";
  });

  $("deleteProfileBtn")?.addEventListener("click", () => {
    const name = $("profileSelect").value;
    if (name === "Default") {
      displayMessage("The Default profile can't be deleted.", "error");
      return;
    }
    if (!confirm(`Delete profile "${name}"?`)) return;
    delete config.layoutProfiles[name];
    writeString("layoutProfiles", JSON.stringify(config.layoutProfiles));
    if (config.activeProfileName === name) {
      config.activeProfileName = "Default";
      writeString("activeProfileName", "Default");
    }
    refreshProfileUI();
    displayMessage(`Profile "${name}" deleted.`, "message");
  });

  $("profileSelect")?.addEventListener("change", (event) => switchToProfile(event.target.value));
  $("errorcontainer").addEventListener("click", (event) => {
    if (event.target.classList.contains("error-exit")) event.target.parentElement.remove();
  });
}

/**
 * Apply the basics collected by the setup wizard the same way the Settings form would.
 * Pass null for anything the user left alone.
 */
export function applyBasicSettings({
  teamNumber = null,
  tbaKey = null,
  match13Key = null,
  testMode = null,
  testDate = null,
} = {}) {
  let shouldRefresh = Boolean(teamNumber || tbaKey || match13Key !== null);
  if (teamNumber) {
    config.teamNumber = String(teamNumber);
    $("teamNumber").value = config.teamNumber;
    writeString("teamNumber", config.teamNumber);
    stateManager.update({ teamNumber: Number.parseInt(config.teamNumber, 10) });
  }
  if (tbaKey) {
    config.tbaapikey = tbaKey;
    $("tbaapikey").value = tbaKey;
    writeString("tbaapikey", tbaKey);
  }
  if (match13Key !== null) {
    config.match13apikey = match13Key;
    $("match13apikey").value = match13Key;
    writeString("match13apikey", match13Key);
  }
  if (testMode !== null) {
    config.testMode = testMode;
    config.testDate = testMode ? String(testDate || "").trim() : "";
    $("testMode").checked = config.testMode;
    $("testDate").value = config.testDate;
    $("testDate").style.display = config.testMode ? "block" : "none";
    writeString("testMode", config.testMode);
    if (config.testMode) writeString("testDate", config.testDate);
    else removeKey("testDate");
    updateTimeDisplay();
    updateNextMatchBanner();
    shouldRefresh = true;
  }
  if (shouldRefresh) {
    dataSources.updateConfig(config);
    getData();
  }
}
