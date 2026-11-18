import { buildSteps, type Step } from "./steps";
import type { Brief } from "./types";

/** Garis waktu presentasi di depan pasien: sapaan -> tiap obat (tiap langkah) -> selesai. Murni, mudah diuji. */
export type Entry =
  | { kind: "greet"; ms: number }
  | { kind: "step"; ms: number; itemIndex: number; itemCount: number; itemName: string; step: Step; stepIndex: number; stepCount: number }
  | { kind: "done"; ms: number };

export const GREET_MS = 3500;
export const DONE_MS = 2500;

export function buildTimeline(brief: Brief | null): Entry[] {
  const out: Entry[] = [{ kind: "greet", ms: GREET_MS }];
  if (brief) {
    brief.items.forEach((item, itemIndex) => {
      const steps = buildSteps(item);
      steps.forEach((step, stepIndex) =>
        out.push({ kind: "step", ms: step.ms, itemIndex, itemCount: brief.items.length, itemName: item.name, step, stepIndex, stepCount: steps.length }));
    });
  }
  out.push({ kind: "done", ms: DONE_MS });
  return out;
}

export const timelineMs = (t: Entry[]) => t.reduce((a, e) => a + e.ms, 0);
