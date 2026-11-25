import type { Accent, Expression } from "./expressions";

/**
 * Model wajah "Care" (pengembangan sendiri, bentuk mirip NEVO: mata pil tinggi di layar gelap):
 * pupil gelap + kilau terpisah, kelopak atas/bawah, ALIS yang ikut bicara, iris berganti warna menurut perasaan,
 * mulut mungil selalu ada, pipi dan aksen.
 */
export type CareMouth = "none" | "tiny" | "smile" | "grin" | "flat" | "frown" | "o" | "wave";
export type TintName = "cyan" | "red" | "blue" | "pink";

export interface CareParams {
  w: number; h: number; gap: number; dy: number;
  hR: number; // pengali tinggi mata kanan
  cov: number; // kelopak atas menutup 0..1 dari tinggi
  tilt: number; // px; + = sudut dalam turun (marah), - = sudut luar turun (sedih)
  low: number; // kelopak bawah naik 0..1 (pipi mengangkat: senang ^^)
  pupil: number; // skala pupil
  heart: boolean; // pupil berbentuk hati
  lash: boolean; // garis bulu mata (tidur)
  brow: { show: number; lift: number; tilt: number; arch: number; lift2?: number }; // alis; lift2 = tambahan angkat alis kanan
  tint: TintName;
  mouth: CareMouth;
  accent: Accent;
}

export const TINTS: Record<TintName, { mid: string; edge: string; ring: string }> = {
  cyan: { mid: "#BDF1F7", edge: "#3AA3B8", ring: "#E6FCFF" },
  red: { mid: "#F7B3B3", edge: "#B33242", ring: "#FFD3D3" },
  blue: { mid: "#B4D0FA", edge: "#4468BC", ring: "#DCE9FF" },
  pink: { mid: "#FBC6DB", edge: "#B8457E", ring: "#FFE0EC" },
};

const base: CareParams = {
  w: 36, h: 62, gap: 84, dy: -4, hR: 1, cov: 0, tilt: 0, low: 0, pupil: 1, heart: false, lash: false,
  brow: { show: 1, lift: 8, tilt: 0, arch: 2 }, tint: "cyan", mouth: "tiny", accent: "none",
};
const f = (p: Partial<CareParams>): CareParams => ({ ...base, ...p, brow: { ...base.brow, ...p.brow } });
const b = (lift: number, tilt = 0, arch = 2, lift2 = 0) => ({ show: 1, lift, tilt, arch, lift2 });

export const CARE: Record<Expression, CareParams> = {
  neutral: f({}),
  eager: f({ brow: b(10, -2, 4), h: 60, pupil: 1.15, mouth: "smile", accent: "sparkle" }),
  focused: f({ brow: b(2, 9, 0), h: 50, cov: 0.2, tilt: 6, mouth: "flat" }),
  greeting: f({ brow: b(12, 0, 5), low: 0.16, pupil: 1.1, mouth: "smile", accent: "blush" }),
  friendly: f({ brow: b(9, -2, 3), low: 0.18, mouth: "smile", accent: "blush" }),
  calling: f({ brow: b(8, 0, 3), mouth: "smile", accent: "ring" }),
  turning: f({ brow: b(8, -2, 2), cov: 0.12, mouth: "none", accent: "turn" }),
  waiting: f({ brow: b(8, -5, 3), cov: 0.14, tilt: -4, mouth: "tiny" }),
  happy: f({ brow: b(13, 0, 5), low: 0.3, pupil: 1.2, mouth: "grin", accent: "blush" }),
  sad: f({ brow: b(5, -14, 0), cov: 0.18, tilt: -12, pupil: 1.12, tint: "blue", mouth: "frown", accent: "tear" }),
  confused: f({ brow: b(8, 6, 4, 8), hR: 0.7, cov: 0.1, tilt: 5, mouth: "wave", accent: "question" }),
  tired: f({ brow: b(3, -7, 0), h: 50, cov: 0.45, tilt: -6, mouth: "wave", accent: "sweat" }),
  sleeping: f({ brow: { show: 0, lift: 2, tilt: -3, arch: 0 }, cov: 1, lash: true, mouth: "none", accent: "zzz" }),
  concerned: f({ brow: b(7, -11, 2), cov: 0.2, tilt: -10, tint: "blue", mouth: "flat", accent: "sweat" }),
  angry: f({ brow: b(1, 16, 0), cov: 0.32, tilt: 18, tint: "red", mouth: "frown", accent: "anger" }),
  surprised: f({ brow: b(18, 0, 7), w: 52, h: 62, pupil: 0.7, mouth: "o" }),
  love: f({ brow: b(12, 0, 4), heart: true, tint: "pink", mouth: "smile", accent: "blush" }),
};

const N = 44;
const PILL = 3.4; // eksponen superelips: >2 = sudut membulat tegas (pil tinggi)
const sgn = (v: number) => (v < 0 ? -1 : 1);

/** Poligon mata (squircle) yang dipotong kelopak. Jumlah titik selalu sama agar dapat di-tween. */
export function eyePolygon(cx: number, cy: number, w: number, h: number, side: -1 | 1, cov: number, tilt: number, low: number): string {
  const top = cy - h / 2, bot = cy + h / 2;
  const pts: string[] = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const x = cx + (w / 2) * sgn(c) * Math.pow(Math.abs(c), 2 / PILL);
    let y = cy + (h / 2) * sgn(s) * Math.pow(Math.abs(s), 2 / PILL);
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
