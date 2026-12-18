// How long a card rests at the top before scrolling and at the bottom before
// jumping back to the top.
export const AUTO_SCROLL_PAUSE_MS = 2000;

export function setCardAutoScroll(target, enabled, speed = 30) {
  const current = target._cardAutoScroll;
  if (!enabled) {
    if (current) cancelAnimationFrame(current.frame);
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
  if (current) {
    current.speed = scrollSpeed;
    return;
  }

  // The scroll rests for a moment at the top before it starts, and again at the
  // bottom before it jumps back to the top.
  const state = {
    frame: 0,
    lastTime: 0,
    // "top" waits at the start, "scrolling" moves, "bottom" waits at the end.
    phase: "top",
    phaseUntil: 0,
    position: 0,
    speed: scrollSpeed,
  };
  target._cardAutoScroll = state;

  const step = (time) => {
    if (!target.isConnected || target._cardAutoScroll !== state) {
      target._cardAutoScroll = null;
      return;
    }

    if (!state.phaseUntil) state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;

    if (state.phase === "scrolling") {
      // Themes may lay a card out sideways, so follow whichever way it overflows.
      const maxDown = target.scrollHeight - target.clientHeight;
      const maxRight = target.scrollWidth - target.clientWidth;
      const sideways = maxRight > maxDown;
      const maxScroll = sideways ? maxRight : maxDown;
      const offset = sideways ? "scrollLeft" : "scrollTop";
      if (maxScroll > 0 && state.lastTime) {
        const elapsed = Math.min(time - state.lastTime, 50);
        // Browsers may round scroll offsets to whole pixels, so track the exact
        // position here. Resync if someone scrolled by hand.
        if (Math.abs(target[offset] - state.position) > 2) {
          state.position = target[offset];
        }
        state.position = Math.min(
          maxScroll,
          state.position + elapsed * state.speed / 1000,
        );
        target[offset] = state.position;
        if (state.position >= maxScroll - 1) {
          state.phase = "bottom";
          state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;
        }
      }
    } else if (time >= state.phaseUntil) {
      if (state.phase === "bottom") {
        // Back to the top, then wait there before scrolling again.
        target.scrollTop = 0;
        target.scrollLeft = 0;
        state.position = 0;
        state.phase = "top";
        state.phaseUntil = time + AUTO_SCROLL_PAUSE_MS;
      } else {
        state.phase = "scrolling";
      }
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
