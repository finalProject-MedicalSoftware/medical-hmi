import { EMOJI } from "./expressions";
import { eyeOf, mouthOf, useTalkFrame, type GlyphEye, type GlyphMouth, type GlyphProps } from "./glyph";

/**
 * Mode `geo`: bentuk dasar ala poster — lingkaran, setengah lingkaran, persegi — dua warna NEVO, tanpa gradasi/glow.
 * Ekspresi lahir dari potongan bentuk (kelopak = potongan warna latar), bukan dari garis lengkung.
 */
export const GEO_BG = "#D9E3E8";
const NAVY = "#1E3553", TEAL = "#2FA9A3", WHITE = "#EEF6F7", SHADE = "#C6D3DA", CY = 70, R = 27;

/** Potongan kelopak: menutup bagian atas mata dengan garis miring (tinggi di sisi luar/dalam). */
const lid = (cx: number, yOuter: number, yInner: number, side: -1 | 1) => {
  const xo = cx + side * 34, xi = cx - side * 34; // mata kiri (side -1): sisi luar = kiri
  return <polygon points={`${xo},${CY - 36} ${xi},${CY - 36} ${xi},${yInner} ${xo},${yOuter}`} fill={GEO_BG} />;
};

function Eye({ k, cx, side, gx, gy }: { k: GlyphEye; cx: number; side: -1 | 1; gx: number; gy: number }) {
  const pupil = <circle cx={cx + 7 + gx * 6} cy={CY - 7 + gy * 5} r={7.5} fill={WHITE} />;
  switch (k) {
    case "arc": return <path d={`M ${cx - R} ${CY + 8} A ${R} ${R} 0 0 1 ${cx + R} ${CY + 8} Z`} fill={NAVY} />;
    case "closed": return <rect x={cx - 26} y={CY + 2} width={52} height={9} fill={NAVY} />;
    case "squint": return <rect x={cx - 27} y={CY - 7} width={54} height={16} fill={NAVY} />;
    case "heart": return <path d={`M ${cx} ${CY + 24} L ${cx - 26} ${CY - 2} A 13 13 0 0 1 ${cx} ${CY - 16} A 13 13 0 0 1 ${cx + 26} ${CY - 2} Z`} fill={NAVY} />;
    case "odd": if (side === 1) return <rect x={cx - 20} y={CY - 20} width={40} height={40} fill={NAVY} transform={`rotate(14 ${cx} ${CY})`} />; break;
    case "wide": return <g><circle cx={cx} cy={CY} r={R + 4} fill={NAVY} /><circle cx={cx + gx * 6} cy={CY + gy * 5} r={6} fill={WHITE} /></g>;
    case "droop": return <g><circle cx={cx} cy={CY} r={R} fill={NAVY} />{lid(cx, CY - 2, CY - 22, side)}</g>;
    case "angry": return <g><circle cx={cx} cy={CY} r={R} fill={NAVY} />{lid(cx, CY - 22, CY - 2, side)}{pupil}</g>;
    case "half": return <g><circle cx={cx} cy={CY} r={R} fill={NAVY} /><rect x={cx - 34} y={CY - 36} width={68} height={36} fill={GEO_BG} /></g>;
  }
  return <g><circle cx={cx} cy={CY} r={R} fill={NAVY} />{pupil}</g>;
}

function Mouth({ m }: { m: GlyphMouth }) {
  switch (m) {
    case "smile": return <path d="M 102 116 A 18 18 0 0 0 138 116 Z" fill={TEAL} />;
    case "grin": return <path d="M 98 114 A 22 22 0 0 0 142 114 Z" fill={TEAL} />;
    case "frown": return <path d="M 104 134 A 16 16 0 0 1 136 134 Z" fill={TEAL} />;
    case "o": return <circle cx={120} cy={124} r={12} fill={TEAL} />;
    case "wave": return <rect x={104} y={122} width={34} height={9} fill={TEAL} transform="rotate(-10 121 126)" />;
    case "flat": return <rect x={98} y={122} width={44} height={9} fill={TEAL} />;
    default: return null;
  }
}

export function GeoFace({ expression, gaze = { x: 0, y: 0 }, blink, speaking, reducedMotion }: GlyphProps) {
  const talk = useTalkFrame(!!speaking && !reducedMotion);
  const eye = eyeOf(expression, blink), mouth = mouthOf(expression, talk, speaking && !reducedMotion);
  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]} data-mode="geo" data-expression={expression}
      style={{ width: "100%", height: "100%", display: "block" }}>
      <rect width={240} height={160} fill={GEO_BG} />
      <path d="M 0 160 L 0 128 A 32 32 0 0 1 32 160 Z" fill={SHADE} />
      <circle cx={222} cy={18} r={40} fill={SHADE} />
      <g fill={TEAL}><rect x={116} y={14} width={8} height={22} /><rect x={109} y={21} width={22} height={8} /></g>
      <Eye k={eye} cx={76} side={-1} gx={gaze.x} gy={gaze.y} />
      <Eye k={eye} cx={164} side={1} gx={gaze.x} gy={gaze.y} />
      <Mouth m={mouth} />
    </svg>
  );
}
