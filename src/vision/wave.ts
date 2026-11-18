/**
 * Deteksi lambaian: telapak terbuka yang bergerak bolak-balik horizontal.
 * Umpan (t detik, x 0..1) tiap bingkai; true saat ≥3 pembalikan arah dalam 1,6 dtk dengan simpangan cukup.
 */
export class WaveDetector {
  private s: { t: number; x: number }[] = [];
  constructor(private windowS = 1.6, private minStep = 0.018, private minTravel = 0.14, private reversals = 3) {}

  push(t: number, x: number): boolean {
    this.s.push({ t, x });
    while (this.s.length && t - this.s[0].t > this.windowS) this.s.shift();
    if (this.s.length < 4) return false;
    let dir = 0, flips = 0, travel = 0, anchor = this.s[0].x;
    for (let i = 1; i < this.s.length; i++) {
      const dx = this.s[i].x - anchor;
      if (Math.abs(dx) < this.minStep) continue;
      const d = dx > 0 ? 1 : -1;
      if (dir !== 0 && d !== dir) flips++;
      dir = d; travel += Math.abs(dx); anchor = this.s[i].x;
    }
    return flips >= this.reversals && travel >= this.minTravel;
  }
  reset() { this.s = []; }
}
