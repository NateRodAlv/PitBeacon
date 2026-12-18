// src/ui/layoutRenderer.js
import { icon } from "../lib/icons.js";
import { getCardSettingsDefinition } from "../app/cardSettings.js";

const PORTRAIT_COLS = 2;
const PORTRAIT_MIN_ROW_PX = 160;

function animateCardEntrance(element, config, index) {
    if (
        config.motionEffects === false ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ||
        typeof element.animate !== 'function'
    ) return;
    element.animate(
        [
            { opacity: 0, transform: 'translateY(12px) scale(0.985)' },
            { opacity: 1, transform: 'translateY(0) scale(1)' },
        ],
        {
            duration: 420,
            delay: Math.min(index * 55, 275),
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        },
    );
}

export class LayoutRenderer {
    constructor(registry, validator, stateManager, dataSources, sdk) {
        this._registry = registry;
        this._validator = validator;
        this._state = stateManager;
        this._dataSources = dataSources;
        this._sdk = sdk;
        this._renderedCards = new Map();
        this._layoutEditing = false;
        // Status dots live beside each card (not inside it) so cards can rebuild their own content freely.
        this._dots = new Map();
        
        window._pitbeaconRender = () => this.render(
            window._pitbeaconConfig || {},
            document.getElementById('container')
        );
        window._pitbeaconNotify = (msg, type) => {
            if (window.displayMessage) window.displayMessage(msg, type);
        };
    }

render(config, container) {
    if (!container) return;

    const gridCols = config.gridCols || config.gridSize || 3;
    const gridRows = config.gridRows || config.gridSize || 3;
    const layout = config.layout || {};
    const hiddenCards = config.hiddenSections || [];
    const validation = this._validator.validate(layout, gridCols, gridRows);
    if (validation.errors.length > 0) {
        console.warn('Layout validation errors:', validation.errors);
    }
    if (validation.warnings.length > 0) {
        console.warn('Layout warnings:', validation.warnings);
    }

    let validatedLayout = validation.layout;

    // Portrait layout: reflow the saved landscape layout into a tall 2-column
    // grid. The saved layout/profiles are never modified.
    const portrait = !!config.portraitLayout && !this._layoutEditing;
    let portraitRows = 0;
    if (portrait) {
        const visible = Object.entries(validatedLayout).filter(
            ([id]) => !hiddenCards.includes(id) && this._registry.get(id)
        );
        const reflowed = this._buildPortraitLayout(visible, gridCols, gridRows);
        validatedLayout = reflowed.layout;
        portraitRows = reflowed.rows;
    }

    container.dataset.portrait = portrait ? 'true' : 'false';
    container.style.display = 'grid';
    if (portrait) {
        container.style.gridTemplateColumns = `repeat(${PORTRAIT_COLS}, minmax(0, 1fr))`;
        container.style.gridTemplateRows = `repeat(${Math.max(1, portraitRows)}, minmax(${PORTRAIT_MIN_ROW_PX}px, 1fr))`;
    } else {
        container.style.gridTemplateColumns = `repeat(${gridCols}, 1fr)`;
        container.style.gridTemplateRows = `repeat(${gridRows}, 1fr)`;
    }
    container.style.gap = '12px';
    // --view-h is the visible height (swapped to 100vw when the display is rotated)
    container.style.height = 'calc(var(--view-h, 100vh) - var(--header-height, 4.5rem) - var(--banner-height, 0px))';
    container.style.padding = '12px';
    container.style.overflow = 'auto';
    container.style.background = 'transparent';

    const renderedIds = new Set();
    let entranceIndex = 0;
    const state = this._state.getState();

    for (const [cardId, pos] of Object.entries(validatedLayout)) {
        if (hiddenCards.includes(cardId)) continue;

        const def = this._registry.get(cardId);
        if (!def) {
            console.warn(`Card "${cardId}" not found in registry`);
            continue;
        }

        renderedIds.add(cardId);

        let element = this._renderedCards.get(cardId);
        const isNewCard = !element;
        if (!element) {
            element = document.createElement('div');
            element.id = `card-${cardId}`;
            element.className = 'card-container';
            // Keep the card viewport clipped; each theme opts intentional scroll regions in.
            element.style.overflow = 'hidden';
            element.style.minHeight = '0';
            // Card containers have their own background via CSS
            container.appendChild(element);
            this._renderedCards.set(cardId, element);
        }
        element.classList.toggle('pb-custom-card-scope', !!def.builtin);
        element.dataset.cardKind = def.builtin ? 'builtin' : 'custom';

        element.style.gridColumn = `${pos.x + 1} / span ${pos.width}`;
        element.style.gridRow = `${pos.y + 1} / span ${pos.height}`;
        element.style.display = '';
        // Lets card CSS adapt to how much room it got in portrait layout
        if (portrait) {
            element.dataset.pspan = String(pos.width);
            element.dataset.prows = String(pos.height);
        } else {
            delete element.dataset.pspan;
            delete element.dataset.prows;
        }
        this._syncDot(cardId, def, pos, container, config.showCardStatusDots !== false);

        if (def.render) {
            try {
                def.render(element, state, this._sdk, cardId);
            } catch (err) {
                console.error(`Error rendering card "${cardId}":`, err);
                element.innerHTML = `
                    <div class="card-error">
                        <span class="card-error-icon">${icon("warning", 22)}</span>
                        <span class="card-error-msg">Error rendering card</span>
                        <span class="card-error-detail">${err.message}</span>
                    </div>
                `;
            }
        }
        this._syncEditControls(cardId, element);
        if (isNewCard) animateCardEntrance(element, config, entranceIndex++);
    }

    // Remove cards that are no longer in the layout
    for (const [cardId, element] of this._renderedCards) {
        if (!renderedIds.has(cardId) && element.parentNode) {
            element.parentElement
                .querySelectorAll(".card-edit-resize-handle")
                .forEach((handle) => {
                    if (handle.dataset.cardId === cardId) handle.remove();
                });
            element.remove();
            this._renderedCards.delete(cardId);
        }
    }
    for (const [cardId, dot] of this._dots) {
        if (!renderedIds.has(cardId)) {
            dot.remove();
            this._dots.delete(cardId);
        }
    }

    // Store config for global render trigger
    window._pitbeaconConfig = config;
    window.dispatchEvent(new CustomEvent('pitbeacon:layout-rendered'));
}

    _syncDot(cardId, def, pos, container, showStatusDots) {
        let dot = this._dots.get(cardId);
        if (!showStatusDots || !def.builtin || def.statusDot === false) {
            if (dot) { dot.remove(); this._dots.delete(cardId); }
            return;
        }
        if (!dot) {
            dot = document.createElement('span');
            dot.className = 'card-status-dot';
            dot.dataset.cardId = cardId;
            dot.dataset.color = 'grey';
            dot.setAttribute('role', 'img');
            dot.tabIndex = 0;
            container.appendChild(dot);
            this._dots.set(cardId, dot);
        }
        // Same grid cell as the card, pinned to its top-right corner by CSS.
        dot.style.gridColumn = `${pos.x + 1} / span ${pos.width}`;
        dot.style.gridRow = `${pos.y + 1} / span ${pos.height}`;
    }

    /** [cardId, dotElement] pairs for every built-in card currently on screen. */
    getDots() {
        return [...this._dots.entries()];
    }

    setLayoutEditing(enabled) {
        this._layoutEditing = !!enabled;
        for (const [cardId, element] of this._renderedCards) {
            this._syncEditControls(cardId, element);
        }
    }

    _syncEditControls(cardId, element) {
        element.classList.toggle("layout-editing-card", this._layoutEditing);
        let controls = element.querySelector(":scope > .card-edit-controls");
        const grid = element.parentElement;
        let resizeHandle = null;
        for (const handle of grid?.querySelectorAll(".card-edit-resize-handle") || []) {
            if (handle.dataset.cardId === cardId) {
                resizeHandle = handle;
                break;
            }
        }
        if (!this._layoutEditing) {
            controls?.remove();
            resizeHandle?.remove();
            return;
        }

        if (!controls) {
            controls = document.createElement("div");
            controls.className = "card-edit-controls";
            const dragButton = document.createElement("button");
            dragButton.className = "card-edit-drag";
            dragButton.type = "button";
            dragButton.setAttribute("aria-label", "Move card");
            dragButton.title = "Drag to move";
            dragButton.textContent = "Move";
            const removeButton = document.createElement("button");
            removeButton.className = "card-edit-remove";
            removeButton.type = "button";
            removeButton.dataset.cardId = cardId;
            removeButton.setAttribute("aria-label", "Remove card");
            removeButton.title = "Remove card";
            removeButton.textContent = "×";
            controls.append(dragButton, removeButton);
            element.appendChild(controls);
        }
        // A settings button sits between Move and Remove for cards that have settings.
        const def = this._registry.get(cardId);
        const hasSettings = !!def && Object.keys(getCardSettingsDefinition(def)).length > 0;
        let settingsButton = controls.querySelector(":scope > .card-edit-settings");
        if (hasSettings && !settingsButton) {
            settingsButton = document.createElement("button");
            settingsButton.className = "card-edit-settings";
            settingsButton.type = "button";
            settingsButton.dataset.cardId = cardId;
            settingsButton.setAttribute("aria-label", `${def.label} settings`);
            settingsButton.title = `${def.label} settings`;
            settingsButton.innerHTML = icon("settings", 14);
            controls.insertBefore(settingsButton, controls.querySelector(".card-edit-remove"));
        } else if (!hasSettings && settingsButton) {
            settingsButton.remove();
        }
        if (!resizeHandle) {
            resizeHandle = document.createElement("span");
            resizeHandle.className = "card-edit-resize-handle";
            resizeHandle.dataset.cardId = cardId;
            resizeHandle.setAttribute("role", "presentation");
            resizeHandle.setAttribute("aria-label", "Resize card");
            grid?.appendChild(resizeHandle);
        }
        if (resizeHandle) {
            resizeHandle.style.gridColumn = element.style.gridColumn;
            resizeHandle.style.gridRow = element.style.gridRow;
        }
    }

    /**
     * Reflow a landscape layout into a PORTRAIT_COLS-wide grid.
     * Cards are placed in reading order (top-to-bottom, left-to-right).
     * Cards that were at least half the grid wide/tall get a full row / two
     * rows; narrow ones pair up side by side. Returns { layout, rows }.
     */
    _buildPortraitLayout(entries, gridCols, gridRows) {
        // Keep the source row order, but place the larger cards first within
        // each row. This prevents a narrow card on the left from occupying the
        // only slot before a full-width card from the same landscape row is
        // considered, which used to push otherwise-related cards far apart.
        const sorted = entries.slice().sort((a, b) => {
            const rowDelta = a[1].y - b[1].y;
            if (rowDelta) return rowDelta;
            const areaA = (a[1].width / gridCols) * (a[1].height / gridRows);
            const areaB = (b[1].width / gridCols) * (b[1].height / gridRows);
            return areaB - areaA || a[1].x - b[1].x;
        });
        const occupied = [];
        const fits = (r, c, w, h) => {
            if (c + w > PORTRAIT_COLS) return false;
            for (let rr = r; rr < r + h; rr++) {
                for (let cc = c; cc < c + w; cc++) {
                    if (occupied[rr] && occupied[rr][cc]) return false;
                }
            }
            return true;
        };

        const layout = {};
        let rows = 0;
        for (const [id, pos] of sorted) {
            const w = pos.width / gridCols >= 0.5 ? PORTRAIT_COLS : 1;
            const h = pos.height / gridRows >= 0.5 ? 2 : 1;
            let placed = false;
            for (let r = 0; !placed; r++) {
                for (let c = 0; c + w <= PORTRAIT_COLS; c++) {
                    if (!fits(r, c, w, h)) continue;
                    for (let rr = r; rr < r + h; rr++) {
                        occupied[rr] = occupied[rr] || [];
                        for (let cc = c; cc < c + w; cc++) occupied[rr][cc] = true;
                    }
                    layout[id] = { x: c, y: r, width: w, height: h };
                    rows = Math.max(rows, r + h);
                    placed = true;
                    break;
                }
            }
        }
        return { layout, rows };
    }

    updateCards(state) {
        // Update all rendered cards with new state
        for (const [cardId, element] of this._renderedCards) {
            const def = this._registry.get(cardId);
            if (!def || !def.render || !element.isConnected) continue;

            // Developer Editor cards' render() is just a cheap postMessage
            // relay of fresh state into the sandboxed iframe (see
            // developerCardRuntime._renderDevCard's fast path) — unlike
            // built-in cards, it does none of the expensive DOM rebuilding
            // selfRefresh exists to let a card skip. A dev card that calls
            // sdk.updateCard() still needs this relay to keep its own
            // internal sdk._state cache fresh, since that's the only thing
            // its custom interval has to diff against — skipping it here
            // would freeze that card's state forever the moment it opts in
            // to a custom refresh cadence.
            if (element.selfRefresh && !def.developer) continue;

            try {
                def.render(element, state, this._sdk, cardId);
            } catch (err) {
                console.error(`Error updating card "${cardId}":`, err);
            }
            this._syncEditControls(cardId, element);
        }
    }

    getCardElement(cardId) {
        return this._renderedCards.get(cardId) || null;
    }
}