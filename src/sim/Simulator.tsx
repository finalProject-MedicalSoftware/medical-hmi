import { useCallback, useEffect, useRef, useState } from "react";
import { FACE_MODES, type FaceMode } from "../face/Face";
import { EXPRESSION_NAMES, EMOJI, type Expression } from "../face/expressions";
import { expressionFor, shouldShowPatientData, STATE_LABELS, type RobotState } from "../states/machine";
import { Stage } from "../Stage";
import { useHmi } from "../useHmi";
import type { LinkMode } from "../link/robotLink";
import { CallOverlay } from "../call/CallOverlay";
import { useCall, loadCallSettings, saveCallSettings, type CallSettings } from "../call/useCall";
import { DEMO_STEPS, SAMPLE_BRIEF } from "./demo";
import { STATE_FRAMES } from "./stateFrames";

type MenuTab = "status" | "link" | "face" | "call" | "sim";
const MENU_TABS: { id: MenuTab; label: string; icon: string }[] = [
  { id: "status", label: "Status", icon: "◉" }, { id: "link", label: "Sambungan", icon: "⌁" }, { id: "face", label: "Wajah", icon: "☺" },
  { id: "call", label: "Panggilan", icon: "☎" }, { id: "sim", label: "Simulasi", icon: "▶" },
];

interface LogLine { at: string; text: string }

const STATUS_LABEL = { off: "Tidak tersambung", connecting: "Menyambung…", open: "Tersambung", closed: "Terputus (mencoba lagi)", error: "Galat" } as const;

export function Simulator({ reducedMotion }: { reducedMotion: boolean }) {
  const sidebar = new URLSearchParams(window.location.search).get("layout") === "sidebar";
  const [mode, setModeState] = useState<FaceMode>(() => { try { const v = localStorage.getItem("nevo-hmi-face"); return v === "emoji" || v === "eyes" ? v : "lens"; } catch { return "lens"; } });
  const setMode = (m: FaceMode) => { setModeState(m); try { localStorage.setItem("nevo-hmi-face", m); } catch { /* abaikan */ } };
  const [open, setOpen] = useState(sidebar);
  const [tab, setTab] = useState<MenuTab>("status");
  const show = (t: MenuTab) => sidebar || tab === t;
  const { hmi, cfg, setCfg, status, detail, inject, subscribe, connect, disconnect, send } = useHmi();
  // sambung otomatis ke konfigurasi tersimpan (token gateway tidak tersimpan, jadi hanya mode lokal)
  useEffect(() => { if (cfg.mode === "local") connect(cfg); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const [callSettings, setCallSettingsState] = useState<CallSettings>(loadCallSettings);
  const setCallSettings = (c: CallSettings) => { setCallSettingsState(c); saveCallSettings(c); };
  const [override, setOverride] = useState<Expression | null>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number } | undefined>(undefined);
  const [log, setLog] = useState<LogLine[]>([]);
  const [demoRunning, setDemoRunning] = useState(false);
  const [autoPickup, setAutoPickup] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };

  const note = useCallback((text: string) => setLog((l) => [{ at: new Date().toLocaleTimeString("id-ID"), text }, ...l].slice(0, 60)), []);
  const push = useCallback((frame: unknown, text: string) => { inject(frame); setOverride(null); note(`← ${text}`); }, [inject, note]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const call = useCall({ send: (c, d = {}) => send(c, d), inject, subscribe, settings: callSettings, note });

  /** Robot simulasi: bereaksi terhadap frame dari HMI (jika tidak ada robot sungguhan). */
  const simulateRobot = useCallback((code: string) => {
    if (code !== "PRESENT_DONE") return;
    const ph = (phase: string) => ({ code: "PHASE", data: { sequence: 1, phase } });
    later(1200, () => push(ph("ROTATING"), "PHASE ROTATING (robot berputar)"));
    later(9500, () => push(ph("WAITING_PICKUP"), "PHASE WAITING_PICKUP"));
    if (autoPickup) {
      later(19000, () => push(ph("COLLECTED"), "PHASE COLLECTED (kamera: obat diambil)"));
      later(25000, () => push({ code: "POSITION", data: { x: 0.4, y: 0.1, battery: 80 } }, "POSITION (kembali ke home)"));
      later(31000, () => push({ code: "PHASE", data: { phase: "IDLE" } }, "PHASE IDLE (sampai home base)"));
    }
  }, [autoPickup, push]);

  const onSend = useCallback((code: string, data: Record<string, unknown> = {}) => {
    const real = send(code, data);
    note(`→ ${code} ${JSON.stringify(data)} ${real ? "(ke robot)" : "(simulasi)"}`);
    if (!real) simulateRobot(code);
  }, [send, note, simulateRobot]);

  const stopDemo = () => { timers.current.forEach(clearTimeout); timers.current = []; setDemoRunning(false); };
  const runDemo = () => {
    stopDemo();
    setDemoRunning(true);
    DEMO_STEPS.forEach((st) => later(st.atMs, () => push(st.frame, `${st.label}`)));
    later(DEMO_STEPS[DEMO_STEPS.length - 1].atMs + 500, () => setDemoRunning(false));
  };

  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setGaze({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 });
  };
  const gazeFromPointer = gaze !== undefined;
  const expression = override ?? expressionFor(hmi.state);
  const showData = shouldShowPatientData(hmi.state);
  const field = (k: "url" | "robotId" | "uiId" | "token", label: string, type = "text") => (
    <label className="range" style={{ gridTemplateColumns: "78px 1fr" }}>{label}
      <input type={type} value={cfg[k]} autoComplete="off" onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })}
        style={{ background: "#0d1219", color: "#e8edf3", border: "1px solid #2a3544", borderRadius: 6, padding: "5px 8px", font: "inherit", fontSize: 12 }} />
    </label>
  );

  const canCall = hmi.state === "ARRIVED" || hmi.state === "PRESENTING" || hmi.state === "WAITING_PICKUP";
  const stageEl = (
    <div className="stage" onPointerMove={onPointer} onPointerLeave={() => setGaze(undefined)} onDoubleClick={() => setOpen((o) => !o)}>
      <Stage hmi={hmi} mode={mode} gaze={gaze} reduced={reducedMotion} override={override} onSend={onSend} />
      {canCall && call.call.phase === "idle" && <button className="callFab" onClick={(e) => { e.stopPropagation(); void call.start(); }} onDoubleClick={(e) => e.stopPropagation()}>📞 Panggil dokter</button>}
      <CallOverlay call={call.call} local={call.local} remote={call.remote} error={call.error} onAccept={call.accept} onDecline={call.decline} onHangup={call.hangup} />
    </div>
  );

  return (
    <div className={sidebar ? "sim" : "kioskWrap"}>
      {stageEl}

      {(sidebar || open) && (() => {
        const panelEl = (
          <div className="panel">
        <div className="card" hidden={!show("status")}>
          <h2>State robot</h2>
          <div className="state" aria-live="polite">{STATE_LABELS[hmi.state]}</div>
          <div className="muted">Ekspresi: {EMOJI[expression]} · tujuan ke-{hmi.sequence ?? "-"} · baterai {hmi.battery ?? "?"}% · obat: {hmi.brief ? `${hmi.brief.items.length} item` : "-"}</div>
          <div className={`privacy pill ${showData ? "warn" : "ok"}`} role="status" style={{ display: "block", borderRadius: 10 }}>
            {showData ? "Data obat BOLEH tampil (di depan pasien)" : "Layar koridor: WAJAH SAJA (tanpa nama/obat)"}
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>{gazeFromPointer ? "Mata mengikuti pointer. " : "Gerakkan pointer di atas layar: mata mengikuti."}</p>
        </div>

        <div className="card" hidden={!show("link")}>
          <h2>Sambungan robot</h2>
          <div className="row" style={{ marginBottom: 8 }}>
            {([["sim", "Simulasi"], ["local", "WS lokal robot"], ["gateway", "Gateway (SI UI)"]] as [LinkMode, string][]).map(([m, l]) => (
              <button key={m} aria-pressed={cfg.mode === m} onClick={() => { setCfg({ ...cfg, mode: m, url: m === "local" ? "ws://localhost:8765" : m === "gateway" ? "ws://localhost:8083/ws/v1/deliveries" : cfg.url }); }}>{l}</button>
            ))}
          </div>
          {cfg.mode !== "sim" && (
            <>
              {field("url", "URL")}
              {field("robotId", "robot_id")}
              {field("uiId", "ui_id")}
              {cfg.mode === "gateway" && field("token", "token", "password")}
              <div className="row" style={{ marginTop: 8 }}>
                <button className="primary" onClick={() => connect(cfg)}>Sambungkan</button>
                <button onClick={disconnect}>Putus</button>
                <span className={`pill ${status === "open" ? "ok" : status === "error" ? "warn" : ""}`} role="status">{STATUS_LABEL[status]}{detail ? `: ${detail}` : ""}</span>
              </div>
              <p className="muted">Token tidak disimpan. Gateway: robot (mis. Postman) mengirim frame sebagai robot {cfg.robotId}; HMI menerima uplink-nya.</p>
            </>
          )}
        </div>

        <div className="card" hidden={!show("face")}>
          <h2>Mode wajah</h2>
          <div className="row">
            {FACE_MODES.map((m) => (<button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>))}
          </div>
        </div>

        <div className="card" hidden={!show("sim")}>
          <h2>Demo pengantaran</h2>
          <div className="row">
            <button className="primary" onClick={runDemo} disabled={demoRunning}>{demoRunning ? "Berjalan…" : "Jalankan demo"}</button>
            {demoRunning && <button onClick={stopDemo}>Hentikan</button>}
          </div>
          <p className="muted">Robot berangkat → tiba → HMI menjelaskan tiap obat (±1 menit) → kirim PRESENT_DONE → robot simulasi berputar, menunggu, obat diambil.</p>
          <label className="range" style={{ gridTemplateColumns: "auto 1fr" }}><input type="checkbox" checked={autoPickup} onChange={(e) => setAutoPickup(e.target.checked)} />Obat otomatis diambil (kamera)</label>
          <div className="row" style={{ marginTop: 6 }}>
            <button onClick={() => push({ code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } }, "PHASE COLLECTED")}>Obat diambil</button>
            <button onClick={() => push({ code: "PHASE", data: { sequence: 1, phase: "NOT_COLLECTED" } }, "PHASE NOT_COLLECTED")}>Timeout (tidak diambil)</button>
            <button onClick={() => push({ code: "BRIEF", data: SAMPLE_BRIEF }, "BRIEF contoh")}>Kirim BRIEF contoh</button>
          </div>
        </div>

        <div className="card" hidden={!show("sim")}>
          <h2>Paksa state (frame robot)</h2>
          <div className="row">
            {(Object.keys(STATE_FRAMES) as RobotState[]).map((s) => (
              <button key={s} onClick={() => { if (s === "LOW_BATTERY" || s === "ERROR") push(STATE_FRAMES.IDLE, "PHASE IDLE (reset)"); push(STATE_FRAMES[s], `${STATE_LABELS[s]}  ${JSON.stringify(STATE_FRAMES[s])}`); }}>{STATE_LABELS[s]}</button>
            ))}
          </div>
          <p className="muted">PRESENTING muncul otomatis setelah Tiba (tekan "Kirim BRIEF contoh" dulu agar ada obat).</p>
        </div>

        <div className="card" hidden={!show("face")}>
          <h2>Semua ekspresi</h2>
          <div className="row">
            {EXPRESSION_NAMES.map((n) => (<button key={n} aria-pressed={override === n} onClick={() => setOverride(override === n ? null : n)}>{EMOJI[n]}</button>))}
          </div>
        </div>

        <div className="card" hidden={!show("call")}>
          <h2>Panggilan video</h2>
          <div className="row">
            <button onClick={() => void call.simulateIncoming()} disabled={call.call.phase !== "idle"}>Dokter tiruan menelepon (uji kamera/mic)</button>
            <button onClick={() => void call.start()} disabled={call.call.phase !== "idle"}>Panggil dokter</button>
          </div>
          <label className="range" style={{ gridTemplateColumns: "auto 1fr" }}><input type="checkbox" checked={callSettings.autoAnswer} onChange={(e) => setCallSettings({ ...callSettings, autoAnswer: e.target.checked })} />Jawab otomatis panggilan dokter</label>
          <label className="range" style={{ gridTemplateColumns: "78px 1fr" }}>ICE (JSON)
            <input value={callSettings.iceServers} onChange={(e) => setCallSettings({ ...callSettings, iceServers: e.target.value })}
              style={{ background: "#0d1219", color: "#e8edf3", border: "1px solid #2a3544", borderRadius: 6, padding: "5px 8px", font: "inherit", fontSize: 12 }} />
          </label>
          <p className="muted">Butuh HTTPS atau localhost. Kosong ([]) = hanya jaringan lokal. Frame: CALL_REQUEST/ACCEPT/DECLINE/SIGNAL/END.</p>
        </div>

        <div className="card" hidden={!show("status")}>
          <h2>Log frame</h2>
          <div className="log" aria-label="Log frame">
            {log.length === 0 ? <div>Belum ada frame.</div> : log.map((l, i) => <div key={i}>{l.at}  {l.text}</div>)}
          </div>
        </div>
          </div>
        );
        if (sidebar) return panelEl;
        return (
          <div className="menu" role="dialog" aria-label="Menu pengaturan" onDoubleClick={(e) => e.stopPropagation()}>
            <nav className="menuRail" aria-label="Bagian menu">
              <div className="menuLogo">NEVO</div>
              {MENU_TABS.map((t) => (
                <button key={t.id} className="menuTab" aria-current={tab === t.id} onClick={() => setTab(t.id)}><span aria-hidden="true">{t.icon}</span>{t.label}</button>
              ))}
              <button className="menuClose" onClick={() => setOpen(false)}>Tutup</button>
            </nav>
            <section className="menuBody">
              <header className="menuHead"><h1>{MENU_TABS.find((t) => t.id === tab)?.label}</h1><span className="pill">{STATE_LABELS[hmi.state]}</span></header>
              {panelEl}
              <footer className="muted">Klik dua kali layar untuk menutup menu.</footer>
            </section>
          </div>
        );
      })()}
    </div>
  );
}
