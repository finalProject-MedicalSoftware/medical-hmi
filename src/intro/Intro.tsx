import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { LinkConfig } from "../link/config";
import { ROBOT_NAME } from "../link/presence";
import type { LinkStatus } from "../link/robotLink";

/**
 * Pembuka aplikasi: lanjutan splash Android (latar grafit yang sama). Kepala NEVO bangun, berkedip,
 * lalu menyapa (mata senyum, kepala mengangguk, LED telinga berdenyut) sebelum diserahkan ke wajah
 * yang memasang ekspresi "greeting". Ketuk di mana saja untuk melewati.
 * HmiApp menghentikan pembuka segera bila robot sedang bertugas atau henti darurat.
 */
type Phase = "in" | "open" | "blink" | "greet" | "out";
const TIMELINE: [Phase, number][] = [["open", 350], ["blink", 800], ["greet", 1050], ["out", 2300]];
const OUT_MS = 350;

export interface BootLink { tone: "ok" | "busy" | "warn"; text: string }

/** Status sambungan untuk layar pembuka. `ready` = identitas perangkat sudah termuat (sambung otomatis sudah dimulai). */
export function bootLink(cfg: LinkConfig, status: LinkStatus, ready: boolean, robotOnline: boolean): BootLink {
  if (cfg.transport === "sim") return { tone: "busy", text: "Mode simulasi" };
  if (status === "session") return robotOnline ? { tone: "ok", text: `${ROBOT_NAME} tersambung` } : { tone: "warn", text: `Robot ${ROBOT_NAME} belum menyala atau belum tersambung` };
  if (!ready || status === "connecting" || status === "open" || status === "pairing") return { tone: "busy", text: `Menyambung ke ${ROBOT_NAME}…` };
  return { tone: "warn", text: "Tablet belum tersambung. Buka Mode Perawat." };
}

export function Intro({ reduced, link, onDone }: { reduced: boolean; link: BootLink; onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>(reduced ? "greet" : "in");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useEffect(() => {
    const steps: [Phase, number][] = reduced ? [["out", 900]] : TIMELINE;
    timers.current = steps.map(([p, at]) => setTimeout(() => setPhase(p), at));
    const last = steps[steps.length - 1][1];
    timers.current.push(setTimeout(onDone, last + OUT_MS));
    return clear;
  }, [reduced, onDone]);

  // ketuk = lewati: hentikan jadwal agar fase tidak melompat balik, lalu pudar keluar
  const skip = () => { if (phase === "out") return; clear(); setPhase("out"); timers.current.push(setTimeout(onDone, OUT_MS)); };
  const greet = phase === "greet" || phase === "out";
  const eyesOpen = phase !== "in" && phase !== "blink";
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <motion.div className="intro" role="status" aria-label="NEVO menyala dan menyapa" onPointerDown={skip}
      initial={{ opacity: 1 }} animate={{ opacity: phase === "out" ? 0 : 1 }} transition={{ duration: OUT_MS / 1000, ease }}>
      <motion.svg className="introHead" viewBox="0 0 240 176" aria-hidden="true"
        initial={reduced ? false : { opacity: 0, scale: 0.9, y: 12 }}
        animate={greet && !reduced ? { opacity: 1, scale: 1, y: [0, -6, 0], rotate: [0, -7, 5, -2, 0] } : { opacity: 1, scale: 1, y: 0, rotate: 0 }}
        transition={greet ? { duration: 0.9, ease } : { duration: 0.45, ease }}
        style={{ transformOrigin: "50% 90%" }}>
        <defs>
          <linearGradient id="introShell" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d9dde2" />
          </linearGradient>
        </defs>
        <rect x="20" y="30" width="184" height="138" rx="38" fill="url(#introShell)" />
        <path d="M40 52 C40 26 52 16 76 16 H160 C186 16 198 28 198 52" fill="none" stroke="#d7262e" strokeWidth="13" strokeLinecap="round" />
        <rect x="38" y="52" width="148" height="98" rx="26" fill="#15171a" />
        <path d="M58 60 H120 L96 142 H58 Q46 142 46 128 V74 Q46 60 58 60 Z" fill="#ffffff" opacity="0.05" />
        {/* mata kotak membulat: berkedip lewat scaleY (framer memakai pusat elemen SVG sebagai titik asal), lalu jadi lengkung senyum */}
        {[64, 120].map((x) => (
          <g key={x}>
            <motion.rect x={x} y="74" width="40" height="52" rx="14" fill="#ffffff"
              initial={false} animate={{ scaleY: greet ? 0.15 : eyesOpen ? 1 : 0.1, opacity: greet ? 0 : 1 }}
              transition={{ duration: greet ? 0.18 : 0.14, ease }} />
            <motion.path d={`M${x + 2} 106 Q${x + 20} 82 ${x + 38} 106`} fill="none" stroke="#ffffff" strokeWidth="11" strokeLinecap="round"
              initial={false} animate={{ scaleY: greet ? 1 : 0.3, opacity: greet ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.3, ease, delay: greet && !reduced ? 0.08 : 0 }} />
          </g>
        ))}
        <circle cx="212" cy="98" r="14" fill="#3CCBFF" />
        <circle cx="212" cy="98" r="6.5" fill="#1f2328" />
        {!reduced && (
          <motion.circle cx="212" cy="98" r="14" fill="none" stroke="#3CCBFF" strokeWidth="3"
            initial={{ opacity: 0, scale: 1 }} animate={greet ? { opacity: [0.8, 0], scale: [1, 2.1] } : { opacity: 0 }}
            transition={{ duration: 0.9, ease: "easeOut" }} />
        )}
      </motion.svg>
      <motion.div className="introText" initial={false} animate={{ opacity: greet ? 1 : 0, y: greet || reduced ? 0 : 10 }} transition={{ duration: 0.4, ease, delay: greet && !reduced ? 0.15 : 0 }}>
        <h1>Halo, saya NEVO</h1>
        <p>Robot pengantar obat</p>
        <p className="introLink" data-tone={link.tone}><span aria-hidden="true" />{link.text}</p>
      </motion.div>
    </motion.div>
  );
}
