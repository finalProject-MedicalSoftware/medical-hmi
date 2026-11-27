import { useEffect, useMemo, useRef, useState } from "react";
import { buildLockMini, MINI_PIN_H } from "./iso/linkBench";
import { Solid } from "./LinkFigure";

/**
 * Kunci pairing (anatomy): 6 pin = 6 digit. Tiap digit yang diketik menaikkan satu pin ke garis geser; saat keenamnya
 * sejajar batang turun dan menyala (tablet siap ditukar dengan token perangkat). Tinggi pin hanyalah gambaran.
 */
export function PairLock({ filled, busy, error }: { filled: number; busy?: boolean; error?: boolean }) {
  const L = useMemo(() => buildLockMini(300, 150), []);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const target = useMemo(() => Array.from({ length: 6 }, (_, i) => (i < filled ? MINI_PIN_H : 3 + ((i * 7) % 5))), [filled]);
  const [h, setH] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (reduced) { cur.current = target; setH(target); return; }
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      let moving = false;
      cur.current = cur.current.map((v, i) => { const n = v + (target[i] - v) * (1 - Math.exp(-dt / 0.09)); if (Math.abs(target[i] - n) > 0.05) { moving = true; return n; } return target[i]; });
      setH(cur.current);
      if (moving) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  // kode salah: batang tetap terangkat dan merah (tidak boleh terlihat "berhasil")
  const set = !error && filled >= 6 && h.every((v) => Math.abs(v - MINI_PIN_H) < 0.3);
  return (
    <svg className="iso iso-svg plSvg" data-theme="light" viewBox={`0 0 ${L.width} ${L.height}`} role="img" aria-label={error ? "Kunci pairing: kode ditolak" : `Kunci pairing: ${filled} dari 6 digit diketik`} data-set={set ? "" : undefined} data-busy={busy ? "" : undefined} data-error={error ? "" : undefined}>
      <path className="iso-halo" d={L.halo} />
      <Solid paths={L.base} tone="mid" />
      {L.screws.map((s, i) => <circle key={i} className="lb-dot" cx={s[0]} cy={s[1]} r={0.9} />)}
      <Solid paths={L.block} tone="hi" />
      <path className="iso-line" data-tone="mid" d={L.slot} />
      <path className="iso-line" data-tone="lo" data-free="" d={L.label} />
      {h.map((v, i) => <Solid key={i} paths={L.pin(i, v)} tone={i < filled ? "hi" : "mid"} className={i < filled ? "pl-pin pl-on" : "pl-pin"} />)}
      <g transform={L.barLift(set ? 0 : 9)} className="lb-bar"><Solid paths={L.bar} tone={set ? "lit" : "mid"} lit={set} /></g>
    </svg>
  );
}
