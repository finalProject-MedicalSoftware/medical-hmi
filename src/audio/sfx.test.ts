import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { CUES, CUE_LABEL, STATE_CUE, commandCue } from "./sfx";
import { STATE_LABELS, type RobotState } from "../states/machine";

describe("sfx", () => {
  it("setiap state punya entri dan cue yang dirujuk ada", () => {
    for (const st of Object.keys(STATE_LABELS) as RobotState[]) {
      expect(st in STATE_CUE).toBe(true);
      const c = STATE_CUE[st];
      if (c) expect(CUES[c].length).toBeGreaterThan(0);
    }
  });
  it("henti darurat punya bunyi sendiri", () => { expect(STATE_CUE.EMERGENCY_STOP).toBe("estop"); });
  it("perintah: kode khusus, laporan latar diam, sisanya 'send'", () => {
    expect(commandCue("PRESENT_DONE")).toBe("presentDone");
    expect(commandCue("HMI_REPORT")).toBeNull();
    expect(commandCue("APA_SAJA")).toBe("send");
  });
  it("semua cue punya label", () => { for (const c of Object.keys(CUES)) expect(CUE_LABEL[c as keyof typeof CUES]).toBeTruthy(); });
  it("setiap cue punya berkas rekaman earshot di public/sfx", () => {
    for (const c of Object.keys(CUES)) expect(existsSync(`public/sfx/${c}.m4a`), c).toBe(true);
  });
  it("cue wajah & adegan tersedia", () => {
    for (const c of ["boop", "love", "dizzy", "wake", "pillPick", "pour", "swallow", "chew", "fizz", "drop", "puff", "rub", "cardIn"]) expect(c in CUES, c).toBe(true);
  });
});
