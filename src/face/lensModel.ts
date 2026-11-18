import type { Accent, Expression } from "./expressions";

/**
 * Model wajah "Lensa" (identitas visual NEVO sendiri, beda dari referensi NEVO app):
 * mata = lensa kaca membulat (squircle) dengan pupil gelap + kilau; ekspresi dibentuk KELOPAK (atas miring, bawah naik),
 * bukan alis; iris berganti warna menurut perasaan; mulut mungil selalu ada.
 */
export type LensMouth = "none" | "tiny" | "smile" | "grin" | "flat" | "frown" | "o" | "wave";
export type TintName = "cyan" | "red" | "blue" | "pink";

export interface LensParams {
  w: number; h: number; gap: number; dy: number;
  hR: number; // pengali tinggi mata kanan
  cov: number; // kelopak atas menutup 0..1 dari tinggi
  tilt: number; // px; + = sudut dalam turun (marah), - = sudut luar turun (sedih)
  low: number; // kelopak bawah naik 0..1 (pipi mengangkat: senang ^^)
  pupil: number; // skala pupil
  heart: boolean; // pupil berbentuk hati
  lash: boolean; // garis bulu mata (tidur)
  tint: TintName;
  mouth: LensMouth;
  accent: Accent;
}

export const TINTS: Record<TintName, { mid: string; edge: string; ring: string }> = {
  cyan: { mid: "#7BDDEA", edge: "#1B8198", ring: "#A6F3FB" },
  red: { mid: "#F29A9A", edge: "#92222F", ring: "#FFB9B9" },
  blue: { mid: "#97BDF7", edge: "#2B4FA3", ring: "#C2D8FF" },
  pink: { mid: "#F9B0CC", edge: "#9C2D66", ring: "#FFCFE1" },
};

const base: LensParams = {
  w: 46, h: 56, gap: 88, dy: -4, hR: 1, cov: 0, tilt: 0, low: 0, pupil: 1, heart: false, lash: false,
  tint: "cyan", mouth: "tiny", accent: "none",
};
const f = (p: Partial<LensParams>): LensParams => ({ ...base, ...p });

export const LENS: Record<Expression, LensParams> = {
  neutral: f({}),
  eager: f({ h: 60, pupil: 1.15, mouth: "smile", accent: "sparkle" }),
  focused: f({ h: 50, cov: 0.2, tilt: 6, mouth: "flat" }),
  greeting: f({ low: 0.8, mouth: "grin", accent: "blush" }),
  friendly: f({ low: 0.18, mouth: "smile", accent: "blush" }),
  calling: f({ mouth: "smile", accent: "ring" }),
  turning: f({ cov: 0.12, mouth: "none", accent: "turn" }),
  waiting: f({ cov: 0.14, tilt: -4, mouth: "tiny" }),
  happy: f({ low: 0.8, mouth: "grin", accent: "blush" }),
  sad: f({ cov: 0.18, tilt: -12, pupil: 1.12, tint: "blue", mouth: "frown", accent: "tear" }),
  confused: f({ hR: 0.7, cov: 0.1, tilt: 5, mouth: "wave", accent: "question" }),
  tired: f({ h: 50, cov: 0.45, tilt: -6, mouth: "wave", accent: "sweat" }),
  sleeping: f({ cov: 1, lash: true, mouth: "none", accent: "zzz" }),
  concerned: f({ cov: 0.2, tilt: -10, tint: "blue", mouth: "flat", accent: "sweat" }),
  angry: f({ cov: 0.32, tilt: 18, tint: "red", mouth: "frown", accent: "anger" }),
  surprised: f({ w: 52, h: 62, pupil: 0.7, mouth: "o" }),
  love: f({ heart: true, tint: "pink", mouth: "smile", accent: "blush" }),
};

const N = 44;
const sgn = (v: number) => (v < 0 ? -1 : 1);

/** Poligon mata (squircle) yang dipotong kelopak. Jumlah titik selalu sama agar dapat di-tween. */
export function eyePolygon(cx: number, cy: number, w: number, h: number, side: -1 | 1, cov: number, tilt: number, low: number): string {
  const top = cy - h / 2, bot = cy + h / 2;
  const pts: string[] = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const x = cx + (w / 2) * sgn(c) * Math.pow(Math.abs(c), 2 / 4);
    let y = cy + (h / 2) * sgn(s) * Math.pow(Math.abs(s), 2 / 4);
    const u = (x - cx) / (w / 2);
    const lidTop = top + cov * h + tilt * 0.5 * u * -side;
    const lidBot = bot - low * h * (1 - 0.75 * u * u);
    if (lidTop >= lidBot) y = (lidTop + lidBot) / 2;
    else y = Math.min(Math.max(y, lidTop), lidBot);
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return pts.join(" ") + " Z";
}

export const heartAt = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy + r} C ${cx - r * 1.5} ${cy - r * 0.1} ${cx - r * 0.9} ${cy - r * 1.2} ${cx} ${cy - r * 0.4} C ${cx + r * 0.9} ${cy - r * 1.2} ${cx + r * 1.5} ${cy - r * 0.1} ${cx} ${cy + r} Z`;
