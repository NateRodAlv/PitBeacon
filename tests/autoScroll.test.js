import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTO_SCROLL_PAUSE_MS,
  AUTO_SCROLL_RESUME_MS,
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

  it("stays out of the way while someone scrolls by hand, then carries on from there", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 60);
    advance(AUTO_SCROLL_PAUSE_MS + 1000);
    expect(element.scrollTop).toBeGreaterThan(0);

    // A person scrolls down to 500px.
    element.dispatchEvent(new Event("wheel"));
    element.scrollTop = 500;
    advance(AUTO_SCROLL_RESUME_MS - 500);
    expect(element.scrollTop).toBe(500);

    // Another nudge restarts the wait.
    element.dispatchEvent(new Event("wheel"));
    advance(AUTO_SCROLL_RESUME_MS - 500);
    expect(element.scrollTop).toBe(500);

    // Once they have left it alone for long enough it resumes from 500, not from the top.
    advance(1500);
    expect(element.scrollTop).toBeGreaterThan(500);
  });

  it("waits for a held touch or mouse button to be released", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 60);
    advance(AUTO_SCROLL_PAUSE_MS + 500);
    element.dispatchEvent(new Event("touchstart"));
    element.scrollTop = 300;
    advance(AUTO_SCROLL_RESUME_MS * 2);
    expect(element.scrollTop).toBe(300);

    document.dispatchEvent(new Event("touchend"));
    advance(AUTO_SCROLL_RESUME_MS - 500);
    expect(element.scrollTop).toBe(300);
    advance(1500);
    expect(element.scrollTop).toBeGreaterThan(300);
  });

  it("ignores keys that do not scroll", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 60);
    advance(AUTO_SCROLL_PAUSE_MS + 500);
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    const before = element.scrollTop;
    advance(500);
    expect(element.scrollTop).toBeGreaterThan(before);
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    const held = element.scrollTop;
    advance(500);
    expect(element.scrollTop).toBe(held);
  });

  it("scrolls an inner element that is rebuilt, sideways when it overflows that way", () => {
    const element = document.createElement("div");
    document.body.append(element);
    const build = () => {
      element.replaceChildren();
      const list = document.createElement("div");
      list.className = "list";
      Object.defineProperty(list, "scrollHeight", { value: 100 });
      Object.defineProperty(list, "clientHeight", { value: 100 });
      Object.defineProperty(list, "scrollWidth", { value: 1100 });
      Object.defineProperty(list, "clientWidth", { value: 300 });
      element.append(list);
      return list;
    };
    let list = build();
    setCardAutoScroll(element, true, 120, { scroller: ".list" });
    advance(AUTO_SCROLL_PAUSE_MS + 2000);
    expect(list.scrollLeft).toBeGreaterThan(100);
    const reached = list.scrollLeft;

    list = build();
    advance(32);
    expect(list.scrollLeft).toBeGreaterThanOrEqual(reached);
  });

  it("stops listening for input once it is turned off", () => {
    const element = makeScroller();
    setCardAutoScroll(element, true, 60);
    setCardAutoScroll(element, false);
    expect(element._cardAutoScroll).toBeNull();
    expect(() => element.dispatchEvent(new Event("wheel"))).not.toThrow();
  });
});
