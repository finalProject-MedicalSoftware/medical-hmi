import { describe, it, expect, beforeEach } from "vitest";
import { loadPrefs, DEFAULT_PREFS } from "./prefs";

beforeEach(() => localStorage.clear());
describe("prefs", () => {
  it("default PIN 1234 dan kecerahan 100", () => { expect(loadPrefs()).toEqual(DEFAULT_PREFS); });
  it("nilai rusak dikembalikan ke batas aman", () => {
    localStorage.setItem("nevo-hmi-prefs", JSON.stringify({ brightness: 0, blinkEverySec: 99, pin: "12" }));
    const p = loadPrefs();
    expect(p.brightness).toBe(100); // 0 -> falsy -> default
    expect(p.blinkEverySec).toBe(10);
    expect(p.pin).toBe("1234");
  });
  it("waktu tampilan: default auto, nilai asing kembali ke auto", () => {
    localStorage.setItem("nevo-hmi-prefs", JSON.stringify({ timeOfDay: "sore" }));
    expect(loadPrefs().timeOfDay).toBe("auto");
    localStorage.setItem("nevo-hmi-prefs", JSON.stringify({ timeOfDay: "night" }));
    expect(loadPrefs().timeOfDay).toBe("night");
  });
});
