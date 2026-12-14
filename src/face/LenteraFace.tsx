import { useId } from "react";
import { EMOJI } from "./expressions";
import { eyeOf, mouthOf, useTalkFrame, type GlyphEye, type GlyphMouth, type GlyphProps } from "./glyph";

/**
 * Mode `lentera`: dua mata pil polos, tanpa pupil dan tanpa cahaya. Malam = mata krem di layar gelap
 * (tidak menyilaukan di bangsal yang diredupkan), pagi = mata tinta di layar krem.
 * Ekspresi memakai tabel glyph yang sama dengan LED/EKG/Geometri; kelopak = potongan (clip) sehingga latar apa pun tembus.
 * Mulut hanya muncul saat ekspresi membutuhkannya atau saat robot bicara.
 */
export const LENTERA = {
  night: { bg: "#0E1113", ink: "#F3EFE6" },
  day: { bg: "#F3EFE6", ink: "#1C2023" },
} as const;
const CY = 72, W = 20, H = 32;

function Eye({ k, cx, side, ink }: { k: GlyphEye; cx: number; side: -1 | 1; ink: string }) {
  const clip = `lt${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const pill = (w: number, h: number) => <rect x={cx - w / 2} y={CY - h / 2} width={w} height={h} rx={w / 2} fill={ink} />;
  switch (k) {
    case "wide": return pill(W + 4, H + 6);
    case "arc": return <path d={`M ${cx - 11} ${CY + 5} A 11 11 0 0 1 ${cx + 11} ${CY + 5}`} fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />;
    case "closed": return <rect x={cx - 12} y={CY + 2} width={24} height={5} rx={2.5} fill={ink} />;
    case "squint": return <path d={`M ${cx - 13} ${CY - 4} A 13 13 0 0 0 ${cx + 13} ${CY - 4} Z`} fill={ink} />;
    case "half": return <path d={`M ${cx - W / 2} ${CY} H ${cx + W / 2} V ${CY + H / 2 - W / 2} A ${W / 2} ${W / 2} 0 0 1 ${cx - W / 2} ${CY + H / 2 - W / 2} Z`} fill={ink} />;
    case "heart": return <path d={`M ${cx} ${CY + 14} L ${cx - 13} ${CY} A 7 7 0 0 1 ${cx} ${CY - 8} A 7 7 0 0 1 ${cx + 13} ${CY} Z`} fill={ink} />;
    case "odd": return side === 1 ? <rect x={cx - 12} y={CY + 2} width={24} height={5} rx={2.5} fill={ink} /> : pill(W, H);
    case "droop":
    case "angry": {
      // kelopak miring: sedih = sisi luar turun, marah = sisi dalam turun
      const outer = cx + side * 14, inner = cx - side * 14;
      const [yo, yi] = k === "droop" ? [CY - 2, CY - 14] : [CY - 14, CY - 2];
      return (
        <g clipPath={`url(#${clip})`}>
          <clipPath id={clip}><polygon points={`${outer},${yo} ${inner},${yi} ${inner},${CY + 20} ${outer},${CY + 20}`} /></clipPath>
          {pill(W, H)}
        </g>
      );
    }
  }
  return pill(W, H);
}

function Mouth({ m, ink }: { m: GlyphMouth; ink: string }) {
  switch (m) {
    case "grin": return <path d="M 109 108 A 11 11 0 0 0 131 108 Z" fill={ink} />;
    case "o": return <ellipse cx={120} cy={112} rx={5} ry={6} fill={ink} />;
    case "frown": return <path d="M 112 116 Q 120 109 128 116" fill="none" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />;
    case "wave": return <path d="M 110 112 q 5 -4 10 0 t 10 0" fill="none" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />;
    default: return null;
  }
}

export function LenteraFace({ expression, gaze = { x: 0, y: 0 }, blink, speaking, reducedMotion, night = true }: GlyphProps & { night?: boolean }) {
  const talk = useTalkFrame(!!speaking && !reducedMotion);
  const { ink } = night ? LENTERA.night : LENTERA.day;
  const eye = eyeOf(expression, blink);
  const raw = mouthOf(expression, talk, speaking && !reducedMotion);
  // diam: senyum/datar tidak digambar (wajah tenang); bicara: mulut membuka-menutup
  const mouth: GlyphMouth = speaking && !reducedMotion ? (talk ? "o" : "none") : raw === "smile" || raw === "flat" ? "none" : raw;
  const dx = gaze.x * 7, dy = gaze.y * 5;
  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]} data-mode="lentera" data-expression={expression}
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}>
      {/* skala 1.35 di sekitar titik tengah mata: wajah polos tanpa pupil perlu mata besar agar terbaca dari ranjang */}
      <g transform={`translate(120 ${CY}) scale(1.35) translate(-120 -${CY})`}>
        <g transform={`translate(${dx} ${dy})`}>
          <Eye k={eye} cx={100} side={-1} ink={ink} />
          <Eye k={eye} cx={140} side={1} ink={ink} />
        </g>
        <Mouth m={mouth} ink={ink} />
      </g>
    </svg>
  );
}
