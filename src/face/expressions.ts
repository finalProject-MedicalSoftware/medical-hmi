/**
 * Model ekspresi mode `eyes` (bahasa visual NEVO: mata pil tinggi berpendar + alis melengkung).
 * Satuan = koordinat viewBox 240×160. Satu sumber untuk semua ekspresi; mode emoji punya tabel sendiri.
 */

export type Expression =
  | "neutral" | "eager" | "focused" | "greeting" | "friendly" | "calling" | "turning"
  | "waiting" | "happy" | "sad" | "confused" | "tired" | "sleeping" | "concerned"
  | "angry" | "surprised" | "love";

export type EyeKind = "pill" | "arc" | "heart";
export type Accent = "none" | "blush" | "tear" | "sweat" | "zzz" | "question" | "ring" | "turn" | "anger" | "sparkle";
export type Mouth = "none" | "smile" | "flat" | "wave" | "o" | "frown";

export interface FaceParams {
  kind: EyeKind; // bentuk mata: pil (default), busur ^^ (senang), hati
  w: number; // lebar pil
  h: number; // tinggi pil
  rTop: number; // radius sudut atas (w/2 = bulat penuh)
  slant: number; // + = sudut dalam turun (marah), - = sudut dalam naik (sedih)
  arch: number; // lengkung tepi atas (px)
  hR: number; // pengali tinggi mata kanan (asimetris: bingung)
  closed: number; // 0 terbuka .. 1 menutup (tidur)
  gap: number; // jarak pusat kedua mata
  dy: number; // geser vertikal
  brow: { show: number; y: number; tilt: number; arch: number }; // alis
  mouth: Mouth;
  accent: Accent;
}

const base: FaceParams = {
  kind: "pill", w: 30, h: 62, rTop: 15, slant: 0, arch: 0, hR: 1, closed: 0, gap: 80, dy: 0,
  brow: { show: 1, y: 11, tilt: 0, arch: 2 }, mouth: "smile", accent: "none",
};
const f = (p: Partial<FaceParams>): FaceParams => ({ ...base, ...p, brow: { ...base.brow, ...p.brow } });

export const EXPRESSIONS: Record<Expression, FaceParams> = {
  neutral: f({}),
  eager: f({ h: 68, brow: { show: 1, y: 11, tilt: -2, arch: 4 }, accent: "sparkle" }),
  focused: f({ h: 54, rTop: 9, slant: 7, brow: { show: 1, y: 6, tilt: 6, arch: 0 } }),
  greeting: f({ kind: "arc", brow: { show: 1, y: 16, tilt: 0, arch: 5 }, accent: "blush" }),
  friendly: f({ h: 58, brow: { show: 1, y: 13, tilt: -2, arch: 4 }, accent: "blush" }),
  calling: f({ h: 56, brow: { show: 1, y: 12, tilt: 0, arch: 3 }, accent: "ring" }),
  turning: f({ w: 28, h: 56, slant: 2, brow: { show: 1, y: 12, tilt: -3, arch: 2 }, mouth: "flat", accent: "turn" }),
  waiting: f({ h: 58, slant: -4, brow: { show: 1, y: 11, tilt: -4, arch: 3 } }),
  happy: f({ kind: "arc", brow: { show: 1, y: 16, tilt: 0, arch: 6 }, accent: "blush" }),
  sad: f({ h: 50, rTop: 6, slant: -15, brow: { show: 1, y: 7, tilt: -11, arch: 0 }, mouth: "frown", accent: "tear" }),
  confused: f({ hR: 0.62, slant: 4, brow: { show: 1, y: 12, tilt: 8, arch: 5 }, mouth: "wave", accent: "question" }),
  tired: f({ h: 40, rTop: 6, slant: -8, brow: { show: 1, y: 8, tilt: -6, arch: 0 }, mouth: "wave", accent: "sweat" }),
  sleeping: f({ h: 52, closed: 1, brow: { show: 0, y: 6, tilt: -3, arch: 0 }, mouth: "none", accent: "zzz" }),
  concerned: f({ h: 56, rTop: 8, slant: -10, brow: { show: 1, y: 9, tilt: -9, arch: 2 }, mouth: "flat", accent: "sweat" }),
  angry: f({ h: 48, rTop: 3, slant: 17, brow: { show: 1, y: 5, tilt: 11, arch: 0 }, mouth: "flat", accent: "anger" }),
  surprised: f({ w: 44, h: 44, rTop: 22, brow: { show: 1, y: 14, tilt: 0, arch: 7 }, mouth: "o" }),
  love: f({ kind: "heart", brow: { show: 1, y: 12, tilt: 0, arch: 3 }, accent: "blush" }),
};

export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS) as Expression[];

/** Label aksesibilitas (juga dipakai tombol simulator). */
export const EMOJI: Record<Expression, string> = {
  neutral: "Wajah tenang", eager: "Semangat", focused: "Fokus berjalan", greeting: "Menyapa",
  friendly: "Ramah", calling: "Sedang menelepon", turning: "Berputar sebentar", waiting: "Menunggu",
  happy: "Senang", sad: "Sedih", confused: "Bingung", tired: "Lelah", sleeping: "Tidur",
  concerned: "Khawatir", angry: "Marah", surprised: "Terkejut", love: "Sayang",
};
