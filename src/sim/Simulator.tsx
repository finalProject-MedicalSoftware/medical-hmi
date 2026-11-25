import { useCallback, useEffect, useRef, useState } from "react";
import { Face, FACE_MODES, type FaceMode } from "../face/Face";
import { useVision } from "../vision/useVision";
import { Icon, type IconName } from "../ui/Icon";
import { EXPRESSION_NAMES, EMOJI, type Expression } from "../face/expressions";
import { expressionFor, shouldShowPatientData, STATE_LABELS, type RobotState } from "../states/machine";
import { Stage } from "../Stage";
import { useHmi } from "../useHmi";
import type { LinkMode } from "../link/robotLink";
import { CallOverlay } from "../call/CallOverlay";
import { useCall, loadCallSettings, saveCallSettings, type CallSettings } from "../call/useCall";
import { DEMO_STEPS, SAMPLE_BRIEF, SAMPLE_MRN } from "./demo";

/** Simulasi scanner genggam mode keyboard (HID): kirim karakter beruntun cepat lalu Enter. */
function typeScan(text: string) {
  for (const ch of text) window.dispatchEvent(new KeyboardEvent("keydown", { key: ch }));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
}
import { CATALOG, buildBrief, defaultPick, type Pick } from "./catalog";
import { usePrefs } from "../prefs";
import { useVoice } from "../audio/useVoice";
import { isNative, keepScreenOn, setDeviceBrightness } from "../native";
import { PinPad } from "../settings/PinPad";
import { STATE_FRAMES } from "./stateFrames";

type MenuTab = "basic" | "link" | "face" | "camera" | "call" | "meds" | "sim" | "security" | "about";
const MENU_GROUPS: { label: string; tabs: { id: MenuTab; label: string; icon: IconName }[] }[] = [
  { label: "Umum", tabs: [{ id: "basic", label: "Dasar", icon: "sun" }, { id: "link", label: "Sambungan", icon: "link" }] },
  { label: "Pengalaman", tabs: [{ id: "face", label: "Wajah", icon: "face" }, { id: "camera", label: "Kamera", icon: "camera" }, { id: "call", label: "Panggilan", icon: "phone" }] },
  { label: "Konten", tabs: [{ id: "meds", label: "Obat", icon: "cross" }] },
  { label: "Sistem", tabs: [{ id: "sim", label: "Simulasi", icon: "play" }, { id: "security", label: "Keamanan", icon: "lock" }, { id: "about", label: "Tentang", icon: "info" }] },
];
const MENU_TABS = MENU_GROUPS.flatMap((g) => g.tabs.map((t) => ({ ...t, group: g.label })));
const MEALS = [["ANYTIME", "Kapan saja"], ["BEFORE_MEAL", "Sebelum makan"], ["AFTER_MEAL", "Sesudah makan"], ["WITH_MEAL", "Bersama makan"]] as const;

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <label className="slider"><span className="sliderTop"><b>{label}</b><span className="sliderVal">{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></label>
  );
}
function CamPreview({ stream, nose, flip }: { stream: MediaStream; nose?: { x: number; y: number }; flip: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (ref.current) { ref.current.srcObject = stream; void ref.current.play().catch(() => undefined); } }, [stream]);
  return (
    <div className="camPrev"><video ref={ref} muted playsInline />
      {nose && <span className="camDot" style={{ left: `${nose.x * 100}%`, top: `${nose.y * 100}%` }} />}
      <span className="camHint">{nose ? "Wajah terdeteksi" : "Mencari wajah…"}{flip ? " · arah dibalik" : ""}</span></div>
  );
}
function SCard({ icon, tone, eyebrow, title, children, hidden }: { icon: IconName; tone: "amber" | "blue" | "teal" | "rose" | "violet" | "slate"; eyebrow: string; title: string; children: React.ReactNode; hidden?: boolean }) {
  return (
    <section className="scard" hidden={hidden}>
      <header><span className={`sicon ${tone}`} aria-hidden="true"><Icon name={icon} /></span><div><p className="seyebrow">{eyebrow}</p><h2>{title}</h2></div></header>
      {children}
    </section>
  );
}

interface LogLine { at: string; text: string }

const STATUS_LABEL = { off: "Tidak tersambung", connecting: "Menyambung…", open: "Tersambung", closed: "Terputus (mencoba lagi)", error: "Galat" } as const;

export function Simulator({ reducedMotion }: { reducedMotion: boolean }) {
  const sidebar = new URLSearchParams(window.location.search).get("layout") === "sidebar";
  const [mode, setModeState] = useState<FaceMode>(() => { try { const v = localStorage.getItem("nevo-hmi-face"); return v === "eyes" ? v : "care"; } catch { return "care"; } });
  const setMode = (m: FaceMode) => { setModeState(m); try { localStorage.setItem("nevo-hmi-face", m); } catch { /* abaikan */ } };
  const [open, setOpen] = useState(sidebar);
  const [tab, setTab] = useState<MenuTab>("basic");
  const [prefs, setPrefs] = usePrefs();
  const [pinOpen, setPinOpen] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [picks, setPicks] = useState<Pick[]>(() => [defaultPick(CATALOG[0]), defaultPick(CATALOG[1])]);
  const brief = () => buildBrief(picks);
  const show = (t: MenuTab) => sidebar || tab === t;
  const { hmi, cfg, setCfg, status, detail, inject, subscribe, connect, disconnect, send } = useHmi();
  // sambung otomatis ke konfigurasi tersimpan (token gateway tidak tersimpan, jadi hanya mode lokal)
  useEffect(() => { if (cfg.mode === "local") connect(cfg); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const [visionOn, setVisionOnState] = useState<boolean>(() => { try { return localStorage.getItem("nevo-hmi-vision") === "1"; } catch { return false; } });
  const setVisionOn = (v: boolean) => { setVisionOnState(v); try { localStorage.setItem("nevo-hmi-vision", v ? "1" : "0"); } catch { /* abaikan */ } };
  const [callSettings, setCallSettingsState] = useState<CallSettings>(loadCallSettings);
  const setCallSettings = (c: CallSettings) => { setCallSettingsState(c); saveCallSettings(c); };
  const [override, setOverride] = useState<Expression | null>(null);
  const [gaze, setGaze] = useState<{ x: number; y: number } | undefined>(undefined);
  const [log, setLog] = useState<LogLine[]>([]);
  const [demoRunning, setDemoRunning] = useState(false);
  const [autoPickup, setAutoPickup] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
  const demoRef = useRef(false);
  const setDemo = (v: boolean) => { demoRef.current = v; setDemoRunning(v); };

  const note = useCallback((text: string) => setLog((l) => [{ at: new Date().toLocaleTimeString("id-ID"), text }, ...l].slice(0, 60)), []);
  const push = useCallback((frame: unknown, text: string) => { inject(frame); setOverride(null); note(`← ${text}`); }, [inject, note]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const call = useCall({ send: (c, d = {}) => send(c, d), inject, subscribe, settings: callSettings, note });

  /** Robot simulasi: bereaksi terhadap frame dari HMI (jika tidak ada robot sungguhan). */
  const simulateRobot = useCallback((code: string) => {
    if (code !== "PRESENT_DONE") return;
    const ph = (phase: string) => ({ code: "PHASE", data: { sequence: 1, phase } });
    later(1200, () => push(ph("ROTATING"), "PHASE ROTATING (robot berputar)"));
    later(9500, () => { push(ph("WAITING_PICKUP"), "PHASE WAITING_PICKUP"); if (!autoPickup) setDemo(false); });
    if (autoPickup) {
      later(19000, () => push(ph("COLLECTED"), "PHASE COLLECTED (kamera: obat diambil)"));
      later(25000, () => push({ code: "POSITION", data: { x: 0.4, y: 0.1, battery: 80 } }, "POSITION (kembali ke home)"));
      later(31000, () => { push({ code: "PHASE", data: { phase: "IDLE" } }, "PHASE IDLE (sampai home base)"); if (demoRef.current) { setDemo(false); note("Demo selesai"); } });
    }
  }, [autoPickup, push]);

  const onSend = useCallback((code: string, data: Record<string, unknown> = {}) => {
    const real = send(code, data);
    note(`→ ${code} ${JSON.stringify(data)} ${real ? "(ke robot)" : "(simulasi)"}`);
    if (!real) simulateRobot(code);
  }, [send, note, simulateRobot]);

  const stopDemo = () => { timers.current.forEach(clearTimeout); timers.current = []; setDemo(false); };
  /** Demo penuh: init robot → tugas → tiba → scan gelang otomatis → aturan pakai → berputar → diambil → pulang. */
  const runDemo = () => {
    stopDemo();
    setDemo(true);
    push(STATE_FRAMES.IDLE, "PHASE IDLE (reset demo)");
    DEMO_STEPS.forEach((st) => later(st.atMs, () => push(st.code === "BRIEF" ? { code: "BRIEF", data: { ...brief(), patient: SAMPLE_BRIEF.patient } } : st.frame, `${st.label}`)));
  };
  // layar meminta scan gelang → di demo, "pasien" mendekatkan gelang setelah jeda singkat (seperti scanner genggam)
  const onScanWait = useCallback((waiting: boolean) => {
    if (!waiting || !demoRef.current) return;
    later(3500, () => { if (demoRef.current) { typeScan(SAMPLE_MRN); note(`scan gelang ${SAMPLE_MRN} (demo)`); } });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note]);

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

  const vision = useVision(visionOn && call.call.phase === "idle", prefs.flipCamera, prefs.waveSensitivity);
  const voice = useVoice({ enabled: prefs.voiceOn, volume: (prefs.volume / 100) * (prefs.voiceVolume / 100), rate: prefs.voiceRate });
  const idleLike = hmi.state === "IDLE" || hmi.state === "SLEEPING";
  const lastPresent = useRef(false);
  useEffect(() => {
    if (vision.present && !lastPresent.current && hmi.state === "SLEEPING") { inject({ code: "READY", data: {} }); note("kamera: ada orang, bangun"); }
    lastPresent.current = vision.present;
  }, [vision.present, hmi.state, inject, note]);
  const lastWaves = useRef(0);
  const [fakeWaves, setFakeWaves] = useState(0); // uji jeda tanya tanpa kamera
  useEffect(() => {
    if (vision.waves === lastWaves.current) return;
    lastWaves.current = vision.waves;
    if (!idleLike) return;
    inject({ code: "READY", data: {} }); setOverride("greeting"); note("kamera: lambaian terdeteksi");
    const id = setTimeout(() => setOverride((o) => (o === "greeting" ? null : o)), 3500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vision.waves, idleLike, inject, note]);
  const stageEl = (
    <div className="stage" onPointerMove={onPointer} onPointerLeave={() => setGaze(undefined)} onDoubleClick={() => (open ? setOpen(false) : prefs.pinEnabled ? setPinOpen(true) : setOpen(true))}>
      <Stage hmi={hmi} mode={mode} voice={voice} waves={vision.waves + fakeWaves} paused={call.call.phase !== "idle"} onCallRequest={() => { note("kamera: lambaian saat jeda tanya, panggil dokter"); void call.start(); }} blinkEverySec={prefs.blinkEverySec} gaze={visionOn ? vision.gaze : gaze} reduced={reducedMotion} timeOfDay={prefs.timeOfDay} override={override} onSend={onSend} onScanWait={onScanWait} />
      <CallOverlay reduced={reducedMotion} volume={(prefs.volume / 100) * (prefs.voiceVolume / 100)} call={call.call} local={call.local} remote={call.remote} error={call.error} onAccept={call.accept} onDecline={call.decline} onHangup={call.hangup} />
    </div>
  );

  const upd = (code: string, patch: Partial<Pick>) => setPicks((l) => l.map((p) => (p.code === code ? { ...p, ...patch } : p)));
  const toggle = (code: string) => setPicks((l) => (l.some((p) => p.code === code) ? l.filter((p) => p.code !== code) : [...l, defaultPick(CATALOG.find((c) => c.code === code)!)]));
  const [nativeBright, setNativeBright] = useState(false);
  useEffect(() => { void keepScreenOn(); }, []);
  useEffect(() => { void setDeviceBrightness(prefs.brightness).then(setNativeBright); }, [prefs.brightness]);
  const dimOpacity = nativeBright ? 0 : ((100 - prefs.brightness) / 100) * 0.85;

  const cards = (
    <>
      <SCard hidden={!show("basic")} icon="sun" tone="amber" eyebrow="Tampilan" title="Kecerahan layar">
        <div className="sbox"><Slider label="Kecerahan" min={10} max={100} unit="%" value={prefs.brightness} onChange={(v) => setPrefs({ brightness: v })} />
          <p className="muted">Meredupkan layar agar nyaman di ruangan gelap. {isNative() ? "Mengatur kecerahan tablet." : "Di browser hanya meredupkan layar; di APK mengatur kecerahan tablet."}</p></div>
      </SCard>
      <SCard hidden={!show("basic")} icon="sun" tone="amber" eyebrow="Tampilan" title="Siang / malam">
        <div className="seg">
          {([["auto", "Otomatis"], ["day", "Siang"], ["night", "Malam"]] as const).map(([v, l]) => (
            <button key={v} aria-pressed={prefs.timeOfDay === v} onClick={() => setPrefs({ timeOfDay: v })}>{l}</button>
          ))}
        </div>
        <p className="muted">Suasana kamar 3D. Otomatis: malam pukul 18.00–05.59 mengikuti jam tablet. Adegan "obat tidak diambil" selalu malam.</p>
      </SCard>
      <SCard hidden={!show("basic")} icon="volume" tone="blue" eyebrow="Suara" title="Volume">
        <div className="sbox"><Slider label="Volume utama" min={0} max={100} unit="%" value={prefs.volume} onChange={(v) => setPrefs({ volume: v })} />
          <Slider label="Volume suara dokter" min={0} max={100} unit="%" value={prefs.voiceVolume} onChange={(v) => setPrefs({ voiceVolume: v })} /></div>
      </SCard>

      <SCard hidden={!show("basic")} icon="speech" tone="violet" eyebrow="Suara robot" title="Ucapan penjelasan obat">
        <label className="switchRow"><span><b>Robot berbicara</b><small>Membacakan nama obat dan aturan pakai persis seperti teks di layar (suara Indonesia perangkat).</small></span>
          <input type="checkbox" role="switch" checked={prefs.voiceOn} onChange={(e) => setPrefs({ voiceOn: e.target.checked })} /></label>
        <div className="sbox" style={{ marginTop: 12 }}><Slider label="Kecepatan bicara" min={0.6} max={1.3} step={0.05} unit="×" value={prefs.voiceRate} onChange={(v) => setPrefs({ voiceRate: v })} />
          <div className="row"><button onClick={() => voice.speak("Obat 1 dari 2: Paracetamol 500mg Tablet. Minum 1 tablet. 3 kali sehari. Sesudah makan.")}>Tes suara</button>
            <span className={`pill ${voice.supported && voice.voiceName ? "ok" : "warn"}`}>{!voice.supported ? "Perangkat tanpa TTS" : voice.voiceName ? `Suara: ${voice.voiceName}` : "Suara Indonesia tidak ditemukan (pakai bawaan)"}</span></div></div>
      </SCard>

      <SCard hidden={!show("link")} icon="link" tone="teal" eyebrow="Robot" title="Sambungan robot">
        <div className="seg">
          {([["sim", "Simulasi"], ["local", "WS lokal robot"], ["gateway", "Gateway (SI UI)"]] as [LinkMode, string][]).map(([m, l]) => (
            <button key={m} aria-pressed={cfg.mode === m} onClick={() => { setCfg({ ...cfg, mode: m, url: m === "local" ? "ws://localhost:8765" : m === "gateway" ? "ws://localhost:8083/ws/v1/deliveries" : cfg.url }); }}>{l}</button>
          ))}
        </div>
        {cfg.mode !== "sim" && (
          <div className="sbox">
            {field("url", "URL")}{field("robotId", "robot_id")}{field("uiId", "ui_id")}{cfg.mode === "gateway" && field("token", "token", "password")}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="primary" onClick={() => connect(cfg)}>Sambungkan</button><button onClick={disconnect}>Putus</button>
              <span className={`pill ${status === "open" ? "ok" : status === "error" ? "warn" : ""}`} role="status">{STATUS_LABEL[status]}{detail ? `: ${detail}` : ""}</span>
            </div>
            <p className="muted">Token tidak disimpan. Gateway: robot (mis. Postman) mengirim frame sebagai robot {cfg.robotId}; HMI menerima uplink-nya.</p>
          </div>
        )}
      </SCard>

      <SCard hidden={!show("face")} icon="face" tone="violet" eyebrow="Tampilan" title="Mode wajah">
        <div className="tiles">
          {FACE_MODES.map((m) => (
            <button key={m.id} className="tile" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
              <span className="tileArt"><Face mode={m.id} expression="friendly" reducedMotion /></span><span className="tileLabel">{m.label}</span>
            </button>
          ))}
        </div>
      </SCard>
      <SCard hidden={!show("face")} icon="eye" tone="teal" eyebrow="Kehidupan wajah" title="Kedipan mata">
        <div className="sbox"><Slider label="Rata-rata kedip tiap" min={1} max={8} step={0.5} unit=" dtk" value={prefs.blinkEverySec} onChange={(v) => setPrefs({ blinkEverySec: v })} />
          <p className="muted">Waktunya acak di sekitar nilai ini. Tiap kedip bisa kedua mata, hanya kiri, atau hanya kanan.</p></div>
      </SCard>
      <SCard hidden={!show("face")} icon="sparkle" tone="rose" eyebrow="Uji" title="Semua ekspresi">
        <div className="row">{EXPRESSION_NAMES.map((n) => (<button key={n} aria-pressed={override === n} onClick={() => setOverride(override === n ? null : n)}>{EMOJI[n]}</button>))}</div>
      </SCard>

      <SCard hidden={!show("camera")} icon="camera" tone="blue" eyebrow="Kamera pintar (M4)" title="Deteksi orang & lambaian">
        <label className="switchRow"><span><b>Aktifkan</b><small>Mata mengikuti wajah, bangun saat ada orang, balas lambaian. Diproses di tablet, tidak merekam atau mengirim gambar.</small></span>
          <input type="checkbox" role="switch" checked={visionOn} onChange={(e) => setVisionOn(e.target.checked)} /></label>
        <div className="row" style={{ marginTop: 10 }}>
          <span className={`pill ${vision.status === "on" ? "ok" : vision.status === "error" ? "warn" : ""}`} role="status">
            {vision.status === "off" ? "Mati" : vision.status === "loading" ? "Memuat model…" : vision.status === "on" ? (vision.present ? "Ada orang" : "Tidak ada orang") : `Galat: ${vision.error}`}
          </span><span className="pill">Lambaian: {vision.waves}</span><button onClick={() => setFakeWaves((n) => n + 1)}>Simulasikan lambaian</button>
        </div>
        <label className="switchRow" style={{ marginTop: 10 }}><span><b>Balik arah kiri-kanan</b><small>Nyalakan bila mata robot menoleh ke arah yang salah.</small></span>
          <input type="checkbox" role="switch" checked={prefs.flipCamera} onChange={(e) => setPrefs({ flipCamera: e.target.checked })} /></label>
        {visionOn && vision.stream && <CamPreview stream={vision.stream} nose={vision.nose} flip={prefs.flipCamera} />}
        {visionOn && <WaveTrainer hand={vision.hand} waves={vision.waves} sens={prefs.waveSensitivity} onSens={(v) => setPrefs({ waveSensitivity: v })} />}
        <p className="muted">Kamera mati otomatis saat panggilan video. Model MediaPipe di public/models (<code>npm run prepare:vision</code>).</p>
      </SCard>

      <SCard hidden={!show("call")} icon="phone" tone="teal" eyebrow="Video call" title="Panggilan dokter">
        <div className="row">
          <button onClick={() => void call.simulateIncoming()} disabled={call.call.phase !== "idle"}>Dokter tiruan menelepon (uji kamera/mic)</button>
          <button onClick={() => void call.start()} disabled={call.call.phase !== "idle"}>Panggil dokter</button>
        </div>
        <label className="switchRow" style={{ marginTop: 10 }}><span><b>Jawab otomatis panggilan dokter</b></span>
          <input type="checkbox" role="switch" checked={callSettings.autoAnswer} onChange={(e) => setCallSettings({ ...callSettings, autoAnswer: e.target.checked })} /></label>
        <label className="range" style={{ gridTemplateColumns: "78px 1fr", marginTop: 8 }}>ICE (JSON)<input value={callSettings.iceServers} onChange={(e) => setCallSettings({ ...callSettings, iceServers: e.target.value })} /></label>
        <p className="muted">Butuh HTTPS atau localhost. Kosong ([]) = hanya jaringan lokal. Frame: CALL_REQUEST/ACCEPT/DECLINE/SIGNAL/END.</p>
      </SCard>

      <SCard hidden={!show("meds")} icon="cross" tone="rose" eyebrow="Database sementara (SIMRS)" title="Pilih obat untuk animasi">
        <div className="medList">
          {CATALOG.map((c) => {
            const pick = picks.find((p) => p.code === c.code);
            return (
              <div key={c.code} className={`medRow ${pick ? "on" : ""}`}>
                <label className="medHead"><input type="checkbox" checked={!!pick} onChange={() => toggle(c.code)} /><span><b>{c.name}</b><small>{c.category}{c.handling !== "NONE" ? ` · ${c.handling}` : ""} · {c.route}</small></span></label>
                {pick && c.route !== "INJECTION" && (
                  <div className="medCtl">
                    <label>Jumlah<select value={pick.amount} onChange={(e) => upd(c.code, { amount: Number(e.target.value) })}>{[0.5, 1, 1.5, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {c.doseUnit}</option>)}</select></label>
                    <label>Kali/hari<select value={pick.timesPerDay} onChange={(e) => upd(c.code, { timesPerDay: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}×</option>)}</select></label>
                    <label>Makan<select value={pick.mealTiming} onChange={(e) => upd(c.code, { mealTiming: e.target.value as Pick["mealTiming"] })}>{MEALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    <label>Hari<select value={pick.durationDays ?? 0} onChange={(e) => upd(c.code, { durationDays: Number(e.target.value) || null })}>{[0, 3, 5, 7, 10, 14, 21].map((n) => <option key={n} value={n}>{n || "-"}</option>)}</select></label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" disabled={picks.length === 0} onClick={() => push({ code: "BRIEF", data: brief() }, `BRIEF ${picks.length} obat terpilih`)}>Kirim BRIEF obat terpilih</button>
          <span className="pill">{picks.length} dipilih</span>
        </div>
        <p className="muted">Animasi aturan pakai memakai obat yang dipilih di sini (nama, bentuk, jumlah, jam, makan, lama). Daftar mengikuti seed SIMRS Dummy.</p>
      </SCard>

      <SCard hidden={!show("sim")} icon="play" tone="amber" eyebrow="Pengembang" title="Demo pengantaran">
        <div className="row">
          <button className="primary" onClick={runDemo} disabled={demoRunning}>{demoRunning ? "Berjalan…" : "Jalankan demo"}</button>{demoRunning && <button onClick={stopDemo}>Hentikan</button>}
          <button onClick={() => typeScan(SAMPLE_MRN)} title="Seperti scanner genggam: ketik MRN cepat + Enter">Scan gelang (cocok)</button><button onClick={() => typeScan("SYN-MRN-999")}>Scan gelang (pasien lain)</button>
        </div>
        <p className="muted">Dari awal sampai akhir: robot menyala (layar persiapan, frame INIT asli dipercepat) → menerima tugas → berjalan → tiba → scan gelang otomatis → aturan pakai obat terpilih → PRESENT_DONE → berputar → obat diambil → pulang ke home.</p>
        <label className="switchRow"><span><b>Obat otomatis diambil (kamera)</b></span><input type="checkbox" role="switch" checked={autoPickup} onChange={(e) => setAutoPickup(e.target.checked)} /></label>
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={() => push({ code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } }, "PHASE COLLECTED")}>Obat diambil</button>
          <button onClick={() => push({ code: "PHASE", data: { sequence: 1, phase: "NOT_COLLECTED" } }, "PHASE NOT_COLLECTED")}>Timeout (tidak diambil)</button>
        </div>
      </SCard>
      <SCard hidden={!show("sim")} icon="flag" tone="slate" eyebrow="Pengembang" title="Paksa state (frame robot)">
        <div className="row">
          {(Object.keys(STATE_FRAMES) as RobotState[]).map((st) => (
            <button key={st} onClick={() => { if (st === "LOW_BATTERY" || st === "ERROR") push(STATE_FRAMES.IDLE, "PHASE IDLE (reset)"); push(STATE_FRAMES[st], `${STATE_LABELS[st]}  ${JSON.stringify(STATE_FRAMES[st])}`); }}>{STATE_LABELS[st]}</button>
          ))}
        </div>
        <p className="muted">PRESENTING muncul otomatis setelah Tiba (kirim BRIEF dulu di tab Obat).</p>
      </SCard>
      <SCard hidden={!show("sim")} icon="list" tone="slate" eyebrow="Pengembang" title="Log frame">
        <div className="log" aria-label="Log frame">{log.length === 0 ? <div>Belum ada frame.</div> : log.map((l, i) => <div key={i}>{l.at}  {l.text}</div>)}</div>
      </SCard>

      <SCard hidden={!show("security")} icon="lock" tone="rose" eyebrow="Akses" title="PIN pengaturan">
        <label className="switchRow"><span><b>Minta PIN saat membuka pengaturan</b><small>Mati selama pengujian. Nyalakan sebelum dipakai di ruangan.</small></span>
          <input type="checkbox" role="switch" checked={prefs.pinEnabled} onChange={(e) => setPrefs({ pinEnabled: e.target.checked })} /></label>
        <div className="sbox" style={{ marginTop: 12 }}>
          <label className="range" style={{ gridTemplateColumns: "96px 1fr" }}>PIN baru<input inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="4 digit" /></label>
          <div className="row" style={{ marginTop: 10 }}><button className="primary" disabled={newPin.length !== 4} onClick={() => { setPrefs({ pin: newPin }); setNewPin(""); note("PIN pengaturan diganti"); }}>Simpan PIN</button></div>
          <p className="muted">Bila PIN dinyalakan: ketuk dua kali layar, masukkan PIN. Bawaan 1234; ganti sebelum dipakai.</p>
        </div>
      </SCard>

      <SCard hidden={!show("about")} icon="info" tone="blue" eyebrow="Status" title="Robot & aplikasi">
        <div className="state" aria-live="polite">{STATE_LABELS[hmi.state]}</div>
        <div className="muted">Ekspresi: {EMOJI[expression]} · tujuan ke-{hmi.sequence ?? "-"} · baterai {hmi.battery ?? "?"}% · obat: {hmi.brief ? `${hmi.brief.items.length} item` : "-"}</div>
        <div className={`privacy pill ${showData ? "warn" : "ok"}`} role="status" style={{ display: "block", borderRadius: 10, marginTop: 8 }}>{showData ? "Data obat BOLEH tampil (di depan pasien)" : "Layar koridor: WAJAH SAJA (tanpa nama/obat)"}</div>
        <p className="muted">{gazeFromPointer ? "Mata mengikuti pointer. " : "Gerakkan pointer di atas layar: mata mengikuti. "}HMI NEVO v0.1.0 · Medical Delivery System</p>
      </SCard>
    </>
  );

  return (
    <div className={sidebar ? "sim" : "kioskWrap"}>
      {stageEl}
      {pinOpen && <PinPad pin={prefs.pin} onCancel={() => setPinOpen(false)} onSuccess={() => { setPinOpen(false); setOpen(true); }} />}
      {sidebar ? <div className="panel">{cards}</div> : open && (
        <div className="menu" role="dialog" aria-label="Menu pengaturan" onDoubleClick={(e) => e.stopPropagation()}>
          <header className="menuTop">
            <div className="menuBrand"><span className="menuLogo">NEVO</span><span className="menuEyebrow">Konfigurasi<br /><b>Pengaturan</b></span></div>
            <div className="menuChips"><span className="chip teal">{MENU_TABS.find((t) => t.id === tab)?.group}</span><span className="chip">{STATE_LABELS[hmi.state]}</span><button className="menuClose" onClick={() => setOpen(false)}>Tutup <Icon name="close" /></button></div>
          </header>
          <nav className="menuRail" aria-label="Bagian menu">
            {MENU_GROUPS.map((g) => (
              <div className="menuGroup" key={g.label}><span className="menuGroupLabel">{g.label}</span>
                {g.tabs.map((t) => (<button key={t.id} className="menuTab" aria-current={tab === t.id} onClick={() => setTab(t.id)}><span aria-hidden="true"><Icon name={t.icon} /></span>{t.label}</button>))}
              </div>
            ))}
          </nav>
          <section className="menuBody">
            <h1 className="menuTitle">{MENU_TABS.find((t) => t.id === tab)?.label}</h1>
            <div className="panel">{cards}</div>
          </section>
        </div>
      )}
      <div className="dimmer" style={{ opacity: dimOpacity }} aria-hidden="true" />
    </div>
  );
}

/** Latihan lambaian: tunjukkan syarat yang terpenuhi (tangan terlihat → terangkat → terbuka → ayunan) dan kepekaan. */
function WaveTrainer({ hand, waves, sens, onSens }: { hand?: { seen: boolean; raised: boolean; open: boolean; swings: number; need: number }; waves: number; sens: "low" | "mid" | "high"; onSens: (v: "low" | "mid" | "high") => void }) {
  const [flash, setFlash] = useState(false);
  const last = useRef(waves);
  useEffect(() => {
    if (waves === last.current) return;
    last.current = waves; setFlash(true);
    const id = setTimeout(() => setFlash(false), 1500);
    return () => clearTimeout(id);
  }, [waves]);
  const step = (ok: boolean | undefined, label: string) => <span className={`pill ${ok ? "ok" : ""}`}><Icon name={ok ? "check" : "circle"} /> {label}</span>;
  const need = hand?.need ?? 2;
  return (
    <div className="sbox" style={{ marginTop: 10 }}>
      <b>Latihan lambaian</b>
      <p className="muted" style={{ margin: "4px 0 8px" }}>Angkat telapak terbuka setinggi wajah, lalu goyangkan kiri-kanan {need}×.</p>
      <div className="row">{step(hand?.seen, "Tangan terlihat")}{step(hand?.raised, "Terangkat")}{step(hand?.open, "Telapak terbuka")}</div>
      <div className="row" style={{ marginTop: 8, alignItems: "center" }}>
        Ayunan: {Array.from({ length: need }, (_, i) => <span key={i} style={{ display: "inline-block", width: 14, height: 14, borderRadius: 7, margin: "0 3px", background: i < (hand?.swings ?? 0) ? "#22d3ee" : "#2a3544" }} />)}
        {flash && <span className="pill ok" role="status"><Icon name="hand" /> Lambaian terdeteksi!</span>}
      </div>
      <div className="row" style={{ marginTop: 8 }}>Kepekaan:
        {([["low", "Rendah"], ["mid", "Sedang"], ["high", "Tinggi"]] as const).map(([v, l]) => <button key={v} aria-pressed={sens === v} onClick={() => onSens(v)}>{l}</button>)}
      </div>
    </div>
  );
}
