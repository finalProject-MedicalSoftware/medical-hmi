import { EMOJI } from "./expressions";
import { eyeOf, mouthOf, useTalkFrame, type GlyphEye, type GlyphMouth, type GlyphProps } from "./glyph";

/**
 * Mode `led`: papan 30×20 titik LED (seperti papan antrean rumah sakit). Titik mati tetap terlihat redup,
 * ekspresi = pola titik yang menyala. Kedip/bicara mengganti pola secara instan, seperti LED sungguhan.
 */
export const LED_BG = "#0C1A1D";
const ON = "#A8F5EF", COLS = 30, ROWS = 20, S = 8;
/** Seberapa jauh latar meluas di luar kanvas (kelipatan S agar pola titik tetap sejajar). */
const FAR = 480;

function eyeLit(k: GlyphEye, dx: number, dy: number, side: -1 | 1): boolean {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  switch (k) {
    case "wide": return ax <= 3 && ay <= 3 && !(ax === 3 && ay === 3);
    case "arc": return ax <= 3 && Math.abs(dy - (ax - 1.5)) < 0.76;
    case "droop": return ax <= 2 && dy <= 2 && dy >= -1 + side * dx * 0.6;
    case "angry": return ax <= 2 && dy <= 2 && dy >= -1 - side * dx * 0.6;
    case "squint": return ax <= 3 && (dy === 0 || dy === 1);
    case "half": return ax <= 2 && dy >= 0 && dy <= 2;
    case "closed": return ax <= 2 && dy === 1;
    case "odd": return side === 1 ? ax <= 2 && dy === 1 : ax <= 2 && ay <= 3 && !(ax === 2 && ay === 3);
    case "heart": return (dy === -2 && ax >= 1 && ax <= 2) || (dy === -1 && ax <= 3) || (dy === 0 && ax <= 3) || (dy === 1 && ax <= 2) || (dy === 2 && ax <= 1) || (dy === 3 && ax === 0);
    default: return ax <= 2 && ay <= 3 && !(ax === 2 && ay === 3);
  }
}

function mouthLit(m: GlyphMouth, dx: number, dy: number): boolean {
  const ax = Math.abs(dx);
  switch (m) {
    case "smile": return ax <= 2.5 && Math.abs(dy - (0.7 - (dx * dx) / 8)) < 0.6;
    case "grin": return ax <= 3.5 && Math.abs(dy - (1 - (dx * dx) / 8)) < 0.6;
    case "frown": return ax <= 3.5 && Math.abs(dy - ((dx * dx) / 8 - 0.5)) < 0.6;
    case "o": return ax <= 1.5 && Math.abs(dy) <= 1 && !(ax > 1 && Math.abs(dy) === 1);
    case "wave": return ax <= 3.5 && dy === (Math.floor(dx + 0.5) % 2 === 0 ? 0 : 1);
    case "flat": return ax <= 2.5 && dy === 0;
    default: return false;
  }
}

export function LedFace({ expression, gaze = { x: 0, y: 0 }, blink, speaking, reducedMotion }: GlyphProps) {
  const talk = useTalkFrame(!!speaking && !reducedMotion);
  const eye = eyeOf(expression, blink), mouth = mouthOf(expression, talk, speaking && !reducedMotion);
  const gx = Math.round(gaze.x * 2), gy = Math.round(gaze.y);
  const lit = [];
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const on = ([[9, -1], [20, 1]] as const).some(([cx, side]) => eyeLit(eye, i - cx - gx, j - 8 - gy, side)) || mouthLit(mouth, i - 14.5, j - 15);
    if (on) lit.push(<circle key={`${i}-${j}`} cx={i * S + 4} cy={j * S + 4} r={2.9} fill={ON} />);
  }
  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]} data-mode="led" data-expression={expression}
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}>
      <defs>
        <filter id="led-glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        {/* titik mati sebagai pola: menutup seluruh layar (di luar kanvas 240×160) dengan satu elemen */}
        <pattern id="led-dot" width={S} height={S} patternUnits="userSpaceOnUse"><circle cx={4} cy={4} r={2.9} fill={ON} opacity={0.07} /></pattern>
      </defs>
      <rect x={-FAR} y={-FAR} width={240 + FAR * 2} height={160 + FAR * 2} fill={LED_BG} />
      <rect x={-FAR} y={-FAR} width={240 + FAR * 2} height={160 + FAR * 2} fill="url(#led-dot)" />
      <g filter="url(#led-glow)">{lit}</g>
    </svg>
  );
}
