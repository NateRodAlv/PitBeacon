import { describe, expect, it } from "vitest";
import {
  findOpenPosition,
  resolveCardMove,
} from "../src/app/layoutPlacement.js";

describe("layout card placement", () => {

  it("shrinks a displaced card only when it cannot keep its dimensions", () => {
    const layout = {
      moving: { x: 0, y: 0, width: 1, height: 1 },
      displaced: { x: 1, y: 0, width: 2, height: 1 },
    };

    const result = resolveCardMove(layout, "moving", 1, 0, 3, 1);

    expect(result.displaced).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("does not return an occupied position for a new card", () => {
    const layout = {
      first: { x: 0, y: 0, width: 1, height: 1 },
      second: { x: 1, y: 0, width: 1, height: 1 },
    };

    expect(findOpenPosition(layout, 1, 1, 2, 1)).toBeNull();
  });
});
