import { Player } from "@remotion/player";
import type { ComponentType } from "react";
import { CalendarComp, FPS, H, MealComp, NoteComp, SpecialComp, TextComp, TimesComp, W, WhatComp } from "./compositions";
import type { Step } from "../meds/steps";

/** Satu langkah aturan pakai → komposisi Remotion yang diputar langsung (tanpa render video), 60 fps, tanpa kontrol. */
// Durasi panjang (60 dtk) agar pembukaan tidak terulang; langkah berganti lebih dulu oleh garis waktu Stage.
const LONG = FPS * 60;

function pick(step: Step): { comp: ComponentType<any>; props: Record<string, unknown> } | null {
  switch (step.kind) {
    case "what": return { comp: WhatComp, props: { amount: step.amount ?? 1, unit: step.unit ?? "", route: step.route ?? "ORAL", drug: step.drug } };
    case "times": return { comp: TimesComp, props: { times: step.times ?? 1 } };
    case "meal": return { comp: MealComp, props: { timing: step.meal ?? "ANYTIME" } };
    case "duration": return { comp: CalendarComp, props: { days: step.days ?? 1 } };
    case "special": return { comp: SpecialComp, props: { handling: step.handling ?? "NONE" } };
    case "note": return { comp: NoteComp, props: { text: step.caption } };
    case "text": return { comp: TextComp, props: { text: step.caption } };
    default: return null;
  }
}

/** `freezeAt` = tampilkan satu frame diam (QA visual). */
export function MotionCard({ step, reduced, freezeAt }: { step: Step; reduced?: boolean; freezeAt?: number }) {
  const p = pick(step);
  if (!p) return null;
  return (
    <Player component={p.comp} inputProps={p.props} durationInFrames={LONG} fps={FPS} compositionWidth={W} compositionHeight={H}
      // reduced-motion: tampilkan frame akhir pembukaan, diam
      autoPlay={!reduced && freezeAt === undefined} initialFrame={freezeAt ?? (reduced ? FPS * 3 : 0)} controls={false} loop={false} clickToPlay={false} doubleClickToFullscreen={false}
      style={{ width: "100%", height: "100%" }} />
  );
}
