import { describe, expect, test } from "bun:test";
import { wilsonCI, wilsonLower, wilsonUpper } from "../src/stats.ts";

describe("wilson", () => {
  test("empty sample returns 0/1 boundary", () => {
    expect(wilsonLower(0, 0)).toBe(0);
    expect(wilsonUpper(0, 0)).toBe(1);
  });

  test("perfect successes pulls lower bound below 1", () => {
    const ci = wilsonCI(50, 50);
    expect(ci.rate).toBe(1);
    expect(ci.lower).toBeLessThan(1);
    expect(ci.lower).toBeGreaterThan(0.9);
  });

  test("zero successes pulls upper bound above 0", () => {
    const ci = wilsonCI(0, 50);
    expect(ci.rate).toBe(0);
    expect(ci.upper).toBeGreaterThan(0);
    expect(ci.upper).toBeLessThan(0.1);
  });

  test("matches known textbook value (k=40, n=50)", () => {
    // p̂ = 0.8, n=50, z=1.96 → CI ≈ (0.671, 0.890)
    const ci = wilsonCI(40, 50);
    expect(ci.rate).toBeCloseTo(0.8, 5);
    expect(ci.lower).toBeCloseTo(0.671, 2);
    expect(ci.upper).toBeCloseTo(0.890, 2);
  });

  test("threshold gate logic — lower bound vs 80%", () => {
    // 40/50 has lower CI of ~0.671 — fails 80% gate
    expect(wilsonCI(40, 50).lower).toBeLessThan(0.8);
    // 160/200 (still 80% rate) has lower CI ~0.740 — still fails
    expect(wilsonCI(160, 200).lower).toBeLessThan(0.8);
    // 180/200 (90% rate) has lower CI ~0.851 — passes 80% gate
    expect(wilsonCI(180, 200).lower).toBeGreaterThan(0.8);
  });
});
