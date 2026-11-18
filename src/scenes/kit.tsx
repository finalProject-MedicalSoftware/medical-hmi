import type { TargetAndTransition, Transition } from "framer-motion";
import type { ReactNode } from "react";

/** Palet dan primitif adegan (flat, kontras tinggi, cocok untuk semua umur). Semua adegan 400×300. */
export const C = {
  skin: "#F2C9A5", hair: "#3B2A20", scrub: "#14B8A6", gown: "#93C5FD", white: "#F8FAFC", red: "#D7263D",
  cyan: "#22D3EE", amber: "#F59E0B", water: "#7DD3FC", plate: "#E2E8F0", ink: "#0B0F14", metal: "#94A3B8", green: "#22C55E", panel: "#121B27",
} as const;

export interface SceneProps { reduced?: boolean }

/** Loop animasi; reduced-motion = keadaan statis (tanpa animasi). */
export function loop(reduced: boolean | undefined, animate: TargetAndTransition, duration = 2.4, extra: Transition = {}): { animate: TargetAndTransition; transition: Transition } {
  return reduced ? { animate: {}, transition: {} } : { animate, transition: { duration, repeat: Infinity, ease: "easeInOut", ...extra } };
}

export function SceneSvg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={label} style={{ width: "100%", height: "100%", display: "block" }}>
      {children}
    </svg>
  );
}

export type PillKind = "tablet" | "capsule" | "vial" | "drop" | "tube" | "puff";

export function pillKindFor(unit: string): PillKind {
  const u = unit.toLowerCase();
  if (/kapsul|capsule/.test(u)) return "capsule";
  if (/ampul|vial|botol|suntik/.test(u)) return "vial";
  if (/tetes|drop/.test(u)) return "drop";
  if (/salep|krim|tube|gel/.test(u)) return "tube";
  if (/puff|hirup|semprot/.test(u)) return "puff";
  return "tablet";
}

/** Satu butir obat di (x,y). frac<1 = potongan (½, ¼): hanya sebagian lebar yang digambar. */
export function Pill({ x, y, kind = "tablet", frac = 1, scale = 1 }: { x: number; y: number; kind?: PillKind; frac?: number; scale?: number }) {
  const id = `pc-${Math.round(x)}-${Math.round(y)}-${kind}`;
  const clip = <clipPath id={id}><rect x={-30} y={-30} width={60 * frac} height={60} /></clipPath>;
  const body = (() => {
    switch (kind) {
      case "capsule":
        return (<><rect x={-26} y={-12} width={52} height={24} rx={12} fill={C.white} /><path d="M0 -12 H14 A12 12 0 0 1 14 12 H0 Z" fill={C.red} /></>);
      case "vial":
        return (<><rect x={-12} y={-24} width={24} height={44} rx={6} fill={C.water} /><rect x={-9} y={-30} width={18} height={9} rx={3} fill={C.metal} /><rect x={-12} y={-4} width={24} height={9} fill={C.white} opacity={0.8} /></>);
      case "drop":
        return <path d="M0 -26 Q-20 2 0 22 Q20 2 0 -26 Z" fill={C.water} />;
      case "tube":
        return (<><path d="M-28 -12 H18 L30 -6 V6 L18 12 H-28 Z" fill={C.white} /><rect x={-28} y={-12} width={12} height={24} fill={C.red} /></>);
      case "puff":
        return (<><rect x={-10} y={-26} width={22} height={34} rx={5} fill={C.cyan} /><rect x={-4} y={8} width={34} height={14} rx={5} fill={C.white} /></>);
      default:
        return (<><rect x={-22} y={-22} width={44} height={44} rx={22} fill={C.white} /><rect x={-22} y={-2} width={44} height={4} fill={C.metal} opacity={0.7} /></>);
    }
  })();
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {frac < 1 ? <><defs>{clip}</defs><g clipPath={`url(#${id})`}>{body}</g></> : body}
    </g>
  );
}

/** Wajah sederhana (pasien/perawat) menghadap depan. */
export function Head({ x, y, r = 30, hair = C.hair, cap = false }: { x: number; y: number; r?: number; hair?: string; cap?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.skin} />
      {cap ? (
        <><path d={`M${-r} -4 Q0 ${-r * 1.7} ${r} -4 L${r} -10 Q0 ${-r * 1.3} ${-r} -10 Z`} fill={C.white} /><path d="M-5 -26 h10 M0 -31 v10" stroke={C.red} strokeWidth={4} strokeLinecap="round" /></>
      ) : <path d={`M${-r} -2 Q${-r} ${-r * 1.15} 0 ${-r * 1.1} Q${r} ${-r * 1.15} ${r} -2 Q0 ${-r * 0.55} ${-r} -2 Z`} fill={hair} />}
      <circle cx={-r * 0.35} cy={r * 0.1} r={r * 0.08} fill={C.ink} />
      <circle cx={r * 0.35} cy={r * 0.1} r={r * 0.08} fill={C.ink} />
      <path d={`M${-r * 0.3} ${r * 0.45} Q0 ${r * 0.7} ${r * 0.3} ${r * 0.45}`} stroke={C.ink} strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </g>
  );
}
