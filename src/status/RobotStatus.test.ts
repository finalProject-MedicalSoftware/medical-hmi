import { describe, it, expect } from "vitest";
import { segmentsOf } from "./RobotStatus";
import type { InitInfo } from "../states/machine";

const init = (stage: InitInfo["stage"]): InitInfo => ({ status: "INITIALIZING", stage, message: "", mode: "NAVIGATION", elapsedSec: 0, timeoutSec: null, checks: [], at: 0 });

describe("ruas layar Bersiap", () => {
  it("ruas sebelum tahap sekarang penuh, sesudahnya kosong, ruas sekarang tidak pernah penuh", () => {
    expect(segmentsOf(init("BOOT"), 0.2)[0]).toBeLessThan(1);
    expect(segmentsOf(init("BOOT"), 0.2).slice(1)).toEqual([0, 0]);
    const check = segmentsOf(init("CHECK"), 0.9);
    expect(check[0]).toBe(1);
    expect(check[1]).toBeLessThan(1);
    expect(check[2]).toBe(0);
  });
  it("READY = semua ruas penuh", () => {
    expect(segmentsOf({ ...init("READY"), status: "READY" }, 1)).toEqual([1, 1, 1]);
  });
});
