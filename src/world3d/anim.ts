/** Utilitas gerak 3D (tanpa dependensi): easing, clamp, pegas kritis untuk nilai yang mengejar target. */
export const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOutCubic = (t: number) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
/** Sinus masuk-keluar: puncak kecepatan lebih rendah dari kubik → putaran badan terasa tenang. */
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const easeOutBack = (t: number, s = 1.6) => { const x = clamp01(t) - 1; return 1 + (s + 1) * x * x * x + s * x * x; };
/** Rentang [a,b] dari t → 0..1 (untuk menyusun "keyframe" berdasarkan waktu). */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** Redam eksponensial frame-rate-independent: x mengejar target dengan kecepatan lambda (1/detik). */
export const damp = (x: number, target: number, lambda: number, dt: number) => lerp(x, target, 1 - Math.exp(-lambda * dt));

/** Pegas kritis 1D (smooth-damp ala Unity): halus, tanpa overshoot, tetap mulus saat target berubah di tengah jalan. */
export class Smooth {
  v = 0;
  constructor(public x: number, public time = 0.5) {}
  to(target: number, dt: number) {
    const omega = 2 / Math.max(1e-4, this.time);
    const k = omega * dt;
    const exp = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const change = this.x - target;
    const temp = (this.v + omega * change) * dt;
    this.v = (this.v - omega * temp) * exp;
    this.x = target + (change + temp) * exp;
    return this.x;
  }
  snap(x: number) { this.x = x; this.v = 0; }
}
