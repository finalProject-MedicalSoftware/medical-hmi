import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Face, type FaceMode } from "./face/Face";
import type { Expression } from "./face/expressions";
import { expressionFor, shouldShowPatientData, type HmiState } from "./states/machine";
import { buildTimeline, type Entry } from "./meds/timeline";
import { CalendarScene, MealScene, SpecialScene, TimesScene, WhatScene } from "./scenes/meds";
import { CallScene, GiveScene, NotCollectedScene, PickupScene, RotateScene, ThanksScene } from "./scenes/flow";

/** Batas tampilan (robot punya timeout sendiri): pengingat lembut 60 dtk, batas 120 dtk. */
export const PICKUP_REMINDER_MS = 60_000;
export const PICKUP_TIMEOUT_MS = 120_000;

export interface StageProps {
  hmi: HmiState;
  mode: FaceMode;
  gaze?: { x: number; y: number };
  reduced: boolean;
  override?: Expression | null;
  /** Kirim frame ke robot (PRESENT_DONE dll). */
  onSend: (code: string, data?: Record<string, unknown>) => void;
}

/** Jalankan garis waktu presentasi selama `active`; panggil onDone sekali saat selesai. */
function usePresentation(active: boolean, timeline: Entry[], onDone: () => void) {
  const [idx, setIdx] = useState(0);
  const doneRef = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    setIdx(0);
    if (!active) { doneRef.current = false; return; }
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      if (timeline[i].kind === "done") {
        if (!doneRef.current) { doneRef.current = true; cb.current(); }
        return;
      }
      t = setTimeout(() => { i += 1; setIdx(i); next(); }, timeline[i].ms);
    };
    next();
    return () => clearTimeout(t);
  }, [active, timeline]);
  return timeline[Math.min(idx, timeline.length - 1)];
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function Ring({ fraction, label }: { fraction: number; label: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 90 90" className="ring" role="img" aria-label={label}>
      <circle cx={45} cy={45} r={r} fill="none" stroke="#1f2733" strokeWidth={9} />
      <circle cx={45} cy={45} r={r} fill="none" stroke={fraction > 0.5 ? "#F59E0B" : "#22D3EE"} strokeWidth={9} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, fraction)))} transform="rotate(-90 45 45)" />
    </svg>
  );
}

interface View { scene: ReactNode | null; caption: string; sub?: string; expr: Expression; dots?: { n: number; i: number }; ring?: { fraction: number; label: string } }

export function Stage({ hmi, mode, gaze, reduced, override, onSend }: StageProps) {
  const presenting = hmi.state === "ARRIVED" || hmi.state === "PRESENTING";
  const timeline = useMemo(() => buildTimeline(hmi.brief), [hmi.brief]);
  const entry = usePresentation(presenting, timeline, () => onSend("PRESENT_DONE", { sequence: hmi.sequence ?? 1 }));
  const now = useNow(hmi.state === "WAITING_PICKUP");
  const showData = shouldShowPatientData(hmi.state);
  const r = reduced;

  const view: View = (() => {
    switch (hmi.state) {
      case "ARRIVED":
      case "PRESENTING": {
        if (entry.kind === "greet") return { scene: <GiveScene reduced={r} />, caption: "Obat Anda sudah tiba", sub: "Mohon perhatikan cara memakainya", expr: "greeting" };
        if (entry.kind === "done") return { scene: null, caption: "Sudah jelas? Terima kasih", sub: "Robot akan berputar. Mohon beri ruang.", expr: "happy" };
        const s = entry.step;
        const scene =
          s.kind === "what" ? <WhatScene amount={s.amount ?? 1} unit={s.unit ?? ""} route={s.route ?? "ORAL"} reduced={r} />
          : s.kind === "times" ? <TimesScene times={s.times ?? 1} reduced={r} />
          : s.kind === "meal" ? <MealScene timing={s.meal ?? "ANYTIME"} reduced={r} />
          : s.kind === "duration" ? <CalendarScene days={s.days ?? 1} reduced={r} />
          : s.kind === "special" ? <SpecialScene handling={s.handling ?? "NONE"} reduced={r} />
          : null;
        return {
          scene, caption: s.caption,
          sub: showData ? `Obat ${entry.itemIndex + 1} dari ${entry.itemCount}: ${entry.itemName}` : undefined,
          expr: "friendly", dots: { n: entry.stepCount, i: entry.stepIndex },
        };
      }
      case "IN_CALL": return { scene: <CallScene reduced={r} />, caption: "Menelepon dokter…", sub: "Mohon tunggu sebentar", expr: "calling" };
      case "ROTATING": return { scene: <RotateScene reduced={r} />, caption: "Robot berputar", sub: "Tempat obat ada di belakang. Mohon beri ruang.", expr: "turning" };
      case "WAITING_PICKUP": {
        const elapsed = now - hmi.since;
        return {
          scene: <PickupScene reduced={r} />,
          caption: elapsed >= PICKUP_REMINDER_MS ? "Mohon ambil obat Anda" : "Silakan ambil obat Anda",
          sub: "Obat ada di tempat obat, di belakang robot",
          expr: "waiting", ring: { fraction: elapsed / PICKUP_TIMEOUT_MS, label: "Sisa waktu mengambil obat" },
        };
      }
      case "COLLECTED": return { scene: <ThanksScene reduced={r} />, caption: "Terima kasih", sub: "Cepat sembuh", expr: "happy" };
      case "NOT_COLLECTED": return { scene: <NotCollectedScene reduced={r} />, caption: "Obat tidak diambil", sub: "Perawat akan datang membantu Anda", expr: "sad" };
      default: return { scene: null, caption: "", expr: expressionFor(hmi.state) };
    }
  })();

  const expression = override ?? view.expr;
  const hasPanel = !override && (view.scene !== null || view.caption !== "");

  return (
    <div className={`stage-root ${hasPanel ? "split" : "full"}`}>
      <div className="faceBox"><Face mode={mode} expression={expression} gaze={gaze} reducedMotion={reduced} /></div>
      {hasPanel && (
        <div className="sceneBox" aria-live="polite">
          {view.scene && <div className="sceneArt">{view.scene}{view.ring && <Ring fraction={view.ring.fraction} label={view.ring.label} />}</div>}
          <div className="caption">{view.caption}</div>
          {view.sub && <div className="sub">{view.sub}</div>}
          {view.dots && (
            <div className="dots" aria-hidden="true">
              {Array.from({ length: view.dots.n }, (_, i) => <span key={i} className={i === view.dots!.i ? "on" : ""} />)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
