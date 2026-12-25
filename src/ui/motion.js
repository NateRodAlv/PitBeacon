// Motion for a screen that is mostly watched from across the pit.
// Ambient motion only reports a change: a rank moving, a time slipping, a match
// coming up. Each website style has its own way of moving.
//
// Cards opt in by putting data-motion-key on an element (its identity) and,
// optionally, data-motion-value (what counts as a change). Cards rebuild their
// DOM freely, so everything is compared by key, never by element.

const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const shown = { opacity: 1 };

const PROFILES = {
    // Calm: things rise into place.
    classic: {
        card: [[{ opacity: 0, transform: 'translateY(40px) scale(0.94)' }, { ...shown, transform: 'none' }], 800],
        item: [[{ opacity: 0, transform: 'translateY(10px)' }, { ...shown, transform: 'none' }], 320],
        change: [[{ filter: 'brightness(2)' }, { filter: 'brightness(1)' }], 900],
    },
    // Television: soft focus fades, new values roll up like a lower third.
    broadcast: {
        card: [[{ opacity: 0, filter: 'blur(18px)', transform: 'scale(1.015)' }, { ...shown, filter: 'blur(0)', transform: 'none' }], 1100],
        item: [[{ opacity: 0, filter: 'blur(6px)' }, { ...shown, filter: 'blur(0)' }], 500],
        change: [[{ opacity: 0, transform: 'translateY(60%)' }, { ...shown, transform: 'none' }], 450],
    },
    // Scoreboard: graphics wipe in from the side, numbers punch.
    competition: {
        card: [[{ clipPath: 'inset(0 100% 0 0)', transform: 'translateX(-80px)' }, { clipPath: 'inset(0 0 0 0)', transform: 'none' }], 750],
        item: [[{ opacity: 0, transform: 'translateX(-24px)' }, { ...shown, transform: 'none' }], 280],
        change: [[{ transform: 'scale(1.28)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'brightness(1)' }], 420],
    },
    // Marker board: written left to right, a change gets a quick shake.
    whiteboard: {
        card: [[{ clipPath: 'inset(0 100% 0 0)', rotate: '-0.8deg' }, { clipPath: 'inset(0 0 0 0)', rotate: '0deg' }], 1000],
        item: [[{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 500],
        change: [[{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '3deg' }, { rotate: '-1.5deg' }, { rotate: '0deg' }], 600],
    },
    // Drafting: plotted out from the origin, a change is circled by a marquee.
    blueprint: {
        card: [[{ clipPath: 'inset(0 100% 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], 950],
        item: [[{ clipPath: 'inset(0 100% 0 0)', opacity: 0.4 }, { clipPath: 'inset(0 0 0 0)', ...shown }], 380],
        change: [[{ outline: '2px dashed currentColor', outlineOffset: '6px' }, { outline: '2px dashed currentColor', outlineOffset: '0px', offset: 0.35 }, { outline: '2px dashed transparent', outlineOffset: '0px' }], 1400],
    },
    // Split-flap board: everything flips.
    bigboard: {
        card: [[{ opacity: 0, transform: 'perspective(900px) rotateX(-65deg)', transformOrigin: 'top' }, { ...shown, transform: 'perspective(900px) rotateX(0)', transformOrigin: 'top' }], 850],
        item: [[{ transform: 'perspective(400px) rotateX(-90deg)' }, { transform: 'perspective(400px) rotateX(0)' }], 300],
        change: [[{ transform: 'perspective(300px) rotateX(90deg)' }, { transform: 'perspective(300px) rotateX(-20deg)' }, { transform: 'perspective(300px) rotateX(0)' }], 420],
    },
};

const MAX_STAGGERED = 7;
const snapshots = new WeakMap();
const running = new Map(); // cardId|key -> { element, kind, start }

export function motionEnabled() {
    return (
        !document.documentElement.classList.contains('motion-effects-disabled') &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    );
}

function profile() {
    return PROFILES[document.documentElement.dataset.appearanceStyle] || PROFILES.classic;
}

function play(element, kind, delay = 0) {
    if (!element || !motionEnabled() || typeof element.animate !== 'function') return null;
    const [frames, duration] = profile()[kind];
    // Table rows cannot be transformed or clipped reliably, their cells can.
    const targets = element.tagName === 'TR' ? [...element.cells] : [element];
    return targets.map((target) =>
        target.animate(frames, { duration, delay, easing: OUT, fill: 'backwards' }),
    );
}

// Start-up is busy (fonts, data, the 3D viewer), and an entrance played then is
// over before anyone sees it. Hold the first frame until the page has settled.
let settled = null;
function whenSettled() {
    settled ||= Promise.race([
        Promise.all([
            document.fonts?.ready,
            new Promise((resolve) => {
                if (document.readyState === 'complete') resolve();
                else window.addEventListener('load', resolve, { once: true });
            }),
        ]),
        new Promise((resolve) => setTimeout(resolve, 2500)),
    ]).then(() => new Promise((resolve) => setTimeout(resolve, 200)));
    return settled;
}

let ready = false;

export function playCardEntrance(element, index = 0) {
    const animations = play(element, 'card', Math.min(index, 5) * 140);
    if (ready || !animations) return;
    animations.forEach((animation) => animation.pause?.());
    whenSettled().then(() => {
        ready = true;
        animations.forEach((animation) => animation.play?.());
    });
}

export function replayCardEntrances() {
    document.querySelectorAll('#container .card-container').forEach(playCardEntrance);
}

// A card that rebuilds itself mid-animation picks up where it left off.
function start(id, element, kind, delay = 0) {
    running.set(id, { element, kind, begin: performance.now() + delay });
    play(element, kind, delay);
}

function resume(id, element) {
    const run = running.get(id);
    if (!run || run.element === element) return;
    const elapsed = performance.now() - run.begin;
    if (elapsed >= profile()[run.kind][1]) {
        running.delete(id);
        return;
    }
    run.element = element;
    play(element, run.kind, -elapsed);
}

function glide(element, dx, dy) {
    if (!motionEnabled() || typeof element.animate !== 'function') return;
    element.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }],
        { duration: 600, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
    );
}

export function trackCard(card) {
    const nodes = [...card.querySelectorAll('[data-motion-key]')];
    const previous = snapshots.get(card);
    const scope = card.querySelector('[data-motion-scope]')?.dataset.motionScope ?? '';
    const size = `${card.clientWidth}x${card.clientHeight}`;
    const keys = new Map();
    let entering = 0;

    for (const node of nodes) {
        const key = node.dataset.motionKey;
        const entry = {
            value: node.dataset.motionValue ?? '',
            x: node.offsetLeft,
            y: node.offsetTop,
        };
        keys.set(key, entry);
        // Switching tabs is the person's own action: show it at once.
        if (!previous || previous.scope !== scope) continue;
        const id = `${card.id}|${key}`;
        const before = previous.keys.get(key);
        if (!before) {
            start(id, node, 'item', Math.min(entering++, MAX_STAGGERED) * 55);
            continue;
        }
        if (before.value !== entry.value) start(id, node, 'change');
        else resume(id, node);
        const dx = before.x - entry.x;
        const dy = before.y - entry.y;
        // Only a reorder should glide, not the card being resized.
        if (previous.size === size && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) glide(node, dx, dy);
    }

    snapshots.set(card, { keys, scope, size });
    card.toggleAttribute('data-motion-live', !!card.querySelector('.match-card'));
}

function boxOf(card) {
    return { x: card.offsetLeft, y: card.offsetTop, width: card.offsetWidth, height: card.offsetHeight };
}

/**
 * Swap one layout for another. Cards in both travel (and resize) to their new
 * place; cards that leave fade out. New cards get their usual entrance from the
 * renderer. Offsets are used so a rotated display measures correctly.
 */
export function transitionLayout(render) {
    const grid = document.getElementById('container');
    if (!grid || !motionEnabled()) return render();
    const before = new Map([...grid.querySelectorAll('.card-container')].map((card) => {
        // Start from where it is now, even if it was still moving.
        const box = boxOf(card);
        const rect = card.getBoundingClientRect();
        card.getAnimations?.().forEach((animation) => animation.id === 'layout' && animation.cancel());
        return [card, { box, rect, leaving: card.cloneNode(true) }];
    }));
    render();
    for (const [card, { box, rect, leaving }] of before) {
        if (!card.isConnected) {
            fadeAway(leaving, rect);
            continue;
        }
        if (typeof card.animate !== 'function') continue;
        const after = boxOf(card);
        const dx = box.x - after.x;
        const dy = box.y - after.y;
        if (!dx && !dy && box.width === after.width && box.height === after.height) continue;
        card.animate(
            [
                { translate: `${dx}px ${dy}px`, width: `${box.width}px`, height: `${box.height}px`, zIndex: 3 },
                { translate: '0 0', width: `${after.width}px`, height: `${after.height}px`, zIndex: 3 },
            ],
            { id: 'layout', duration: 650, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
        );
    }
}

// A copy that fades away where something was just removed.
export function ghostOut(element) {
    if (!element || !motionEnabled() || typeof element.animate !== 'function') return;
    fadeAway(element.cloneNode(true), element.getBoundingClientRect());
}

function fadeAway(ghost, rect) {
    // Fixed positions don't line up inside a rotated page.
    if (!rect.width || /\brotate-/.test(document.documentElement.className)) return;
    if (typeof ghost.animate !== 'function') return;
    ghost.querySelectorAll('iframe, .card-edit-controls').forEach((node) => node.remove());
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.classList.add('motion-ghost');
    Object.assign(ghost.style, {
        position: 'fixed',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: '0',
        zIndex: '13000',
        pointerEvents: 'none',
    });
    document.body.appendChild(ghost);
    const animation = ghost.animate(
        [{ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.92' }],
        { duration: 200, easing: OUT, fill: 'forwards' },
    );
    animation.onfinish = animation.oncancel = () => ghost.remove();
}

// Entering the layout editor: cards dip in turn and their controls drop in.
function announceEditing(grid) {
    if (!motionEnabled()) return;
    [...grid.querySelectorAll('.card-container')].forEach((card, index) => {
        card.animate?.(
            [{ scale: '1' }, { scale: '0.965' }, { scale: '1' }],
            { duration: 380, delay: index * 45, easing: OUT },
        );
        card.querySelector(':scope > .card-edit-controls')?.animate?.(
            [{ opacity: 0, translate: '0 -10px' }, { opacity: 1, translate: '0 0' }],
            { duration: 240, delay: 120 + index * 45, easing: OUT, fill: 'backwards' },
        );
    });
}

export function initMotion() {
    const grid = document.getElementById('container');
    if (!grid || typeof MutationObserver !== 'function') return;

    new MutationObserver((records) => {
        const cards = new Set();
        for (const record of records) {
            const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
            const card = node?.closest('.card-container');
            if (card) cards.add(card);
        }
        cards.forEach(trackCard);
    }).observe(grid, { childList: true, subtree: true, characterData: true });

    // Choosing another style replays the cards the way that style moves.
    new MutationObserver(() => {
        // Previewing themes on hover shouldn't make the cards jump around.
        if (!document.documentElement.classList.contains('appearance-peek')) replayCardEntrances();
    }).observe(document.documentElement, { attributeFilter: ['data-appearance-style'] });

    let editing = false;
    new MutationObserver(() => {
        const now = document.body.classList.contains('layout-editor-open');
        if (now && !editing) requestAnimationFrame(() => announceEditing(grid));
        editing = now;
    }).observe(document.body, { attributeFilter: ['class'] });
}
