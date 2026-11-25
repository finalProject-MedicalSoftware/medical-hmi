/**
 * Deteksi lambaian (murni, diuji). Masukan per bingkai: waktu (dtk), posisi x tengah telapak (0..1), ukuran tangan (0..1).
 * Satu "ayunan" = tangan berbalik arah setelah bergerak ≥ amplitudo minimum (relatif ukuran tangan, jadi tetap jalan
 * saat pasien dekat/jauh). Lambaian = ≥ `need` ayunan dalam `windowS` detik. Toleran frame hilang (fps tablet rendah):
 * keadaan hanya direset bila tangan tidak terlihat lebih dari `gapS`.
 */
export type Sensitivity = "low" | "mid" | "high";
const PRESET: Record<Sensitivity, { need: number; amp: number; minAmp: number }> = {
  low: { need: 3, amp: 0.9, minAmp: 0.06 },
  mid: { need: 2, amp: 0.6, minAmp: 0.04 },
  high: { need: 2, amp: 0.4, minAmp: 0.025 },
};

export class WaveDetector {
  private dir = 0;
  private extreme = 0;
  private started = false;
  private lastSeen = -1;
  private swingTimes: number[] = [];
  constructor(private sens: Sensitivity = "mid", private windowS = 2.2, private gapS = 0.7) {}

  setSensitivity(s: Sensitivity) { this.sens = s; }
  /** Jumlah ayunan dalam jendela waktu (untuk meter latihan di pengaturan). */
  get swings() { return this.swingTimes.length; }
  get needed() { return PRESET[this.sens].need; }

  /** Tangan tidak terlihat di bingkai ini. */
  miss(t: number) { if (this.lastSeen >= 0 && t - this.lastSeen > this.gapS) this.reset(); }

  push(t: number, x: number, handSize = 0.1): boolean {
    const p = PRESET[this.sens];
    if (this.lastSeen >= 0 && t - this.lastSeen > this.gapS) this.reset();
    this.lastSeen = t;
    this.swingTimes = this.swingTimes.filter((s) => t - s <= this.windowS);
    const amp = Math.max(p.minAmp, handSize * p.amp);
    // gerakan pertama hanya menetapkan arah (bukan ayunan): yang dihitung adalah PEMBALIKAN arah
    if (this.dir === 0) {
      if (!this.started) { this.started = true; this.extreme = x; return false; }
      if (Math.abs(x - this.extreme) >= amp) { this.dir = x > this.extreme ? 1 : -1; this.extreme = x; }
      return false;
    }
    // ikuti titik ekstrem searah gerak; berbalik arah sejauh ≥ amp = satu ayunan
    if ((this.dir > 0 && x > this.extreme) || (this.dir < 0 && x < this.extreme)) { this.extreme = x; return false; }
    if (Math.abs(x - this.extreme) >= amp) {
      this.dir = -this.dir; this.extreme = x;
      this.swingTimes.push(t);
      if (this.swingTimes.length >= p.need) { this.swingTimes = []; return true; }
    }
    return false;
  }
  reset() { this.dir = 0; this.extreme = 0; this.started = false; this.swingTimes = []; this.lastSeen = -1; }
}

type Pt = { x: number; y: number };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Ringkasan 21 titik tangan MediaPipe. `tx` = rata-rata x UJUNG jari: sinyal lambaian. Gerakan "dadah" berporos di
 * pergelangan, jadi tengah telapak hampir diam sementara ujung jari berayun paling jauh.
 */
export function handInfo(lm: Pt[]): { cx: number; cy: number; tx: number; size: number; open: boolean; wristY: number } {
  const palm = [0, 5, 9, 13, 17].map((i) => lm[i]);
  const cx = palm.reduce((a, p) => a + p.x, 0) / palm.length, cy = palm.reduce((a, p) => a + p.y, 0) / palm.length;
  const tips = [8, 12, 16, 20].map((i) => lm[i]);
  const tx = tips.reduce((a, p) => a + p.x, 0) / tips.length;
  const size = Math.max(1e-3, dist(lm[0], lm[9]));
  // jari terbuka: ujung jari jauh dari pergelangan relatif ukuran telapak (≥3 dari 4 jari)
  const extended = [8, 12, 16, 20].filter((i) => dist(lm[i], lm[0]) > size * 1.55).length;
  return { cx, cy, tx, size, open: extended >= 3, wristY: lm[0].y };
}

/** Tangan dianggap "terangkat untuk melambai" bila telapak kira-kira setinggi bahu ke atas (dagu + 0,2) atau di atas 75% tinggi bingkai. */
export function isRaised(palmY: number, faceChinY?: number): boolean {
  return palmY < (faceChinY !== undefined ? faceChinY + 0.2 : 0.75);
}
