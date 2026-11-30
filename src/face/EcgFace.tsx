import { EMOJI } from "./expressions";
import { GLYPH, eyeOf, type GlyphEye, type GlyphMouth, type GlyphProps } from "./glyph";

/**
 * Mode `ecg`: satu garis detak jantung melintang layar; tiap mata = satu kompleks QRS, mulut = jejak pulsa.
 * Kedip = lonjakan mendatar sesaat. Batang penghapus menyapu kiri→kanan seperti monitor pasien.
 */
export const ECG_BG = "#08161B";
const LINE = "#A8F5EF", Y = 80;
/** Seberapa jauh kertas EKG & garis meluas di luar kanvas (kelipatan 60 agar kotak besar sejajar). */
const FAR = 480;

function eyeSeg(k: GlyphEye, cx: number, side: -1 | 1): string {
  const L = (x: number, y: number) => `L ${x} ${y}`;
  switch (k) {
    case "arc": return `${L(cx - 18, Y)} Q ${cx} ${Y - 50} ${cx + 18} ${Y}`;
    case "droop": return `${L(cx - 14, Y)} ${L(cx - 6 * side, Y - 4)} ${L(cx + 4 * side, Y + 26)} ${L(cx + 14, Y)}`;
    case "angry": return `${L(cx - 14, Y)} ${L(cx + 7 * side, Y - 40)} ${L(cx + 10 * side, Y + 12)} ${L(cx + 14, Y)}`;
    case "squint": return `${L(cx - 12, Y)} ${L(cx - 6, Y + 3)} ${L(cx, Y - 18)} ${L(cx + 6, Y + 7)} ${L(cx + 12, Y)}`;
    case "half": return `${L(cx - 12, Y)} ${L(cx, Y - 10)} ${L(cx + 12, Y)}`;
    case "closed": return `${L(cx - 12, Y)} ${L(cx + 12, Y)}`;
    case "heart": return `${L(cx - 18, Y)} Q ${cx - 18} ${Y - 30} ${cx} ${Y - 14} Q ${cx + 18} ${Y - 30} ${cx + 18} ${Y}`;
    case "odd": return side === 1
      ? `${L(cx - 15, Y)} ${L(cx - 9, Y - 9)} ${L(cx - 3, Y + 9)} ${L(cx + 3, Y - 9)} ${L(cx + 9, Y + 9)} ${L(cx + 15, Y)}`
      : eyeSeg("open", cx, side);
    case "wide": return `${L(cx - 14, Y)} ${L(cx - 7, Y + 8)} ${L(cx, Y - 52)} ${L(cx + 7, Y + 20)} ${L(cx + 14, Y)}`;
    default: return `${L(cx - 12, Y)} ${L(cx - 6, Y + 6)} ${L(cx, Y - 42)} ${L(cx + 6, Y + 16)} ${L(cx + 12, Y)}`;
  }
}

const MOUTH: Record<Exclude<GlyphMouth, "o">, string> = {
  smile: "M 100 126 Q 120 140 140 126",
  grin: "M 96 124 Q 120 146 144 124",
  frown: "M 98 134 Q 120 120 142 134",
  flat: "M 98 128 L 114 128 L 118 122 L 122 132 L 126 128 L 142 128",
  wave: "M 98 130 L 108 130 L 113 124 L 118 130 L 142 128",
  none: "",
};
/** Bicara: pulsa bergulir (pola diulang lalu digeser; klip menjaga lebar mulut). */
const TALK = (() => { let p = "M 86 128"; for (let x = 86; x < 170; x += 14) p += ` L ${x + 4} 128 L ${x + 7} 120 L ${x + 10} 136 L ${x + 12} 128 L ${x + 14} 128`; return p; })();

export function EcgFace({ expression, gaze = { x: 0, y: 0 }, blink, speaking, reducedMotion }: GlyphProps) {
  const talking = !!speaking && !reducedMotion && GLYPH[expression].mouth !== "none";
  const eye = eyeOf(expression, blink);
  const mouth = GLYPH[expression].mouth;
  const gx = gaze.x * 8;
  const d = `M ${-FAR} ${Y} ${eyeSeg(eye, 80 + gx, -1)} ${eyeSeg(eye, 160 + gx, 1)} L ${240 + FAR} ${Y}`;
  return (
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid meet" role="img" aria-label={EMOJI[expression]} data-mode="ecg" data-expression={expression}
      style={{ width: "100%", height: "100%", display: "block", overflow: "visible" }}>
      <defs>
        {/* area filter tetap (userSpaceOnUse): garis datar saat tidur punya bbox setinggi 0 dan akan hilang dengan area relatif */}
        <filter id="ecg-glow" filterUnits="userSpaceOnUse" x={-FAR} y={-FAR} width={240 + FAR * 2} height={160 + FAR * 2}><feGaussianBlur stdDeviation="2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <clipPath id="ecg-mouth"><rect x={92} y={110} width={56} height={34} /></clipPath>
        {/* kertas EKG sebagai pola: kotak kecil 12, kotak besar 60; menutup seluruh layar di luar kanvas */}
        <pattern id="ecg-grid" width={60} height={60} patternUnits="userSpaceOnUse">
          <path d="M 12 0 V 60 M 24 0 V 60 M 36 0 V 60 M 48 0 V 60 M 0 12 H 60 M 0 24 H 60 M 0 36 H 60 M 0 48 H 60" stroke="#16323A" strokeWidth={0.5} />
          <path d="M 0 0 V 60 M 0 0 H 60" stroke="#16323A" strokeWidth={1} />
        </pattern>
      </defs>
      <rect x={-FAR} y={-FAR} width={240 + FAR * 2} height={160 + FAR * 2} fill={ECG_BG} />
      <rect x={-FAR} y={-FAR} width={240 + FAR * 2} height={160 + FAR * 2} fill="url(#ecg-grid)" />
      <g filter="url(#ecg-glow)" fill="none" stroke={LINE} strokeWidth={3.2} strokeLinejoin="round" strokeLinecap="round">
        <path d={d} />
        {talking ? (
          <g clipPath="url(#ecg-mouth)">
            <path d={TALK} strokeWidth={3}>
              <animateTransform attributeName="transform" type="translate" from="0 0" to="-14 0" dur="0.5s" repeatCount="indefinite" />
            </path>
          </g>
        ) : mouth === "o" ? <circle cx={120} cy={128} r={7} strokeWidth={3} /> : mouth !== "none" && <path d={MOUTH[mouth]} strokeWidth={3} />}
      </g>
      {!reducedMotion && (
        <rect x={0} y={34} width={16} height={74} fill={ECG_BG} opacity={0.9}>
          <animate attributeName="x" from={-FAR} to={240 + FAR} dur="6s" repeatCount="indefinite" />
        </rect>
      )}
      <text x={12} y={150} fontFamily="ui-monospace, Menlo, monospace" fontSize={8} fill="#4F8F8B">II · 25 mm/s</text>
    </svg>
  );
}
