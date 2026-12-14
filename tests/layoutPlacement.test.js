import { describe, expect, it } from "vitest";
import {
  findOpenPosition,
  resolveCardMove,
} from "../src/app/layoutPlacement.js";

describe("layout card placement", () => {
  it("moves a card out of a collision without overlapping another card", () => {
    const layout = {
      moving: { x: 0, y: 0, width: 1, height: 1 },
      displaced: { x: 1, y: 0, width: 1, height: 1 },
      neighbor: { x: 2, y: 0, width: 1, height: 1 },
    };

    const result = resolveCardMove(layout, "moving", 1, 0, 3, 2);

    expect(result.moving).toEqual({ x: 1, y: 0, width: 1, height: 1 });
    expect(result.displaced).toEqual({ x: 1, y: 1, width: 1, height: 1 });
    expect(result.neighbor).toEqual(layout.neighbor);
  });

  it("shrinks a displaced card only when it cannot keep its dimensions", () => {
    const layout = {
      moving: { x: 0, y: 0, width: 1, height: 1 },
      displaced: { x: 1, y: 0, width: 2, height: 1 },
    };

    const result = resolveCardMove(layout, "moving", 1, 0, 3, 1);

    expect(result.displaced).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("rejects a move when the displaced card cannot fit, even when shrunk", () => {
    const layout = {
      moving: { x: 0, y: 0, width: 1, height: 1 },
      displaced: { x: 1, y: 0, width: 1, height: 1 },
    };

    expect(resolveCardMove(layout, "moving", 1, 0, 2, 1)).toBeNull();
  });

  it("does not return an occupied position for a new card", () => {
    const layout = {
      first: { x: 0, y: 0, width: 1, height: 1 },
      second: { x: 1, y: 0, width: 1, height: 1 },
    };

    expect(findOpenPosition(layout, 1, 1, 2, 1)).toBeNull();
  });
});
