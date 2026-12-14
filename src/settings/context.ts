import type { HmiApi } from "../useHmi";
import type { Prefs } from "../prefs";
import type { VoiceApi } from "../audio/useVoice";
import type { Cue } from "../audio/sfx";
import type { CallSettings } from "../call/useCall";
import type { FaceMode } from "../face/Face";
import type { Expression } from "../face/expressions";
import type { Pick } from "../sim/catalog";
import type { RobotState } from "../states/machine";

/** Semua yang dibutuhkan halaman Pengaturan; disusun oleh HmiApp (satu sumber keadaan). */
export interface SettingsCtx {
  hmi: HmiApi;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  voice: VoiceApi;
  /** mainkan efek suara (sudah memakai volume SFX) */
  sfx: (c: Cue) => void;
  vision: {
    on: boolean; setOn: (v: boolean) => void; status: "off" | "loading" | "on" | "error"; error?: string | null;
    present: boolean; waves: number; stream?: MediaStream; nose?: { x: number; y: number };
    hand?: { seen: boolean; raised: boolean; open: boolean; swings: number; need: number };
    simulateWave: () => void;
  };
  call: { settings: CallSettings; setSettings: (c: CallSettings) => void; phase: string; start: () => void; simulateIncoming: () => void };
  face: { mode: FaceMode; setMode: (m: FaceMode) => void; override: Expression | null; setOverride: (e: Expression | null) => void };
  dev: {
    running: boolean; run: () => void; runMapping: () => void; stop: () => void; autoPickup: boolean; setAutoPickup: (v: boolean) => void;
    picks: Pick[]; setPicks: (fn: (p: Pick[]) => Pick[]) => void; sendBrief: () => void;
    push: (frame: unknown, label: string) => void; forceState: (s: RobotState) => void;
    scan: (mrn: string) => void; sampleMrn: string;
  };
  version: string;
}
