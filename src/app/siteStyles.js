import { displayMessage } from "../core/notifications.js";

const STORAGE_KEY = "siteStyle";
const DEFAULT_STYLE = "classic";
const SITE_STYLES = new Set([DEFAULT_STYLE, "competition", "broadcast"]);

let activeSiteStyle = DEFAULT_STYLE;

export function applySiteStyle(style, persist = true) {
  if (!SITE_STYLES.has(style)) {
    throw new Error(`Unknown website style: ${style}`);
  }

  if (persist) localStorage.setItem(STORAGE_KEY, style);

  if (style === DEFAULT_STYLE) {
    document.documentElement.removeAttribute("data-appearance-style");
  } else {
    document.documentElement.dataset.appearanceStyle = style;
  }
  activeSiteStyle = style;
  window.dispatchEvent(new CustomEvent("pitbeacon:site-style", { detail: style }));
  return activeSiteStyle;
}

export function loadSiteStyle() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    applySiteStyle(DEFAULT_STYLE, false);
    return activeSiteStyle;
  }

  try {
    return applySiteStyle(saved, false);
  } catch (error) {
    applySiteStyle(DEFAULT_STYLE, false);
    displayMessage(
      `Saved website style could not be applied: ${error.message}`,
      "error",
    );
    return activeSiteStyle;
  }
}

export function getSiteStyle() {
  return activeSiteStyle;
}

export function setupSiteStyleEditor(modal) {
  const tabs = Array.from(modal.querySelectorAll(".appearance-tab"));
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((item) => {
        const selected = item === tab;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-selected", String(selected));
        modal.querySelector(`#${item.getAttribute("aria-controls")}`).hidden =
          !selected;
      });
    });
  });

  const options = Array.from(modal.querySelectorAll("[data-site-style]"));
  const renderSelection = () => {
    options.forEach((option) => {
      option.setAttribute(
        "aria-pressed",
        String(option.dataset.siteStyle === activeSiteStyle),
      );
    });
  };

  options.forEach((option) => {
    option.addEventListener("click", () => {
      try {
        applySiteStyle(option.dataset.siteStyle);
        renderSelection();
      } catch (error) {
        displayMessage(
          `Website style could not be saved: ${error.message}`,
          "error",
        );
      }
    });
  });

  renderSelection();
}
