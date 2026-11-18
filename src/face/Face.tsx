import { EyesFace } from "./EyesFace";
import { LensFace } from "./LensFace";
import { EmojiFace } from "./EmojiFace";
import { useIdleLife } from "./useIdleLife";
import type { Expression } from "./expressions";

export type FaceMode = "lens" | "eyes" | "emoji";
export const FACE_MODES: { id: FaceMode; label: string }[] = [
  { id: "lens", label: "Lensa (default)" },
  { id: "eyes", label: "Klasik" },
  { id: "emoji", label: "Emoji" },
];

export interface FaceProps {
  mode: FaceMode;
  expression: Expression;
  /** Arah pandang manual (-1..1) dari kamera/simulator; kosong = melayang sendiri. */
  gaze?: { x: number; y: number };
  reducedMotion?: boolean;
}

/** Pemilih mode: satu model ekspresi, renderer berbeda. Tidur = mata diam tanpa kedip/pandangan. */
export function Face({ mode, expression, gaze, reducedMotion = false }: FaceProps) {
  const alive = !reducedMotion && expression !== "sleeping";
  const idle = useIdleLife(alive);
  const g = gaze ?? idle.gaze;
  const props = { expression, gaze: g, blink: idle.blink, reducedMotion };
  return mode === "emoji" ? <EmojiFace {...props} /> : mode === "eyes" ? <EyesFace {...props} /> : <LensFace {...props} />;
}
