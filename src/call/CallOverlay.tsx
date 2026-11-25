import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Face } from "../face/Face";
import { Icon } from "../ui/Icon";
import { DUR, EASE, LOOP, SPRING } from "../motion";
import type { CallState } from "./callMachine";

function Video({ stream, muted, className, volume = 1 }: { stream: MediaStream | null; muted?: boolean; className: string; volume?: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.volume = Math.min(1, Math.max(0, volume));
    if (stream) el.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream, volume]);
  return (
    <>
      <video ref={ref} className={className} autoPlay playsInline muted={muted} />
      {blocked && <button className="call-unmute" onClick={() => ref.current?.play().then(() => setBlocked(false))}>Ketuk untuk menyalakan suara</button>}
    </>
  );
}

export interface CallOverlayProps {
  volume?: number;
  call: CallState; local: MediaStream | null; remote: MediaStream | null; error: string | null;
  onAccept: () => void; onDecline: () => void; onHangup: () => void;
  reduced?: boolean;
}

const PhoneIcon = ({ down = false }: { down?: boolean }) => <Icon name={down ? "phoneDown" : "phone"} />;

/**
 * Layar panggilan (C3): saat berdering/menyambung, wajah robot "menelepon" di tengah cincin gelombang;
 * saat tersambung, video dokter penuh layar + wajah robot di gelembung pojok + pratinjau kamera sendiri + tombol akhiri bulat besar.
 */
export function CallOverlay({ volume = 1, call, local, remote, error, onAccept, onDecline, onHangup, reduced = false }: CallOverlayProps) {
  const who = call.peer?.name ?? (call.peer?.role === "NURSE" ? "Perawat" : "Dokter");
  const live = call.phase === "connecting" || call.phase === "active";
  const ringing = call.phase === "incoming" || call.phase === "outgoing" || call.phase === "connecting";
  const title = call.phase === "incoming" ? `${who} memanggil` : call.phase === "outgoing" ? "Memanggil dokter" : call.phase === "connecting" ? "Menyambung" : call.phase === "ended" ? "Panggilan selesai" : who;
  return (
    <AnimatePresence>
      {call.phase !== "idle" && (
        <motion.div key="call" className="call-overlay v2" role="dialog" aria-label="Panggilan video"
          initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: DUR.callIn, ease: EASE.out }}>
          {live && <Video stream={remote} volume={volume} className={`call-remote${call.phase === "active" ? " on" : ""}`} />}

          {/* dering: wajah robot besar di tengah cincin gelombang */}
          <AnimatePresence>
            {(ringing || call.phase === "ended") && (
              <motion.div key="ring" className="call-ring" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.7 }}>
                <div className="call-ring-stage">
                  {!reduced && ringing && [0, 1, 2].map((i) => (
                    <motion.span key={i} className="call-wave" initial={{ scale: 0.6, opacity: 0.7 }} animate={{ scale: 1.9, opacity: 0 }}
                      transition={{ duration: LOOP.ringWave, repeat: Infinity, delay: i * LOOP.ringGap, ease: EASE.out }} />
                  ))}
                  <motion.div className="call-face" animate={reduced || !ringing ? {} : { rotate: [0, -3, 3, -2, 0] }} transition={{ duration: LOOP.wiggle, repeat: Infinity, repeatDelay: LOOP.wiggleGap, ease: EASE.inOut }}>
                    <Face mode="care" expression={call.phase === "ended" ? "happy" : "calling"} reducedMotion={reduced} interactive={false} />
                  </motion.div>
                  {ringing && (
                    <motion.div className="call-badge" animate={reduced ? {} : { rotate: [0, -18, 18, -12, 12, 0] }} transition={{ duration: LOOP.badge, repeat: Infinity, repeatDelay: LOOP.badgeGap, ease: EASE.inOut }}>
                      <PhoneIcon />
                    </motion.div>
                  )}
                </div>
                <div className="call-title">{title}{ringing && !reduced && <Dots />}</div>
                <div className="call-sub">{call.phase === "incoming" ? "Layar akan terhubung otomatis" : call.phase === "ended" ? "Semoga lekas sembuh" : "Mohon tunggu sebentar"}</div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* tersambung: wajah robot jadi gelembung, nama dokter, kamera sendiri */}
          {call.phase === "active" && (
            <>
              <motion.div className="call-bubble" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING.bubble}>
                <Face mode="care" expression="friendly" reducedMotion={reduced} interactive={false} />
              </motion.div>
              <motion.div className="call-name" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}><span className="call-dot" /> {who}</motion.div>
            </>
          )}
          {live && <Video stream={local} muted className="call-local" />}
          {error && <div className="call-error" role="alert">{error}</div>}

          <div className="call-actions">
            {call.phase === "incoming" && <button className="call-btn ok" onClick={onAccept} aria-label="Jawab"><PhoneIcon /></button>}
            {call.phase === "incoming" && <button className="call-btn end" onClick={onDecline} aria-label="Tolak"><PhoneIcon down /></button>}
            {(call.phase === "outgoing" || call.phase === "connecting" || call.phase === "active") && <button className="call-btn end" onClick={onHangup} aria-label="Akhiri panggilan"><PhoneIcon down /></button>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Dots() {
  return (
    <span className="call-dots" aria-hidden="true">
      {[0, 1, 2].map((i) => <motion.span key={i} animate={{ opacity: [0.2, 1, 0.2], y: [0, -4, 0] }} transition={{ duration: LOOP.dots, repeat: Infinity, delay: i * LOOP.dotStep, ease: EASE.inOut }}>.</motion.span>)}
    </span>
  );
}
