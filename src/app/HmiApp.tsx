import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isFaceMode, type FaceMode } from "../face/Face";
import type { Expression } from "../face/expressions";
import { useVision } from "../vision/useVision";
import type { RobotState } from "../states/machine";
import { Stage } from "../Stage";
import { useHmi } from "../useHmi";
import { migrate, validate, type LinkConfig } from "../link/config";
import { CallOverlay } from "../call/CallOverlay";
import { useCall, loadCallSettings, saveCallSettings, type CallSettings } from "../call/useCall";
import { DEMO_STEPS, MAPPING_DEMO_STEPS, SAMPLE_BRIEF, SAMPLE_MRN } from "../sim/demo";
import { CATALOG, buildBrief, defaultPick, type Pick } from "../sim/catalog";
import { STATE_FRAMES } from "../sim/stateFrames";
import { DEFAULT_PREFS, usePrefs } from "../prefs";
import { useVoice } from "../audio/useVoice";
import { commandCue, playSfx, preloadSfx, STATE_CUE, type Cue } from "../audio/sfx";
import { keepScreenOn, setDeviceBrightness } from "../native";
import { Settings, type SectionId } from "../settings/Settings";
import type { SettingsCtx } from "../settings/context";
import { KEY_SETUP_DONE, SetupSheet } from "../settings/Setup";
import { KEY_CONFIG } from "../link/storage";
import { bootLink, Intro } from "../intro/Intro";
import { ROBOT_NAME } from "../link/presence";
import { ackReport, pendingReports, saveReport, type HmiReport } from "../present/report";
import { PinSetup } from "../settings/PinPad";
import { GooeyToaster } from "goey-toast";
import "goey-toast/styles.css";
import { notify, setNotifyGate } from "../ui/notify";

const VERSION = "0.2.0";
const params = new URLSearchParams(window.location.search);
const QA_TOD = (["auto", "day", "night"] as const).find((v) => v === params.get("tod"));
/** QA visual atau tata letak pengembangan: tanpa pembuka dan tanpa penyiapan agar tangkapan layar tetap sama. */
const QA_VISUAL = ["state", "expr", "settings", "face", "tod"].some((k) => params.has(k)) || params.get("layout") === "sidebar";
/** Pembuka hanya di depan state tenang; robot bertugas, Bersiap, atau henti darurat langsung tampil. */
const CALM = new Set<RobotState>(["IDLE", "SLEEPING"]);
const firstRun = () => { try { return !localStorage.getItem(KEY_CONFIG) && !localStorage.getItem(KEY_SETUP_DONE); } catch { return false; } };

/** Simulasi scanner genggam mode keyboard (HID): kirim karakter beruntun cepat lalu Enter. */
function typeScan(text: string) {
  for (const ch of text) window.dispatchEvent(new KeyboardEvent("keydown", { key: ch }));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
}

/** QA: `?link=local&ws=ws://IP:8765&robot=TFRB5&ui=TFUI5` (atau link=gateway/usb) — tidak disimpan ke tablet. */
function urlOverride(): LinkConfig | null {
  const link = params.get("link");
  if (!link || !["local", "gateway", "usb", "sim"].includes(link)) return null;
  const base = migrate(JSON.parse(localStorage.getItem("nevo-hmi-link") ?? "{}"));
  const ws = params.get("ws") ?? "";
  return {
    ...base, transport: link as LinkConfig["transport"],
    ...(link === "local" && ws ? { localUrl: ws } : {}), ...(link === "gateway" && ws ? { gatewayUrl: ws } : {}),
    ...(link === "usb" && params.get("port") ? { usbPort: Number(params.get("port")) } : {}),
    robotId: params.get("robot") ?? base.robotId, uiId: params.get("ui") ?? base.uiId,
  };
}

/**
 * Aplikasi tablet (kiosk). Layar penuh = wajah robot + presentasi; Mode Perawat (tahan pojok kanan atas + PIN)
 * membuka Pengaturan. `?layout=sidebar` menambatkan Pengaturan di samping layar untuk pengembangan.
 * Bila tidak tersambung ke robot sungguhan, frame keluar ditanggapi robot simulasi (demo).
 */
export function HmiApp({ reducedMotion }: { reducedMotion: boolean }) {
  const docked = params.get("layout") === "sidebar";
  const override = useMemo(urlOverride, []);
  const hmi = useHmi({ override });
  const { inject, subscribe, send } = hmi;
  const [prefs, setPrefs] = usePrefs();
  // QA: ?settings=<submenu> membuka Pengaturan langsung (tanpa Mode Perawat)
  const [settingsOpen, setSettingsOpen] = useState(params.has("settings"));
  // QA: ?face=<mode> dan ?tod=auto|day|night menimpa sementara (tidak disimpan)
  const [mode, setModeState] = useState<FaceMode>(() => { const q = params.get("face"); if (isFaceMode(q)) return q; try { const v = localStorage.getItem("nevo-hmi-face"); return isFaceMode(v) ? v : "care"; } catch { return "care"; } });
  const setMode = (m: FaceMode) => { setModeState(m); try { localStorage.setItem("nevo-hmi-face", m); } catch { /* abaikan */ } };
  const [faceOverride, setFaceOverride] = useState<Expression | null>((params.get("expr") as Expression | null) ?? null);
  const [visionOn, setVisionOnState] = useState<boolean>(() => { try { return localStorage.getItem("nevo-hmi-vision") === "1"; } catch { return false; } });
  const setVisionOn = (v: boolean) => { setVisionOnState(v); try { localStorage.setItem("nevo-hmi-vision", v ? "1" : "0"); } catch { /* abaikan */ } };
  const [callSettings, setCallSettingsState] = useState<CallSettings>(loadCallSettings);
  const setCallSettings = (c: CallSettings) => { setCallSettingsState(c); saveCallSettings(c); };
  const [picks, setPicks] = useState<Pick[]>(() => [defaultPick(CATALOG[0]), defaultPick(CATALOG[1])]);
  const brief = useCallback(() => buildBrief(picks), [picks]);
  const [demoRunning, setDemoRunning] = useState(false);
  const [autoPickup, setAutoPickup] = useState(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => { timers.current.push(setTimeout(fn, ms)); };
  const demoRef = useRef(false);
  const setDemo = (v: boolean) => { demoRef.current = v; setDemoRunning(v); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const note = useCallback((_t: string) => { /* log frame ada di useHmi (Diagnostik) */ }, []);
  const push = useCallback((frame: unknown, _label: string) => { inject(frame); setFaceOverride(null); }, [inject]);
  const call = useCall({ send: (c, d = {}) => send(c, d), inject, subscribe, settings: callSettings, note });

  /** Robot simulasi: bereaksi terhadap frame dari HMI (hanya bila tidak ada robot sungguhan). */
  const simulateRobot = useCallback((code: string) => {
    if (code !== "PRESENT_DONE") return;
    const ph = (phase: string) => ({ code: "PHASE", data: { sequence: 1, phase } });
    later(1200, () => push(ph("ROTATING"), "PHASE ROTATING"));
    later(9500, () => { push(ph("WAITING_PICKUP"), "PHASE WAITING_PICKUP"); if (!autoPickup) setDemo(false); });
    if (autoPickup) {
      later(19000, () => push(ph("COLLECTED"), "PHASE COLLECTED"));
      later(25000, () => push({ code: "POSITION", data: { x: 0.4, y: 0.1, battery: 80 } }, "POSITION"));
      later(31000, () => { push({ code: "PHASE", data: { phase: "IDLE" } }, "PHASE IDLE"); if (demoRef.current) setDemo(false); });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPickup, push]);

  // permintaan bantuan terakhir: dikirim ulang saat sambungan pulih agar web tidak ketinggalan
  const attentionRef = useRef<Record<string, unknown> | null>(null);
  // laporan hanya dikenal gateway; pada jalur lokal/USB disimpan sampai tablet tersambung ke gateway
  const gatewayRef = useRef(false);
  gatewayRef.current = hmi.cfg.transport === "gateway" && hmi.info.status === "session";
  const resendRef = useRef(new Map<string, ReturnType<typeof setInterval>>());
  const sfxRef = useRef((_c: Cue | null) => {});
  const onSend = useCallback((code: string, data: Record<string, unknown> = {}) => {
    sfxRef.current(commandCue(code));
    // Laporan disimpan dulu di tablet; dikirim ulang sampai backend menyimpannya. Hasil demo tidak dicatat.
    if (code === "HMI_REPORT") {
      if (demoRef.current) return;
      saveReport(data as unknown as HmiReport);
      if (gatewayRef.current) send(code, data);
      return;
    }
    // Selama demo, frame robot dibuat lokal: perintah HMI (PRESENT_DONE, PICKUP_CONFIRM, laporan) TIDAK dikirim ke
    // robot/gateway walau tersambung. Dulu PRESENT_DONE terkirim ke gateway, robot simulasi tidak jalan, dan layar
    // tertahan di "Sudah jelas? Terima kasih"; sekaligus mencegah demo memutar robot sungguhan.
    // Henti darurat SELALU dikirim ke robot.
    const real = demoRef.current && code !== "EMERGENCY_STOP" ? false : send(code, data);
    // Produksi: link putus TIDAK boleh memunculkan fase robot karangan. Simulasi hanya untuk mode dev.
    if (!real && import.meta.env.DEV) simulateRobot(code);
    // Link putus saat konfirmasi diambil: layar tablet sudah lanjut tapi robot masih menunggu. Kirim ulang sampai tersambung (maks 3 menit).
    if (code === "HMI_ATTENTION" && !demoRef.current) attentionRef.current = real && data.active === false ? null : data;
    // Henti darurat yang gagal terkirim diulang sampai terkirim atau layar henti berakhir.
    if (!real && ((code === "PICKUP_CONFIRM" && !demoRef.current) || code === "EMERGENCY_STOP")) {
      const estop = code === "EMERGENCY_STOP";
      const key = `${code}:${String(data.sequence)}`;
      if (!resendRef.current.has(key)) {
        let tries = 0;
        const iv = setInterval(() => {
          tries += 1;
          if (send(code, data) || (!estop && tries >= 90)) { clearInterval(iv); resendRef.current.delete(key); }
        }, estop ? 500 : 2000);
        resendRef.current.set(key, iv);
      }
    }
  }, [send, simulateRobot]);

  const stopDemo = () => { timers.current.forEach(clearTimeout); timers.current = []; setDemo(false); };
  const runDemo = () => {
    stopDemo(); setDemo(true); setSettingsOpen(false);
    push(STATE_FRAMES.IDLE, "reset demo");
    DEMO_STEPS.forEach((st) => later(st.atMs, () => push(st.code === "BRIEF" ? { code: "BRIEF", data: { ...brief(), patient: SAMPLE_BRIEF.patient, scheduleUrl: SAMPLE_BRIEF.scheduleUrl } } : st.frame, st.label)));
  };
  const runMappingDemo = () => {
    stopDemo(); setDemo(true); setSettingsOpen(false);
    push(STATE_FRAMES.IDLE, "reset demo pemetaan");
    MAPPING_DEMO_STEPS.forEach((st) => later(st.atMs, () => push(st.frame, st.label)));
    later(MAPPING_DEMO_STEPS[MAPPING_DEMO_STEPS.length - 1].atMs + 500, () => setDemo(false));
  };
  const onScanWait = useCallback((waiting: boolean) => {
    if (!waiting || !demoRef.current) return;
    later(3500, () => { if (demoRef.current) typeScan(SAMPLE_MRN); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const forceState = (st: RobotState) => {
    if (st === "LOW_BATTERY" || st === "ERROR") push(STATE_FRAMES.IDLE, "reset");
    const f = STATE_FRAMES[st];
    if (f) push(f, st);
  };

  // QA: ?state=<STATE> (BRIEF contoh + frame state), konsol dev: window.__hmiInject(frame)
  useEffect(() => {
    const forced = params.get("state") as RobotState | null;
    if (import.meta.env.DEV && forced && STATE_FRAMES[forced]) { inject({ code: "BRIEF", data: SAMPLE_BRIEF }); inject(STATE_FRAMES[forced]); if (forced === "MOVING") inject({ code: "ROUTE", data: { stops: [{ sequence: 1, room: "R-301" }] } }); }
    if (import.meta.env.DEV) (window as unknown as { __hmiInject?: typeof inject }).__hmiInject = inject;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // henti darurat mengambil alih dari state apa pun (kontrak hmi.md §10.4): Pengaturan ditutup agar layar merah terlihat
  useEffect(() => {
    const estop = hmi.hmi.state === "EMERGENCY_STOP";
    if (estop) setSettingsOpen(false);
    // Masuk henti: pelepasan robot yang tertunda batal. Keluar henti: pengulangan STOP yang belum terkirim batal.
    resendRef.current.forEach((iv, key) => {
      if (key.startsWith(estop ? "PICKUP_CONFIRM" : "EMERGENCY_STOP")) { clearInterval(iv); resendRef.current.delete(key); }
    });
  }, [hmi.hmi.state]);
  useEffect(() => {
    const a = attentionRef.current;
    if (hmi.info.status !== "session" || !a) return;
    if (send("HMI_ATTENTION", a) && a.active === false) attentionRef.current = null;
  }, [hmi.info.status, send]);
  const { onNotice } = hmi;
  useEffect(() => onNotice((n) => {
    if (n.code === "HMI_REPORT_ACK" && typeof n.data.missionId === "string" && typeof n.data.revision === "number") ackReport(n.data.missionId, n.data.revision);
  }), [onNotice]);
  useEffect(() => {
    if (hmi.info.status !== "session") return;
    const flush = () => { if (gatewayRef.current) pendingReports().slice(0, 10).forEach((r) => send("HMI_REPORT", { ...r })); };
    flush();
    const id = setInterval(flush, 60_000);
    return () => clearInterval(id);
  }, [hmi.info.status, send]);
  // Kiosk tanpa penjaga: setelah percobaan otomatis habis, coba lagi tiap menit.
  const reconnect = useRef(hmi.connect);
  reconnect.current = hmi.connect;
  useEffect(() => {
    if (hmi.info.status !== "failed") return;
    const id = setTimeout(() => reconnect.current(), 60_000);
    return () => clearTimeout(id);
  }, [hmi.info.status]);

  const vision = useVision(visionOn && call.call.phase === "idle", prefs.flipCamera, prefs.waveSensitivity);
  const voice = useVoice({ enabled: prefs.voiceOn, volume: (prefs.volume / 100) * (prefs.voiceVolume / 100), rate: prefs.voiceRate });
  // SFX: tiap state robot dan tiap perintah punya bunyi sendiri (audio/sfx.ts)
  const sfxVol = prefs.sfxOn ? (prefs.volume / 100) * (prefs.sfxVolume / 100) : 0;
  const sfx = useCallback((c: Cue | null) => { if (c) playSfx(c, sfxVol); }, [sfxVol]);
  sfxRef.current = sfx;
  // berkas SFX dimuat saat sentuhan pertama (AudioContext butuh gestur pengguna di WebView)
  useEffect(() => {
    const once = () => preloadSfx();
    window.addEventListener("pointerdown", once, { once: true });
    return () => window.removeEventListener("pointerdown", once);
  }, []);
  const prevState = useRef(hmi.hmi.state);
  useEffect(() => {
    if (prevState.current === hmi.hmi.state) return;
    prevState.current = hmi.hmi.state;
    sfx(STATE_CUE[hmi.hmi.state]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hmi.hmi.state]);
  const idleLike = hmi.hmi.state === "IDLE" || hmi.hmi.state === "SLEEPING";
  const lastPresent = useRef(false);
  useEffect(() => {
    if (vision.present && !lastPresent.current && hmi.hmi.state === "SLEEPING") inject({ code: "READY", data: {} });
    lastPresent.current = vision.present;
  }, [vision.present, hmi.hmi.state, inject]);
  const lastWaves = useRef(0);
  const [fakeWaves, setFakeWaves] = useState(0);
  useEffect(() => {
    if (vision.waves === lastWaves.current) return;
    lastWaves.current = vision.waves;
    if (!idleLike) return;
    inject({ code: "READY", data: {} }); setFaceOverride("greeting");
    const id = setTimeout(() => setFaceOverride((o) => (o === "greeting" ? null : o)), 3500);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vision.waves, idleLike, inject]);

  // pembuka → wajah menyapa (ekspresi greeting ~3 dtk), hanya bila robot sedang tenang
  const [intro, setIntro] = useState(!QA_VISUAL);
  const endIntro = useCallback(() => setIntro(false), []);
  const greeted = useRef(QA_VISUAL);
  useEffect(() => {
    if (intro && !CALM.has(hmi.hmi.state)) { greeted.current = true; setIntro(false); }
  }, [intro, hmi.hmi.state]);
  useEffect(() => {
    if (intro || greeted.current) return;
    greeted.current = true;
    setFaceOverride((o) => o ?? "greeting");
    sfx("wake");
    // tanpa cleanup: StrictMode menjalankan efek dua kali, dan greeted mencegah jalan kedua memasang ulang timer
    setTimeout(() => setFaceOverride((o) => (o === "greeting" ? null : o)), 3000);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro]);
  // sapaan tidak boleh tertinggal di wajah bila robot mulai bertugas dalam 3 dtk itu
  useEffect(() => { if (!CALM.has(hmi.hmi.state)) setFaceOverride((o) => (o === "greeting" ? null : o)); }, [hmi.hmi.state]);

  // penyiapan pertama kali: tunggu identitas perangkat termuat (paired baru pasti setelah instanceId ada)
  const [setup, setSetup] = useState(false);
  const setupChecked = useRef(QA_VISUAL || !!override);
  useEffect(() => {
    if (intro || setupChecked.current || hmi.instanceId === null) return;
    setupChecked.current = true;
    // konfigurasi .env yang sudah lengkap (WS lokal/USB, atau gateway yang sudah dipasangkan) tidak diganggu
    const c = hmi.cfg;
    const incomplete = c.transport === "sim" || validate(c).length > 0 || (c.transport === "gateway" && !hmi.paired);
    if (firstRun() && incomplete && CALM.has(hmi.hmi.state)) setSetup(true);
  }, [intro, hmi.instanceId, hmi.paired, hmi.cfg, hmi.hmi.state]);
  useEffect(() => { if (hmi.hmi.state === "EMERGENCY_STOP") setSetup(false); }, [hmi.hmi.state]);

  // notifikasi hanya untuk staf (Pengaturan/penyiapan terbuka) dan tidak pernah menutupi henti darurat
  const staffView = settingsOpen || setup || docked;
  useEffect(() => { setNotifyGate({ staff: staffView, estop: hmi.hmi.state === "EMERGENCY_STOP" }); }, [staffView, hmi.hmi.state]);
  const prevLink = useRef(hmi.info.status);
  useEffect(() => {
    const was = prevLink.current, now = hmi.info.status;
    prevLink.current = now;
    if (was === now || hmi.cfg.transport === "sim") return;
    const id = "link";
    if (now === "retrying" && was === "session") notify.warning("Sambungan terputus", "Tablet mencoba lagi otomatis.", id);
    else if (now === "failed") notify.error("Gagal tersambung", "Periksa Wi-Fi tablet dan alamat, lalu sambung lagi.", id);
    else if (now === "revoked") notify.error("Tablet dicabut", "Pasangkan ulang dengan kode baru dari admin.", id);
    else if (now === "replaced") notify.warning("Sesi diambil alih", "Perangkat lain sekarang memegang sesi tablet ini.", id);
  }, [hmi.info.status, hmi.cfg.transport]);
  const robotOnline = hmi.robotOnline, inSession = hmi.info.status === "session";
  useEffect(() => {
    if (!inSession) return;
    if (robotOnline) { notify.success(`${ROBOT_NAME} tersambung`, undefined, "link"); return; }
    // jeda: kabar robot menyusul sesaat setelah sesi gateway terbuka
    const t = setTimeout(() => notify.warning(`${ROBOT_NAME} belum tersambung`, "Tablet sudah masuk ke server. Nyalakan robot atau periksa internetnya.", "link"), 2000);
    return () => clearTimeout(t);
  }, [robotOnline, inSession]);

  // tanda kecil di pojok: tablet atau robot tidak tersambung > 5 dtk
  const linkDown = hmi.cfg.transport !== "sim" && !robotOnline;
  const [linkDot, setLinkDot] = useState(false);
  useEffect(() => {
    if (!linkDown) { setLinkDot(false); return; }
    const id = setTimeout(() => setLinkDot(true), 5000);
    return () => clearTimeout(id);
  }, [linkDown]);

  const [nativeBright, setNativeBright] = useState(false);
  useEffect(() => { void keepScreenOn(); }, []);
  useEffect(() => { void setDeviceBrightness(prefs.brightness).then(setNativeBright); }, [prefs.brightness]);
  const dimOpacity = nativeBright ? 0 : ((100 - prefs.brightness) / 100) * 0.85;
  const [gaze, setGaze] = useState<{ x: number; y: number } | undefined>(undefined);
  const onPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    setGaze({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 });
  };

  const ctx: SettingsCtx = {
    hmi, prefs, setPrefs, voice, sfx: (c: Cue) => playSfx(c, sfxVol),
    vision: { on: visionOn, setOn: setVisionOn, status: vision.status, error: vision.error, present: vision.present, waves: vision.waves + fakeWaves, stream: vision.stream, nose: vision.nose, hand: vision.hand, simulateWave: () => setFakeWaves((n) => n + 1) },
    call: { settings: callSettings, setSettings: setCallSettings, phase: call.call.phase, start: () => void call.start(), simulateIncoming: () => void call.simulateIncoming() },
    face: { mode, setMode, override: faceOverride, setOverride: setFaceOverride },
    dev: {
      running: demoRunning, run: runDemo, runMapping: runMappingDemo, stop: stopDemo, autoPickup, setAutoPickup, picks, setPicks,
      sendBrief: () => push({ code: "BRIEF", data: { ...brief(), scheduleUrl: SAMPLE_BRIEF.scheduleUrl } }, "BRIEF"), push, forceState, scan: typeScan, sampleMrn: SAMPLE_MRN,
    },
    version: VERSION,
  };

  const stageEl = (
    <div className="stage" onPointerMove={onPointer} onPointerLeave={() => setGaze(undefined)}>
      <Stage hmi={hmi.hmi} mode={mode} voice={voice} waves={vision.waves + fakeWaves} paused={call.call.phase !== "idle"}
        linked={hmi.cfg.transport !== "sim" && hmi.info.status === "session"} rescanPickup={prefs.rescanPickup} autoReturn={prefs.autoReturn} blinkEverySec={prefs.blinkEverySec} gaze={visionOn ? vision.gaze : gaze} reduced={reducedMotion}
        timeOfDay={QA_TOD ?? prefs.timeOfDay} override={faceOverride} onSend={onSend} onScanWait={onScanWait} onCue={sfx}
        onOpenSettings={docked ? undefined : () => setSettingsOpen(true)} onLocalFrame={(f) => inject(f)} />
      <CallOverlay reduced={reducedMotion} mode={mode} volume={(prefs.volume / 100) * (prefs.voiceVolume / 100)} call={call.call} local={call.local} remote={call.remote} error={call.error} />
    </div>
  );

  return (
    <div className={docked ? "sim simDocked" : "kioskWrap"}>
      {stageEl}
      {docked ? <div className="simSettings"><Settings ctx={ctx} docked initial={(params.get("settings") || undefined) as SectionId | undefined} /></div> : settingsOpen && <Settings ctx={ctx} initial={(params.get("settings") || undefined) as SectionId | undefined} onClose={() => setSettingsOpen(false)} />}
      {/* PIN bawaan diketahui umum: diganti saat petugas membuka Pengaturan dan robot sedang tidak melayani pasien */}
      {settingsOpen && !docked && !QA_VISUAL && prefs.pin === DEFAULT_PREFS.pin && CALM.has(hmi.hmi.state) &&
        <PinSetup reject={DEFAULT_PREFS.pin} onDone={(pin) => setPrefs({ pin, pinEnabled: true })} onCancel={() => setSettingsOpen(false)} />}
      {setup && !settingsOpen && <SetupSheet ctx={ctx} onDone={() => setSetup(false)} />}
      {linkDot && linkDown && !docked && !intro && call.call.phase === "idle" && hmi.hmi.state !== "EMERGENCY_STOP" && <span className="linkDot" role="status">{hmi.info.status === "unpaired" || hmi.info.status === "revoked" ? "Tablet belum dipasangkan" : inSession ? `${ROBOT_NAME} belum tersambung` : "Sambungan terputus"}</span>}
      {intro && <Intro reduced={reducedMotion} link={bootLink(hmi.cfg, hmi.info.status, hmi.instanceId !== null, robotOnline)} onDone={endIntro} />}
      <GooeyToaster position="top-center" offset={16} theme="light" preset="smooth" spring={!reducedMotion} sound={false} closeOnEscape={false} visibleToasts={3} duration={4000} />
      <div className="dimmer" style={{ opacity: dimOpacity }} aria-hidden="true" />
    </div>
  );
}

