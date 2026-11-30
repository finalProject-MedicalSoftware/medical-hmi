import { useEffect, useRef, type ReactNode } from "react";
import type { Cue } from "../audio/sfx";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Pill, drugLook, type PillColors, type PillKind } from "../scenes/kit";
import type { Step, StepKind } from "../meds/steps";
import type { MealTiming, Route } from "../meds/types";

/**
 * Satu "film" Remotion per obat (bukan satu kartu per langkah).
 * Benda yang sama hidup dari awal sampai akhir: obat diperagakan oleh tangan dan wajah pasien,
 * lalu butir obat terbang ke slot Pagi/Siang/Malam, piring datang ke slot (sebelum/sesudah makan),
 * lalu jadwal harian menyusut menjadi kalender N hari. Langkah berganti = tata letak berpindah dengan pegas,
 * bukan potongan. Setiap aksi diputar SEKALI lalu diam bernapas (tanpa loop mekanis).
 *
 * Props: `steps` = semua langkah obat ini (buildSteps), `index` = langkah yang sedang diucapkan.
 * `freeze` = frame lokal langkah aktif (QA/thumbnail, deterministik). `settled` = reduced-motion: semua langsung di akhir.
 */
export const RW = 800, RH = 600, RFPS = 60;

export interface RecipeProps { steps: Step[]; index: number; freeze?: number; settled?: boolean; onCue?: (c: Cue) => void }

/* ------------------------------------------------------------------ waktu & gerak */

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeIO = Easing.bezier(0.45, 0, 0.2, 1);   // lembut masuk, lembut keluar
const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
const seg = (t: number, a: number, b: number, e = easeIO) => interpolate(t, [a, b], [0, 1], { ...clamp, easing: e });
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Lintasan berbusur lewat titik kunci [frame, x, y, rotasi, angkat]. */
type Key = [number, number, number, number, number?];
function track(t: number, keys: Key[]) {
  if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2], r: keys[0][3] };
  for (let i = 0; i < keys.length - 1; i++) {
    const [ta, xa, ya, ra] = keys[i], [tb, xb, yb, rb, lift = 0] = keys[i + 1];
    if (t <= tb) {
      const u = seg(t, ta, tb);
      return { x: lerp(xa, xb, u), y: lerp(ya, yb, u) - Math.sin(Math.PI * u) * lift, r: lerp(ra, rb, u) };
    }
  }
  const k = keys[keys.length - 1];
  return { x: k[1], y: k[2], r: k[3] };
}

/** Frame lokal langkah aktif + langkah sebelumnya; dicatat saat `index` berganti selama Player berjalan. */
function useChapter(index: number, freeze?: number, settled?: boolean) {
  const f = useCurrentFrame();
  const r = useRef({ index, start: 0, prev: Math.max(0, index - 1) });
  if (r.current.index !== index) r.current = { index, start: f, prev: r.current.index };
  if (settled) return { local: 9999, prev: index };
  if (freeze !== undefined) return { local: freeze, prev: Math.max(0, index - 1) };
  return { local: f - r.current.start, prev: r.current.prev };
}

/* ------------------------------------------------------------------ palet hangat */

const P = {
  bg1: "#FFF7EC", bg2: "#E6F4FA", ink: "#1E2A3A", sub: "#5B6B7F", card: "#FFFFFF",
  skin: "#F6D9C3", skinD: "#E9B99A", hair: "#4B3029", gown: "#C3DBF3", blush: "#FF8C9A",
  sun: "#FDB022", moon: "#8EA4FF", plate: "#F1F5F9", teal: "#3FAE9B", cyan: "#22B8D6", red: "#E5484D",
};

/* ------------------------------------------------------------------ jadwal harian */

const SLOT_SETS: Record<number, string[]> = { 1: ["Pagi"], 2: ["Pagi", "Malam"], 3: ["Pagi", "Siang", "Malam"], 4: ["Pagi", "Siang", "Sore", "Malam"] };
const slotsFor = (n: number) => SLOT_SETS[n] ?? Array.from({ length: n }, (_, i) => `${i + 1}`);

function SkyIcon({ label, s = 1 }: { label: string; s?: number }) {
  const night = label === "Malam";
  const col = label === "Sore" ? "#FB923C" : label === "Siang" ? "#FACC15" : P.sun;
  return (
    <g transform={`scale(${s})`}>
      {night ? (
        <><circle r={22} fill={P.moon} /><circle cx={10} cy={-8} r={19} fill={P.card} /></>
      ) : (
        <>{Array.from({ length: 8 }, (_, i) => <rect key={i} x={-3} y={-34} width={6} height={10} rx={3} fill={col} transform={`rotate(${i * 45})`} />)}<circle r={18} fill={col} /></>
      )}
    </g>
  );
}

function Plate({ s }: { s: number }) {
  return (
    <g transform={`scale(${s})`} opacity={Math.min(1, s * 1.6)}>
      <ellipse cy={30} rx={58} ry={9} fill="#000" opacity={0.08} />
      <circle r={44} fill={P.plate} stroke="#DCE3EA" strokeWidth={3} /><circle r={30} fill="#fff" />
      <circle cx={-9} cy={-4} r={11} fill="#F59E0B" /><circle cx={11} cy={6} r={9} fill="#22C55E" /><circle cx={6} cy={-12} r={6} fill="#EF4444" />
    </g>
  );
}

/* ------------------------------------------------------------------ peraga: wajah, tangan, lengan */

function Face({ x, y, mouth = 0, blink = 0, tilt = 0, puff = 0, smile = 0, nurse = false }: { x: number; y: number; mouth?: number; blink?: number; tilt?: number; puff?: number; smile?: number; nurse?: boolean }) {
  const eyeH = Math.max(2, 22 * (1 - blink));
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt} 0 90)`}>
      <ellipse cy={150} rx={95} ry={40} fill={nurse ? P.teal : P.gown} />
      <rect x={-22} y={78} width={44} height={40} rx={14} fill={P.skinD} />
      <circle r={100} fill={P.skin} />
      {[-1, 1].map((s) => <ellipse key={s} cx={s * 98} cy={8} rx={14} ry={20} fill={P.skin} />)}
      {nurse
        ? <path d="M-104 -6 Q-104 -112 0 -112 Q104 -112 104 -6 Q60 -40 0 -40 Q-60 -40 -104 -6 Z" fill={P.teal} />
        : <path d="M-106 10 Q-112 -108 0 -110 Q112 -108 106 10 Q96 -34 60 -48 Q20 -26 -18 -50 Q-70 -40 -106 10 Z" fill={P.hair} />}
      {[-1, 1].map((s) => (
        <g key={s} transform={`translate(${s * 38} 6)`}>
          <ellipse rx={15} ry={eyeH} fill="#3A2420" />
          {blink < 0.5 && <><circle cx={-5} cy={-7} r={5} fill="#fff" /><circle cx={4} cy={6} r={2.4} fill="#fff" /></>}
        </g>
      ))}
      {[-1, 1].map((s) => <ellipse key={s} cx={s * 62} cy={40} rx={16 + puff * 8} ry={9 + puff * 5} fill={P.blush} opacity={0.55} />)}
      {mouth > 0.08
        ? <ellipse cy={56} rx={14 + mouth * 4} ry={4 + mouth * 15} fill="#8E3B3F" />
        : <path d={`M-16 ${52 - smile * 2} Q0 ${60 + smile * 8} 16 ${52 - smile * 2}`} stroke="#8E3B3F" strokeWidth={5} fill="none" strokeLinecap="round" />}
    </g>
  );
}

function Hand({ x, y, r, children, sleeve = P.gown }: { x: number; y: number; r: number; children?: ReactNode; sleeve?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x={-30} y={26} width={60} height={160} rx={26} fill={sleeve} />
      <ellipse rx={34} ry={30} cy={10} fill={P.skin} />
      {children && <g transform="translate(0 -26)">{children}</g>}
      <ellipse cx={-26} cy={-4} rx={12} ry={17} fill={P.skin} transform="rotate(-25 -26 -4)" />
      <path d="M-18 -10 h36 M-18 2 h36" stroke={P.skinD} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
    </g>
  );
}

function Glass({ fill = 0.7 }: { fill?: number }) {
  return (
    <g>
      <path d="M-26 -44 H26 L21 44 H-21 Z" fill="#E0F2FE" opacity={0.6} stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
      <path d={`M${-26 + (1 - fill) * 4} ${44 - fill * 86} H${26 - (1 - fill) * 4} L21 44 H-21 Z`} fill="#7DD3FC" opacity={0.85} />
    </g>
  );
}

function Spoon({ liquid = "#F59E0B" }: { liquid?: string }) {
  return (<g><rect x={-6} y={0} width={12} height={70} rx={6} fill="#CBD5E1" /><ellipse cy={-6} rx={30} ry={16} fill="#E2E8F0" /><ellipse cy={-8} rx={22} ry={10} fill={liquid} /></g>);
}

/** Obat dalam jumlah dosis (maks 3 utuh + potongan); bentuk & warna dari nama obat SIMRS. */
function Dose({ amount, kind, colors, s = 1 }: { amount: number; kind: PillKind; colors: PillColors; s?: number }) {
  const whole = Math.min(3, Math.floor(amount + 1e-9)), rest = Math.round((amount - Math.floor(amount)) * 100) / 100;
  const list = [...Array(Math.max(whole, rest > 0 ? 0 : 1)).fill(1), ...(rest > 0 ? [rest] : [])] as number[];
  const single = ["vial", "ampul", "bag", "tube", "puff", "drop"].includes(kind);
  const items = single ? [1] : list;
  return (
    <g transform={`scale(${s})`} filter="url(#ol)">
      {items.map((fr, i) => <g key={i} transform={`translate(${(i - (items.length - 1) / 2) * 52} 0)`}><Pill x={0} y={0} kind={kind} colors={colors} frac={fr} /></g>)}
    </g>
  );
}

/* ------------------------------------------------------------------ peragaan cara pakai (sekali, lalu diam) */

const FACE = { x: 575, y: 285 };
const MOUTH = { x: FACE.x, y: FACE.y + 56 };

const VERB: Record<Route, string> = { ORAL: "Diminum dengan air", CHEW: "Dikunyah", DISSOLVE: "Larutkan dalam air", DROPS: "Diteteskan", TOPICAL: "Dioles tipis", INHALE: "Dihirup", INJECTION: "Diberikan oleh perawat" };

/** Kartu tetap di kiri: obat + jumlah + cara pakai. Tetap tampil setelah peragaan selesai, jadi layar tidak kosong. */
function DoseCard({ t, icon, label, verb }: { t: number; icon: ReactNode; label: string; verb: string }) {
  const k = seg(t, 0, 24, easeOut);
  return (
    <g opacity={k} transform={`translate(0 ${(1 - k) * 20})`}>
      <rect x={90} y={140} width={320} height={345} rx={36} fill={P.card} filter="url(#soft)" />
      {icon}
      <text x={250} y={420} textAnchor="middle" fontSize={Math.min(46, 560 / Math.max(6, label.length))} fontWeight={900} fill={P.ink} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{label}</text>
      <text x={250} y={460} textAnchor="middle" fontSize={Math.min(27, 520 / Math.max(10, verb.length))} fontWeight={700} fill={P.teal} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{verb}</text>
    </g>
  );
}

/**
 * Bunyi adegan cara pakai: [frame, cue] mengikuti lintasan di Demo (frame yang sama dengan track()).
 * Ubah frame di sini bila koreografi Demo digeser.
 */
export function sceneCues(route: Route, liquid: boolean): [number, Cue][] {
  const pick: [number, Cue] = [90, "pillPick"];
  switch (route) {
    case "CHEW": return [[2, "cardIn"], pick, [180, "chew"], [207, "chew"], [234, "chew"], [261, "chew"]];
    case "DISSOLVE": return [[2, "cardIn"], pick, [156, "drop"], [160, "fizz"], [298, "swallow"]];
    case "DROPS": return [[2, "cardIn"], pick, [226, "drop"]];
    case "INHALE": return [[2, "cardIn"], pick, [160, "puff"]];
    case "TOPICAL": return [[2, "cardIn"], pick, [212, "rub"]];
    case "INJECTION": return [[2, "cardIn"]];
    default: return liquid ? [[2, "cardIn"], pick, [168, "swallow"]] : [[2, "cardIn"], pick, [168, "swallow"], [268, "swallow"]];
  }
}

/** Bunyikan cue saat frame t melewati titiknya (sekali). Lompatan besar (selesai/kembali) tidak membunyikan apa pun. */
function useSceneCues(t: number, route: Route, liquid: boolean, onCue?: (c: Cue) => void) {
  const prev = useRef(t);
  useEffect(() => {
    const from = prev.current; prev.current = t;
    if (!onCue || t <= from || t - from > 30) return;
    for (const [at, cue] of sceneCues(route, liquid)) if (from < at && at <= t) onCue(cue);
  }, [t, route, liquid, onCue]);
}

function Demo({ t, route, kind, colors, amount, unit, liquid, onCue }: { t: number; route: Route; kind: PillKind; colors: PillColors; amount: number; unit: string; liquid: boolean; onCue?: (c: Cue) => void }) {
  useSceneCues(t, route, liquid, onCue);
  const breathe = Math.sin(t / 40) * 2;
  const label = `${String(amount).replace(".", ",")} ${unit}`;
  const blinkAt = (a: number) => (t > a && t < a + 14 ? Math.sin(((t - a) / 14) * Math.PI) : 0);
  const idleBlink = blinkAt(330) + blinkAt(520);
  const sm = seg(t, 300, 330);

  if (route === "TOPICAL" || route === "INJECTION") {
    // lengan pasien + aplikasi di kulit
    const arm = { x: 625, y: 320 };
    const inj = route === "INJECTION";
    const h = track(t, inj
      ? [[30, 820, 200, -60], [90, arm.x - 30, arm.y - 60, -55, 40], [210, arm.x - 30, arm.y - 60, -55], [260, 830, 160, -60, 30]]
      : [[30, 820, 560, -30], [90, arm.x - 40, arm.y - 70, -20, 50], [140, arm.x - 40, arm.y - 70, -20], [180, 830, 600, -30, 20]]);
    const rub = track(t, [[170, 820, 600, -10], [210, arm.x, arm.y - 34, -10, 40]]);
    const circ = t > 210 && t < 330 ? (t - 210) / 120 : t >= 330 ? 1 : 0;
    const rx = rub.x + Math.cos(circ * Math.PI * 4) * 26 * (1 - circ * 0.3), ry = rub.y + Math.sin(circ * Math.PI * 4) * 10;
    const rubOut = track(t, [[330, rx, ry, -10], [380, 830, 620, -10, 20]]);
    const dab = seg(t, 120, 140), spread = seg(t, 210, 330);
    const push = seg(t, 120, 190);
    return (
      <g>
        <DoseCard t={t} label={inj ? "Suntikan" : label} verb={VERB[route]} icon={inj
          ? <g transform="translate(250 250) scale(0.6) translate(-575 -285)"><Face x={FACE.x} y={FACE.y} nurse mouth={0} smile={sm} blink={idleBlink} /></g>
          : <g transform="translate(250 280) rotate(-30) scale(1.7)" filter="url(#ol)"><Pill x={0} y={0} kind="tube" /></g>} />
        <g transform={`translate(${arm.x} ${arm.y + breathe})`}>
          <rect x={-165} y={-38} width={340} height={86} rx={43} fill={P.skin} />
          <rect x={110} y={-46} width={110} height={102} rx={40} fill={P.gown} />
          {!inj && dab > 0 && <ellipse cx={0} cy={-36} rx={18 + spread * 70} ry={8 + spread * 6} fill="#fff" opacity={(0.95 - spread * 0.65) * dab} />}
          {!inj && spread > 0.4 && <ellipse cx={0} cy={-30} rx={80} ry={10} fill="#fff" opacity={0.25 * (1 - Math.abs(Math.sin(t / 50)) * 0.3)} />}
          {inj && t > 150 && t < 285 && <circle cx={-10} cy={-30} r={6} fill="#FCA5A5" opacity={seg(t, 190, 230)} />}
          {inj && t > 270 && <g transform={`translate(-10 -34) rotate(-8) scale(${seg(t, 270, 295, easeOut)})`}><rect x={-26} y={-11} width={52} height={22} rx={9} fill="#F3C9A0" stroke="#D9A574" strokeWidth={2} /><rect x={-9} y={-7} width={18} height={14} rx={4} fill="#FBE3CC" /></g>}
        </g>
        {inj ? (
          t < 262 && <g transform={`translate(${h.x} ${h.y}) rotate(${h.r})`}>
            <rect x={-14} y={-140} width={28} height={110} rx={6} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth={3} />
            <rect x={-10} y={-136 + push * 60} width={20} height={100 - push * 60} rx={4} fill="#93C5FD" opacity={0.8} />
            <rect x={-4} y={-30} width={8} height={56} rx={2} fill="#94A3B8" />
            <rect x={-6} y={-190 + push * 60} width={12} height={56} rx={4} fill="#94A3B8" />
            <rect x={-22} y={-196 + push * 60} width={44} height={10} rx={4} fill="#94A3B8" />
          </g>
        ) : (
          <>
            {t < 190 && <Hand x={h.x} y={h.y} r={h.r}><g transform={`rotate(-80) scale(${1.3 - seg(t, 100, 125) * 0.15} 1.3)`}><Pill x={0} y={0} kind="tube" /></g></Hand>}
            {t >= 170 && <Hand x={t > 330 ? rubOut.x : t > 210 ? rx : rub.x} y={t > 330 ? rubOut.y : t > 210 ? ry : rub.y} r={-10} />}
          </>
        )}
      </g>
    );
  }

  // wajah pasien: obat dibawa ke mulut
  const toMouth = MOUTH.x - 6, mouthY = MOUTH.y + 10;
  const chew = route === "CHEW";
  const drops = route === "DROPS";
  const inhale = route === "INHALE";
  const dissolve = route === "DISSOLVE";
  const glassAt = { x: 420, y: 430 };

  // tangan 1: ambil dosis dari kiri, bawa ke mulut / mata / gelas
  const target = drops ? { x: FACE.x - 38, y: FACE.y - 110 } : dissolve ? { x: glassAt.x, y: glassAt.y - 120 } : { x: toMouth, y: mouthY };
  const h = track(t, [[30, 260, 660, 10], [80, 250, 330, 0, 0], [96, 250, 336, 0], [150, target.x - 6, target.y + 26, drops ? -150 : -20, 80], [200, target.x - 6, target.y + 26, drops ? -150 : -20], [240, 300, 680, 10, 20]]);
  const holding = t > 90 && t < (drops ? 260 : dissolve ? 158 : 165);
  const swallowed = t > 160 && !drops && !dissolve;
  const open = drops ? 0 : seg(t, 120, 150) * (1 - seg(t, 160, 175));
  const chewing = chew && t > 175 && t < 285 ? Math.abs(Math.sin(((t - 175) / 110) * Math.PI * 4)) * 0.6 : 0;
  const tilt = drops ? -14 * seg(t, 110, 150) * (1 - seg(t, 260, 300)) : 0;
  const drop = drops ? seg(t, 200, 228, Easing.in(Easing.quad)) : 0;
  const eyeHit = drops ? blinkAt(228) * 1 + blinkAt(244) : 0;
  const puff = inhale ? seg(t, 160, 190) * (1 - seg(t, 250, 280)) : 0;

  // tangan 2: gelas air (minum / larutkan) atau tidak ada. Gelas di kiri-bawah mulut → miring searah jarum jam (+) agar bibir gelas ke mulut (kanan).
  const needGlass = (route === "ORAL" && !liquid) || dissolve;
  const g = track(t, dissolve
    ? [[0, glassAt.x, 700, 0], [40, glassAt.x, glassAt.y, 0, 0], [200, glassAt.x, glassAt.y, 0], [250, toMouth - 40, mouthY + 20, 35, 60], [300, toMouth - 40, mouthY + 20, 35], [340, 360, 700, 0, 20]]
    : [[170, 340, 700, 0], [215, toMouth - 44, mouthY + 30, 10, 40], [235, toMouth - 44, mouthY + 30, 38], [270, toMouth - 44, mouthY + 30, 38], [290, toMouth - 44, mouthY + 30, 8], [330, 360, 700, 0, 20]]);
  const drink = dissolve ? seg(t, 250, 300) : seg(t, 235, 270);
  const fizz = dissolve && t > 158 && t < 240;

  const item = liquid && route === "ORAL"
    ? <g transform="rotate(90) scale(1.1)"><Spoon /></g>
    : drops ? <g transform="scale(1.4)"><rect x={-14} y={-26} width={28} height={40} rx={8} fill={P.cyan} /><path d="M-6 14 L6 14 L2 34 L-2 34 Z" fill="#fff" /></g>
    : inhale ? <g transform="scale(1.4)"><Pill x={0} y={0} kind="puff" /></g>
    : <Dose amount={Math.min(amount, 2)} kind={kind} colors={colors} s={0.9} />;

  const back = seg(t, 250, 280, easeOut);
  return (
    <g>
      <DoseCard t={t} label={label} verb={liquid && route === "ORAL" ? "Diminum" : VERB[route]} icon={null} />
      <Face x={FACE.x} y={FACE.y + breathe} mouth={Math.max(open, chewing, drink > 0 && drink < 1 ? 0.35 : 0)} tilt={tilt} puff={puff}
        blink={Math.min(1, idleBlink + eyeHit + (inhale ? seg(t, 190, 205) * (1 - seg(t, 250, 262)) : 0))} smile={sm} />
      {drops && drop > 0 && drop < 1 && <path d="M0 -10 Q-8 2 0 10 Q8 2 0 -10 Z" fill="#38BDF8" transform={`translate(${target.x} ${target.y + 40 + drop * 70})`} />}
      {inhale && t > 160 && t < 250 && [0, 1, 2].map((i) => {
        const k = ((t - 160 + i * 20) % 60) / 60;
        return <path key={i} d={`M${MOUTH.x - 110 + k * 70} ${MOUTH.y - 20 + i * 18} h30`} stroke="#93C5FD" strokeWidth={6} strokeLinecap="round" opacity={(1 - k) * 0.8} />;
      })}
      {needGlass && (
        <g transform={`translate(${g.x} ${g.y}) rotate(${g.r})`}>
          <Glass fill={0.75 - drink * 0.55} />
          {fizz && Array.from({ length: 6 }, (_, i) => { const k = ((t - 158 + i * 11) % 50) / 50; return <circle key={i} cx={-14 + i * 6} cy={36 - k * 70} r={3 + (i % 2) * 2} fill="#fff" opacity={1 - k} />; })}
          {dissolve && t > 140 && t < 170 && <g transform={`translate(0 ${-40 + seg(t, 140, 158) * 60}) scale(0.5)`}><Pill x={0} y={0} kind={kind} colors={colors} /></g>}
        </g>
      )}
      {t > 25 && <Hand x={h.x} y={h.y} r={h.r}>{holding && !swallowed && item}</Hand>}
      {!holding && (t < 90 || back > 0) && (
        <g transform={`translate(250 ${lerp(270, 300, seg(t, 45, 82)) * (t < 90 ? 1 : 0) + (t < 90 ? 0 : 270) + Math.sin(t / 30) * 3}) scale(${t < 90 ? lerp(1.5, 1, seg(t, 45, 82)) : 1.5 * back})`}><Dose amount={Math.min(amount, 2)} kind={kind} colors={colors} s={1.5} /></g>
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ komposisi utama */

const MAIN: StepKind[] = ["what", "times", "meal", "duration"];
const CHAPTER: Partial<Record<StepKind, string>> = { what: "Cara pakai", times: "Berapa kali", meal: "Waktu makan", duration: "Berapa lama", note: "Catatan", special: "Perhatian", text: "Aturan pakai" };

/**
 * Penunjuk tahapan di bawah kartu: pasien tahu sedang di bagian mana dan berapa lagi.
 * Tahap aktif menyala (lebar + warna), yang sudah lewat bertanda centang, yang berikutnya redup.
 */
function Chapters({ kinds, index, f }: { kinds: StepKind[]; index: number; f: number }) {
  const items = kinds.map((k, i) => ({ label: CHAPTER[k] ?? "", i })).filter((x) => x.label);
  if (items.length < 2) return null;
  // muat di lebar 740: chip aktif 1,3x chip lain
  const gap = 8, unit = (740 - gap * (items.length - 1)) / (items.length + 0.3);
  const w = (k: number) => Math.min(k === index ? 200 : 150, unit * (k === index ? 1.3 : 1)), total = items.reduce((a, x) => a + w(x.i), 0) + gap * (items.length - 1);
  const fs = Math.min(1, unit / 140);
  let x = 400 - total / 2;
  return (
    <g>
      {items.map(({ label, i }) => {
        const ww = w(i), cx = x + ww / 2; x += ww + gap;
        const active = i === index, done = i < index;
        return (
          <g key={i} transform={`translate(${cx} 562)`}>
            <rect x={-ww / 2} y={-22} width={ww} height={44} rx={22} fill={active ? P.teal : done ? "#D7F2EC" : "#FFFFFF"} stroke={active ? P.teal : "#CBD5E1"} strokeWidth={2}
              transform={active ? `scale(${1 + Math.sin(f / 30) * 0.015})` : undefined} />
            {done && <path d={`M${-ww / 2 + 12} 0 l6 6 11 -12`} stroke={P.teal} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            <text x={done ? 9 : 0} y={7} textAnchor="middle" fontSize={(active ? 22 : 18) * fs} fontWeight={active ? 900 : 700} fill={active ? "#FFFFFF" : done ? P.teal : P.sub} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{label}</text>
          </g>
        );
      })}
    </g>
  );
}

export function RecipeStory({ steps, index, freeze, settled, onCue }: RecipeProps) {
  const { fps } = useVideoConfig();
  const f = useCurrentFrame();
  const { local, prev } = useChapter(index, freeze, settled);
  const kinds = steps.map((s) => s.kind);
  const cur = steps[Math.min(index, steps.length - 1)];
  const what = steps.find((s) => s.kind === "what");
  const times = steps.find((s) => s.kind === "times")?.times ?? 0;
  const meal = (steps.find((s) => s.kind === "meal")?.meal ?? "ANYTIME") as MealTiming;
  const days = steps.find((s) => s.kind === "duration")?.days ?? 0;
  const special = steps.find((s) => s.kind === "special");
  const note = steps.find((s) => s.kind === "note");
  const route = (what?.route ?? "ORAL") as Route;
  const { kind, colors } = drugLook(what?.drug, what?.unit ?? "");
  const liquid = /\b(ml|sendok|sdm|sdt|sirup|cc)\b/i.test(what?.unit ?? "");

  /** waktu lokal tiap jenis langkah: sudah lewat = selesai (9999), belum = -1. */
  const tOf = (k: StepKind) => { const i = kinds.indexOf(k); return i < 0 ? -1 : i < index ? 9999 : i === index ? local : -1; };
  const mainOf = (i: number) => { for (let j = Math.min(i, steps.length - 1); j >= 0; j--) if (MAIN.includes(steps[j].kind)) return steps[j].kind; return "what" as StepKind; };
  const mNow = mainOf(index), mPrev = mainOf(prev);
  const k = settled ? 1 : spring({ frame: local, fps, config: { damping: 15, stiffness: 90, mass: 1 } });
  const enter = settled ? 1 : spring({ frame: f, fps, config: { damping: 16, stiffness: 80 } });
  const breathe = (ph = 0) => 1 + Math.sin((f + ph) / 38) * 0.015;

  // tata letak per langkah utama → dipindah halus dengan pegas k
  const L = <T extends Record<string, number>>(fn: (m: StepKind) => T): T => {
    const a = fn(mPrev), b = fn(mNow); const out = {} as Record<string, number>;
    for (const key in b) out[key] = lerp(a[key], b[key], k);
    return out as T;
  };
  const hero = L((m) => m === "what" ? { x: 250, y: 300, s: 2.4 } : { x: 96, y: 92, s: 0.95 });
  const demoO = L((m) => ({ o: m === "what" ? 1 : 0 }));
  const strip = L((m) => m === "duration" ? { y: 168, s: 0.62, o: 1 } : m === "times" || m === "meal" ? { y: 330, s: 1, o: 1 } : { y: 380, s: 0.9, o: 0 });
  const calO = L((m) => ({ o: m === "duration" ? 1 : 0, y: m === "duration" ? 0 : 60 }));

  const slots = times ? slotsFor(times) : [];
  const n = slots.length;
  const span = Math.min(560, 190 * (n - 1));
  const slotX = (i: number) => 400 + (n === 1 ? 0 : -span / 2 + (span / (n - 1)) * i);
  const tT = tOf("times"), tM = tOf("meal"), tD = tOf("duration");
  const focusDim = cur.kind === "note" || cur.kind === "special" ? 1 - 0.55 * seg(local, 0, 25) : 1;

  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${P.bg1} 0%, ${P.bg2} 100%)`, borderRadius: 28, overflow: "hidden" }}>
      <svg width={RW} height={RH} viewBox={`0 0 ${RW} ${RH}`} style={{ position: "absolute", inset: 0 }}>
        <defs>
          {/* garis tepi lembut: obat putih tetap terlihat di latar terang */}
          <filter id="ol" x="-30%" y="-30%" width="160%" height="160%"><feMorphology in="SourceAlpha" operator="dilate" radius="3.2" result="d" /><feFlood floodColor="#334155" floodOpacity="0.55" /><feComposite in2="d" operator="in" result="o" /><feMerge><feMergeNode in="o" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="10" floodColor="#1E2A3A" floodOpacity="0.12" /></filter>
        </defs>
        {/* gelembung latar pelan */}
        {[0, 1, 2].map((i) => <circle key={i} cx={140 + i * 270 + Math.sin(f / 90 + i) * 20} cy={480 - i * 140 + Math.cos(f / 110 + i) * 16} r={120 - i * 20} fill={i === 1 ? "#FDE7C7" : "#D5EEF7"} opacity={0.5} />)}

        <g opacity={focusDim}>
          {/* peragaan cara pakai */}
          {demoO.o > 0.01 && (
            <g opacity={demoO.o * enter} transform={`translate(${(1 - demoO.o) * 120} 0)`}>
              <Demo t={tOf("what") === 9999 ? 9999 : Math.max(0, tOf("what"))} route={route} kind={kind} colors={colors} amount={what?.amount ?? 1} unit={what?.unit ?? ""} liquid={liquid} onCue={freeze === undefined && !settled ? onCue : undefined} />
            </g>
          )}

          {/* jadwal harian */}
          {n > 0 && strip.o > 0.01 && (
            <g opacity={strip.o} transform={`translate(400 ${strip.y}) scale(${strip.s}) translate(-400 -330)`}>
              <rect x={400 - span / 2 - 110} y={220} width={span + 220} height={220} rx={36} fill={P.card} filter="url(#soft)" opacity={seg(tT, 0, 20)} />
              {slots.map((label, i) => {
                const x = slotX(i);
                const pop = tT < 0 ? 0 : spring({ frame: tT - 8 - i * 12, fps, config: { damping: 11, stiffness: 140 } });
                // butir terbang dari lencana obat (kiri atas) ke slot, berbusur, lalu mendarat memantul
                const fly = tT < 0 ? 0 : seg(tT, 30 + i * 16, 70 + i * 16);
                const land = tT < 0 ? 0 : spring({ frame: tT - 70 - i * 16, fps, config: { damping: 9, stiffness: 180 } });
                const px = lerp(96, x, fly), py = lerp(92 + (330 - strip.y) / strip.s, 330, fly) - Math.sin(Math.PI * fly) * 140;
                const sq = fly >= 1 ? 1 + (1 - land) * 0.25 : 1;
                // piring datang ke slot; obat bergeser ke kiri (sebelum) / kanan (sesudah) / di atas piring (bersama)
                const plate = tM < 0 ? 0 : spring({ frame: tM - 6 - i * 10, fps, config: { damping: 12, stiffness: 120 } });
                const shift = tM < 0 ? 0 : seg(tM, 40 + i * 10, 80 + i * 10);
                const side = meal === "BEFORE_MEAL" ? -1 : meal === "AFTER_MEAL" ? 1 : 0;
                const pillX = fly < 1 ? px : x + shift * side * 84, pillY = fly < 1 ? py : 345 - (side === 0 ? shift * 22 : 0);
                const dose = tD < 0 ? 0 : seg(tD, 0, 1);
                return (
                  <g key={label + i}>
                    <g transform={`translate(${x} 262) scale(${pop})`}><SkyIcon label={label} s={0.9} /></g>
                    <text x={x} y={430} textAnchor="middle" fontSize={30} fontWeight={800} fill={P.sub} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif" opacity={pop}>{label}</text>
                    <g transform={`translate(${x} 352)`}><Plate s={plate} /></g>
                    {side !== 0 && shift > 0.6 && (
                      <path d={side < 0 ? `M${x - 66} 345 h16 m-8 -8 l8 8 l-8 8` : `M${x + 48} 345 h16 m-8 -8 l8 8 l-8 8`} stroke={P.sun} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={seg(tM, 80 + i * 10, 100 + i * 10) * (1 - dose * 0.3)} />
                    )}
                    {fly > 0 && (
                      <g transform={`translate(${pillX} ${pillY}) scale(${0.55 * (fly < 1 ? 1 : (2 - sq))} ${0.55 * (fly < 1 ? 1 : sq)}) rotate(${(1 - fly) * 160})`} filter="url(#ol)">
                        <Pill x={0} y={0} kind={kind} colors={colors} />
                      </g>
                    )}
                  </g>
                );
              })}
              {tT >= 0 && (
                <text x={400} y={206} textAnchor="middle" fontSize={44} fontWeight={900} fill={P.ink} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif" opacity={seg(tT, 90, 110)}
                  transform={`translate(0 ${(1 - seg(tT, 90, 120, easeOut)) * 16})`}>{times}× sehari</text>
              )}
            </g>
          )}

          {/* kalender N hari: kotak menyala berurutan seperti progres, hari terakhir ditandai bendera */}
          {days > 0 && calO.o > 0.01 && (() => {
            const shown = Math.min(days, 14), cols = Math.min(7, shown), rows = Math.ceil(shown / cols);
            const cw = 74, ch = 74, gx = 400 - ((cols - 1) * (cw + 10)) / 2, gy = 300 + calO.y;
            const count = Math.round(lerp(0, days, seg(tD, 20, 20 + shown * 8, easeOut)));
            return (
              <g opacity={calO.o}>
                <rect x={gx - 60} y={gy - 50} width={(cols - 1) * (cw + 10) + 120} height={rows * (ch + 12) + 110} rx={32} fill={P.card} filter="url(#soft)" />
                {Array.from({ length: shown }, (_, i) => {
                  const c = i % cols, r = Math.floor(i / cols);
                  const on = seg(tD, 20 + i * 8, 34 + i * 8, easeOut);
                  const last = i === shown - 1;
                  return (
                    <g key={i} transform={`translate(${gx + c * (cw + 10)} ${gy + r * (ch + 12)}) scale(${0.85 + on * 0.15})`}>
                      <rect x={-cw / 2} y={-ch / 2} width={cw} height={ch} rx={18} fill={on > 0.5 ? (last ? "#FDE68A" : "#CFFAFE") : "#F1F5F9"} stroke={on > 0.5 ? (last ? P.sun : P.cyan) : "#E2E8F0"} strokeWidth={3} />
                      <text y={-8} textAnchor="middle" fontSize={22} fontWeight={800} fill={P.sub} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{i + 1}</text>
                      {Array.from({ length: Math.min(times || 1, 4) }, (_, j) => <circle key={j} cx={(j - (Math.min(times || 1, 4) - 1) / 2) * 13} cy={18} r={5} fill={on > 0.5 ? P.cyan : "#CBD5E1"} />)}
                      {last && on > 0.5 && <path d="M20 -40 v-22 l18 7 l-18 7" fill={P.red} stroke={P.red} strokeWidth={3} strokeLinejoin="round" transform={`scale(${spring({ frame: tD - 34 - i * 8, fps, config: { damping: 8 } })})`} />}
                    </g>
                  );
                })}
                <text x={400} y={gy + rows * (ch + 12) + 34} textAnchor="middle" fontSize={34} fontWeight={900} fill={P.ink} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{count} hari{days > 14 ? " (14 ditampilkan)" : ""}</text>
              </g>
            );
          })()}

          {/* lencana obat: sama sejak awal, hanya berpindah */}
          {mNow !== "what" && (
            <g transform={`translate(${hero.x} ${hero.y}) scale(${hero.s * breathe()})`} opacity={mPrev === "what" ? Math.min(1, k * 1.5) : 1} filter="url(#soft)">
              <circle r={48} fill={P.card} />
              <Dose amount={Math.min(what?.amount ?? 1, 2)} kind={kind} colors={colors} s={0.75} />
            </g>
          )}
        </g>

        {/* catatan dokter: kertas tempel masuk miring lalu meluruskan diri */}
        {note && tOf("note") >= 0 && (() => {
          const t = tOf("note"), s = settled ? 1 : spring({ frame: t, fps, config: { damping: 13, stiffness: 100 } });
          const prn = /\b(bila|jika|kalau|saat)\b/i.test(note.caption);
          const words = note.caption.split(/\s+/);
          return (
            <g transform={`translate(400 ${300 + (1 - s) * 260}) rotate(${(1 - s) * -10 + Math.sin(f / 60) * 0.6})`} opacity={Math.min(1, s * 1.5)}>
              <rect x={-250} y={-130} width={500} height={260} rx={28} fill="#FFF4C7" filter="url(#soft)" />
              <rect x={-60} y={-146} width={120} height={32} rx={10} fill="#FCD34D" opacity={0.85} />
              <text y={-62} textAnchor="middle" fontSize={28} fontWeight={800} fill="#B45309" fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">{prn ? "Hanya bila perlu" : "Catatan dokter"}</text>
              <text y={10} textAnchor="middle" fontSize={44} fontWeight={900} fill={P.ink} fontFamily="'Atkinson Hyperlegible', system-ui, sans-serif">
                {words.map((w, i) => <tspan key={i} opacity={seg(t, 20 + i * 8, 34 + i * 8)}>{w} </tspan>)}
              </text>
              {prn && <g transform={`translate(0 76) scale(${seg(t, 40, 60, easeOut)})`}><rect x={-8} y={-36} width={16} height={52} rx={8} fill="#fff" stroke={P.red} strokeWidth={4} /><circle cy={22} r={14} fill={P.red} /><rect x={-3} y={-10} width={6} height={30} fill={P.red} /></g>}
            </g>
          );
        })()}

        {/* penanganan khusus: ikon besar datang, berdenyut dua kali, lalu tenang */}
        {special && tOf("special") >= 0 && (() => {
          const t = tOf("special"), s = settled ? 1 : spring({ frame: t, fps, config: { damping: 10, stiffness: 120 } });
          const pulse = 1 + Math.sin(seg(t, 30, 110) * Math.PI * 2) * 0.06;
          const cold = special.handling === "COLD_CHAIN";
          return (
            <g transform={`translate(400 290) scale(${s * pulse})`}>
              <circle r={150} fill={P.card} filter="url(#soft)" />
              {cold ? (
                <g stroke="#38BDF8" strokeWidth={14} strokeLinecap="round" fill="none" transform={`rotate(${seg(t, 0, 90, easeOut) * 60})`}>
                  {[0, 60, 120].map((a) => <g key={a} transform={`rotate(${a})`}><path d="M0 -90 V90" /><path d="M0 -60 l-22 -22 M0 -60 l22 -22 M0 60 l-22 22 M0 60 l22 22" /></g>)}
                </g>
              ) : (
                <g><path d="M0 -96 L96 70 H-96 Z" fill="#FDE68A" stroke={P.sun} strokeWidth={14} strokeLinejoin="round" /><path d="M0 -36 V20 M0 46 v2" stroke={P.ink} strokeWidth={16} strokeLinecap="round" /></g>
              )}
            </g>
          );
        })()}

        <Chapters kinds={kinds} index={index} f={f} />

        {/* resep lama (teks bebas SIMRS) */}
        {cur.kind === "text" && (
          <g transform="translate(400 300)">
            <rect x={-320} y={-150} width={640} height={300} rx={32} fill={P.card} filter="url(#soft)" />
            <foreignObject x={-290} y={-120} width={580} height={240}>
              <div style={{ font: `800 ${cur.caption.length <= 60 ? 40 : cur.caption.length <= 110 ? 34 : 28}px/1.3 'Atkinson Hyperlegible', system-ui, sans-serif`, color: P.ink, textAlign: "center", display: "flex", flexWrap: "wrap", alignItems: "center", alignContent: "center", justifyContent: "center", height: "100%", overflow: "hidden" }}>
                {cur.caption.split(/\s+/).map((w, i) => <span key={i} style={{ opacity: seg(local, 10 + i * 6, 24 + i * 6), marginRight: "0.28em", display: "inline-block", transform: `translateY(${(1 - seg(local, 10 + i * 6, 30 + i * 6, easeOut)) * 14}px)` }}>{w}</span>)}
              </div>
            </foreignObject>
          </g>
        )}
      </svg>

    </AbsoluteFill>
  );
}
