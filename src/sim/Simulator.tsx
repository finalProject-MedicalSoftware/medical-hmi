import { useCallback, useEffect, useRef, useState } from "react";
import { Face, FACE_MODES, type FaceMode } from "../face/Face";
import { EXPRESSION_NAMES, EMOJI, type Expression } from "../face/expressions";
import { expressionFor, initial, reduce, tick, shouldShowPatientData, STATE_LABELS, type HmiState, type RobotState } from "../states/machine";
import { DEMO_STEPS } from "./demo";

interface LogLine { at: string; text: string }

/** Frame yang memaksa state tertentu (untuk mencoba tiap wajah tanpa robot). */
const STATE_FRAMES: Record<RobotState, unknown> = {
  IDLE: { code: "PHASE", data: { phase: "IDLE" } },
  TASK_RECEIVED: { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } },
  MOVING: { code: "POSITION", data: { x: 1, y: 1 } },
  ARRIVED: { code: "GOAL_COMPLETE", data: { sequence: 1 } },
  PRESENTING: { code: "PHASE", data: { sequence: 1, phase: "PRESENTING" } },
  IN_CALL: { code: "PHASE", data: { sequence: 1, phase: "IN_CALL" } },
  ROTATING: { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } },
  WAITING_PICKUP: { code: "PHASE", data: { sequence: 1, phase: "WAITING_PICKUP" } },
  COLLECTED: { code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } },
  NOT_COLLECTED: { code: "PHASE", data: { sequence: 1, phase: "NOT_COLLECTED" } },
  STUCK: { code: "ROBOT_STUCK", data: { sequence: 1, reason: "simulasi" } },
  LOW_BATTERY: { code: "POSITION", data: { battery: 12 } },
  SLEEPING: { code: "PHASE", data: { phase: "IDLE" } },
  ERROR: { code: "ERROR", data: { error_code: "SIM", error_message: "simulasi" } },
};

export function Simulator({ reducedMotion }: { reducedMotion: boolean }) {
  const [mode, setMode] = useState<FaceMode>("eyes");
  const [hmi, setHmi] = useState<HmiState>(() => initial(Date.now()));
  const [override, setOverride] = useState<Expression | null>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number } | undefined>(undefined);
  const [log, setLog] = useState<LogLine[]>([]);
  const [demoRunning, setDemoRunning] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const push = useCallback((frame: unknown, text: string) => {
    setHmi((s) => reduce(s, frame, Date.now()));
    setOverride(null);
    setLog((l) => [{ at: new Date().toLocaleTimeString("id-ID"), text }, ...l].slice(0, 40));
  }, []);

  useEffect(() => {
    const id = setInterval(() => setHmi((s) => tick(s, Date.now())), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const stopDemo = () => { timers.current.forEach(clearTimeout); timers.current = []; setDemoRunning(false); };
  const runDemo = () => {
    stopDemo();
    setDemoRunning(true);
    DEMO_STEPS.forEach((st) => timers.current.push(setTimeout(() => push(st.frame, `${st.label}  ${JSON.stringify(st.frame)}`), st.atMs)));
    timers.current.push(setTimeout(() => setDemoRunning(false), DEMO_STEPS[DEMO_STEPS.length - 1].atMs + 500));
  };

  const expression = override ?? expressionFor(hmi.state);
  const showData = shouldShowPatientData(hmi.state);

  return (
    <div className="sim">
      <div className="stage">
        <Face mode={mode} expression={expression} gaze={gaze} reducedMotion={reducedMotion} />
      </div>

      <div className="panel">
        <div className="card">
          <h2>State robot</h2>
          <div className="state" aria-live="polite">{STATE_LABELS[hmi.state]}</div>
          <div className="muted">Ekspresi: {EMOJI[expression]} · tujuan ke-{hmi.sequence ?? "-"} · baterai {hmi.battery ?? "?"}%</div>
          <div className={`privacy pill ${showData ? "warn" : "ok"}`} role="status" style={{ display: "block", borderRadius: 10 }}>
            {showData ? "Data obat BOLEH tampil (di depan pasien)" : "Layar koridor: WAJAH SAJA (tanpa nama/obat)"}
          </div>
        </div>

        <div className="card">
          <h2>Mode wajah</h2>
          <div className="row">
            {FACE_MODES.map((m) => (
              <button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Demo pengantaran (±55 dtk)</h2>
          <div className="row">
            <button className="primary" onClick={runDemo} disabled={demoRunning}>{demoRunning ? "Berjalan…" : "Jalankan demo"}</button>
            {demoRunning && <button onClick={stopDemo}>Hentikan</button>}
          </div>
        </div>

        <div className="card">
          <h2>Paksa state (frame robot)</h2>
          <div className="row">
            {(Object.keys(STATE_FRAMES) as RobotState[]).filter((s) => s !== "SLEEPING").map((s) => (
              <button key={s} onClick={() => push(STATE_FRAMES[s], `${STATE_LABELS[s]}  ${JSON.stringify(STATE_FRAMES[s])}`)}>{STATE_LABELS[s]}</button>
            ))}
          </div>
          <p className="muted">Tidur otomatis setelah 15 menit diam (tidak dapat dipaksa; uji: ekspresi di bawah).</p>
        </div>

        <div className="card">
          <h2>Semua ekspresi</h2>
          <div className="row">
            {EXPRESSION_NAMES.map((n) => (
              <button key={n} aria-pressed={override === n} onClick={() => setOverride(n)}>{EMOJI[n]}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Arah pandang</h2>
          <label className="range">Kiri-kanan
            <input type="range" min={-1} max={1} step={0.05} value={gaze?.x ?? 0} onChange={(e) => setGaze({ x: Number(e.target.value), y: gaze?.y ?? 0 })} />
          </label>
          <label className="range">Atas-bawah
            <input type="range" min={-1} max={1} step={0.05} value={gaze?.y ?? 0} onChange={(e) => setGaze({ x: gaze?.x ?? 0, y: Number(e.target.value) })} />
          </label>
          <div className="row" style={{ marginTop: 8 }}><button onClick={() => setGaze(undefined)}>Melayang sendiri</button></div>
        </div>

        <div className="card">
          <h2>Log frame</h2>
          <div className="log" aria-label="Log frame">
            {log.length === 0 ? <div>Belum ada frame.</div> : log.map((l, i) => <div key={i}>{l.at}  {l.text}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
