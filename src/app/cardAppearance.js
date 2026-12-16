import { displayMessage } from "../core/notifications.js";

const STORAGE_KEY = "cardAppearance";
const STYLE_ID = "pitbeacon-custom-card-css";
const PREVIEW_ID = "cardStylePreviewCard";
const BUILTIN_CSS_MARKER = "/* Built-in card CSS snapshot */";
const SAVED_CSS_MARKER = "/* Saved card-specific CSS */";
const MAX_CARD_CSS_LENGTH = 50000;
const DEFAULT_CARD_STYLE = Object.freeze({
  radiusScale: 100,
  borderWidth: 1,
  css: "",
});
const CARD_TYPES = [
  { id: "match-card", label: "Matches" },
  { id: "leaderboard-card", label: "Leaderboard" },
  { id: "pit-notes-card", label: "Pit Notes" },
  { id: "robot-viewer-card", label: "Robot Viewer" },
  { id: "stats-card", label: "Team Stats" },
  { id: "webcast-card", label: "Webcasts" },
];
const CARD_CSS_CLASSES = {
  "match-card": [
    "match-list", "match-card", "upcomingmatch-card", "match-title", "countdown-warning",
    "countdown-urgent", "upcoming-basicinfo", "upcoming-teams", "alliance-row",
    "user-team", "red", "blue", "highlight",
  ],
  "leaderboard-card": ["leaderboard-wrap", "leaderboard-table", "my-team"],
  "pit-notes-card": [
    "pit-notes", "pit-notes-tabs", "pit-notes-tab", "pit-notes-count",
    "pit-notes-flag", "pit-header", "pit-title", "pit-add-btn", "pit-body",
    "pit-notes-compact", "pit-empty", "pit-card", "pit-card-row",
    "pit-card-fields", "pit-input",
    "pit-sub", "pit-del-btn", "pit-status-row", "pit-chip", "chip-active",
    "flag-toggle", "batt-top-row", "batt-id", "batt-volt-block", "volt-track",
    "volt-bar", "volt-bar-ok", "volt-bar-warn", "volt-bar-err", "batt-cycles",
    "parts-grid", "pit-xs", "part-card", "part-card-low", "part-card-top",
    "part-qty-row", "part-qty-block", "part-qty-num", "qty-ok", "qty-low",
    "part-qty-min", "part-qty-label", "part-divider", "part-low-badge",
    "part-ok-badge", "part-inputs-row", "part-micro-label", "checkin-progress",
    "checkin-prog-track", "checkin-prog-fill", "checkin-prog-label",
    "checkin-row", "checkin-done", "checkin-check", "checkin-text",
    "checkin-assignee", "pn-locate", "pn-flash",
  ],
  "robot-viewer-card": ["robot-viewer-frame"],
  "stats-card": [
    "stats-shell", "stats-body", "stats-message", "stats-error",
    "stats-team-heading", "stats-year", "stats-primary", "stats-primary-value",
    "stats-section-title", "stats-hero", "stats-section", "stats-row", "stats-label", "stats-value",
    "stats-accent", "stats-footer", "stats-link", "pit-header", "pit-title",
    "pit-add-btn",
  ],
  "webcast-card": ["webcast-list", "webcast-card"],
};

function createDefaultCardAppearance() {
  return {
    cards: Object.fromEntries(
      CARD_TYPES.map(({ id }) => [
        id,
        getDefaultCardStyle(id),
      ]),
    ),
  };
}

function getDefaultCardStyle(cardId) {
  return cardId === "robot-viewer-card"
    ? { ...DEFAULT_CARD_STYLE, radiusScale: 0, borderWidth: 0 }
    : { ...DEFAULT_CARD_STYLE };
}

let activeCardAppearance = createDefaultCardAppearance();

function normalizeCardStyle(value, cardId) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Styles for ${cardId} must be an object.`);
  }

  const radiusScale = Number(
    value.radiusScale ?? DEFAULT_CARD_STYLE.radiusScale,
  );
  const borderWidth = Number(
    value.borderWidth ?? DEFAULT_CARD_STYLE.borderWidth,
  );
  const css = value.css ?? DEFAULT_CARD_STYLE.css;

  if (!Number.isFinite(radiusScale) || radiusScale < 0 || radiusScale > 200) {
    throw new Error("Card roundness must be between 0 and 200 percent.");
  }
  if (!Number.isFinite(borderWidth) || borderWidth < 0 || borderWidth > 4) {
    throw new Error("Card border width must be between 0 and 4 pixels.");
  }
  if (typeof css !== "string" || css.length > MAX_CARD_CSS_LENGTH) {
    throw new Error("Card CSS must be text no longer than 50,000 characters.");
  }

  compileCustomCardCss(css, cardId);
  return { radiusScale, borderWidth, css };
}

function compileCustomCardCss(css, cardId) {
  if (!css.trim()) return "";
  if (/\\|\burl\s*\(/i.test(css) || /(^|[;{}])\s*@/m.test(css)) {
    throw new Error("Card CSS cannot contain URLs, escapes, or at-rules.");
  }

  let rules;
  if (
    typeof CSSStyleSheet === "function" &&
    CSSStyleSheet.prototype.replaceSync
  ) {
    const stylesheet = new CSSStyleSheet();
    try {
      stylesheet.replaceSync(css);
    } catch {
      throw new Error("Enter valid CSS rules for card contents.");
    }
    rules = Array.from(stylesheet.cssRules);
  } else {
    const parserDocument = document.implementation.createHTMLDocument("");
    const parser = parserDocument.createElement("style");
    parser.textContent = css;
    parserDocument.head.appendChild(parser);
    rules = Array.from(parser.sheet?.cssRules || []);
  }
  if (!rules.length) throw new Error("Enter valid CSS rules for card contents.");

  const actualRoot = `#card-${cardId}.pb-custom-card-scope`;
  const previewRoot = `#${PREVIEW_ID}.pb-custom-card-scope`;
  return rules
    .map((rule) => {
      if (
        rule.type !== 1 ||
        !rule.selectorText ||
        !rule.style?.length ||
        rule.cssRules?.length
      ) {
        throw new Error("Only ordinary CSS selector rules are supported.");
      }
      for (let index = 0; index < rule.style.length; index += 1) {
        const property = rule.style.item(index);
        if (
          /\burl\s*\(|expression\s*\(/i.test(
            rule.style.getPropertyValue(property),
          )
        ) {
          throw new Error("Card CSS cannot contain URLs or expressions.");
        }
      }
      const selectors = splitSelectorGroups(rule.selectorText).flatMap(
        (selector) => {
          const rootPrefix = getRootSelectorPrefix(selector);
          if (rootPrefix) {
            const rootlessSelector = selector.slice(rootPrefix.length);
            return [
              `${actualRoot}${rootlessSelector}`,
              `${previewRoot}${rootlessSelector}`,
            ];
          }
          return [
            `${actualRoot} :is(${selector})`,
            `${previewRoot} :is(${selector})`,
          ];
        },
      );
      return `${selectors.join(", ")} { ${rule.style.cssText} }`;
    })
    .join("\n");
}

function getRootSelectorPrefix(selector) {
  const prefixes = [":host", ".card-container"];
  const boundaries = new Set([
    " ",
    "\t",
    "\n",
    ">",
    "+",
    "~",
    ":",
    "#",
    ".",
    "[",
    "]",
  ]);
  return prefixes.find((prefix) => {
    if (!selector.startsWith(prefix)) return false;
    const next = selector[prefix.length];
    return next === undefined || boundaries.has(next);
  });
}

function splitSelectorGroups(selectorList) {
  const groups = [];
  let current = "";
  let depth = 0;
  let quote = "";

  for (const character of selectorList) {
    if (quote) {
      current += character;
      if (character === quote) quote = "";
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
    } else if (character === "(" || character === "[") {
      depth += 1;
      current += character;
    } else if (character === ")" || character === "]") {
      depth -= 1;
      current += character;
    } else if (character === "," && depth === 0) {
      groups.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  if (current.trim()) groups.push(current.trim());
  return groups;
}

function selectorMatchesCard(selector, roots, cardId) {
  const cardRootSelector = `#card-${cardId}`;
  const nextCharacter = selector[cardRootSelector.length];
  if (
    selector.startsWith(cardRootSelector) &&
    (nextCharacter === undefined ||
      " \t\n\r.#:[>+~".includes(nextCharacter))
  ) {
    return true;
  }
  if (
    CARD_CSS_CLASSES[cardId].some((className) =>
      new RegExp(`\\.${className}(?![\\w-])`).test(selector),
    )
  ) {
    return true;
  }

  return roots.some(({ elements }) => {
    const stateNeutralSelector = selector
      .replace(/::(?:before|after|placeholder|marker|selection)\b/gi, "")
      .replace(
        /:(?:hover|active|focus-visible|focus-within|focus|checked|disabled|enabled|visited|link)\b/gi,
        "",
      );

    return elements.some((element) => {
      try {
        return element.matches(stateNeutralSelector);
      } catch (error) {
        if (error.name === "SyntaxError") return false;
        throw error;
      }
    });
  });
}

function getBuiltInCardCss(cardId, preview) {
  const liveCard = document.getElementById(`card-${cardId}`);
  const root = liveCard || preview;
  const roots = [{ elements: [root, ...root.querySelectorAll("*")] }];
  const selectorsSeen = new Set();
  const rules = [];

  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.id === STYLE_ID) continue;

    let styleRules;
    try {
      styleRules = Array.from(sheet.cssRules || []);
    } catch (error) {
      if (error.name === "SecurityError") continue;
      throw error;
    }

    for (const rule of styleRules) {
      if (rule.type !== 1 || !rule.selectorText || !rule.style?.length) {
        continue;
      }

      const matchingSelectors = splitSelectorGroups(rule.selectorText).filter(
        (selector) => {
          if (
            selector.includes("\\") ||
            /(^|[\s>+~])(?:html|body|:root)\b/i.test(selector) ||
            selector.includes(".appearance-") ||
            selector.includes("#cardStylePreviewCard") ||
            selector.includes(".pb-custom-card-scope")
          ) {
            return false;
          }
          return selectorMatchesCard(selector, roots, cardId);
        },
      );
      if (!matchingSelectors.length) continue;

      const declarations = rule.style.cssText;
      if (
        /\b(?:url|expression)\s*\(/i.test(declarations) ||
        declarations.includes("\\")
      ) {
        continue;
      }

      const scopedSelectors = matchingSelectors.map((selector) => {
        const cardRootSelector = `#card-${cardId}`;
        const cardScopedSelector = selector.startsWith(cardRootSelector)
          ? `:host${selector.slice(cardRootSelector.length)}`
          : selector;
        const rootPrefix = getRootSelectorPrefix(cardScopedSelector);
        return rootPrefix
          ? `:host${cardScopedSelector.slice(rootPrefix.length)}`
          : cardScopedSelector;
      });
      const key = `${scopedSelectors.join(", ")} { ${declarations} }`;
      if (!selectorsSeen.has(key)) {
        selectorsSeen.add(key);
        rules.push(key);
      }
    }
  }

  return rules.join("\n");
}

function getCardCssForEditor(cardId, savedCss, preview) {
  if (savedCss.startsWith(BUILTIN_CSS_MARKER)) return savedCss;

  const builtInCss = getBuiltInCardCss(cardId, preview);
  if (!builtInCss) return savedCss;

  return [
    BUILTIN_CSS_MARKER,
    builtInCss,
    savedCss ? `${SAVED_CSS_MARKER}\n${savedCss}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function normalizeCardAppearance(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Card appearance must be an object.");
  }

  const cards = {};
  if (Object.hasOwn(value, "cards")) {
    if (!value.cards || typeof value.cards !== "object" || Array.isArray(value.cards)) {
      throw new Error("Per-card appearance settings must be an object.");
    }
    const defaults = createDefaultCardAppearance().cards;
    CARD_TYPES.forEach(({ id }) => {
      cards[id] = normalizeCardStyle(value.cards[id] ?? defaults[id], id);
    });
  } else {
    const legacyStyle = normalizeCardStyle(value, CARD_TYPES[0].id);
    CARD_TYPES.forEach(({ id }) => {
      cards[id] = id === "robot-viewer-card"
        ? { ...legacyStyle, radiusScale: 0, borderWidth: 0 }
        : { ...legacyStyle };
    });
  }
  return { cards };
}

function applyCardAppearance(appearance, persist = true) {
  const normalized = normalizeCardAppearance(appearance);
  const styleRules = [];

  CARD_TYPES.forEach(({ id }) => {
    const cardStyle = normalized.cards[id];
    const target = `#card-${id}.pb-custom-card-scope[data-card-kind="builtin"], #${PREVIEW_ID}[data-preview-card-id="${id}"]`;
    styleRules.push(
      `${target} { --pb-card-radius-scale: ${cardStyle.radiusScale / 100}; --pb-card-border-width: ${cardStyle.borderWidth}px; }`,
    );
    styleRules.push(compileCustomCardCss(cardStyle.css, id));
  });

  if (persist) localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));

  let style = document.getElementById(STYLE_ID);
  const compiledCss = styleRules.filter(Boolean).join("\n");
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = compiledCss;

  activeCardAppearance = normalized;
  return getCardAppearance();
}

export function loadCardAppearance() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    applyCardAppearance(createDefaultCardAppearance(), false);
    return;
  }

  try {
    const appearance = JSON.parse(saved);
    applyCardAppearance(appearance, !Object.hasOwn(appearance, "cards"));
  } catch (error) {
    applyCardAppearance(createDefaultCardAppearance(), false);
    displayMessage(
      `Saved card appearance could not be applied: ${error.message}`,
      "error",
    );
  }
}

export function getCardAppearance() {
  return {
    cards: Object.fromEntries(
      Object.entries(activeCardAppearance.cards).map(([id, style]) => [
        id,
        { ...style },
      ]),
    ),
  };
}

export function saveCardAppearance(appearance) {
  return applyCardAppearance(appearance);
}

export function saveCardStyle(cardId, style) {
  if (!CARD_TYPES.some((card) => card.id === cardId)) {
    throw new Error(`Unknown built-in card: ${cardId}`);
  }
  const appearance = getCardAppearance();
  appearance.cards[cardId] = normalizeCardStyle(style, cardId);
  return applyCardAppearance(appearance);
}

export function applyCardStyleToAll(cardId) {
  if (!CARD_TYPES.some((card) => card.id === cardId)) {
    throw new Error(`Unknown built-in card: ${cardId}`);
  }
  const appearance = getCardAppearance();
  const sourceStyle = { ...appearance.cards[cardId] };
  CARD_TYPES.forEach(({ id }) => {
    appearance.cards[id] = { ...sourceStyle };
  });
  return applyCardAppearance(appearance);
}

const PREVIEW_MARKUP = {
  "match-card": `<article class="match-card"><h3 class="match-title">Match 12</h3><p>Qualification match · 2:30 PM</p><p class="countdown-warning">Starts in 4 minutes</p></article>`,
  "leaderboard-card": `<div class="leaderboard-preview-surface"><h3 class="match-title">Leaderboard</h3><div class="stats-row"><span class="stats-label">Team 7250</span><strong class="stats-value">Rank 4</strong></div><div class="stats-row"><span class="stats-label">Win rate</span><strong class="stats-value">72%</strong></div></div>`,
  "pit-notes-card": `<div class="pit-notes"><div class="pit-header"><span class="pit-title">Robot Tasks</span></div><div class="pit-body"><div class="pit-card">Check battery and bumpers</div></div></div>`,
  "robot-viewer-card": `<div class="robot-viewer-frame appearance-robot-preview">Robot viewer preview</div>`,
  "stats-card": `<div class="stats-preview-surface"><div class="stats-shell"><div class="pit-header"><span class="pit-title">Team Stats</span></div><div class="stats-body"><div class="stats-row"><span class="stats-label">Season rank</span><strong class="stats-value">12</strong></div></div></div></div>`,
  "webcast-card": `<div class="webcast-card"><div class="webcast-preview-placeholder">Live webcast preview</div></div>`,
};

export function setupCardAppearanceEditor(modal) {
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

  const cardSelector = modal.querySelector("#cardStyleSelector");
  const preview = modal.querySelector(`#${PREVIEW_ID}`);
  const radius = modal.querySelector("#cardCornerRadius");
  const radiusOutput = modal.querySelector("#cardCornerRadiusValue");
  const borderWidth = modal.querySelector("#cardBorderWidth");
  const borderWidthOutput = modal.querySelector("#cardBorderWidthValue");
  const cssEditor = modal.querySelector("#cardCssEditor");
  const cssStatus = modal.querySelector("#cardCssStatus");
  const reset = modal.querySelector("#cardStylesReset");
  const applyAll = modal.querySelector("#applyCardStylesToAll");
  const advancedToggle = modal.querySelector("#advancedCardCssToggle");
  const cardStyleLayout = modal.querySelector("#cardStyleLayout");
  const cardStyleControls = modal.querySelector("#cardStyleControls");
  const cardStyleHint = modal.querySelector("#cardStyleHint");
  const advancedPanel = modal.querySelector("#advancedCardCssPanel");
  let selectedCardId = cardSelector.value;

  const renderValues = (cardStyle) => {
    radius.value = cardStyle.radiusScale;
    radiusOutput.value = `${cardStyle.radiusScale}%`;
    borderWidth.value = cardStyle.borderWidth;
    borderWidthOutput.value = `${cardStyle.borderWidth}px`;
    preview.dataset.previewCardId = selectedCardId;
    preview.innerHTML = PREVIEW_MARKUP[selectedCardId];
    cssEditor.value = getCardCssForEditor(
      selectedCardId,
      cardStyle.css,
      preview,
    );
    cssStatus.textContent = "";
    cssStatus.classList.remove("error");
  };
  const saveFromControls = () => {
    try {
      const saved = saveCardStyle(selectedCardId, {
        ...getCardAppearance().cards[selectedCardId],
        radiusScale: Number(radius.value),
        borderWidth: Number(borderWidth.value),
      });
      radiusOutput.value = `${saved.cards[selectedCardId].radiusScale}%`;
      borderWidthOutput.value =
        `${saved.cards[selectedCardId].borderWidth}px`;
    } catch (error) {
      displayMessage(
        `Card appearance could not be saved: ${error.message}`,
        "error",
      );
    }
  };

  renderValues(getCardAppearance().cards[selectedCardId]);
  cardSelector.addEventListener("change", () => {
    selectedCardId = cardSelector.value;
    renderValues(getCardAppearance().cards[selectedCardId]);
  });
  radius.addEventListener("input", saveFromControls);
  borderWidth.addEventListener("input", saveFromControls);
  cssEditor.addEventListener("input", () => {
    try {
      saveCardStyle(selectedCardId, {
        ...getCardAppearance().cards[selectedCardId],
        css: cssEditor.value,
      });
      cssStatus.textContent = "CSS applied and saved.";
      cssStatus.classList.remove("error");
    } catch (error) {
      cssStatus.textContent = error.message;
      cssStatus.classList.add("error");
    }
  });
  advancedToggle.addEventListener("change", () => {
    const advanced = advancedToggle.checked;
    cardStyleLayout.classList.toggle("advanced-mode", advanced);
    cardStyleControls.hidden = advanced;
    cardStyleHint.hidden = advanced;
    advancedPanel.hidden = !advanced;
    if (advanced) {
      cssEditor.value = getCardCssForEditor(
        selectedCardId,
        getCardAppearance().cards[selectedCardId].css,
        preview,
      );
      cssStatus.textContent = "";
      cssStatus.classList.remove("error");
    }
  });
  reset.addEventListener("click", () => {
    try {
      const appearance = saveCardStyle(
        selectedCardId,
        getDefaultCardStyle(selectedCardId),
      );
      renderValues(appearance.cards[selectedCardId]);
    } catch (error) {
      displayMessage(
        `Card styles could not be reset: ${error.message}`,
        "error",
      );
    }
  });
  applyAll.addEventListener("click", () => {
    try {
      applyCardStyleToAll(selectedCardId);
      renderValues(getCardAppearance().cards[selectedCardId]);
      const label = CARD_TYPES.find((card) => card.id === selectedCardId).label;
      displayMessage(`Applied ${label} styles to all built-in cards.`, "message");
    } catch (error) {
      displayMessage(
        `Card styles could not be applied: ${error.message}`,
        "error",
      );
    }
  });
}
