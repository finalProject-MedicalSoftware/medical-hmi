import { motion, type Transition } from "framer-motion";
import { EMOJI_PARAMS } from "./emojiModel";
import { EMOJI, type Expression } from "./expressions";
import { COLORS } from "./palette";

/**
 * Mode `emoji`: wajah bulat ekspresif (set emoji lengkap). Memakai parameter ekspresi yang
 * sama dengan mode `eyes` (lidTop, mouthCurve, ...) supaya state tetap konsisten antar-mode.
 */

const YELLOW = "#FFD34D", INK = "#2B2118", CHEEK = "#FF8A6B";
const CX = 800, CY = 500, R = 380;

interface Props { expression: Expression; gaze?: { x: number; y: number }; blink?: boolean; reducedMotion?: boolean }

function mouthPath(curve: number, open: number) {
  const w = 190, y = 640, dy = curve * 90;
  const left = `${CX - w} ${y}`, right = `${CX + w} ${y}`;
  if (open > 0.5 && Math.abs(curve) < 0.2) {
    // Terkejut: mulut "O" bulat
    const ry = 40 + open * 55;
    return `M ${CX - 70} ${y + 30} A 70 ${ry} 0 1 0 ${CX + 70} ${y + 30} A 70 ${ry} 0 1 0 ${CX - 70} ${y + 30} Z`;
  }
  if (open > 0.05) {
    const depth = 40 + open * 150;
    return `M ${left} Q ${CX} ${y + dy + depth * 0.4} ${right} Q ${CX} ${y + depth + Math.max(dy, 0)} ${left} Z`;
  }
  return `M ${left} Q ${CX} ${y + dy * 2} ${right}`;
}

export function EmojiFace({ expression, gaze = { x: 0, y: 0 }, blink = false, reducedMotion = false }: Props) {
  const p = EMOJI_PARAMS[expression];
  const spring: Transition = reducedMotion ? { duration: 0.15 } : { type: "spring", stiffness: 170, damping: 20 };
  const closed = blink || p.lidTop >= 0.9;
  const happyEyes = p.lidBottom >= 0.3 && !closed;
  const eyeRy = Math.max(8, 70 * (1 - p.lidTop) * (p.eyeH / 380));
  const eyeX = (side: -1 | 1) => CX + side * 150 + gaze.x * 26;
  const eyeY = 430 + gaze.y * 18;
  const heartEyes = expression === "love";
  const angry = expression === "angry";

  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]}
      data-mode="emoji" data-expression={expression} style={{ width: "100%", height: "100%", display: "block" }}>
      <rect width={1600} height={1000} fill={COLORS.screen} />
      <motion.circle cx={CX} cy={CY} r={R} initial={false} animate={{ fill: angry ? "#FF7A4D" : YELLOW }} transition={{ duration: 0.4 }} />
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="#E7B52F" strokeWidth={10} />
      {([-1, 1] as const).map((side) => {
        const x = eyeX(side);
        return (
          <g key={side}>
            {heartEyes ? (
              <path d={`M ${x} ${eyeY + 60} C ${x - 70} ${eyeY} ${x - 70} ${eyeY - 60} ${x} ${eyeY - 25} C ${x + 70} ${eyeY - 60} ${x + 70} ${eyeY} ${x} ${eyeY + 60} Z`} fill={COLORS.red} />
            ) : closed ? (
              <path d={`M ${x - 55} ${eyeY} Q ${x} ${eyeY + 38} ${x + 55} ${eyeY}`} fill="none" stroke={INK} strokeWidth={16} strokeLinecap="round" />
            ) : happyEyes ? (
              <path d={`M ${x - 55} ${eyeY + 22} Q ${x} ${eyeY - 50} ${x + 55} ${eyeY + 22}`} fill="none" stroke={INK} strokeWidth={16} strokeLinecap="round" />
            ) : (
              <motion.ellipse cx={x} cy={eyeY} rx={52} initial={false} animate={{ ry: eyeRy }} transition={spring} fill={INK} />
            )}
            {p.browShow > 0.5 && !heartEyes && (
              <motion.path initial={false} stroke={INK} strokeWidth={16} strokeLinecap="round" fill="none"
                animate={{ d: `M ${x - 60} ${eyeY - p.browY - 25 + (side === -1 ? -p.browTilt : p.browTilt) / 2.5} L ${x + 60} ${eyeY - p.browY - 25 + (side === -1 ? p.browTilt : -p.browTilt) / 2.5}` }}
                transition={spring} />
            )}
          </g>
        );
      })}
      <motion.path initial={false} animate={{ d: mouthPath(p.mouthCurve, p.mouthOpen) }} transition={spring}
        fill={p.mouthOpen > 0.05 ? INK : "none"} stroke={INK} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
      {(expression === "happy" || expression === "love" || expression === "greeting") && (
        <>
          <circle cx={CX - 270} cy={560} r={46} fill={CHEEK} opacity={0.55} />
          <circle cx={CX + 270} cy={560} r={46} fill={CHEEK} opacity={0.55} />
        </>
      )}
      {expression === "sad" && <motion.path d={`M ${CX - 150} ${eyeY + 70} q -22 70 0 100 q 22 -30 0 -100 Z`} fill="#7DD3FC" animate={{ y: [0, 40, 0], opacity: [1, 0.2, 1] }} transition={{ duration: 2, repeat: Infinity }} />}
      {expression === "tired" && [-1, 1].map((s) => <path key={s} d={`M ${eyeX(s as -1 | 1) - 50} ${eyeY + 70} q 50 24 100 0`} fill="none" stroke="#C99A1E" strokeWidth={10} strokeLinecap="round" />)}
      {expression === "sleeping" && (
        <motion.g fill={COLORS.cyan} fontFamily="system-ui, sans-serif" fontWeight={700} animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 3, repeat: Infinity }}>
          <text x={1240} y={300} fontSize={110}>Z</text><text x={1350} y={210} fontSize={76}>z</text>
        </motion.g>
      )}
      {expression === "confused" && <text x={1260} y={250} fontSize={170} fontWeight={800} fill={COLORS.cyan} fontFamily="system-ui, sans-serif">?</text>}
      {expression === "concerned" && <path d={`M ${CX + 300} 330 q 24 56 0 84 q -24 -28 0 -84 Z`} fill="#7DD3FC" />}
    </svg>
  );
}
