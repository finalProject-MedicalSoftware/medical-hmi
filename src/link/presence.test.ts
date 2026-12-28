import { describe, expect, it } from "vitest";
import { bootLink } from "../intro/Intro";
import type { LinkConfig } from "./config";
import { isRobotOnline, PRESENCE_TTL_MS, robotSeen } from "./presence";

const CFG: LinkConfig = { transport: "gateway", gatewayUrl: "ws://gw.test/ws", localUrl: "ws://robot.test:8765", usbPort: 12345, robotId: "TFRB5", uiId: "TFUI5" };
const presence = (robot_id: string, online: boolean) => ({ code: "ROBOT_PRESENCE", data: { robot_id, online } });

describe("kehadiran robot", () => {
  it("sesi gateway tanpa kabar robot = robot belum tersambung", () => {
    expect(isRobotOnline("gateway", "session", null, 1000)).toBe(false);
  });

  it("mengikuti ROBOT_PRESENCE robot ini saja", () => {
    let seen = robotSeen(null, presence("NEVO-01", true), "TFRB5", 1000);
    expect(seen).toBeNull();
    seen = robotSeen(seen, presence("TFRB5", true), "TFRB5", 2000);
    expect(isRobotOnline("gateway", "session", seen, 2000)).toBe(true);
    seen = robotSeen(seen, presence("NEVO-01", false), "TFRB5", 3000);
    expect(seen).toBe(2000);
    expect(robotSeen(seen, presence("TFRB5", false), "TFRB5", 3000)).toBeNull();
  });

  it("denyut berhenti atau sambungan putus = tidak tersambung", () => {
    expect(isRobotOnline("gateway", "session", 1000, 1000 + PRESENCE_TTL_MS)).toBe(false);
    expect(isRobotOnline("gateway", "retrying", 1000, 1500)).toBe(false);
  });

  it("jalur lokal dan USB langsung ke robot", () => {
    expect(isRobotOnline("local", "session", null, 0)).toBe(true);
    expect(isRobotOnline("usb", "connecting", null, 0)).toBe(false);
    expect(isRobotOnline("sim", "session", 0, 0)).toBe(false);
  });

  it("layar pembuka tidak mengaku tersambung saat robot mati dan tidak memuat ID robot", () => {
    expect(bootLink(CFG, "session", true, false).tone).toBe("warn");
    expect(bootLink(CFG, "session", true, true)).toEqual({ tone: "ok", text: "NEVO tersambung" });
    for (const s of ["session", "connecting", "off", "retrying"] as const)
      for (const online of [true, false]) expect(bootLink(CFG, s, true, online).text).not.toContain("TFRB5");
  });
});
