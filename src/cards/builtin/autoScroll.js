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

  const state = { frame: 0, lastTime: 0, pauseUntil: 0, speed: scrollSpeed };
  target._cardAutoScroll = state;

  const step = (time) => {
    if (!target.isConnected || target._cardAutoScroll !== state) {
      target._cardAutoScroll = null;
      return;
    }

    if (state.pauseUntil && time >= state.pauseUntil) {
      target.scrollTop = 0;
      target.scrollLeft = 0;
      state.pauseUntil = 0;
      state.lastTime = time;
    } else if (!state.pauseUntil && state.lastTime) {
      // Themes may lay a card out sideways, so follow whichever way it overflows.
      const maxDown = target.scrollHeight - target.clientHeight;
      const sideways = maxDown <= 1;
      const maxScroll = sideways
        ? target.scrollWidth - target.clientWidth
        : maxDown;
      const offset = sideways ? "scrollLeft" : "scrollTop";
      if (maxScroll > 0) {
        const elapsed = Math.min(time - state.lastTime, 50);
        target[offset] = Math.min(
          maxScroll,
          target[offset] + elapsed * state.speed / 1000,
        );
        if (target[offset] >= maxScroll - 1) {
          state.pauseUntil = time + 1200;
        }
      }
      state.lastTime = time;
    } else {
      state.lastTime = time;
    }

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
