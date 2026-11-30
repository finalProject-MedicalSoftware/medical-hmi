import { useEffect, useState } from "react";
import type { Expression } from "./expressions";

/**
 * Bahasa ekspresi ringkas untuk mode LED, EKG, dan Geometri: tiap ekspresi = satu bentuk mata + satu bentuk mulut.
 * Satu tabel untuk ketiganya supaya ekspresi yang sama terbaca sama di semua mode.
 */
export type GlyphEye = "open" | "wide" | "arc" | "droop" | "angry" | "squint" | "half" | "closed" | "odd" | "heart";
export type GlyphMouth = "smile" | "grin" | "flat" | "frown" | "o" | "wave" | "none";

export const GLYPH: Record<Expression, { eye: GlyphEye; mouth: GlyphMouth }> = {
  neutral: { eye: "open", mouth: "smile" },
  eager: { eye: "wide", mouth: "grin" },
  focused: { eye: "squint", mouth: "flat" },
  greeting: { eye: "arc", mouth: "grin" },
  friendly: { eye: "open", mouth: "smile" },
  calling: { eye: "open", mouth: "o" },
  turning: { eye: "open", mouth: "flat" },
  waiting: { eye: "open", mouth: "flat" },
  happy: { eye: "arc", mouth: "grin" },
  sad: { eye: "droop", mouth: "frown" },
  confused: { eye: "odd", mouth: "wave" },
  tired: { eye: "half", mouth: "wave" },
  sleeping: { eye: "closed", mouth: "none" },
  concerned: { eye: "droop", mouth: "flat" },
  angry: { eye: "angry", mouth: "flat" },
  surprised: { eye: "wide", mouth: "o" },
  love: { eye: "heart", mouth: "smile" },
};

export interface GlyphProps {
  expression: Expression;
  gaze?: { x: number; y: number };
  blink?: boolean;
  speaking?: boolean;
  reducedMotion?: boolean;
}

/** Bentuk mata setelah kedip: ekspresi yang matanya sudah tertutup/busur tidak berkedip. */
export const eyeOf = (e: Expression, blink?: boolean): GlyphEye => {
  const eye = GLYPH[e].eye;
  return blink && eye !== "arc" && eye !== "closed" && eye !== "heart" ? "closed" : eye;
};

/** Saat bicara mulut bergantian terbuka/tertutup (±5 kali per detik). */
export function useTalkFrame(on: boolean): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!on) { setOpen(false); return; }
    const id = setInterval(() => setOpen((o) => !o), 190);
    return () => clearInterval(id);
  }, [on]);
  return open;
}

/** Mulut saat ini: bicara → selang-seling bentuk ekspresi dan "o". */
export function mouthOf(e: Expression, talkOpen: boolean, speaking?: boolean): GlyphMouth {
  const m = GLYPH[e].mouth;
  if (!speaking || m === "none") return m;
  return talkOpen ? "o" : m;
}
