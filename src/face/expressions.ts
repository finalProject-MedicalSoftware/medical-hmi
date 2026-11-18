/**
 * Model ekspresi berparameter: satu sumber untuk semua mode wajah (eyes, emoji, nanti
 * friendly/realistic). Satuan panjang = koordinat viewBox 1600×1000 (layar 16:10).
 */

export type Expression =
  | "neutral" | "eager" | "focused" | "greeting" | "friendly" | "calling" | "turning"
  | "waiting" | "happy" | "sad" | "confused" | "tired" | "sleeping" | "concerned"
  | "angry" | "surprised" | "love";

export interface FaceParams {
  eyeW: number; // lebar mata
  eyeH: number; // tinggi mata
  eyeR: number; // radius sudut mata
  lidTop: number; // 0 terbuka .. 1 tertutup dari atas
  lidBottom: number; // 0 .. 1 menutup dari bawah (mata tersenyum)
  lidSlant: number; // px; + = sudut dalam turun (marah), - = sudut dalam naik (sedih)
  browY: number; // jarak alis di atas mata (px)
  browTilt: number; // px; + = ujung dalam turun (marah), - = naik (sedih/khawatir)
  browShow: number; // 0 sembunyi .. 1 tampil
  mouthCurve: number; // -1 cemberut .. 1 senyum (dipakai mode emoji/friendly)
  mouthOpen: number; // 0 .. 1
  accent: "none" | "red" | "cyan"; // aksen warna pendamping (LED/aksen merek)
}

const base: FaceParams = {
  eyeW: 300, eyeH: 380, eyeR: 80, lidTop: 0, lidBottom: 0, lidSlant: 0,
  browY: 70, browTilt: 0, browShow: 0, mouthCurve: 0.2, mouthOpen: 0, accent: "none",
};
const f = (p: Partial<FaceParams>): FaceParams => ({ ...base, ...p });

export const EXPRESSIONS: Record<Expression, FaceParams> = {
  neutral: f({}),
  eager: f({ eyeH: 400, browShow: 1, browY: 90, mouthCurve: 0.6, accent: "cyan" }),
  focused: f({ eyeH: 300, lidTop: 0.12, browShow: 1, browY: 50, browTilt: 12, mouthCurve: 0 }),
  greeting: f({ lidBottom: 0.35, browShow: 1, browY: 95, mouthCurve: 0.9, mouthOpen: 0.3, accent: "cyan" }),
  friendly: f({ lidBottom: 0.2, mouthCurve: 0.6 }),
  calling: f({ eyeH: 340, browShow: 1, browY: 80, mouthCurve: 0.4, accent: "cyan" }),
  turning: f({ eyeW: 260, eyeH: 330, browShow: 1, browY: 80, browTilt: -8, mouthCurve: 0.1, accent: "red" }),
  waiting: f({ lidTop: 0.08, lidBottom: 0.15, mouthCurve: 0.4 }),
  happy: f({ lidBottom: 0.45, browShow: 1, browY: 100, mouthCurve: 1, mouthOpen: 0.4, accent: "cyan" }),
  sad: f({ eyeH: 330, lidTop: 0.2, lidSlant: -45, browShow: 1, browY: 60, browTilt: -30, mouthCurve: -0.7 }),
  confused: f({ eyeW: 280, lidTop: 0.15, lidSlant: 25, browShow: 1, browY: 85, browTilt: 20, mouthCurve: -0.1 }),
  tired: f({ lidTop: 0.55, lidBottom: 0.05, browShow: 1, browY: 50, browTilt: -10, mouthCurve: -0.2 }),
  sleeping: f({ lidTop: 0.94, lidBottom: 0.06, mouthCurve: 0 }),
  concerned: f({ eyeH: 350, lidTop: 0.12, lidSlant: -25, browShow: 1, browY: 75, browTilt: -22, mouthCurve: -0.3, accent: "red" }),
  angry: f({ eyeH: 300, lidTop: 0.3, lidSlant: 55, browShow: 1, browY: 40, browTilt: 35, mouthCurve: -0.6, accent: "red" }),
  surprised: f({ eyeW: 330, eyeH: 440, eyeR: 140, browShow: 1, browY: 120, mouthCurve: 0, mouthOpen: 0.9 }),
  love: f({ lidBottom: 0.3, browShow: 1, browY: 95, mouthCurve: 0.9, accent: "red" }),
};

export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS) as Expression[];

/** Deskripsi untuk mode emoji (juga dipakai sebagai label aksesibilitas). */
export const EMOJI: Record<Expression, string> = {
  neutral: "Wajah tenang", eager: "Semangat", focused: "Fokus berjalan", greeting: "Menyapa",
  friendly: "Ramah", calling: "Sedang menelepon", turning: "Berputar sebentar", waiting: "Menunggu",
  happy: "Senang", sad: "Sedih", confused: "Bingung", tired: "Lelah", sleeping: "Tidur",
  concerned: "Khawatir", angry: "Marah", surprised: "Terkejut", love: "Sayang",
};
