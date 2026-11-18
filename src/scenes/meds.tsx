import { motion } from "framer-motion";
import { C, Head, Pill, SceneSvg, loop, pillKindFor } from "./kit";
import type { Handling, MealTiming, Route } from "../meds/types";

/** Adegan aturan pakai: apa (obat + cara), berapa kali, terhadap makan, lama, obat khusus. */

function Glass({ x, y, fill = 0.7 }: { x: number; y: number; fill?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-22 -40 H22 L17 40 H-17 Z" fill={C.white} opacity={0.18} stroke={C.white} strokeWidth={3} />
      <path d={`M-20 ${40 - 80 * fill} H20 L17 40 H-17 Z`} fill={C.water} opacity={0.85} />
    </g>
  );
}

/** Aksi sesuai cara pakai, di sisi kanan layar. */
function RouteAction({ route, reduced, kind }: { route: Route; reduced?: boolean; kind: ReturnType<typeof pillKindFor> }) {
  switch (route) {
    case "CHEW":
      return (
        <g transform="translate(290 150)">
          <Head x={0} y={0} r={46} />
          <motion.ellipse cx={0} cy={26} rx={16} ry={5} fill={C.red} {...loop(reduced, { ry: [3, 12, 3], rx: [16, 12, 16] }, 0.6)} />
          <motion.g {...loop(reduced, { y: [-70, -10, -70], opacity: [1, 1, 0] }, 2.4)}><Pill x={0} y={0} kind={kind} scale={0.7} /></motion.g>
        </g>
      );
    case "DISSOLVE":
      return (
        <g transform="translate(290 170)">
          <Glass x={0} y={0} fill={0.75} />
          <motion.g {...loop(reduced, { y: [-90, 10], opacity: [1, 0] }, 2.2)}><Pill x={0} y={0} kind={kind} scale={0.6} /></motion.g>
          <motion.line x1={0} y1={-50} x2={0} y2={20} stroke={C.metal} strokeWidth={5} strokeLinecap="round" {...loop(reduced, { x: [-8, 8, -8] }, 1.2)} />
        </g>
      );
    case "DROPS":
      return (
        <g transform="translate(290 90)">
          <rect x={-8} y={-50} width={16} height={60} rx={6} fill={C.metal} />
          <rect x={-14} y={-60} width={28} height={16} rx={6} fill={C.red} />
          <motion.path d="M0 20 Q-8 32 0 40 Q8 32 0 20 Z" fill={C.water} {...loop(reduced, { y: [0, 90], opacity: [1, 0] }, 1.4)} />
          <path d="M-60 150 Q0 120 60 150" stroke={C.skin} strokeWidth={26} fill="none" strokeLinecap="round" transform="translate(0 30)" />
        </g>
      );
    case "TOPICAL":
      return (
        <g transform="translate(290 150)">
          <rect x={-70} y={10} width={140} height={34} rx={17} fill={C.skin} />
          <motion.g {...loop(reduced, { x: [-40, 40, -40] }, 2)}><Pill x={0} y={-6} kind="tube" scale={0.9} /></motion.g>
          <motion.ellipse cx={0} cy={26} rx={30} ry={6} fill={C.white} opacity={0.5} {...loop(reduced, { rx: [10, 34, 10] }, 2)} />
        </g>
      );
    case "INHALE":
      return (
        <g transform="translate(290 150)">
          <Head x={0} y={-10} r={44} />
          <motion.g {...loop(reduced, { x: [30, 0, 30] }, 2.2)}><Pill x={-30} y={30} kind="puff" scale={1.1} /></motion.g>
          {[0, 1, 2].map((i) => <motion.circle key={i} cx={-48} cy={24} r={5} fill={C.cyan} {...loop(reduced, { x: [0, -38], opacity: [0.9, 0], r: [3, 9] }, 1.6, { delay: i * 0.5 })} />)}
        </g>
      );
    case "INJECTION":
      return (
        <g transform="translate(290 150)">
          <Head x={-30} y={-30} r={38} cap />
          <rect x={-60} y={10} width={64} height={60} rx={16} fill={C.scrub} />
          <motion.g {...loop(reduced, { x: [0, 24, 0] }, 2.4)}>
            <rect x={10} y={30} width={64} height={12} rx={4} fill={C.white} /><rect x={70} y={34} width={30} height={4} fill={C.metal} /><rect x={-4} y={26} width={8} height={20} fill={C.red} />
          </motion.g>
        </g>
      );
    default:
      return (
        <g transform="translate(290 150)">
          <Head x={-10} y={-30} r={42} />
          <motion.ellipse cx={-10} cy={-4} rx={9} ry={4} fill={C.red} {...loop(reduced, { ry: [3, 9, 3] }, 2.4)} />
          <motion.g {...loop(reduced, { x: [40, 0, 40], y: [40, -14, 40] }, 2.4)}><Pill x={0} y={0} kind={kind} scale={0.55} /></motion.g>
          <Glass x={80} y={40} fill={0.7} />
        </g>
      );
  }
}

/** Langkah "apa": butir obat sesuai jumlah (pecahan digambar potongan) + aksi cara pakai. */
export function WhatScene({ amount, unit, route, reduced }: { amount: number; unit: string; route: Route; reduced?: boolean }) {
  const kind = pillKindFor(unit);
  const whole = Math.floor(amount + 1e-9), rest = Math.round((amount - whole) * 100) / 100;
  const list = [...Array(Math.min(whole, 6)).fill(1), ...(rest > 0 ? [rest] : [])] as number[];
  const cols = Math.min(list.length, 3);
  return (
    <SceneSvg label={`Obat ${amount} ${unit}`}>
      {list.map((f, i) => {
        const x = 90 + (i % cols) * 70 - ((cols - 1) * 35), y = 110 + Math.floor(i / cols) * 70;
        return (
          <motion.g key={i} initial={reduced ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25 * i, type: "spring", stiffness: 260, damping: 16 }} style={{ transformOrigin: `${x}px ${y}px` }}>
            <Pill x={x + 60} y={y} kind={kind} frac={f} scale={1.15} />
          </motion.g>
        );
      })}
      <RouteAction route={route} reduced={reduced} kind={kind} />
    </SceneSvg>
  );
}

/** Berapa kali: busur matahari ke bulan dengan n titik minum menyala bergantian. */
export function TimesScene({ times, reduced }: { times: number; reduced?: boolean }) {
  const pts = Array.from({ length: times }, (_, i) => {
    const t = times === 1 ? 0.5 : i / (times - 1);
    const a = Math.PI * (1 - t);
    return { x: 200 + Math.cos(a) * 150, y: 215 - Math.sin(a) * 130 };
  });
  return (
    <SceneSvg label={`${times} kali sehari`}>
      <path d="M50 215 A150 150 0 0 1 350 215" fill="none" stroke={C.metal} strokeWidth={4} strokeDasharray="4 10" strokeLinecap="round" opacity={0.6} />
      <circle cx={50} cy={215} r={20} fill={C.amber} /><circle cx={350} cy={215} r={20} fill={C.plate} /><circle cx={358} cy={209} r={17} fill={C.panel} />
      {pts.map((p, i) => (
        <motion.g key={i} {...loop(reduced, { scale: [1, 1.35, 1], opacity: [0.5, 1, 0.5] }, times * 0.8, { delay: i * 0.8, repeatDelay: 0 })} style={{ transformOrigin: `${p.x}px ${p.y}px` }}>
          <circle cx={p.x} cy={p.y} r={24} fill={C.cyan} opacity={0.25} /><Pill x={p.x} y={p.y} scale={0.55} />
        </motion.g>
      ))}
      <text x={200} y={262} textAnchor="middle" fontSize={34} fontWeight={800} fill={C.white} fontFamily="system-ui, sans-serif">{times}×</text>
    </SceneSvg>
  );
}

/** Terhadap makan: urutan obat dan piring. */
export function MealScene({ timing, reduced }: { timing: MealTiming; reduced?: boolean }) {
  const plate = (x: number) => (<><circle cx={x} cy={150} r={62} fill={C.plate} /><circle cx={x} cy={150} r={42} fill={C.white} opacity={0.7} /><path d={`M${x - 90} 100 v70 M${x - 100} 100 v24 M${x - 80} 100 v24`} stroke={C.metal} strokeWidth={5} strokeLinecap="round" /></>);
  const pillAt = (x: number, y = 150) => <Pill x={x} y={y} scale={0.9} />;
  const arrow = (x: number) => <motion.path d={`M${x} 150 h34 m-12 -12 l12 12 -12 12`} fill="none" stroke={C.amber} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" {...loop(reduced, { x: [0, 8, 0] }, 1.2)} />;
  return (
    <SceneSvg label={timing}>
      {timing === "BEFORE_MEAL" && (<>{pillAt(80)}{arrow(115)}{plate(290)}</>)}
      {timing === "AFTER_MEAL" && (<>{plate(110)}{arrow(180)}{pillAt(310)}</>)}
      {timing === "WITH_MEAL" && (<>{plate(200)}<motion.g {...loop(reduced, { y: [-6, 6, -6] }, 1.8)}>{pillAt(200, 138)}</motion.g></>)}
      {timing === "ANYTIME" && pillAt(200)}
    </SceneSvg>
  );
}

/** Lama: kalender, hari tercentang berurutan (maks 14 sel; lebih dari itu ditandai "…"). */
export function CalendarScene({ days, reduced }: { days: number; reduced?: boolean }) {
  const n = Math.min(days, 14);
  return (
    <SceneSvg label={`${days} hari`}>
      <rect x={60} y={50} width={280} height={190} rx={16} fill={C.white} />
      <rect x={60} y={50} width={280} height={42} rx={16} fill={C.red} />
      {Array.from({ length: n }, (_, i) => {
        const x = 86 + (i % 7) * 36, y = 120 + Math.floor(i / 7) * 56;
        return (
          <g key={i}>
            <rect x={x - 14} y={y - 16} width={28} height={36} rx={8} fill={C.plate} />
            <motion.path d={`M${x - 8} ${y} l6 8 12 -16`} fill="none" stroke={C.green} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round"
              initial={reduced ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.18 * i, type: "spring", stiffness: 300, damping: 14 }} style={{ transformOrigin: `${x}px ${y}px` }} />
          </g>
        );
      })}
      {days > 14 && <text x={320} y={226} fontSize={26} fontWeight={800} fill={C.ink} fontFamily="system-ui, sans-serif" textAnchor="end">…</text>}
    </SceneSvg>
  );
}

/** Obat khusus: ikon peringatan berdenyut. */
export function SpecialScene({ handling, reduced }: { handling: Handling; reduced?: boolean }) {
  return (
    <SceneSvg label={handling}>
      <motion.g {...loop(reduced, { scale: [1, 1.08, 1] }, 1.6)} style={{ transformOrigin: "200px 150px" }}>
        {handling === "COLD_CHAIN" ? (
          <g stroke={C.water} strokeWidth={9} strokeLinecap="round">
            {[0, 60, 120].map((a) => <line key={a} x1={200 - 70 * Math.cos((a * Math.PI) / 180)} y1={150 - 70 * Math.sin((a * Math.PI) / 180)} x2={200 + 70 * Math.cos((a * Math.PI) / 180)} y2={150 + 70 * Math.sin((a * Math.PI) / 180)} />)}
          </g>
        ) : (
          <><path d="M200 70 L290 220 H110 Z" fill={C.amber} strokeLinejoin="round" stroke={C.amber} strokeWidth={10} /><path d="M200 120 v50 M200 195 v2" stroke={C.ink} strokeWidth={12} strokeLinecap="round" /></>
        )}
      </motion.g>
    </SceneSvg>
  );
}
