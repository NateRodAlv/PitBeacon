import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_SCROLL_PAUSE_MS,
  setCardAutoScroll,
} from "../src/cards/builtin/autoScroll.js";

function makeScroller() {
  const element = document.createElement("div");
  document.body.append(element);
  Object.defineProperty(element, "scrollHeight", { value: 1000 });
  Object.defineProperty(element, "clientHeight", { value: 200 });
  Object.defineProperty(element, "scrollWidth", { value: 200 });
  Object.defineProperty(element, "clientWidth", { value: 200 });
  element.scrollTop = 0;
  return element;
}

describe("card auto-scroll", () => {
  let now;
  let frames;

  // Advances a fake animation clock one 16ms frame at a time.
  const advance = (ms) => {
    const end = now + ms;
    while (now < end) {
      now += 16;
      const queued = frames;
      frames = [];
      queued.forEach((callback) => callback(now));
    }
  };

  beforeEach(() => {
    now = 1000;
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("rests at the top before it starts scrolling", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 60);

    advance(AUTO_SCROLL_PAUSE_MS - 200);
    expect(element.scrollTop).toBe(0);

    advance(1000);
    expect(element.scrollTop).toBeGreaterThan(0);
  });

  it("rests at the bottom, then again at the top before scrolling once more", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 120);

    // 800px of travel at 120px/s takes about 6.7s once the first rest is over.
    advance(AUTO_SCROLL_PAUSE_MS + 7000);
    expect(element.scrollTop).toBeGreaterThanOrEqual(798);

    // Hold at the bottom, then jump to the top.
    advance(AUTO_SCROLL_PAUSE_MS - 1000);
    expect(element.scrollTop).toBeGreaterThanOrEqual(798);
    advance(1400);
    expect(element.scrollTop).toBe(0);

    // The top gets its own rest before the scroll resumes.
    advance(AUTO_SCROLL_PAUSE_MS - 800);
    expect(element.scrollTop).toBe(0);
    advance(1500);
    expect(element.scrollTop).toBeGreaterThan(0);
  });
});
