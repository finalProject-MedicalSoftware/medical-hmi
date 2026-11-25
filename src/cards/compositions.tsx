import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { ReactNode } from "react";
import { C, Pill, drugLook } from "../scenes/kit";
import type { Handling, MealTiming, Route } from "../meds/types";
import { Icon } from "../ui/Icon";

/**
 * Kartu motion graphic (Remotion: animasi berbasis frame, deterministik, 60 fps).
 * Pola: masuk sekali (spring, stagger, path-draw), lalu "idle" halus (napas, kilau) — tanpa loop yang mengulang pembukaan.
 */
export const W = 800, H = 600, FPS = 60;

const clampX = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.16, 1, 0.3, 1);
const io = Easing.bezier(0.65, 0, 0.35, 1);

function useSpring(delay: number, config: { damping?: number; stiffness?: number; mass?: number } = {}) {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping: 12, stiffness: 140, mass: 0.8, ...config } });
}
const draw = (frame: number, from: number, len: number, dur = 40) => len * (1 - interpolate(frame, [from, from + dur], [0, 1], { ...clampX, easing: io }));

/** Latar kartu: gradien gelap + bokeh lembut melayang + kilau diagonal sekali lewat. */
function Backdrop({ hue = "#22D3EE", children }: { hue?: string; children: ReactNode }) {
  const f = useCurrentFrame();
  const sheen = interpolate(f, [10, 70], [-W, W * 1.4], { ...clampX, easing: io });
  return (
    <AbsoluteFill style={{ background: "radial-gradient(120% 90% at 30% 20%, #18263A 0%, #0E1624 55%, #0A0F18 100%)", overflow: "hidden", borderRadius: 28 }}>
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <defs><filter id="bk"><feGaussianBlur stdDeviation="22" /></filter></defs>
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} filter="url(#bk)" fill={i % 2 ? hue : "#F59E0B"} opacity={0.12}
            cx={120 + i * 190 + Math.sin(f / 70 + i) * 30} cy={110 + (i % 2) * 360 + Math.cos(f / 85 + i * 2) * 26} r={90 + i * 10} />
        ))}
      </svg>
      {children}
      <div style={{ position: "absolute", top: 0, bottom: 0, width: 160, left: sheen, background: "linear-gradient(90deg, transparent, rgba(255,255,255,.07), transparent)", transform: "skewX(-18deg)", pointerEvents: "none" }} />
    </AbsoluteFill>
  );
}

function Chip({ children, delay = 18, color = C.cyan }: { children: ReactNode; delay?: number; color?: string }) {
  const s = useSpring(delay, { damping: 14 });
  return (
    <div style={{ position: "absolute", left: "50%", bottom: 34, transform: `translate(-50%, ${(1 - s) * 40}px) scale(${0.8 + s * 0.2})`, opacity: s,
      padding: "12px 26px", borderRadius: 999, background: "rgba(15,23,36,.85)", border: `2px solid ${color}55`, color: "#F1F5F9",
      font: "800 34px 'Atkinson Hyperlegible', system-ui, sans-serif", whiteSpace: "nowrap", boxShadow: `0 10px 40px ${color}33` }}>{children}</div>
  );
}

/* ---------------------------------------------------------------- apa (obat + cara pakai) */

function RouteGlyph({ route, kind, colors }: { route: Route; kind: ReturnType<typeof drugLook>["kind"]; colors: ReturnType<typeof drugLook>["colors"] }) {
  const f = useCurrentFrame();
  const loopT = (period: number, off = 0) => ((f - off + period * 100) % period) / period;
  const appear = useSpring(26, { damping: 13 });
  const g = (children: ReactNode) => <g transform={`translate(560 270) scale(${appear})`} opacity={appear}>{children}</g>;
  switch (route) {
    case "DROPS": {
      const k = loopT(70, 30);
      return g(<>
        <rect x={-22} y={-150} width={44} height={70} rx={12} fill={C.cyan} /><rect x={-12} y={-176} width={24} height={30} rx={6} fill={C.white} />
        <path d="M0 -60 Q-14 -40 0 -30 Q14 -40 0 -60 Z" fill={C.water} transform={`translate(0 ${interpolate(k, [0, 0.6], [0, 150], { ...clampX, easing: Easing.in(Easing.quad) })})`} opacity={k < 0.62 ? 1 : 0} />
        <ellipse cx={0} cy={110} rx={20 + k * 70} ry={(20 + k * 70) * 0.25} fill="none" stroke={C.water} strokeWidth={4} opacity={k > 0.6 ? (1 - k) * 2.5 : 0} />
      </>);
    }
    case "INHALE": {
      return g(<>
        <rect x={-30} y={-80} width={60} height={110} rx={16} fill={C.cyan} /><rect x={-10} y={20} width={90} height={42} rx={14} fill={C.white} />
        {[0, 1, 2, 3].map((i) => { const k = loopT(80, i * 14); return <circle key={i} cx={95 + k * 120} cy={40 - Math.sin(k * 3) * 16} r={8 + k * 26} fill={C.water} opacity={(1 - k) * 0.7} />; })}
      </>);
    }
    case "INJECTION": {
      const k = Math.sin(loopT(110) * Math.PI);
      return g(<g transform="rotate(-30)">
        <rect x={-110} y={-22} width={160} height={44} rx={10} fill={C.white} opacity={0.95} />
        <rect x={-104} y={-14} width={interpolate(k, [0, 1], [130, 30])} height={28} rx={6} fill={C.red} opacity={0.75} />
        <rect x={-150 + k * 100} y={-8} width={60} height={16} rx={4} fill={C.metal} /><rect x={-158 + k * 100} y={-28} width={12} height={56} rx={4} fill={C.metal} />
        <rect x={50} y={-4} width={70} height={8} rx={2} fill={C.metal} />
      </g>);
    }
    case "TOPICAL": {
      const k = Math.sin(loopT(90) * Math.PI);
      return g(<>
        <g transform={`scale(${1 - k * 0.08} ${1 + k * 0.05})`}><path d="M-90 -36 H40 L80 -16 V16 L40 36 H-90 Z" fill={C.white} /><rect x={-90} y={-36} width={34} height={72} fill={C.red} /></g>
        <path d={`M86 0 q ${20 + k * 40} -10 ${40 + k * 80} 0`} fill="none" stroke="#fff" strokeWidth={14} strokeLinecap="round" opacity={0.9} />
      </>);
    }
    case "CHEW": {
      const k = Math.abs(Math.sin(loopT(36) * Math.PI));
      return g(<>
        <path d="M-80 -20 Q0 -90 80 -20 Z" fill="#F8FAFC" transform={`translate(0 ${-k * 18})`} />
        <path d="M-80 20 Q0 90 80 20 Z" fill="#F8FAFC" transform={`translate(0 ${k * 18})`} />
        {[-50, -16, 18, 52].map((x) => <rect key={x} x={x - 12} y={-20 - k * 18} width={24} height={18} rx={6} fill="#E2E8F0" />)}
        <g transform={`scale(${0.6 + (1 - k) * 0.15})`}><Pill x={0} y={0} kind={kind} colors={colors} /></g>
      </>);
    }
    case "DISSOLVE": {
      return g(<>
        <path d="M-70 -110 H70 L58 110 H-58 Z" fill="rgba(255,255,255,.12)" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />
        <path d="M-64 -40 H64 L58 110 H-58 Z" fill={C.water} opacity={0.75} />
        {Array.from({ length: 7 }, (_, i) => { const k = loopT(60 + i * 7, i * 9); return <circle key={i} cx={-40 + i * 13 + Math.sin(f / 10 + i) * 6} cy={100 - k * 140} r={4 + (i % 3) * 2} fill="#fff" opacity={(1 - k) * 0.85} />; })}
      </>);
    }
    default: {
      // ORAL: gelas air terisi + butir masuk dengan lengkung
      const fill = interpolate(f, [30, 80], [0, 1], { ...clampX, easing: ease });
      const k = loopT(120, 40);
      const px = interpolate(k, [0, 0.5], [-150, 0], { ...clampX, easing: io }), py = -Math.sin(Math.min(1, k * 2) * Math.PI) * 90 - 60;
      return g(<>
        <defs><clipPath id="glass"><path d="M-70 -110 H70 L58 110 H-58 Z" /></clipPath></defs>
        <g clipPath="url(#glass)"><rect x={-80} y={110 - fill * 170 + Math.sin(f / 9) * 3} width={160} height={260} fill={C.water} opacity={0.8} /></g>
        <path d="M-70 -110 H70 L58 110 H-58 Z" fill="rgba(255,255,255,.08)" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />
        <path d="M-40 -90 V80" stroke="#fff" strokeWidth={6} strokeLinecap="round" opacity={0.25} />
        {k < 0.55 && <g transform={`translate(${px} ${py}) rotate(${k * 600}) scale(0.55)`}><Pill x={0} y={0} kind={kind} colors={colors} /></g>}
      </>);
    }
  }
}

export function WhatComp({ amount, unit, route, drug }: { amount: number; unit: string; route: Route; drug?: string }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const { kind, colors } = drugLook(drug, unit);
  const liquid = /\b(ml|sendok|sdm|sdt|sirup|cc)\b/i.test(unit);
  // tetes: tampilkan sebanyak jumlah tetesnya (maks 6); bentuk tunggal lain (vial, ampul, infus, salep, inhaler) satu ikon
  const single = !liquid && ["vial", "ampul", "bag", "tube", "puff"].includes(kind);
  const whole = Math.floor(amount + 1e-9), rest = Math.round((amount - whole) * 100) / 100;
  const list = liquid ? [] : single ? [1] : ([...Array(Math.min(whole, 6)).fill(1), ...(rest > 0 ? [rest] : [])] as number[]);
  const cols = Math.min(list.length, 3), rows = Math.ceil(list.length / cols);
  const plate = useSpring(0, { damping: 16 });
  return (
    <Backdrop>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <g transform={`translate(220 270) scale(${0.85 + plate * 0.15})`} opacity={plate}>
          <ellipse cx={0} cy={150} rx={170} ry={26} fill="#000" opacity={0.3} />
          <rect x={-180} y={-160} width={360} height={300} rx={40} fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.1)" strokeWidth={2} />
        </g>
        {list.map((fr, i) => {
          const s = spring({ frame: f - 10 - i * 7, fps, config: { damping: 9, stiffness: 170, mass: 0.7 } });
          const x = 220 + ((i % cols) - (cols - 1) / 2) * 104, y = 270 + (Math.floor(i / cols) - (rows - 1) / 2) * 104;
          const drop = (1 - s) * -260;
          const squash = 1 + (s - 1) * 1.6; // overshoot → pipih sesaat saat mendarat
          const breathe = 1 + Math.sin((f - i * 9) / 22) * 0.025;
          return (
            <g key={i} transform={`translate(${x} ${y + drop}) scale(${(2 - squash) * breathe * (single ? 3 : 1.7)} ${squash * breathe * (single ? 3 : 1.7)}) rotate(${(1 - s) * 90})`} opacity={Math.min(1, s * 3)}>
              <Pill x={0} y={0} kind={kind} colors={colors} frac={fr} />
            </g>
          );
        })}
        {liquid && <MeasureCup amount={amount} unit={unit} />}
        <RouteGlyph route={route} kind={kind} colors={colors} />
      </svg>
      <Chip>{`${String(amount).replace(".", ",")} ${unit}`.trim()}</Chip>
    </Backdrop>
  );
}

/** Obat cair (ml/sendok): gelas takar terisi sampai garis takaran, dengan angka takaran berdenyut. */
function MeasureCup({ amount, unit }: { amount: number; unit: string }) {
  const f = useCurrentFrame();
  const s = useSpring(8, { damping: 14 });
  const spoon = /sendok|sdm|sdt/i.test(unit);
  const full = spoon ? Math.min(1, amount / 3) : Math.min(1, amount / 15);
  const lvl = interpolate(f, [20, 70], [0, full], { ...clampX, easing: ease });
  return (
    <g transform={`translate(220 280) scale(${s})`} opacity={s}>
      <defs><clipPath id="cup"><path d="M-80 -120 H80 L66 120 H-66 Z" /></clipPath></defs>
      <g clipPath="url(#cup)"><rect x={-90} y={120 - lvl * 230 + Math.sin(f / 8) * 3} width={180} height={260} fill="#F59E0B" opacity={0.85} /></g>
      <path d="M-80 -120 H80 L66 120 H-66 Z" fill="rgba(255,255,255,.08)" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
      {[0.25, 0.5, 0.75].map((k) => <path key={k} d={`M${-70 + k * 4} ${120 - k * 230} h28`} stroke="#fff" strokeWidth={4} opacity={0.6} />)}
      <path d={`M-90 ${120 - full * 230} H90`} stroke={C.cyan} strokeWidth={5} strokeDasharray="12 8" opacity={interpolate(f, [60, 80], [0, 1], clampX)} />
      <text x={0} y={30} textAnchor="middle" fontSize={64} fontWeight={900} fill="#fff" fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif"
        transform={`scale(${1 + Math.sin(f / 18) * 0.03})`}>{String(amount).replace(".", ",")}</text>
    </g>
  );
}

/* ---------------------------------------------------------------- berapa kali sehari */

export function TimesComp({ times }: { times: number }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const cx = 400, cy = 400, R = 260;
  const arcLen = Math.PI * R;
  const pts = Array.from({ length: times }, (_, i) => { const t = times === 1 ? 0.5 : 0.14 + (i / (times - 1)) * 0.72; const a = Math.PI * (1 - t); return { x: cx + Math.cos(a) * R, y: cy - Math.sin(a) * R * 0.85 }; });
  const big = spring({ frame: f - 30, fps, config: { damping: 8, stiffness: 120 } });
  const active = Math.floor(Math.max(0, f - 70) / 50) % Math.max(1, times);
  return (
    <Backdrop hue="#F59E0B">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <defs><linearGradient id="arc" x1="0" x2="1"><stop offset="0" stopColor="#F59E0B" /><stop offset="1" stopColor="#818CF8" /></linearGradient></defs>
        <path d={`M${cx - R} ${cy} A${R} ${R * 0.85} 0 0 1 ${cx + R} ${cy}`} fill="none" stroke="url(#arc)" strokeWidth={8} strokeLinecap="round" strokeDasharray={arcLen} strokeDashoffset={draw(f, 4, arcLen, 50)} opacity={0.75} />
        <g transform={`translate(${cx - R} ${cy}) rotate(${f * 0.6}) scale(${useSpring(0)})`}>
          {Array.from({ length: 8 }, (_, i) => <rect key={i} x={-4} y={-58} width={8} height={18} rx={4} fill={C.amber} transform={`rotate(${i * 45})`} />)}
          <circle r={32} fill={C.amber} />
        </g>
        <g transform={`translate(${cx + R} ${cy}) scale(${useSpring(40)})`}><circle r={32} fill="#E2E8F0" /><circle cx={14} cy={-10} r={28} fill="#121B27" /></g>
        {pts.map((p, i) => {
          const s = spring({ frame: f - 24 - i * 9, fps, config: { damping: 10, stiffness: 200 } });
          const on = f > 70 && i === active;
          const pulse = on ? 1 + Math.sin(((f - 70) % 50) / 50 * Math.PI) * 0.35 : 1;
          return (
            <g key={i} transform={`translate(${p.x} ${p.y}) scale(${s * pulse})`}>
              <circle r={44} fill={C.cyan} opacity={on ? 0.35 : 0.14} />
              <circle r={30} fill="#0E1624" stroke={C.cyan} strokeWidth={4} />
              <g transform="scale(0.7)"><Pill x={0} y={0} /></g>
            </g>
          );
        })}
        <text x={cx} y={cy - 20} textAnchor="middle" fontSize={170} fontWeight={900} fill="#fff" fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif"
          transform={`translate(${cx} ${cy - 70}) scale(${big}) translate(${-cx} ${-(cy - 70)})`} style={{ filter: "drop-shadow(0 10px 30px rgba(34,211,238,.35))" }}>{times}×</text>
      </svg>
      <Chip color={C.amber}>sehari</Chip>
    </Backdrop>
  );
}

/* ---------------------------------------------------------------- terhadap makan */

function Plate({ s }: { s: number }) {
  const f = useCurrentFrame();
  return (
    <g transform={`scale(${s})`} opacity={Math.min(1, s * 2)}>
      <ellipse cx={0} cy={96} rx={120} ry={18} fill="#000" opacity={0.3} />
      <circle r={110} fill="#E2E8F0" /><circle r={78} fill="#F8FAFC" />
      <circle cx={-18} cy={-8} r={26} fill="#F59E0B" /><circle cx={24} cy={16} r={22} fill="#22C55E" /><circle cx={14} cy={-30} r={14} fill="#EF4444" />
      {[0, 1, 2].map((i) => <path key={i} d={`M${-20 + i * 20} -120 q 10 -16 0 -32 q -10 -16 0 -32`} fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.35 + Math.sin(f / 14 + i) * 0.2} transform={`translate(0 ${Math.sin(f / 20 + i) * 4})`} />)}
    </g>
  );
}

export function MealComp({ timing }: { timing: MealTiming }) {
  const f = useCurrentFrame();
  const first = useSpring(6, { damping: 12 }), second = useSpring(38, { damping: 12 });
  const arrowLen = 160;
  const pill = (s: number) => <g transform={`scale(${s * 2.2}) rotate(${(1 - s) * -120})`} opacity={Math.min(1, s * 2)}><Pill x={0} y={0} /></g>;
  const arrow = <path d="M-80 0 H70 M40 -30 L76 0 L40 30" fill="none" stroke={C.amber} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={arrowLen + 110} strokeDashoffset={draw(f, 24, arrowLen + 110, 24)} transform={`translate(${Math.sin(f / 16) * 6} 0)`} />;
  return (
    <Backdrop hue="#22C55E">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        {timing === "BEFORE_MEAL" && (<><g transform="translate(170 260)">{pill(first)}</g><g transform="translate(380 260)">{arrow}</g><g transform="translate(600 260)"><Plate s={second} /></g></>)}
        {timing === "AFTER_MEAL" && (<><g transform="translate(200 260)"><Plate s={first} /></g><g transform="translate(420 260)">{arrow}</g><g transform="translate(630 260)">{pill(second)}</g></>)}
        {timing === "WITH_MEAL" && (<><g transform="translate(400 280)"><Plate s={first} /></g><g transform={`translate(400 ${190 + Math.sin(f / 18) * 12})`}>{pill(second)}</g></>)}
        {timing === "ANYTIME" && (<g transform="translate(400 250)">
          <circle r={150} fill="none" stroke="#334155" strokeWidth={10} />
          <circle r={150} fill="none" stroke={C.cyan} strokeWidth={10} strokeLinecap="round" strokeDasharray={942} strokeDashoffset={draw(f, 4, 942, 60)} transform="rotate(-90)" />
          <line x1={0} y1={0} x2={0} y2={-100} stroke="#fff" strokeWidth={10} strokeLinecap="round" transform={`rotate(${f * 2})`} />
          <line x1={0} y1={0} x2={70} y2={0} stroke="#fff" strokeWidth={10} strokeLinecap="round" transform={`rotate(${f * 0.2})`} />
          <g transform="translate(0 0)">{pill(first * 0.6)}</g>
        </g>)}
      </svg>
    </Backdrop>
  );
}

/* ---------------------------------------------------------------- lama (hari) */

export function CalendarComp({ days }: { days: number }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const n = Math.min(days, 14);
  const flip = spring({ frame: f, fps, config: { damping: 14, stiffness: 110 } });
  const count = Math.round(interpolate(f, [20, 20 + n * 6], [0, days], { ...clampX, easing: ease }));
  return (
    <Backdrop hue="#EF4444">
      <AbsoluteFill style={{ perspective: 1200, alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `rotateX(${(1 - flip) * 70}deg) translateY(${(1 - flip) * 60}px) translateY(-26px)`, transformOrigin: "50% 0%", opacity: Math.min(1, flip * 2) }}>
          <svg width={520} height={400} viewBox="0 0 520 400">
            <rect x={0} y={20} width={520} height={370} rx={34} fill="#F8FAFC" />
            <rect x={0} y={20} width={520} height={80} rx={34} fill={C.red} /><rect x={0} y={70} width={520} height={30} fill={C.red} />
            {[120, 400].map((x) => <rect key={x} x={x - 10} y={0} width={20} height={48} rx={10} fill="#94A3B8" />)}
            <text x={260} y={78} textAnchor="middle" fontSize={40} fontWeight={900} fill="#fff" fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{count} hari</text>
            {Array.from({ length: n }, (_, i) => {
              const col = i % 7, row = Math.floor(i / 7);
              const d = 14 + (col + row) * 4;
              const s = spring({ frame: f - d, fps, config: { damping: 11, stiffness: 220 } });
              const x = 50 + col * 70, y = 160 + row * 110;
              const ck = 40;
              return (
                <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
                  <rect x={-28} y={-34} width={56} height={72} rx={14} fill="#E2E8F0" />
                  <path d="M-14 0 l10 12 20 -24" fill="none" stroke={C.green} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={ck} strokeDashoffset={draw(f, 24 + i * 6, ck, 14)} />
                </g>
              );
            })}
            {days > 14 && <text x={490} y={370} textAnchor="end" fontSize={44} fontWeight={900} fill={C.ink} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif" opacity={interpolate(f, [120, 140], [0, 1], clampX)}>…</text>}
          </svg>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}

/* ---------------------------------------------------------------- obat khusus */

export function SpecialComp({ handling }: { handling: Handling }) {
  const f = useCurrentFrame();
  const pop = useSpring(30, { damping: 7, stiffness: 160 });
  const rings = [0, 1, 2].map((i) => ((f + i * 30) % 90) / 90);
  const cold = handling === "COLD_CHAIN";
  const color = cold ? C.water : C.amber;
  return (
    <Backdrop hue={color}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
        <g transform="translate(400 260)">
          {f > 40 && rings.map((k, i) => <circle key={i} r={130 + k * 120} fill="none" stroke={color} strokeWidth={4} opacity={(1 - k) * 0.5} />)}
          {cold ? (
            <g transform={`rotate(${f * 0.4})`} stroke={C.water} strokeWidth={16} strokeLinecap="round" fill="none">
              {[0, 60, 120].map((a, i) => (
                <g key={a} transform={`rotate(${a})`}>
                  <path d="M0 -130 V130" strokeDasharray={260} strokeDashoffset={draw(f, i * 8, 260, 34)} />
                  {[-1, 1].map((s) => <path key={s} d={`M0 ${s * -90} l-30 ${s * -30} M0 ${s * -90} l30 ${s * -30}`} strokeDasharray={90} strokeDashoffset={draw(f, 30 + i * 8, 90, 20)} />)}
                </g>
              ))}
            </g>
          ) : (
            <g transform={`rotate(${f > 50 && f < 90 ? Math.sin(f * 0.9) * 4 * (1 - (f - 50) / 40) : 0})`}>
              <path d="M0 -150 L150 110 H-150 Z" fill={C.amber} fillOpacity={interpolate(f, [26, 46], [0, 1], clampX)} stroke={C.amber} strokeWidth={22} strokeLinejoin="round" strokeDasharray={900} strokeDashoffset={draw(f, 0, 900, 30)} />
              <g transform={`scale(${pop})`}><path d="M0 -60 V30 M0 72 v2" stroke={C.ink} strokeWidth={26} strokeLinecap="round" /></g>
            </g>
          )}
        </g>
      </svg>
    </Backdrop>
  );
}

/* ---------------------------------------------------------------- catatan dokter & resep lama (teks SIMRS) */

/** Teks diketik kata demi kata dengan kursor; kata yang baru muncul menyala sesaat. */
function Typed({ text, start, perWord = 7, size = 46, color = "#F1F5F9", glowRgb = "165,243,252" }: { text: string; start: number; perWord?: number; size?: number; color?: string; glowRgb?: string }) {
  const f = useCurrentFrame();
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <div style={{ font: `800 ${size}px/1.25 'Atkinson Hyperlegible', system-ui, sans-serif`, color, textAlign: "center", textWrap: "balance" as never }}>
      {words.map((w, i) => {
        const k = interpolate(f, [start + i * perWord, start + i * perWord + 10], [0, 1], { ...clampX, easing: ease });
        const glow = interpolate(f, [start + i * perWord, start + i * perWord + 24], [1, 0], clampX);
        return <span key={i} style={{ display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 18}px)`, color: glow > 0.05 ? `rgba(${glowRgb},${0.6 + glow * 0.4})` : undefined, marginRight: "0.28em" }}>{w}</span>;
      })}
    </div>
  );
}

export function NoteComp({ text }: { text: string }) {
  const board = useSpring(0, { damping: 13 });
  const pin = useSpring(14, { damping: 7, stiffness: 200 });
  return (
    <Backdrop hue="#A78BFA">
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1000 }}>
        <div style={{ width: 600, minHeight: 380, background: "#FFF8E6", borderRadius: 30, padding: "70px 48px 40px", position: "relative",
          transform: `rotate(${(1 - board) * -8}deg) translateY(${(1 - board) * 80}px)`, opacity: Math.min(1, board * 2), boxShadow: "0 30px 60px #0008", border: "6px solid #1B2433" }}>
          <div style={{ position: "absolute", top: -28, left: "50%", width: 150, height: 56, marginLeft: -75, background: "#94A3B8", borderRadius: 14, border: "6px solid #1B2433", transform: `scale(${pin})` }} />
          <div style={{ font: "900 30px 'Atkinson Hyperlegible', system-ui, sans-serif", color: "#7C3AED", marginBottom: 18, display: "flex", gap: 12, justifyContent: "center", alignItems: "center" }}><Icon name="stethoscope" size={34} strokeWidth={2.4} />Catatan dokter</div>
          <Typed text={text} start={22} size={44} color="#1B2433" glowRgb="124,58,237" />
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}

export function TextComp({ text }: { text: string }) {
  const s = useSpring(0, { damping: 14 });
  return (
    <Backdrop>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", padding: 70 }}>
        <div style={{ transform: `scale(${0.9 + s * 0.1})`, opacity: s }}><Typed text={text} start={10} perWord={6} size={text.length > 60 ? 40 : 52} /></div>
      </AbsoluteFill>
    </Backdrop>
  );
}
