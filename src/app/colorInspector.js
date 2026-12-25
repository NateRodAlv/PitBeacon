// The Appearance editor's "see it on the page" tools:
//   - hovering a theme fades the windows away and previews it on the layout,
//   - editing a color outlines everything painted with that variable,
//   - a part of the page can be clicked to find which variables color it.

import { applySiteStyle, getSiteStyle } from "./siteStyles.js";

const root = document.documentElement;
const PROBE = "rgb(1, 254, 3)";
const PEEK_DELAY = 180;
const PAINT = ["color", "backgroundColor", "backgroundImage", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "outlineColor", "boxShadow", "textDecorationColor", "fill", "stroke"];
// Nothing on screen can be asked about these, so they get a note instead.
const UNSEEN = {
  "--scrollbar-track": "Scrollbar tracks use this color.",
  "--scrollbar-thumb": "Scrollbar handles use this color.",
  "--scrollbar-thumb-hover": "Scrollbar handles use this while hovered.",
};

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  node.append(...kids.filter(Boolean));
  return node;
}

/** What an element actually puts on screen, keyed by kind of paint. */
function paintOf(element) {
  const style = getComputedStyle(element);
  const ownText = element.matches("input, select, textarea") ||
    Array.from(element.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
  const paint = {};
  for (const property of PAINT) paint[property] = style[property] || "";
  if (!ownText) paint.color = paint.textDecorationColor = "";
  if (style.textDecorationLine === "none") paint.textDecorationColor = "";
  for (const side of ["Top", "Right", "Bottom", "Left"]) {
    if (style[`border${side}Style`] === "none" || !parseFloat(style[`border${side}Width`])) paint[`border${side}Color`] = "";
  }
  if (style.outlineStyle === "none") paint.outlineColor = "";
  if (!(element instanceof SVGElement)) paint.fill = paint.stroke = "";
  else if (!parseFloat(style.strokeWidth)) paint.stroke = "";
  return paint;
}

/** Run `read` with a variable swapped for a color nothing else uses. */
function withProbe(variable, read) {
  const previous = root.style.getPropertyValue(variable);
  root.style.setProperty(variable, PROBE);
  try {
    return read();
  } finally {
    if (previous) root.style.setProperty(variable, previous);
    else root.style.removeProperty(variable);
  }
}

function changedKinds(before, after) {
  return PAINT.filter((property) => after[property] && before[property] !== after[property]);
}

function pageElements() {
  return Array.from(document.body.querySelectorAll("*")).filter((element) => {
    if (element.closest(".custom-colors-modal, .settingscontainer, .color-dock, #errorcontainer, script, style")) return false;
    // Shapes inside an icon are reported as the icon.
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    return element.checkVisibility?.({ visibilityProperty: true }) ?? true;
  });
}

export function findUsers(variable) {
  root.classList.add("color-probing");
  const elements = [document.body, ...pageElements()];
  const before = elements.map(paintOf);
  const users = withProbe(variable, () =>
    elements.filter((element, i) => changedKinds(before[i], paintOf(element)).length));
  root.classList.remove("color-probing");
  return [...new Set(users.map((element) => element.ownerSVGElement ?? element))];
}

/** Which of `variables` color this element: its ink, its backdrop, its border. */
export function variablesBehind(target, variables) {
  const chain = [];
  for (let node = target; node && node !== root; node = node.parentElement) chain.push(node);
  const backdrop = chain.find((node) => {
    const style = getComputedStyle(node);
    return style.backgroundImage !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor);
  });
  const parts = [target, ...target.querySelectorAll("*")].slice(0, 40);
  const roles = [
    { role: "Text", nodes: parts, kinds: ["color", "fill", "stroke"] },
    { role: "Background", nodes: backdrop ? [backdrop] : [], kinds: ["backgroundColor", "backgroundImage"] },
    { role: "Border", nodes: chain.slice(0, 3), kinds: ["borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor", "outlineColor", "boxShadow"] },
  ];
  root.classList.add("color-probing");
  const found = [];
  for (const { role, nodes, kinds } of roles) {
    const before = nodes.map(paintOf);
    for (const variable of variables) {
      if (found.some((entry) => entry.variable === variable)) continue;
      const hit = withProbe(variable, () =>
        nodes.some((node, i) => changedKinds(before[i], paintOf(node)).some((kind) => kinds.includes(kind))));
      if (hit) found.push({ role, variable });
    }
  }
  root.classList.remove("color-probing");
  return found;
}

/** The part of an element that is really visible, after its scroll boxes. */
function visibleRect(element) {
  const box = element.getBoundingClientRect();
  let { left, top, right, bottom } = box;
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const clip = node.getBoundingClientRect();
    left = Math.max(left, clip.left);
    top = Math.max(top, clip.top);
    right = Math.min(right, clip.right);
    bottom = Math.min(bottom, clip.bottom);
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, window.innerWidth);
  bottom = Math.min(bottom, window.innerHeight);
  return right - left > 1 && bottom - top > 1 ? { left, top, width: right - left, height: bottom - top } : null;
}

function setupThemePeek(modal) {
  let peeking = false;
  let saved = null;
  let shown = null;
  let timer = null;
  // Where the theme buttons were before any preview moved things around.
  let targets = [];
  const options = () => Array.from(modal.querySelectorAll("[data-site-style]"));
  const targetAt = (x, y) => targets.find(({ rect }) =>
    x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom);

  const preview = (option) => {
    shown = option;
    targets.forEach((target) => target.option.classList.toggle("peeked", target.option === option));
    applySiteStyle(option.dataset.siteStyle, false);
  };

  const end = () => {
    clearTimeout(timer);
    timer = null;
    if (!peeking) return;
    peeking = false;
    applySiteStyle(saved, false);
    root.classList.remove("appearance-peek");
    targets.forEach(({ option }) => option.classList.remove("peeked"));
    shown = null;
  };

  modal.addEventListener("pointerover", (event) => {
    if (peeking || event.pointerType !== "mouse") return;
    const option = event.target.closest?.("[data-site-style]");
    clearTimeout(timer);
    if (!option) return;
    timer = setTimeout(() => {
      targets = options().map((item) => ({ option: item, rect: item.getBoundingClientRect() }));
      saved = getSiteStyle();
      peeking = true;
      root.classList.add("appearance-peek");
      preview(option);
    }, PEEK_DELAY);
  });
  modal.addEventListener("pointerout", (event) => {
    if (!peeking && !event.relatedTarget?.closest?.("[data-site-style]")) clearTimeout(timer);
  });

  document.addEventListener("pointermove", (event) => {
    if (!peeking) return;
    const target = targetAt(event.clientX, event.clientY);
    if (!target) end();
    else if (target.option !== shown) preview(target.option);
  });
  document.documentElement.addEventListener("pointerleave", end);
  document.addEventListener("click", (event) => {
    if (!peeking) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.detail ? targetAt(event.clientX, event.clientY)?.option : shown;
    end();
    target?.click();
  }, true);
  document.addEventListener("keydown", (event) => {
    if (!peeking) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    end();
  }, true);
  return end;
}

/**
 * @param {HTMLElement} modal the Appearance window
 * @param {{ set(variable: string, value: string): void, reset(variable: string): void,
 *           valueOf(variable: string): string }} colors
 */
export function setupColorInspector(modal, colors) {
  const inputs = Array.from(modal.querySelectorAll("input[data-color-var]"));
  if (!inputs.length) return;
  const labels = new Map(inputs.map((input) =>
    [input.dataset.colorVar, input.parentElement.querySelector("span")?.textContent ?? input.dataset.colorVar]));

  const layer = el("div", { class: "color-highlights", "aria-hidden": "true" });
  let dock = null;
  let ui = null;
  let variable = null;
  let users = [];
  let picking = false;
  let hovered = null;
  let timer = null;

  const draw = () => {
    const elements = picking ? (hovered ? [hovered] : []) : users;
    const boxes = [];
    for (const element of elements) {
      if (!element.isConnected) continue;
      const rect = element === document.body
        ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
        : visibleRect(element);
      if (!rect) continue;
      const box = el("div", { class: element === document.body ? "color-highlight whole-page" : "color-highlight" });
      Object.assign(box.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
      boxes.push(box);
    }
    layer.replaceChildren(...boxes);
    return boxes.length;
  };

  const describe = () => {
    if (!variable) return;
    users = findUsers(variable);
    const count = draw();
    ui.status.textContent = UNSEEN[variable] ??
      (users.includes(document.body) ? "Colors the page behind everything."
        : count ? `Outlined: ${count} ${count === 1 ? "place" : "places"} using this color.`
          : "Nothing on screen uses this color right now.");
  };

  const syncValue = () => {
    const value = colors.valueOf(variable);
    if (value) {
      ui.input.value = value;
      ui.hex.value = value;
    }
    ui.reset.disabled = !root.style.getPropertyValue(variable);
  };

  const edit = (next) => {
    variable = next;
    picking = false;
    root.classList.remove("color-picking");
    ui.name.textContent = labels.get(variable);
    ui.editor.hidden = false;
    ui.pick.textContent = "Pick from page";
    ui.chips.querySelectorAll("button").forEach((chip) =>
      chip.setAttribute("aria-pressed", String(chip.dataset.variable === variable)));
    syncValue();
    describe();
  };

  const startPicking = () => {
    picking = true;
    hovered = null;
    variable = null;
    users = [];
    root.classList.add("color-picking");
    ui.name.textContent = "Pick something";
    ui.editor.hidden = true;
    ui.chips.replaceChildren();
    ui.pick.textContent = "Cancel picking";
    ui.status.textContent = "Click any text, panel or border on the page.";
    draw();
  };

  const picked = (target) => {
    const found = variablesBehind(target, inputs
      .filter((input) => !input.closest("[hidden]"))
      .map((input) => input.dataset.colorVar));
    if (!found.length) {
      ui.status.textContent = "That part has a fixed color from the theme. Try another spot.";
      return;
    }
    ui.chips.replaceChildren(...found.map(({ role, variable: name }) => el("button", {
      type: "button",
      class: "color-chip",
      "data-variable": name,
      onclick: () => edit(name),
    }, el("small", { text: role }), el("span", { text: labels.get(name) }))));
    edit(found[0].variable);
  };

  const close = () => {
    if (!dock) return;
    clearInterval(timer);
    dock.remove();
    layer.remove();
    dock = ui = variable = hovered = null;
    users = [];
    picking = false;
    root.classList.remove("appearance-focus", "color-picking");
    modal.querySelector("#colorPickElement")?.focus();
  };

  const open = () => {
    if (dock) return;
    ui = {
      name: el("strong", { class: "color-dock-name" }),
      input: el("input", { type: "color", class: "color-dock-input", "aria-label": "Color", oninput: (e) => { colors.set(variable, e.target.value); syncValue(); } }),
      hex: el("input", { type: "text", class: "color-dock-hex", maxlength: "7", spellcheck: "false", "aria-label": "Hex value", onchange: (e) => {
        const value = e.target.value.trim().replace(/^#?/, "#");
        if (/^#[0-9a-f]{6}$/i.test(value)) colors.set(variable, value.toLowerCase());
        syncValue();
      } }),
      reset: el("button", { type: "button", class: "color-dock-button", text: "Reset", onclick: () => { colors.reset(variable); syncValue(); } }),
      status: el("p", { class: "color-dock-status", role: "status" }),
      chips: el("div", { class: "color-dock-chips" }),
      pick: el("button", { type: "button", class: "color-dock-button", onclick: () => (picking ? (ui.chips.childElementCount || variable ? edit(variable) : close()) : startPicking()) }),
    };
    ui.editor = el("div", { class: "color-dock-editor" }, ui.input, ui.hex, ui.reset);
    dock = el("section", { class: "color-dock", role: "dialog", "aria-label": "Color editor" },
      el("div", { class: "color-dock-row" },
        ui.name,
        el("button", { type: "button", class: "color-dock-button", title: "Move to the other edge", "aria-label": "Move color editor", text: "⇅", onclick: () => dock.classList.toggle("at-top") })),
      ui.chips,
      ui.editor,
      ui.status,
      el("div", { class: "color-dock-row" },
        ui.pick,
        el("button", { type: "button", class: "color-dock-button primary", text: "Done", onclick: close })));
    document.body.append(dock);
    root.append(layer);
    root.classList.add("appearance-focus");
    // Cards redraw themselves, so keep the outlines on the current elements.
    timer = setInterval(() => (picking ? draw() : describe()), 1500);
  };

  // A swatch opens the dock; its own color input then does the picking.
  modal.addEventListener("click", (event) => {
    const swatch = event.target.closest?.(".color-swatch label");
    if (!swatch) return;
    event.preventDefault();
    open();
    ui.chips.replaceChildren();
    edit(swatch.querySelector("input[data-color-var]").dataset.colorVar);
    try {
      ui.input.showPicker?.();
    } catch {
      // Some browsers only open the picker from the input itself.
    }
    ui.input.focus({ preventScroll: true });
  });
  modal.querySelector("#colorPickElement")?.addEventListener("click", () => {
    open();
    startPicking();
  });

  const onPage = (event) => event.target instanceof Element && !event.target.closest(".color-dock");
  document.addEventListener("pointermove", (event) => {
    if (!picking || !onPage(event) || event.target === hovered) return;
    hovered = event.target;
    draw();
  }, true);
  for (const type of ["pointerdown", "pointerup", "mousedown", "click", "dblclick"]) {
    document.addEventListener(type, (event) => {
      if (!picking || !onPage(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (type === "click") picked(event.target);
    }, true);
  }
  document.addEventListener("keydown", (event) => {
    if (!dock || event.key !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }, true);
  window.addEventListener("resize", () => dock && draw());
  document.addEventListener("scroll", () => dock && draw(), true);
}

export function setupAppearanceTools(modal, colors) {
  setupThemePeek(modal);
  setupColorInspector(modal, colors);
}
