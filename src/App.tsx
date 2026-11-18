import { useEffect, useState } from "react";
import { type FaceMode } from "./face/Face";
import { Simulator } from "./sim/Simulator";
import { Stage } from "./Stage";
import { useHmi } from "./useHmi";
import { DEFAULT_CONFIG, type LinkConfig } from "./link/robotLink";
import { EXPRESSION_NAMES, type Expression } from "./face/expressions";
import { STATE_FRAMES } from "./sim/stateFrames";
import { SAMPLE_BRIEF } from "./sim/demo";
import type { RobotState } from "./states/machine";

import { IsoScene } from "./scenes/iso/IsoScene";
import * as S from "./scenes/iso/scenes3d";

/** QA visual: ?view=scene&s=rotate|pickup|give|thanks|notcollected|call|what|times|meal|calendar|special|face&t=detik */
function ScenePreview() {
  const n = params.get("s") ?? "rotate";
  const t = Number(params.get("t") ?? "3");
  const map: Record<string, S.Build> = {
    rotate: S.rotateScene, pickup: S.pickupScene, give: S.giveScene, thanks: S.thanksScene, notcollected: S.notCollectedScene, call: S.callScene,
    what: S.whatScene(2, "tablet", "ORAL"), times: S.timesScene(3), meal: S.mealScene("AFTER_MEAL"), calendar: S.calendarScene(10),
    special: S.specialScene("HIGH_ALERT"), face: S.faceRobot((params.get("expr") as Expression) ?? "neutral"),
  };
  return <div style={{ position: "fixed", inset: 0, background: "#0B0F14" }}><IsoScene build={map[n] ?? S.rotateScene} reduced start={t} label={n} /></div>;
}

const params = new URLSearchParams(window.location.search);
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
  if (params.get("view") === "face") return <Kiosk reduced={reduced} />;
  return <Simulator reducedMotion={reduced} />;
}

function Kiosk({ reduced }: { reduced: boolean }) {
  const mode: FaceMode = (["eyes", "robot3d"].includes(params.get("mode") ?? "") ? (params.get("mode") as FaceMode) : "care");
  const expr = params.get("expr") as Expression | null;
  const cfg: LinkConfig = params.get("link") === "local"
    ? { ...DEFAULT_CONFIG, mode: "local", url: params.get("ws") ?? "ws://localhost:8765", robotId: params.get("robot") ?? DEFAULT_CONFIG.robotId, uiId: params.get("ui") ?? DEFAULT_CONFIG.uiId }
    : { ...DEFAULT_CONFIG, mode: "sim" };
  const { hmi, connect, send, inject } = useHmi(cfg);
  const forced = params.get("state") as RobotState | null;
  useEffect(() => {
    if (forced && STATE_FRAMES[forced]) { inject({ code: "BRIEF", data: SAMPLE_BRIEF }); inject(STATE_FRAMES[forced]); }
  }, [forced, inject]);
  const [started, setStarted] = useState(false);
  if (!started && cfg.mode === "local") { setStarted(true); queueMicrotask(() => connect(cfg)); }
  return (
    <div className="kiosk">
      <Stage hmi={hmi} mode={mode} reduced={reduced} override={expr && EXPRESSION_NAMES.includes(expr) ? expr : null}
        onSend={(code, data) => { send(code, data); }} />
    </div>
  );
}
