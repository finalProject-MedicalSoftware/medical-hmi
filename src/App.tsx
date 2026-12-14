import { Suspense, lazy, useState } from "react";
import { HmiApp } from "./app/HmiApp";

import type { WorldPhase } from "./world3d/World3D";
const World3D = lazy(() => import("./world3d/World3D"));
const GlbPreview = lazy(() => import("./world3d/GlbPreview"));
const CharPreview = lazy(() => import("./world3d/CharPreview"));
import { MotionCard } from "./cards/MotionCard";
import { Thumbnail } from "@remotion/player";
import { RecipeStory, RFPS, RH, RW } from "./cards/RecipeStory";
import { CallOverlay } from "./call/CallOverlay";
import { buildSteps, type Step } from "./meds/steps";

const params = new URLSearchParams(window.location.search);
const PHASES: WorldPhase[] = ["arrive", "explain", "done", "call", "rotate", "pickup", "thanks", "notCollected"];
const CARDS: Record<string, Step> = {
  what: { kind: "what", caption: "", say: "", ms: 0, amount: 2, unit: "kapsul", drug: "Amoxicillin 500mg Kapsul", route: (params.get("r") as never) ?? "ORAL" },
  times: { kind: "times", caption: "", say: "", ms: 0, times: 3 },
  meal: { kind: "meal", caption: "", say: "", ms: 0, meal: (params.get("m") as never) ?? "AFTER_MEAL" },
  calendar: { kind: "duration", caption: "", say: "", ms: 0, days: 7 },
  note: { kind: "note", caption: "Hentikan bila muncul ruam atau gatal", say: "", ms: 0 },
  text: { kind: "text", caption: "3x1 tablet sesudah makan, habiskan", say: "", ms: 0 },
  liquid: { kind: "what", caption: "", say: "", ms: 0, amount: 5, unit: "ml", drug: "Sirup Paracetamol", route: "ORAL" },
  special: { kind: "special", caption: "", say: "", ms: 0, handling: (params.get("h") as never) ?? "COLD_CHAIN" },
};

/** QA visual: ?view=scene&s=<fase 3D: arrive|explain|done|call|rotate|pickup|thanks|notCollected> atau <kartu: what|times|meal|calendar|special> (&r=ROUTE &m=MEAL &h=HANDLING) */
function ScenePreview() {
  const n = params.get("s") ?? "arrive";
  const [phase, setPhase] = useState<WorldPhase>(PHASES.includes(n as WorldPhase) ? (n as WorldPhase) : "arrive");
  if (n.startsWith("call-")) {
    // QA tampilan panggilan suara tanpa mikrofon: call-outgoing | call-incoming | call-connecting | call-active | call-ended
    const phase = n.slice(5) as "outgoing" | "incoming" | "connecting" | "active" | "ended";
    return <div className="stage" style={{ position: "fixed", left: 0, top: 0, width: "100vw", height: "100vh", aspectRatio: "auto" }}><CallOverlay call={{ phase, callId: "qa", role: "callee", peer: { name: "Siti Rahmawati", role: "NURSE" }, reason: null }} local={null} remote={null} error={null} /></div>;
  }
  if (n === "recipe") {
    // QA kartu aturan pakai per frame: ?view=scene&s=recipe&r=ORAL|INJECTION|...&f=<frame lokal>&u=kapsul
    const f = Number(params.get("f") ?? 400), unit = params.get("u") ?? "kapsul";
    // &t=<teks> → resep lama tanpa dose (satu langkah teks bebas dari SIMRS `instructions`)
    const txt = params.get("t");
    const steps: Step[] = txt ? buildSteps({ name: "Salep kulit", quantity: 1, unit: "tube", handling: "NONE", instructions: txt, dose: null })
      : [{ ...CARDS.what, amount: 1, unit, drug: "Amoxicillin 500mg Kapsul" }, CARDS.times, CARDS.meal, CARDS.calendar];
    return <div style={{ position: "fixed", inset: 0, background: "#0B0F14" }}><Thumbnail component={RecipeStory} inputProps={{ steps, index: 0, freeze: f }} compositionWidth={RW} compositionHeight={RH} durationInFrames={RFPS * 600} fps={RFPS} frameToDisplay={f} style={{ width: RW, height: RH }} /></div>;
  }
  if (CARDS[n]) return <div style={{ position: "fixed", inset: 0, background: "#0B0F14" }}><MotionCard step={CARDS[n]} freezeAt={params.get("f") ? Number(params.get("f")) : undefined} /></div>;
  return (
    <div style={{ position: "fixed", inset: 0, background: "#0B0F14" }}>
      <Suspense fallback={null}><World3D phase={phase} timeOfDay={(["auto", "day", "night"] as const).find((v) => v === params.get("tod")) ?? "auto"} /></Suspense>
      <div className="row" style={{ position: "absolute", left: 12, bottom: 12, display: params.get("ui") === "0" ? "none" : undefined }}>
        {PHASES.map((p) => <button key={p} aria-pressed={p === phase} onClick={() => setPhase(p)}>{p}</button>)}
      </div>
    </div>
  );
}

const reducedPref = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Tanpa `view` = aplikasi tablet (kiosk): wajah + presentasi, Mode Perawat → Pengaturan.
 *   `?layout=sidebar`  Pengaturan ditambatkan di samping (pengembangan)
 *   `?link=local&ws=ws://IP:8765&robot=TFRB5&ui=TFUI5`  sambungan QA (tidak disimpan)
 *   `?state=<STATE>` / `?expr=<ekspresi>`  QA visual
 * `?view=scene|char|glb` = pratinjau QA aset.
 */
export function App() {
  const [reduced] = useState(reducedPref);
  if (params.get("view") === "scene") return <ScenePreview />;
  if (params.get("view") === "char") return <Suspense fallback={null}><CharPreview /></Suspense>;
  if (params.get("view") === "glb") return <Suspense fallback={null}><GlbPreview src={params.get("src") ?? ""} /></Suspense>;
  return <HmiApp reducedMotion={reduced} />;
}
