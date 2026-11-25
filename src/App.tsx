import { Suspense, lazy, useEffect, useState } from "react";
import { type FaceMode } from "./face/Face";
import { Simulator } from "./sim/Simulator";
import { Stage } from "./Stage";
import { useHmi } from "./useHmi";
import { DEFAULT_CONFIG, type LinkConfig } from "./link/robotLink";
import { EXPRESSION_NAMES, type Expression } from "./face/expressions";
import { STATE_FRAMES } from "./sim/stateFrames";
import { SAMPLE_BRIEF } from "./sim/demo";
import type { RobotState } from "./states/machine";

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
    // QA tampilan panggilan tanpa kamera/mic: call-outgoing | call-incoming | call-active | call-ended
    const phase = n.slice(5) as "outgoing" | "incoming" | "active" | "ended";
    return <div className="stage" style={{ position: "fixed", left: 0, top: 0, width: "100vw", height: "100vh", aspectRatio: "auto" }}><CallOverlay call={{ phase, callId: "qa", peer: { name: "dr. Rina", role: "DOCTOR" } } as never} local={null} remote={null} error={null} onAccept={() => {}} onDecline={() => {}} onHangup={() => {}} /></div>;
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
 * `?view=face` = layar kiosk penuh (yang dilihat pasien).
 *   `&mode=care|eyes|robot3d`   mode wajah
 *   `&expr=<ekspresi>`   tahan satu ekspresi (uji visual)
 *   `&state=<STATE>`     paksa satu state + BRIEF contoh (QA visual layar, mis. PRESENTING)
 *   `&link=local&ws=ws://IP:8765&robot=TFRB5&ui=TFUI5`   tersambung ke WS lokal robot (tanpa token)
 * Tanpa `view` = simulator. Jalur gateway (butuh token) dikonfigurasi dari simulator, bukan URL.
 */
export function App() {
  const [reduced] = useState(reducedPref);
  if (params.get("view") === "scene") return <ScenePreview />;
  if (params.get("view") === "char") return <Suspense fallback={null}><CharPreview /></Suspense>;
  if (params.get("view") === "glb") return <Suspense fallback={null}><GlbPreview src={params.get("src") ?? ""} /></Suspense>;
  if (params.get("view") === "face") return <Kiosk reduced={reduced} />;
  return <Simulator reducedMotion={reduced} />;
}

function Kiosk({ reduced }: { reduced: boolean }) {
  const mode: FaceMode = params.get("mode") === "eyes" ? "eyes" : "care";
  const expr = params.get("expr") as Expression | null;
  const cfg: LinkConfig = params.get("link") === "local"
    ? { ...DEFAULT_CONFIG, mode: "local", url: params.get("ws") ?? "ws://localhost:8765", robotId: params.get("robot") ?? DEFAULT_CONFIG.robotId, uiId: params.get("ui") ?? DEFAULT_CONFIG.uiId }
    : { ...DEFAULT_CONFIG, mode: "sim" };
  const { hmi, connect, send, inject } = useHmi(cfg);
  const forced = params.get("state") as RobotState | null;
  useEffect(() => {
    if (forced && STATE_FRAMES[forced]) { inject({ code: "BRIEF", data: SAMPLE_BRIEF }); inject(STATE_FRAMES[forced]); }
  }, [forced, inject]);
  // QA (dev saja): kirim frame robot dari konsol/puppeteer, mis. window.__hmiInject({ code: "INIT", data: {...} })
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __hmiInject?: typeof inject }).__hmiInject = inject; }, [inject]);
  const [started, setStarted] = useState(false);
  if (!started && cfg.mode === "local") { setStarted(true); queueMicrotask(() => connect(cfg)); }
  return (
    <div className="kiosk">
      <Stage hmi={hmi} mode={mode} reduced={reduced} timeOfDay={(["auto", "day", "night"] as const).find((v) => v === params.get("tod")) ?? "auto"} override={expr && EXPRESSION_NAMES.includes(expr) ? expr : null}
        onSend={(code, data) => { send(code, data); }} />
    </div>
  );
}
