import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { CareFace } from "./CareFace";
import { EyesFace } from "./EyesFace";
import { LedFace, LED_BG } from "./LedFace";
import { EcgFace, ECG_BG } from "./EcgFace";
import { GeoFace, GEO_BG } from "./GeoFace";
import { LenteraFace, LENTERA } from "./LenteraFace";
import { useIdleLife } from "./useIdleLife";
import type { Expression } from "./expressions";
import { Icon } from "../ui/Icon";
import { DUR, EASE, SPRING } from "../motion";
import type { Cue } from "../audio/sfx";

export type FaceMode = "care" | "eyes" | "led" | "ecg" | "geo" | "lentera";
export const FACE_MODES: { id: FaceMode; label: string }[] = [
  { id: "care", label: "Care (default)" },
  { id: "eyes", label: "Klasik NEVO" },
  { id: "led", label: "Matriks LED" },
  { id: "ecg", label: "Garis EKG" },
  { id: "geo", label: "Geometri" },
  { id: "lentera", label: "Lentera (pagi/malam)" },
];
export const isFaceMode = (v: unknown): v is FaceMode => FACE_MODES.some((m) => m.id === v);
/** Latar pembungkus mengikuti layar wajah supaya sisa letterbox tidak tampak sebagai kotak lain. */
const MODE_BG: Partial<Record<FaceMode, string>> = { led: LED_BG, ecg: ECG_BG, geo: GEO_BG };

export interface FaceProps {
  mode: FaceMode;
  expression: Expression;
  /** Arah pandang (-1..1) dari kamera/pointer; kosong = melayang sendiri. */
  gaze?: { x: number; y: number };
  reducedMotion?: boolean;
  /** Rata-rata detik antar kedip (acak). */
  blinkEverySec?: number;
  /** Robot sedang bicara. Care/Klasik: mulut tetap mengikuti ekspresi; LED/EKG/Geometri: mulut bergerak. */
  speaking?: boolean;
  /** Matikan reaksi sentuh (mis. pratinjau kecil). */
  interactive?: boolean;
  /** Bunyi reaksi sentuh (boop, jatuh hati, pusing, terbangun). */
  onCue?: (cue: Cue) => void;
  /** Suasana malam (mode Lentera: mata krem di layar gelap; pagi: mata tinta di layar krem). */
  night?: boolean;
  /** Tanpa latar sendiri (Lentera di atas layar warna Bersiap/Memetakan). */
  plain?: boolean;
}

/** Ekspresi yang boleh "diganggu" reaksi sentuh; adegan penting (putar, panggilan, sedih) tidak ditimpa. */
const PLAYFUL = new Set<Expression>(["neutral", "friendly", "greeting", "eager", "happy", "waiting", "love", "sleeping", "focused", "confused", "tired"]);

type Burst = { id: number; x: number; y: number; kind: "spark" | "heart" };

/**
 * Pemilih mode + lapisan interaksi:
 * ketuk = "boop" (squash, mata ^^, percikan) · ketuk cepat ≥3x = jatuh hati · ≥6x = pusing · elus (geser sambil tekan) = senang + hati.
 * Tidur: ketuk membangunkan sesaat (kaget) lalu kembali tidur.
 */
export function Face({ mode, expression, gaze, reducedMotion = false, blinkEverySec, speaking = false, interactive = true, onCue, night = true, plain = false }: FaceProps) {
  const alive = !reducedMotion && expression !== "sleeping";
  const idle = useIdleLife(alive, blinkEverySec);
  const [reaction, setReaction] = useState<Expression | null>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const squash = useAnimationControls();
  const taps = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const stroke = useRef<{ x: number; y: number; dist: number; down: boolean; lastHeart: number }>({ x: 0, y: 0, dist: 0, down: false, lastHeart: 0 });
  const box = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);
  const canPlay = interactive && !reducedMotion && PLAYFUL.has(expression);

  const react = (e: Expression, ms: number) => {
    setReaction(e);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setReaction(null), ms);
  };
  const local = (ev: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    return r ? { x: ev.clientX - r.left, y: ev.clientY - r.top } : { x: 0, y: 0 };
  };
  const spawn = (x: number, y: number, kind: Burst["kind"], n: number) => {
    const add = Array.from({ length: n }, () => ({ id: ++seq.current, x, y, kind }));
    setBursts((b) => [...b.slice(-24), ...add]);
    setTimeout(() => setBursts((b) => b.filter((p) => !add.includes(p))), 1400);
  };

  const onDown = (ev: PointerEvent) => {
    if (!canPlay) return;
    const p = local(ev);
    stroke.current = { ...p, dist: 0, down: true, lastHeart: 0 };
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 1600), now];
    const n = taps.current.length;
    void squash.start({ scaleX: [1, 1.1, 0.96, 1.02, 1], scaleY: [1, 0.86, 1.05, 0.99, 1], transition: { duration: DUR.tap, ease: EASE.out } });
    if (expression === "sleeping") { react("surprised", 1300); spawn(p.x, p.y, "spark", 6); onCue?.("wake"); return; }
    if (n >= 6) { react("confused", 1800); spawn(p.x, p.y, "spark", 10); taps.current = []; onCue?.("dizzy"); }
    else if (n >= 3) { react("love", 1800); spawn(p.x, p.y, "heart", 5); if (n === 3) onCue?.("love"); }
    else { react("happy", 1300); spawn(p.x, p.y, "spark", 7); onCue?.("boop"); }
  };
  const onMove = (ev: PointerEvent) => {
    const s = stroke.current;
    if (!canPlay || !s.down) return;
    const p = local(ev);
    s.dist += Math.hypot(p.x - s.x, p.y - s.y);
    s.x = p.x; s.y = p.y;
    // elus: setelah ~120px geser, hati keluar berkala dan wajah meleleh senang
    if (s.dist > 120) {
      if (reaction !== "love") onCue?.("love");
      react("love", 1500);
      const now = performance.now();
      if (now - s.lastHeart > 220) { s.lastHeart = now; spawn(p.x, p.y, "heart", 1); }
    }
  };
  const onUp = () => { stroke.current.down = false; };

  const shown = canPlay && reaction ? reaction : expression;
  const wake = expression === "sleeping" && reaction !== null;
  const bg = mode === "lentera" ? (plain ? undefined : night ? LENTERA.night.bg : LENTERA.day.bg) : MODE_BG[mode];
  const props = { expression: shown, gaze: gaze ?? idle.gaze, blink: wake ? false : idle.blink, browTwitch: idle.browTwitch, reducedMotion };

  return (
    <div ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}
      data-face={mode} style={{ position: "relative", width: "100%", height: "100%", touchAction: "none", background: bg, overflow: bg ? "hidden" : undefined }}>
      {/* miring kepala sesekali (idle) + squash saat disentuh */}
      <motion.div animate={squash} style={{ width: "100%", height: "100%" }}>
        <motion.div animate={{ rotate: alive ? idle.tilt : 0 }} transition={SPRING.tilt} style={{ width: "100%", height: "100%" }}>
          {mode === "eyes" ? <EyesFace {...props} />
            : mode === "led" ? <LedFace {...props} speaking={speaking} />
            : mode === "ecg" ? <EcgFace {...props} speaking={speaking} />
            : mode === "geo" ? <GeoFace {...props} speaking={speaking} />
            : mode === "lentera" ? <LenteraFace {...props} speaking={speaking} night={night} />
            : <CareFace {...props} />}
        </motion.div>
      </motion.div>
      <AnimatePresence>
        {bursts.map((b) => {
          const a = ((b.id * 137.5) % 360) * (Math.PI / 180), d = b.kind === "heart" ? 70 : 60 + (b.id % 4) * 18;
          return (
            <motion.span key={b.id} aria-hidden="true"
              initial={{ x: b.x, y: b.y, scale: 0.2, opacity: 1 }}
              animate={b.kind === "heart"
                ? { x: b.x + Math.cos(a) * 30, y: b.y - d - 40, scale: [0.2, 1.2, 1], opacity: [1, 1, 0], rotate: (b.id % 2 ? 1 : -1) * 15 }
                : { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, scale: [0.2, 1.1, 0], opacity: [1, 1, 0] }}
              transition={{ duration: b.kind === "heart" ? DUR.heartFloat : DUR.spark, ease: EASE.out }}
              style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", marginLeft: -10, marginTop: -10, fontSize: b.kind === "heart" ? 26 : 20, color: b.kind === "heart" ? "#FF5C8A" : "#9BF3FF" }}>
              <Icon name={b.kind === "heart" ? "heart" : "sparkle"} />
            </motion.span>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
