import { describe, it, expect } from "vitest";
import { splitEqual } from "./expense-split";

describe("Expense splitting", () => {
  it("splits equally", () => {
    expect(splitEqual(900, 3)).toEqual([
      300, 300, 300
    ]);
  });

  it("preserves remainder", () => {
    expect(splitEqual(100, 3)).toEqual([
      34, 33, 33
    ]);
  });

  it("rejects zero participants", () => {
    expect(() => splitEqual(100, 0)).toThrow();
  });

  it("rejects invalid amount", () => {
    expect(() => splitEqual(-100, 3)).toThrow();
  });

  it("preserves the full amount", () => {
    const shares = splitEqual(1001, 4);

    expect(
      shares.reduce((a, b) => a + b, 0)
    ).toBe(1001);
  });
});
