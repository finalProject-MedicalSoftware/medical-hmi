import { EyesFace } from "./EyesFace";
import { CareFace } from "./CareFace";
import { IsoScene } from "../scenes/iso/IsoScene";
import { faceRobot } from "../scenes/iso/scenes3d";
import { useMemo } from "react";
import { useIdleLife } from "./useIdleLife";
import type { Expression } from "./expressions";

export type FaceMode = "care" | "eyes" | "robot3d";
export const FACE_MODES: { id: FaceMode; label: string }[] = [
  { id: "care", label: "Care (default)" },
  { id: "eyes", label: "Klasik NEVO" },
  { id: "robot3d", label: "Robot 3D" },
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
  const robotBuild = useMemo(() => faceRobot(expression), [expression]);
  const alive = !reducedMotion && expression !== "sleeping";
  const idle = useIdleLife(alive);
  const g = gaze ?? idle.gaze;
  const props = { expression, gaze: g, blink: idle.blink, reducedMotion };
  if (mode === "robot3d") return <IsoScene build={robotBuild} reduced={reducedMotion} label="Robot NEVO" />;
  return mode === "eyes" ? <EyesFace {...props} /> : <CareFace {...props} />;
}
