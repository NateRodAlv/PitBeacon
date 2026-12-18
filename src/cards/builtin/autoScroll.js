// How long a card rests at the top before scrolling and at the bottom before
// jumping back to the top.
export const AUTO_SCROLL_PAUSE_MS = 2000;

// How long the content fades out before auto-scroll returns to the top.
export const AUTO_SCROLL_FADE_MS = 300;

// How long auto-scroll stays out of the way after someone scrolls by hand,
// touches the card or uses the keyboard on it. The countdown restarts with every
// new input, so it only resumes once they have stopped.
export const AUTO_SCROLL_RESUME_MS = 4000;

const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

function overflowOf(element) {
  return Math.max(
    element.scrollHeight - element.clientHeight,
    element.scrollWidth - element.clientWidth,
  );
}

// Cards keep their own element and rebuild what is inside it, so the thing that
// actually scrolls (given by `selector`) is looked up again on every frame.
function pickScroller(target, selector) {
  const inner = selector ? target.querySelector(selector) : null;
  return inner && overflowOf(inner) > 1 ? inner : target;
}

// Wires up the events that mean "a person is scrolling this card". The returned
// function removes them again.
function watchManualInput(target, state) {
  const interrupt = () => {
    state.inputSeen = true;
  };
  const press = () => {
    state.inputSeen = true;
    state.holding = true;
  };
  const release = () => {
    state.holding = false;
    state.inputSeen = true;
  };
  const key = (event) => {
    if (SCROLL_KEYS.has(event.key)) interrupt();
  };
  const listeners = [
    [target, "wheel", interrupt],
    [target, "touchstart", press],
    [target, "touchmove", interrupt],
    [target, "pointerdown", press],
    [target, "keydown", key],
    // The finger or mouse button can be lifted somewhere else entirely.
    [document, "touchend", release],
    [document, "touchcancel", release],
    [document, "pointerup", release],
    [document, "pointercancel", release],
  ];
  for (const [node, type, handler] of listeners) {
    node.addEventListener(type, handler, { passive: true });
  }
  return () => {
    for (const [node, type, handler] of listeners) {
      node.removeEventListener(type, handler);
    }
  };
}

// `options.scroller` is a selector for the element inside `target` that scrolls,
// for cards whose scrolling part is rebuilt. Without it, `target` scrolls.
export function setCardAutoScroll(target, enabled, speed = 30, options = {}) {
  const current = target._cardAutoScroll;
  if (!enabled) {
    if (current) {
      cancelAnimationFrame(current.frame);
      current.unwatch();
      if (current.scroller) {
        current.scroller.style.opacity = "";
        current.scroller.style.transition = "";
      }
    }
    target._cardAutoScroll = null;
    return;
  }
  const requestedSpeed = Number(speed);
  const boundedSpeed = Number.isFinite(requestedSpeed)
    ? Math.min(120, Math.max(5, requestedSpeed))
    : 30;
  const scrollSpeed = boundedSpeed < 30
    ? Math.sqrt(boundedSpeed * 30)
    : boundedSpeed;
  const selector = options.scroller || null;
  if (current) {
    current.speed = scrollSpeed;
    current.selector = selector;
    return;
  }

  // The scroll rests for a moment at the top before it starts, and again at the
  // bottom before it jumps back to the top.
  const state = {
    frame: 0,
    lastTime: 0,
    // "top" waits at the start, "scrolling" moves, "bottom" waits at the end,
    // "manual" stays out of the way while someone scrolls by hand.
    phase: "top",
    phaseUntil: 0,
    position: 0,
    // Where the scroller was last seen, kept so a rebuilt scroller can be put back.
    top: 0,
    left: 0,
    scroller: null,
    selector,
    speed: scrollSpeed,
    inputSeen: false,
    holding: false,
    unwatch: () => {},
  };
  state.unwatch = watchManualInput(target, state);
  target._cardAutoScroll = state;

  const step = (time) => {
    if (!target.isConnected || target._cardAutoScroll !== state) {
      state.unwatch();
      target._cardAutoScroll = null;
      return;
    }

    if (!state.phaseUntil) state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;

    const scroller = pickScroller(target, state.selector);
    if (scroller !== state.scroller) {
      // The card rebuilt its content: carry on from where it was.
      state.scroller = scroller;
      scroller.scrollTop = state.top;
      scroller.scrollLeft = state.left;
    }

    if (state.inputSeen || state.holding) {
      state.inputSeen = false;
      if (state.phase === "rewind") {
        // Someone took over mid-fade: show the content again where it is.
        scroller.style.opacity = "";
        scroller.style.transition = "";
      }
      state.phase = "manual";
      state.phaseUntil = time + AUTO_SCROLL_RESUME_MS;
    }

    if (state.phase === "manual") {
      // Follow wherever they scroll to, then carry on from there once they stop.
      if (!state.holding && time >= state.phaseUntil) {
        state.phase = "scrolling";
        state.lastTime = 0;
      }
    } else if (state.phase === "scrolling") {
      // Themes may lay a card out sideways, so follow whichever way it overflows.
      const maxDown = scroller.scrollHeight - scroller.clientHeight;
      const maxRight = scroller.scrollWidth - scroller.clientWidth;
      const sideways = maxRight > maxDown;
      const maxScroll = sideways ? maxRight : maxDown;
      const offset = sideways ? "scrollLeft" : "scrollTop";
      if (maxScroll > 0 && state.lastTime) {
        const elapsed = Math.min(time - state.lastTime, 50);
        // Browsers may round scroll offsets to whole pixels, so track the exact
        // position here. Resync if something else moved it.
        if (Math.abs(scroller[offset] - state.position) > 2) {
          state.position = scroller[offset];
        }
        state.position = Math.min(
          maxScroll,
          state.position + elapsed * state.speed / 1000,
        );
        scroller[offset] = state.position;
        if (state.position >= maxScroll - 1) {
          state.phase = "bottom";
          state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;
        }
      }
    } else if (time >= state.phaseUntil) {
      if (state.phase === "bottom") {
        // Fade out before the return so the jump to the top is not a snap.
        scroller.style.transition = `opacity ${AUTO_SCROLL_FADE_MS}ms ease`;
        scroller.style.opacity = "0";
        state.phase = "rewind";
        state.phaseUntil = time + AUTO_SCROLL_FADE_MS;
      } else if (state.phase === "rewind") {
        // Back to the top, fade back in, then wait there before scrolling again.
        scroller.scrollTop = 0;
        scroller.scrollLeft = 0;
        scroller.style.opacity = "";
        state.position = 0;
        state.phase = "top";
        state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;
      } else {
        scroller.style.transition = "";
        state.phase = "scrolling";
      }
    }

    // Remember the position, and keep the exact one in step with any hand scrolling.
    state.top = scroller.scrollTop;
    state.left = scroller.scrollLeft;
    if (state.phase === "manual") {
      state.position = state.left > state.top ? state.left : state.top;
    }
    state.lastTime = time;

    state.frame = requestAnimationFrame(step);
  };

  state.frame = requestAnimationFrame(step);
}

// A mouse wheel only scrolls vertically by default. When the element under the
// pointer can only move sideways, turn the wheel into horizontal scrolling.
export function installSidewaysWheel(root) {
  root?.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        return;
      }
      for (
        let node = event.target;
        node && node !== root;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        const scrolls = (value) => value === "auto" || value === "scroll";
        if (
          node.scrollHeight > node.clientHeight + 1 &&
          scrolls(style.overflowY)
        ) {
          return;
        }
        if (
          node.scrollWidth > node.clientWidth + 1 &&
          scrolls(style.overflowX)
        ) {
          node.scrollLeft += event.deltaY;
          event.preventDefault();
          return;
        }
      }
    },
    { passive: false },
  );
}
