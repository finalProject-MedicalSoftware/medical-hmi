import { motion, AnimatePresence, type Transition } from "framer-motion";
import { EXPRESSIONS, EMOJI, type Expression, type FaceParams } from "./expressions";
import { COLORS } from "./palette";

/** Mode `eyes`: mata persegi membulat putih + kelopak + alis merah, seperti layar kepala robot. */

const VB_W = 1600, VB_H = 1000, CX = 800, CY = 470, GAP = 260;
const GAZE_X = 90, GAZE_Y = 60;

interface Props {
  expression: Expression;
  gaze?: { x: number; y: number };
  blink?: boolean;
  reducedMotion?: boolean;
}

function eyeGeometry(p: FaceParams, side: -1 | 1, gaze: { x: number; y: number }) {
  const cx = CX + side * (GAP / 2 + p.eyeW / 2) + gaze.x * GAZE_X;
  const cy = CY + gaze.y * GAZE_Y;
  return { x: cx - p.eyeW / 2, y: cy - p.eyeH / 2, w: p.eyeW, h: p.eyeH, cx, cy };
}

/** Kelopak atas: tepi bawahnya miring (+slant = sudut dalam turun). Mata kiri: sudut dalam di kanan. */
function upperLid(g: ReturnType<typeof eyeGeometry>, p: FaceParams, side: -1 | 1, closed: boolean) {
  const amount = closed ? 1 : p.lidTop;
  const edge = g.y + amount * g.h;
  const half = closed ? 0 : p.lidSlant / 2;
  const innerY = edge + half, outerY = edge - half;
  const [yL, yR] = side === -1 ? [outerY, innerY] : [innerY, outerY];
  const xL = g.x - 12, xR = g.x + g.w + 12, top = g.y - 260;
  return `M ${xL} ${top} L ${xR} ${top} L ${xR} ${yR} L ${xL} ${yL} Z`;
}

/** Kelopak bawah melengkung ke atas: membuat mata "tersenyum" (^^). */
function lowerLid(g: ReturnType<typeof eyeGeometry>, p: FaceParams) {
  const edge = g.y + g.h - p.lidBottom * g.h * 0.55;
  const lift = p.lidBottom * g.h * 0.9;
  const xL = g.x - 12, xR = g.x + g.w + 12, bottom = g.y + g.h + 260;
  return `M ${xL} ${bottom} L ${xL} ${edge} Q ${g.cx} ${edge - lift} ${xR} ${edge} L ${xR} ${bottom} Z`;
}

function brow(g: ReturnType<typeof eyeGeometry>, p: FaceParams, side: -1 | 1) {
  const y = g.y - p.browY;
  const inner = y + p.browTilt / 2, outer = y - p.browTilt / 2;
  const [yL, yR] = side === -1 ? [outer, inner] : [inner, outer];
  return `M ${g.x + 20} ${yL} L ${g.x + g.w - 20} ${yR}`;
}

function Extras({ expression }: { expression: Expression }) {
  const common = { initial: { opacity: 0, scale: 0.8 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.8 } };
  switch (expression) {
    case "sleeping":
      return (
        <motion.g key="zzz" {...common} fill={COLORS.cyan} fontFamily="system-ui, sans-serif" fontWeight={700}>
          <motion.text x={1230} y={300} fontSize={90} animate={{ y: [300, 260, 300], opacity: [0.4, 1, 0.4] }} transition={{ duration: 3, repeat: Infinity }}>Z</motion.text>
          <motion.text x={1320} y={220} fontSize={64} animate={{ y: [220, 185, 220], opacity: [0.3, 0.9, 0.3] }} transition={{ duration: 3, repeat: Infinity, delay: 0.6 }}>z</motion.text>
        </motion.g>
      );
    case "confused":
      return <motion.text key="q" {...common} x={1270} y={260} fontSize={150} fontWeight={800} fill={COLORS.cyan} fontFamily="system-ui, sans-serif">?</motion.text>;
    case "calling":
      return (
        <motion.circle key="ring" {...common} cx={CX} cy={850} r={40} fill="none" stroke={COLORS.cyan} strokeWidth={10}
          animate={{ r: [40, 90], opacity: [0.9, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />
      );
    case "turning":
      return (
        <motion.g key="turn" {...common}>
          <motion.g animate={{ rotate: 360 }} transition={{ duration: 1.8, repeat: Infinity, ease: "linear" }} style={{ transformOrigin: "800px 860px" }}>
            <path d="M 700 860 A 100 100 0 0 1 900 860" fill="none" stroke={COLORS.red} strokeWidth={16} strokeLinecap="round" />
            <path d="M 880 830 L 905 868 L 862 868 Z" fill={COLORS.red} />
          </motion.g>
        </motion.g>
      );
    case "love":
      return (
        <motion.path key="heart" {...common} d="M 800 900 C 760 860 700 860 700 810 C 700 770 760 760 800 800 C 840 760 900 770 900 810 C 900 860 840 860 800 900 Z"
          fill={COLORS.red} animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1.1, repeat: Infinity }} style={{ transformOrigin: "800px 830px" }} />
      );
    default:
      return null;
  }
}

export function EyesFace({ expression, gaze = { x: 0, y: 0 }, blink = false, reducedMotion = false }: Props) {
  const p = EXPRESSIONS[expression];
  const spring: Transition = reducedMotion ? { duration: 0.15 } : { type: "spring", stiffness: 170, damping: 20, mass: 0.9 };
  const lidT: Transition = blink ? { duration: 0.07 } : spring;
  const accent = p.accent === "none" ? COLORS.muted : p.accent === "red" ? COLORS.red : COLORS.cyan;

  return (
    <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]}
      data-mode="eyes" data-expression={expression} style={{ width: "100%", height: "100%", display: "block" }}>
      <rect width={VB_W} height={VB_H} fill={COLORS.screen} />
      {/* Lampu samping (seperti "telinga" robot) mengikuti aksen ekspresi */}
      {[-1, 1].map((s) => (
        <motion.rect key={s} x={s === -1 ? 40 : VB_W - 64} y={380} width={24} height={180} rx={12}
          animate={{ fill: accent, opacity: p.accent === "none" ? 0.35 : 0.9 }} transition={{ duration: 0.4 }} />
      ))}
      {([-1, 1] as const).map((side) => {
        const g = eyeGeometry(p, side, gaze);
        return (
          <g key={side}>
            <motion.rect data-part="eye" initial={false} animate={{ x: g.x, y: g.y, width: g.w, height: g.h, rx: p.eyeR }} transition={spring} fill={COLORS.eye} />
            <motion.path initial={false} animate={{ d: lowerLid(g, p) }} transition={spring} fill={COLORS.screen} />
            <motion.path initial={false} animate={{ d: upperLid(g, p, side, blink) }} transition={lidT} fill={COLORS.screen} />
            {expression === "sleeping" && (
              <path d={`M ${g.cx - g.w / 2} ${g.cy + 40} Q ${g.cx} ${g.cy + 110} ${g.cx + g.w / 2} ${g.cy + 40}`} fill="none" stroke={COLORS.eye} strokeWidth={22} strokeLinecap="round" />
            )}
            <motion.path initial={false} animate={{ d: brow(g, p, side), opacity: p.browShow }} transition={spring}
              stroke={COLORS.red} strokeWidth={34} strokeLinecap="round" fill="none" />
          </g>
        );
      })}
      <AnimatePresence>{!reducedMotion && <Extras key={expression} expression={expression} />}</AnimatePresence>
    </svg>
  );
}
