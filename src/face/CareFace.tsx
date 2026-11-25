import { motion, AnimatePresence, type Transition } from "framer-motion";
import { DUR, EASE, LOOP, SPRING } from "../motion";
import { EMOJI, type Expression } from "./expressions";
import { CARE, TINTS, eyePolygon, heartAt, type CareMouth } from "./careModel";
import { Accents } from "./EyesFace";
import { COLORS } from "./palette";

interface Props {
  nested?: boolean; expression: Expression; gaze?: { x: number; y: number }; blink?: boolean; browTwitch?: number; speaking?: boolean; reducedMotion?: boolean;
  /** Kedip sebelah: -1 kiri, 1 kanan. */
  wink?: -1 | 0 | 1;
}

const CX = 120, CY = 78;

function browD(cx: number, top: number, w: number, side: -1 | 1, b: { lift: number; tilt: number; arch: number }, extra: number): string {
  const y = top - 9 - b.lift - extra, bw = w / 2 + 5, t = b.tilt / 2;
  const yOuter = y - t, yInner = y + t;
  const [yl, yr] = side === -1 ? [yOuter, yInner] : [yInner, yOuter];
  return `M ${cx - bw} ${yl} Q ${cx} ${(yl + yr) / 2 - b.arch * 1.6} ${cx + bw} ${yr}`;
}

const MOUTH: Record<CareMouth, { d: string; fill?: boolean }> = {
  none: { d: "" },
  tiny: { d: "M 111 132 Q 120 138 129 132" },
  smile: { d: "M 104 130 Q 120 144 136 130" },
  grin: { d: "M 102 128 Q 120 150 138 128 Q 120 134 102 128 Z", fill: true },
  flat: { d: "M 108 134 L 132 134" },
  frown: { d: "M 106 138 Q 120 126 134 138" },
  o: { d: "M 114 132 a 6 7 0 1 0 12 0 a 6 7 0 1 0 -12 0", fill: true },
  wave: { d: "M 104 134 q 8 -8 16 0 t 16 0" },
};

/**
 * Mode `care` (default): mata pil + pupil, kelopak, alis dan mulut berbahasa gerak SERVO (spring kaku, snap),
 * iris berwarna menurut perasaan. Satu kedip = kedua mata. Mulut bergerak bertahap saat robot bicara.
 */
export function CareFace({ nested = false, expression, gaze = { x: 0, y: 0 }, blink = false, browTwitch = 0, speaking = false, reducedMotion = false, wink = 0 }: Props) {
  const p = CARE[expression];
  const t = TINTS[p.tint];
  const soft: Transition = reducedMotion ? { duration: DUR.snap } : SPRING.faceSoft;
  const servo: Transition = reducedMotion ? { duration: DUR.snap } : SPRING.faceServo;
  const look: Transition = reducedMotion ? { duration: DUR.snap } : SPRING.faceLook;
  const quick: Transition = { duration: DUR.blink, ease: EASE.out };
  const sweep = expression === "turning" && !reducedMotion;
  const gx = sweep ? 0 : gaze.x, gy = sweep ? 0 : gaze.y;
  const stop = { transition: "stop-color .45s" } as const;
  const talking = speaking && !reducedMotion && p.mouth !== "none";

  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]}
      data-mode="care" data-expression={expression} data-speaking={talking || undefined} {...(nested ? { width: 240, height: 160 } : {})} style={nested ? undefined : { width: "100%", height: "100%", display: "block" }}>
      <defs>
        <radialGradient id="care-body" cx="50%" cy="38%" r="75%">
          <stop offset="0%" stopColor={t.mid} style={stop} />
          <stop offset="100%" stopColor={t.edge} style={stop} />
        </radialGradient>
        <filter id="care-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect width={240} height={160} fill={COLORS.screen} />

      <motion.g animate={reducedMotion ? {} : expression === "sleeping" ? { y: [0, 3.5, 0], opacity: [0.6, 1, 0.6] } : { y: [0, -1.8, 0], opacity: 1 }} transition={{ duration: expression === "sleeping" ? LOOP.sleepBreathe : LOOP.breathe, repeat: Infinity, ease: EASE.inOut }}>
        <motion.g animate={{ x: sweep ? [-6, 6, -6] : gx * 4, y: sweep ? 0 : gy * 3 }} transition={sweep ? { duration: LOOP.sweep, repeat: Infinity, ease: EASE.inOut } : look}>
          {([-1, 1] as const).map((side) => {
            const cx = CX + side * (p.gap / 2), cy = CY + p.dy;
            const h = p.h * (side === 1 ? p.hR : 1);
            const shut = blink || wink === side;
            const cov = shut ? 1 : p.cov;
            const d = eyePolygon(cx, cy, p.w, h, side, cov, p.tilt, p.low);
            const px = cx + gx * p.w * 0.3, py = cy + gy * h * 0.2 + 2 - p.low * h * 0.2;
            const pr = p.w * 0.24 * p.pupil;
            const id = `care-clip-${side}`;
            return (
              <g key={side} filter="url(#care-glow)">
                <clipPath id={id}><motion.path initial={false} animate={{ d }} transition={shut ? quick : soft} /></clipPath>
                <motion.path data-part="eye" initial={false} animate={{ d }} transition={shut ? quick : soft} fill="url(#care-body)" />
                <g clipPath={`url(#${id})`}>
                  {p.heart ? (
                    <motion.path initial={false} animate={{ d: heartAt(px, py - 2, pr * 1.15) }} transition={look} fill="#5A0F33" />
                  ) : (
                    <>
                      <motion.circle initial={false} animate={{ cx: px, cy: py, r: pr + 2.2 }} transition={look} fill="none" stroke={t.ring} strokeWidth={1.6} opacity={0.55} />
                      <motion.circle initial={false} animate={{ cx: px, cy: py, r: pr }} transition={look} fill="#06202A" />
                    </>
                  )}
                  <motion.circle initial={false} animate={{ cx: px - pr * 0.38, cy: py - pr * 0.42, r: Math.max(2.4, pr * 0.3) }} transition={look} fill="#fff" />
                  <motion.circle initial={false} animate={{ cx: px + pr * 0.42, cy: py + pr * 0.45, r: Math.max(1.2, pr * 0.14) }} transition={look} fill="#fff" opacity={0.7} />
                </g>
                <motion.path initial={false} animate={{ opacity: p.lash ? 1 : 0 }} transition={quick}
                  d={`M ${cx - p.w / 2} ${cy} Q ${cx} ${cy + 13} ${cx + p.w / 2} ${cy}`} fill="none" stroke={t.mid} strokeWidth={5} strokeLinecap="round" />
                <motion.path initial={false} animate={{ d: browD(cx, cy - h / 2 + cov * h, p.w, side, p.brow, (side === 1 ? p.brow.lift2 ?? 0 : 0) + browTwitch + (blink ? -2 : 0)), opacity: p.brow.show }}
                  transition={servo} fill="none" stroke={t.ring} strokeWidth={5} strokeLinecap="round" />
              </g>
            );
          })}
        </motion.g>
        {(
          <AnimatePresence mode="wait">
            {p.mouth !== "none" && (
              <motion.path key={p.mouth} initial={{ opacity: 0, scaleY: 0.6 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0, scaleY: 0.6 }} transition={{ duration: DUR.mouth, ease: EASE.out }}
                style={{ transformOrigin: "120px 134px" }} d={MOUTH[p.mouth].d}
                fill={MOUTH[p.mouth].fill ? t.edge : "none"} stroke={t.mid} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
            )}
          </AnimatePresence>
        )}
      </motion.g>

      <Accents key={expression + String(reducedMotion)} accent={p.accent} reduced={reducedMotion} />
    </svg>
  );
}
