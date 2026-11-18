import { describe, it, expect } from "vitest";
import { classifyFrame, outbound, DEFAULT_CONFIG } from "./robotLink";

describe("klasifikasi frame", () => {
  it("frame robot sendiri lolos; robot lain dan tanpa bentuk diabaikan", () => {
    expect(classifyFrame({ code: "GOAL_COMPLETE", data: { robot_id: "TFRB5", sequence: 1 } }, "TFRB5").kind).toBe("robot");
    expect(classifyFrame({ code: "POSITION", data: { x: 1 } }, "TFRB5").kind).toBe("robot"); // tanpa robot_id: milik jalur lokal
    expect(classifyFrame({ code: "POSITION", data: { robot_id: "TFRB1" } }, "TFRB5").kind).toBe("ignore");
    for (const bad of [null, 5, "x", {}, { code: 1 }, { code: "X" }, { type: "SNAPSHOT_REQUIRED" }]) expect(classifyFrame(bad, "TFRB5").kind).toBe("ignore");
  });
  it("ERROR gateway jadi galat sambungan; ERROR robot tetap frame robot", () => {
    expect(classifyFrame({ code: "ERROR", data: { error: "UNAUTHORIZED" } }, "TFRB5")).toEqual({ kind: "link-error", message: "UNAUTHORIZED" });
    expect(classifyFrame({ code: "ERROR", data: { robot_id: "TFRB5", error_code: "MOTOR_FAIL", error_message: "x" } }, "TFRB5").kind).toBe("robot");
  });
  it("ACK_SOFT gateway diabaikan", () => {
    expect(classifyFrame({ code: "ACK_SOFT", data: { ui_id: "TFUI5" } }, "TFRB5").kind).toBe("ignore");
  });
  it("outbound menambah robot_id dan ui_id", () => {
    expect(outbound("PRESENT_DONE", { sequence: 1 }, DEFAULT_CONFIG)).toEqual({ code: "PRESENT_DONE", data: { sequence: 1, robot_id: "TFRB5", ui_id: "TFUI5" } });
  });
});
