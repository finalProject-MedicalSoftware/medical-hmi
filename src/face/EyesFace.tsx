import { motion, AnimatePresence, type TargetAndTransition, type Transition } from "framer-motion";
import { EXPRESSIONS, EMOJI, type Accent, type Expression, type FaceParams, type Mouth } from "./expressions";
import { COLORS } from "./palette";

/**
 * Mode `eyes`: mata pil berpendar + alis melengkung (bahasa visual NEVO).
 * Kedip = mata memipih (squash), alis ikut turun sedikit; pandangan menggeser mata dan kilau.
 */

const CX = 120, CY = 78;

interface Props {
  expression: Expression;
  gaze?: { x: number; y: number };
  blink?: boolean;
  reducedMotion?: boolean;
}

type Side = -1 | 1;

function eyeH(p: FaceParams, side: Side, blink: boolean): number {
  const full = p.h * (side === 1 ? p.hR : 1);
  return Math.max(3, blink || p.closed ? 3 : full);
}

/** Pil dengan tepi atas miring/melengkung; selalu struktur perintah sama supaya dapat di-tween. */
function pillPath(cx: number, cy: number, p: FaceParams, side: Side, h: number): string {
  const w = p.w, xL = cx - w / 2, xR = cx + w / 2;
  const top = cy - h / 2, bot = cy + h / 2;
  const rT = Math.min(p.rTop, w / 2, h / 2), rB = Math.min(w / 2, h / 2);
  const s = p.slant / 2;
  const tl = top + (side === -1 ? -s : s), tr = top + (side === -1 ? s : -s);
  const k = rT / w;
  const mid = (tl + tr) / 2 - p.arch;
  return [
    `M ${xL} ${tl + rT}`,
    `Q ${xL} ${tl} ${xL + rT} ${tl + (tr - tl) * k}`,
    `Q ${cx} ${mid} ${xR - rT} ${tr - (tr - tl) * k}`,
    `Q ${xR} ${tr} ${xR} ${tr + rT}`,
    `L ${xR} ${bot - rB}`,
    `Q ${xR} ${bot} ${xR - rB} ${bot}`,
    `L ${xL + rB} ${bot}`,
    `Q ${xL} ${bot} ${xL} ${bot - rB}`,
    "Z",
  ].join(" ");
}

const arcPath = (cx: number, cy: number, w: number) => `M ${cx - w / 2 - 4} ${cy + 12} Q ${cx} ${cy - 26} ${cx + w / 2 + 4} ${cy + 12}`;
const heartPath = (cx: number, cy: number) =>
  `M ${cx} ${cy + 24} C ${cx - 38} ${cy} ${cx - 22} ${cy - 32} ${cx} ${cy - 11} C ${cx + 22} ${cy - 32} ${cx + 38} ${cy} ${cx} ${cy + 24} Z`;

function browPath(cx: number, cy: number, p: FaceParams, side: Side, h: number, blink: boolean): string {
  const y = cy - h / 2 - p.brow.y + (blink ? 2 : 0);
  const x1 = cx - p.w / 2 - 3, x2 = cx + p.w / 2 + 3;
  const t = p.brow.tilt / 2;
  const [y1, y2] = side === -1 ? [y - t, y + t] : [y + t, y - t];
  return `M ${x1} ${y1} Q ${cx} ${(y1 + y2) / 2 - p.brow.arch * 1.6} ${x2} ${y2}`;
}

const MOUTH: Record<Mouth, string> = {
  none: "M 112 132 L 128 132",
  flat: "M 108 132 L 132 132",
  wave: "M 104 133 q 8 -8 16 0 t 16 0",
  o: "M 114 130 a 6 6 0 1 0 12 0 a 6 6 0 1 0 -12 0",
  frown: "M 106 136 Q 120 124 134 136",
};

export function Accents({ accent, reduced }: { accent: Accent; reduced: boolean }) {
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };
  const loop = (a: TargetAndTransition, d = 2.4, extra: Transition = {}): { animate: TargetAndTransition; transition: Transition } =>
    reduced ? { animate: {}, transition: {} } : { animate: a, transition: { duration: d, repeat: Infinity, ease: "easeInOut", ...extra } };
  switch (accent) {
    case "blush":
      return (
        <motion.g key="blush" {...fade}>
          <motion.ellipse cx={60} cy={118} rx={13} ry={6} fill={COLORS.red} {...loop({ opacity: [0.35, 0.65, 0.35] })} />
          <motion.ellipse cx={180} cy={118} rx={13} ry={6} fill={COLORS.red} {...loop({ opacity: [0.35, 0.65, 0.35] })} />
        </motion.g>
      );
    case "tear":
      return <motion.path key="tear" {...fade} d="M70 118 Q61 131 70 137 Q79 131 70 118 Z" fill={COLORS.blue} {...loop({ y: [0, 10, 0], opacity: [0.4, 1, 0.4] }, 2.2)} />;
    case "sweat":
      return <motion.path key="sweat" {...fade} d="M196 22 Q187 35 196 41 Q205 35 196 22 Z" fill={COLORS.blue} {...loop({ y: [0, 6, 0], opacity: [0.4, 1, 0.4] }, 2.2)} />;
    case "zzz":
      return (
        <motion.g key="zzz" {...fade} fill="none" stroke={COLORS.eye} strokeLinecap="round" strokeLinejoin="round">
          <motion.path d="M186 40 h12 l-12 13 h12" strokeWidth={4} {...loop({ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }, 3)} />
          <motion.path d="M202 18 h16 l-16 17 h16" strokeWidth={5} {...loop({ y: [0, -6, 0], opacity: [0.3, 1, 0.3] }, 3)} />
        </motion.g>
      );
    case "question":
      return (
        <motion.g key="q" {...fade} stroke={COLORS.amber} strokeWidth={5} strokeLinecap="round" fill="none">
          <path d="M194 26 A10 10 0 1 1 206 36 L206 42" />
          <circle cx={206} cy={52} r={3.5} fill={COLORS.amber} stroke="none" />
        </motion.g>
      );
    case "ring":
      return <motion.circle key="ring" {...fade} cx={120} cy={144} r={6} fill="none" stroke={COLORS.cyan} strokeWidth={2.5} {...(reduced ? {} : { animate: { r: [6, 15], opacity: [0.9, 0] }, transition: { duration: 1.4, repeat: Infinity } })} />;
    case "turn":
      return (
        <motion.g key="turn" {...fade} fill="none" stroke={COLORS.red} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round">
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <motion.path d={`M ${16 + i * 7} 70 l -6 10 l 6 10`} {...loop({ opacity: [0.15, 1, 0.15] }, 1.5, { delay: i * 0.25 })} />
              <motion.path d={`M ${224 - i * 7} 70 l 6 10 l -6 10`} {...loop({ opacity: [0.15, 1, 0.15] }, 1.5, { delay: i * 0.25 })} />
            </g>
          ))}
        </motion.g>
      );
    case "anger":
      return <motion.path key="anger" {...fade} d="M198 20 Q203 28 195 31 M214 20 Q209 28 217 31 M198 46 Q203 38 195 35 M214 46 Q209 38 217 35" fill="none" stroke={COLORS.red} strokeWidth={4} strokeLinecap="round" {...loop({ opacity: [0.5, 1, 0.5] }, 1.2)} />;
    case "sparkle":
      return <motion.path key="sp" {...fade} d="M200 22 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" fill={COLORS.amber} {...loop({ scale: [1, 1.25, 1], opacity: [0.6, 1, 0.6] }, 1.6)} style={{ transformOrigin: "200px 33px" }} />;
    default:
      return null;
  }
}

export function EyesFace({ expression, gaze = { x: 0, y: 0 }, blink = false, reducedMotion = false }: Props) {
  const p = EXPRESSIONS[expression];
  const spring: Transition = reducedMotion ? { duration: 0.12 } : { type: "spring", stiffness: 220, damping: 21, mass: 0.8 };
  const quick: Transition = { duration: blink ? 0.07 : 0.14, ease: "easeOut" };
  const gx = gaze.x * 7, gy = gaze.y * 5;

  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]}
      data-mode="eyes" data-expression={expression} style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <filter id="eye-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect width={240} height={160} fill={COLORS.screen} />

      <motion.g animate={reducedMotion ? {} : { y: [0, -1.6, 0] }} transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}>
        <motion.g filter="url(#eye-glow)" style={{ transform: `translate(${expression === "turning" ? 0 : gx}px, ${expression === "turning" ? 0 : gy}px)`, transition: "transform 220ms ease-out" }}
          {...(expression === "turning" && !reducedMotion ? { animate: { x: [-7, 7, -7] }, transition: { duration: 2.6, repeat: Infinity, ease: "easeInOut" } } : {})}>
          {([-1, 1] as const).map((side) => {
            const cx = CX + side * (p.gap / 2), cy = CY + p.dy;
            const h = eyeH(p, side, blink);
            return (
              <g key={side}>
                <motion.path data-part="eye" initial={false} animate={{ d: pillPath(cx, cy, p, side, h), opacity: p.kind === "pill" ? 1 : 0 }} transition={blink ? quick : spring} fill={COLORS.eye} />
                {p.kind === "pill" && !blink && !p.closed && (
                  <ellipse cx={cx - p.w * 0.17 + gaze.x * 1.5} cy={cy - h / 2 + 9 + gaze.y} rx={3} ry={5} fill="#fff" opacity={0.95} />
                )}
                <motion.path initial={false} animate={{ opacity: p.kind === "arc" ? 1 : 0 }} transition={quick} d={arcPath(cx, cy, p.w)} fill="none" stroke={COLORS.eye} strokeWidth={10} strokeLinecap="round" />
                <motion.path initial={false} animate={{ opacity: p.kind === "heart" ? 1 : 0 }} transition={quick} d={heartPath(cx, cy)} fill={COLORS.red} stroke={COLORS.red} strokeWidth={5} strokeLinejoin="round" />
                <motion.path initial={false} animate={{ d: browPath(cx, cy, p, side, h, blink), opacity: p.brow.show }} transition={spring}
                  fill="none" stroke={COLORS.eye} strokeWidth={5.5} strokeLinecap="round" />
              </g>
            );
          })}
        </motion.g>
        <AnimatePresence mode="wait">
          {p.mouth !== "none" && (
            <motion.path key={p.mouth} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} d={MOUTH[p.mouth]}
              fill="none" stroke={COLORS.eye} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          )}
        </AnimatePresence>
      </motion.g>

      {/* Tanpa AnimatePresence: animasi exit + pengulangan tak berujung tidak pernah selesai, elemen lama menempel. */}
      <Accents key={expression + String(reducedMotion)} accent={p.accent} reduced={reducedMotion} />
    </svg>
  );
}
