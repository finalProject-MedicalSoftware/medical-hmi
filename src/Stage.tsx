import { AnimatePresence, motion } from "framer-motion";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VoiceApi } from "./audio/useVoice";
import { CAPTION_WORD, CAPTION_WORDS, DELAY, DUR, EASE, SCENE_VARIANTS, SPRING } from "./motion";
import { Face, type FaceMode } from "./face/Face";
import type { Cue } from "./audio/sfx";
import type { Expression } from "./face/expressions";
import { currentDestination, ESTOP_CLEAR, SKIP_DONE, SKIP_STOP, expressionFor, shouldShowPatientData, type HmiState } from "./states/machine";
import { buildTimeline, type Entry } from "./meds/timeline";
import { MotionCard } from "./cards/MotionCard";
import { RecipeCard } from "./cards/RecipeCard";
import { SAY } from "./audio/phrases";
import type { Step } from "./meds/steps";
import type { TimeOfDay, WorldPhase } from "./world3d/World3D";
import { AllergyCard, IdentifyPanel, RescanCard, SummaryPanel, TrayPanel } from "./present/Panels";
import { placementText } from "./meds/types";
import { loadReport, newReport, reportFrame, type HandOverMethod, type HmiReport, type SkipMethod } from "./present/report";
import { BootScreen, RobotStatus } from "./status/RobotStatus";
import { RouteCard } from "./status/RouteCard";
import { useNight } from "./theme";
import { FLAG_SHOW_MS, MappingScreen } from "./present/MappingScreen";
import { NurseHotspot } from "./nurse/NurseMode";
import type { ScanMethod } from "./identity/WristbandScan";

// three.js dimuat terpisah (chunk sendiri) agar layar wajah tetap cepat tampil.
const World3D = lazy(() => import("./world3d/World3D"));

/** Pengingat 60 dtk; pada 120 dtk perawat dipanggil (HMI_ATTENTION). Robot hanya dilepas perawat, kecuali `autoReturn` dinyalakan di Pengaturan. */
export const PICKUP_REMINDER_MS = 60_000;
export const PICKUP_TIMEOUT_MS = 120_000;
/** Pengingat suara diulang tiap menit, paling banyak sekian kali (tidak mengganggu bangsal terus-menerus). */
const PICKUP_REMINDER_MAX = 5;
/** Tunggu PHASE dari robot setelah PRESENT_DONE; lebih lama dari ini = robot tidak berputar. */
const NO_ROTATE_WAIT_MS = 4_000;
/** Gelang harus tidak cocok sekian kali sebelum perawat dipanggil. */
export const IDENTITY_TRIES = 3;
/** Pasien memanggil perawat saat jeda tanya: penjelasan ditahan paling lama selama ini. */
const NURSE_WAIT_MS = 120_000;
/** `autoReturn`: sesudah perawat dipanggil dan tidak ada tanggapan selama ini, obat dibawa kembali. */
export const AUTO_RETURN_MS = 5 * 60_000;
/** `rescanPickup`: gelang baru dibaca sesudah pasien sempat mengambil obatnya. */
const RESCAN_ARM_MS = 15_000;
/** Robot sudah meninggalkan bed (atau tidak bertugas). */
const LEFT_BED = new Set<HmiState["state"]>(["TASK_RECEIVED", "MOVING", "IDLE", "SLEEPING", "BOOTING"]);
/** Lama layar "Terima kasih" sebelum kembali diam. */
const COLLECTED_HOLD_MS = 6_000;
/** Kompartemen kosong ditampilkan sebentar setelah PHASE COLLECTED. */
export const TAKEN_SHOW_MS = 2600;
/** Lirikan mata ke gambar tray: mulai setelah panel tampil, lalu kembali ke pasien. */
const GLANCE_DELAY_MS = 900, GLANCE_MS = 1400, GLANCE_AT = { x: 0.9, y: 0.6 };

export interface StageProps {
  hmi: HmiState;
  mode: FaceMode;
  blinkEverySec?: number;
  voice?: VoiceApi;
  gaze?: { x: number; y: number };
  reduced: boolean;
  /** Siang/malam kamar 3D: auto = jam tablet. */
  timeOfDay?: TimeOfDay;
  override?: Expression | null;
  /** Jumlah lambaian dari kamera (naik 1 tiap lambaian). Saat jeda tanya, lambaian = minta panggil perawat. */
  waves?: number;
  /** Sambungan ke robot hidup (tanpa ini robot tidak pernah dilepas otomatis). */
  linked?: boolean;
  /** Pilihan di samping pasien (Pengaturan > Keamanan), bawaan mati. */
  rescanPickup?: boolean;
  autoReturn?: boolean;
  /** Panggilan sedang berjalan: presentasi ditahan di langkah sekarang. */
  paused?: boolean;
  /** Kirim frame ke robot (PRESENT_DONE dll). */
  onSend: (code: string, data?: Record<string, unknown>) => void;
  /** Dipanggil saat layar mulai/berhenti menunggu scan gelang (dipakai demo simulator untuk scan otomatis). */
  onScanWait?: (waiting: boolean) => void;
  /** efek suara aksi lokal (scan gelang, sentuhan wajah, adegan) */
  onCue?: (cue: Cue) => void;
  /** Mode Perawat → Pengaturan (tidak ada bila Pengaturan sudah ditambatkan di samping). */
  onOpenSettings?: () => void;
  /** Frame lokal yang tidak dikirim ke robot (mis. ESTOP_CLEAR dari perawat). */
  onLocalFrame?: (frame: unknown) => void;
}

/**
 * Jalankan garis waktu presentasi selama `active`; panggil onDone sekali saat selesai.
 * `goTo(i)` melompat ke entri i (Ulangi / Belum paham / mode perawat / jawaban cek pemahaman).
 * Selama `busy` (robot bicara, panggilan, atau langkah yang DITAHAN seperti scan gelang) garis waktu menunggu.
 */
export function usePresentation(active: boolean, timeline: Entry[], onDone: () => void, busy: { current: boolean }) {
  const [idx, setIdx] = useState(0);
  const [jump, setJump] = useState({ to: 0, n: 0 });
  const doneRef = useRef(false);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (!active) { doneRef.current = false; setIdx(0); setJump((j) => (j.to === 0 ? j : { to: 0, n: j.n + 1 })); return; }
    let i = Math.min(jump.to, timeline.length - 1);
    setIdx(i);
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      // minimal `ms`; bila robot masih bicara / langkah ditahan, tunggu sampai selesai + jeda napas (tempo tidak terburu-buru).
      // Langkah terakhir ("Sudah jelas? Terima kasih") juga ditunggu sampai selesai diucapkan, baru PRESENT_DONE → robot berputar.
      const advance = () => {
        if (timeline[i].kind === "done") { if (!doneRef.current) { doneRef.current = true; cb.current(); } return; }
        i += 1; setIdx(i); next();
      };
      // jeda napas setelah suara selesai (dicek dua kali); penutup lebih singkat agar robot segera berputar
      const breath = timeline[i].kind === "done" ? 350 : 700;
      const waitVoice = (calm: number) => { t = setTimeout(() => (busy.current ? waitVoice(0) : calm > 0 ? advance() : waitVoice(breath)), busy.current ? 200 : calm || breath); };
      t = setTimeout(() => (busy.current ? waitVoice(0) : advance()), timeline[i].ms);
    };
    next();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, timeline, jump]);
  const goTo = useCallback((to: number) => setJump((j) => ({ to: Math.max(0, to), n: j.n + 1 })), []);
  return { entry: timeline[Math.min(idx, timeline.length - 1)], idx, goTo, jumpN: jump.n };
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
      <motion.circle cx={45} cy={45} r={r} fill="none" strokeWidth={9} strokeLinecap="round"
        strokeDasharray={c} initial={false} animate={{ strokeDashoffset: c * (1 - Math.min(1, Math.max(0, fraction))), stroke: fraction > 0.5 ? "#F59E0B" : "#22D3EE" }}
        transition={{ duration: DUR.ringTick, ease: "linear" }} transform="rotate(-90 45 45)" />
    </svg>
  );
}

interface View { panel?: "identify" | "allergy" | "summary" | "tray"; phase?: WorldPhase; step?: Step; caption: string; sub?: string; expr: Expression; dots?: { n: number; i: number }; ring?: { fraction: number; label: string } }

export function Stage({ hmi, mode, blinkEverySec, voice, gaze, reduced, override, onSend, waves = 0, linked = false, rescanPickup = false, autoReturn = false, paused = false, timeOfDay = "auto", onScanWait, onOpenSettings, onLocalFrame, onCue }: StageProps) {
  const presenting = hmi.state === "ARRIVED" || hmi.state === "PRESENTING";
  const timeline = useMemo(() => buildTimeline(hmi.brief), [hmi.brief]);
  const busy = useRef(false);
  const report = useRef<HmiReport | null>(null);
  const [idStatus, setIdStatus] = useState<"waiting" | "retry" | "blocked" | "ok">("waiting");
  const missionId = hmi.brief?.missionId ?? hmi.skip?.missionId ?? null;
  const send = useRef(onSend);
  send.current = onSend;
  /** Ubah laporan lalu kirim revisi barunya (HmiApp menyimpannya sampai dibalas). Tanpa missionId hanya dihitung lokal. */
  const commit = (r: HmiReport, patch: Partial<HmiReport> = {}) => {
    Object.assign(r, patch);
    r.revision += 1;
    if (r.missionId) send.current("HMI_REPORT", reportFrame(r));
  };
  /** Laporan tujuan ini; setelah tablet termuat ulang dilanjutkan dari yang tersimpan. */
  const currentReport = (): HmiReport | null => {
    if (report.current && (!missionId || report.current.missionId === missionId)) return report.current;
    if (!missionId) return null;
    report.current = loadReport(missionId) ?? { ...newReport(hmi.sequence ?? 1, !!hmi.brief?.patient, missionId), arrivedAt: null };
    return report.current;
  };
  const track = (patch: (r: HmiReport) => Partial<HmiReport>) => { const r = currentReport(); if (r) commit(r, patch(r)); };
  // satu laporan per misi + status gelang per tujuan (BRIEF baru / mulai menjelaskan)
  useEffect(() => {
    if (!presenting) return;
    const required = !!hmi.brief?.patient;
    const prev = report.current;
    if (!prev || !missionId || prev.missionId !== missionId) {
      if (prev?.missionId && !prev.final) commit(prev, { outcome: "ABORTED", final: true, finishedAt: new Date().toISOString() });
      report.current = (missionId ? loadReport(missionId) : null) ?? newReport(hmi.sequence ?? 1, required, missionId);
    }
    // dilanjutkan setelah henti darurat atau termuat ulang: gelang dipindai lagi, hitungan sebelumnya tetap
    track((r) => ({ outcome: "IN_PROGRESS", final: false, pickupMethod: null, finishedAt: null,
      identity: { ...r.identity, required, verified: !required, method: required ? null : "not_required" } }));
    setIdStatus(required ? "waiting" : "ok");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, hmi.brief]);
  // Robot tanpa kode putar tidak pernah mengirim PHASE setelah PRESENT_DONE: lanjut sendiri ke layar ambil obat.
  const local = useRef(onLocalFrame);
  local.current = onLocalFrame;
  const [presentDone, setPresentDone] = useState(false);
  useEffect(() => {
    if (!presenting) { setPresentDone(false); return; }
    if (!presentDone) return;
    const t = setTimeout(() => local.current?.({ code: "PHASE", data: { sequence: hmi.sequence ?? 1, phase: "WAITING_PICKUP" } }), NO_ROTATE_WAIT_MS);
    return () => clearTimeout(t);
  }, [presenting, presentDone, hmi.sequence]);
  // Robot baru disuruh pulang SETELAH layar "Terima kasih" selesai dan wajah kembali.
  const homeTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (!["EMERGENCY_STOP", "ERROR", "STUCK"].includes(hmi.state)) return;
    clearTimeout(homeTimer.current);
    homeTimer.current = undefined;
  }, [hmi.state]);
  // Robot pergi tanpa konfirmasi di tablet (dilepas dari web, dipulangkan, misi diganti): tutup laporannya.
  useEffect(() => {
    const r = report.current;
    if (!r || homeTimer.current || !LEFT_BED.has(hmi.state)) return;
    if (!r.final) commit(r, { outcome: r.outcome === "NOT_COLLECTED" ? "NOT_COLLECTED" : "ABORTED", final: true, finishedAt: new Date().toISOString() });
    report.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hmi.state]);
  const handOver = (method: HandOverMethod) => {
    if (homeTimer.current) return;
    const r = currentReport();
    const finishedAt = new Date().toISOString();
    const rotate = hmi.brief?.rotateSequence;
    const sequence = rotate ?? hmi.sequence ?? 1;
    onLocalFrame?.({ code: "PHASE", data: { sequence: hmi.sequence ?? 1, phase: "COLLECTED" } });
    homeTimer.current = setTimeout(() => {
      homeTimer.current = undefined;
      send.current("PICKUP_CONFIRM", { sequence, method });
      if (r) commit(r, { outcome: "HANDED_OVER", pickupMethod: method, final: true, finishedAt });
    }, COLLECTED_HOLD_MS + 500);
  };
  /**
   * Obat tidak diserahkan (ditekan perawat, atau `autoReturn`). Pada mode putar robot menunggu dua kali di bed yang sama: lepas goal tiba,
   * tunggu selesai berputar (skip.ready), baru lepas goal putar dengan collected:false.
   */
  const skipMethod = useRef<SkipMethod>("NURSE_SKIP");
  const skipStop = (method: SkipMethod) => {
    skipMethod.current = method;
    // laporan lebih dulu: gateway membuang catatan obat pasien ini sebelum robot bergerak
    track(() => ({ outcome: "NOT_COLLECTED", pickupMethod: method }));
    const rotate = hmi.brief?.rotateSequence;
    const goal = hmi.skip?.goal ?? rotate ?? hmi.sequence ?? 1;
    clearTimeout(homeTimer.current);
    homeTimer.current = undefined;
    const ready = hmi.skip ? hmi.skip.ready : !rotate || hmi.state === "WAITING_PICKUP";
    if (!ready && hmi.state !== "ROTATING") onSend("PICKUP_CONFIRM", { sequence: goal - 1, method: "SKIP_ADVANCE" });
    onLocalFrame?.({ code: SKIP_STOP, data: { goal, ready } });
  };
  const skipReady = hmi.state === "NOT_COLLECTED" && hmi.skip?.ready && !hmi.skip.held ? hmi.skip.goal : null;
  useEffect(() => {
    if (skipReady === null) return;
    const r = currentReport();
    const t = setTimeout(() => {
      send.current("PICKUP_CONFIRM", { sequence: skipReady, collected: false, method: skipMethod.current });
      if (r) commit(r, { outcome: "NOT_COLLECTED", pickupMethod: skipMethod.current, final: true, finishedAt: new Date().toISOString() });
      local.current?.({ code: SKIP_DONE, data: {} });
    }, COLLECTED_HOLD_MS + 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipReady]);
  // Sesudah "Terima kasih", kembali ke wajah biasa walau robot tidak mengirim status.
  useEffect(() => {
    if (hmi.state !== "COLLECTED") return;
    const t = setTimeout(() => local.current?.({ code: "PHASE", data: { phase: "IDLE" } }), COLLECTED_HOLD_MS);
    return () => clearTimeout(t);
  }, [hmi.state]);
  const finish = () => {
    const rotate = hmi.brief?.rotateSequence;
    if (rotate) {
      // goal pertama selesai dijelaskan -> lepas robot ke goal putar; layar ambil obat menunggu GOAL_COMPLETE-nya
      onSend("PICKUP_CONFIRM", { sequence: rotate - 1, method: "ROTATE_ADVANCE" });
      onLocalFrame?.({ code: "PHASE", data: { sequence: hmi.sequence ?? 1, phase: "ROTATING" } });
    } else setPresentDone(true);
    onSend("PRESENT_DONE", { sequence: hmi.sequence ?? 1 });
    track(() => ({ presentDoneAt: new Date().toISOString() }));
  };
  const { entry, goTo, jumpN } = usePresentation(presenting, timeline, finish, busy);
  // langkah DITAHAN: scan gelang sampai cocok (atau perawat melewati)
  const held = presenting && entry.kind === "identify" && idStatus !== "ok";
  // Pasien memanggil perawat: penjelasan menunggu sebentar; panel perawat terbuka juga menahan langkah berikutnya.
  const [nurseAskedAt, setNurseAskedAt] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const asking = presenting && entry.kind === "ask";
  const now = useNow(hmi.state === "WAITING_PICKUP" || hmi.state === "COLLECTED" || asking);
  const nurseHold = asking && nurseAskedAt !== null && now - nurseAskedAt < NURSE_WAIT_MS;
  busy.current = !!voice?.speaking || paused || held || nurseHold || panelOpen;
  useEffect(() => { setNurseAskedAt(null); }, [missionId, hmi.brief]);
  const askNurse = () => {
    if (nurseAskedAt === null) { setNurseAskedAt(Date.now()); voice?.speak(SAY.nurseAsked); }
    track(() => ({ doctorCalled: true }));
  };
  const scanCb = useRef(onScanWait);
  scanCb.current = onScanWait;
  useEffect(() => { scanCb.current?.(held); }, [held]);
  useEffect(() => {
    if (presenting && entry.kind === "allergy") track(() => ({ allergyShown: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, presenting]);
  const onScan = (v: "match" | "mismatch", method: ScanMethod) => {
    if (v === "match") {
      setIdStatus("ok");
      onCue?.("scanOk");
      track((r) => ({ outcome: "IN_PROGRESS", identity: { ...r.identity, verified: true, method } }));
      voice?.speak(SAY.identified);
      return;
    }
    onCue?.("scanFail");
    const mism = (currentReport()?.identity.mismatches ?? 0) + 1;
    const blocked = mism >= IDENTITY_TRIES;
    track((r) => ({ outcome: blocked ? "IDENTITY_BLOCKED" : "IN_PROGRESS", identity: { ...r.identity, mismatches: mism } }));
    setIdStatus(blocked ? "blocked" : "retry");
    voice?.speak(blocked ? SAY.identifyWrong : SAY.identifyRetry);
  };
  const [staffRequest, setStaffRequest] = useState(0);
  const askStart = useRef(0);
  useEffect(() => { if (asking) askStart.current = Date.now(); }, [asking]);
  // lambaian saat jeda tanya → minta panggil perawat (sekali per jeda)
  const lastWaves = useRef(waves);
  useEffect(() => {
    if (waves === lastWaves.current) return;
    lastWaves.current = waves;
    if (asking && !paused) askNurse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waves]);
  const showData = shouldShowPatientData(hmi.state);
  // Mapping: tiap titik baru (ACK FLAGGED) → wajah senang sebentar + bunyi "cocok".
  const flagCount = hmi.mapping?.flags.length ?? 0;
  const [flagFlash, setFlagFlash] = useState(false);
  const seenFlags = useRef(flagCount);
  useEffect(() => {
    if (flagCount <= seenFlags.current) { seenFlags.current = flagCount; return; }
    seenFlags.current = flagCount;
    if (hmi.state !== "MAPPING") return;
    onCue?.("scanOk");
    setFlagFlash(true);
    const t = setTimeout(() => setFlagFlash(false), FLAG_SHOW_MS - 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flagCount]);
  const r = reduced;

  // Suara: satu kalimat per perubahan layar (selaras dengan teks di layar dan data SIMRS).
  const entryIdx = timeline.indexOf(entry);
  // semua langkah obat yang sedang dijelaskan → satu kartu Remotion yang bertahan selama obat itu (bukan satu kartu per langkah)
  const recipe = useMemo(() => {
    if (entry.kind !== "step") return null;
    const steps = timeline.flatMap((e) => (e.kind === "step" && e.itemIndex === entry.itemIndex ? [e.step] : []));
    return { item: entry.itemIndex, steps, index: entry.stepIndex };
  }, [timeline, entry]);
  const elapsedPickup = hmi.state === "WAITING_PICKUP" ? now - hmi.since : 0;
  // Minta perawat datang (gateway → web). Hanya pemberitahuan; nomor yang dikirim = urutan manifest dari BRIEF.
  const attentionSeq = hmi.brief?.sequence ?? null;
  const attention = attentionSeq === null ? null : held && idStatus === "blocked" ? "IDENTITY_BLOCKED" : elapsedPickup >= PICKUP_TIMEOUT_MS ? "PICKUP_TIMEOUT" : nurseAskedAt !== null ? "NURSE_REQUEST" : null;
  useEffect(() => {
    if (!attention) return;
    send.current("HMI_ATTENTION", { sequence: attentionSeq, reason: attention, active: true });
    return () => send.current("HMI_ATTENTION", { sequence: attentionSeq, reason: attention, active: false });
  }, [attention, attentionSeq]);
  // Bawaan mati. Perawat sudah dipanggil tetapi tidak ada tanggapan: obat dibawa kembali lewat jalur "tidak diserahkan".
  // Panggilan, Mode Perawat terbuka, atau sambungan putus mengulang hitungan dari awal.
  const returnFor = autoReturn && linked && !paused && !panelOpen && (attention === "IDENTITY_BLOCKED" || attention === "PICKUP_TIMEOUT") ? attention : null;
  const skipRef = useRef(skipStop);
  skipRef.current = skipStop;
  useEffect(() => {
    if (!returnFor) return;
    const t = setTimeout(() => skipRef.current("AUTO_NO_RESPONSE"), AUTO_RETURN_MS);
    return () => clearTimeout(t);
  }, [returnFor, missionId]);
  const rescanOpen = rescanPickup && !paused && !panelOpen && !!hmi.brief?.patient && elapsedPickup >= RESCAN_ARM_MS;
  // sesudah konfirmasi ambil: gambar tray dengan kompartemen kosong tampil sebentar sebelum "Terima kasih" saja
  const takenShown = hmi.state === "COLLECTED" && !!hmi.brief?.placement && now - hmi.since < TAKEN_SHOW_MS;
  const speech = ((): { key: string; text: string; chime?: boolean } | null => {
    switch (hmi.state) {
      case "ARRIVED": case "PRESENTING": return { key: `P${entryIdx}-${jumpN}`, text: entry.say, chime: entry.kind === "greet" };
      case "IN_CALL": return { key: "IN_CALL", text: SAY.calling };
      case "ROTATING": return { key: "ROTATING", text: SAY.rotating };
      case "WAITING_PICKUP": return elapsedPickup >= PICKUP_REMINDER_MS ? { key: `PICK2-${Math.min(PICKUP_REMINDER_MAX, Math.floor(elapsedPickup / PICKUP_REMINDER_MS))}`, text: SAY.pickupReminder } : { key: "PICK1", text: SAY.pickup, chime: true };
      case "COLLECTED": return { key: "COLLECTED", text: SAY.thanks };
      case "NOT_COLLECTED": return hmi.skip && !hmi.skip.ready && !hmi.skip.held ? { key: "SKIP_ROTATE", text: SAY.rotating } : { key: "NOT_COLLECTED", text: SAY.notCollected };
      case "EMERGENCY_STOP": return { key: "ESTOP", text: SAY.estop };
      default: return null;
    }
  })();
  useEffect(() => {
    if (!voice) return;
    if (!speech) { voice.cancel(); return; }
    if (speech.chime) voice.chime();
    const id = setTimeout(() => voice.speak(speech.text), speech.chime ? 420 : 120);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech?.key, voice?.supported]);

  const view: View = (() => {
    switch (hmi.state) {
      case "ARRIVED":
      case "PRESENTING": {
        if (entry.kind === "greet") return { phase: "arrive", caption: "Obat Anda sudah tiba", sub: "Mohon perhatikan cara memakainya", expr: "greeting" };
        if (entry.kind === "ask" && nurseAskedAt !== null) return { phase: "arrive", caption: "Perawat sudah dipanggil", sub: "Mohon tunggu, perawat akan datang", expr: "calling" };
        if (entry.kind === "ask") return {
          phase: "arrive", caption: "Ada pertanyaan untuk perawat?", sub: "Lambaikan tangan untuk memanggil perawat", expr: "eager",
          ring: { fraction: Math.min(1, (now - askStart.current) / entry.ms), label: "Sisa waktu menjawab" },
        };
        if (entry.kind === "done") return { phase: "done", caption: "Sudah jelas? Terima kasih", sub: "Sebentar lagi robot berputar ke tempat obat.", expr: "happy" };
        if (entry.kind === "identify") return { phase: "arrive", caption: idStatus === "ok" ? "Gelang cocok" : "Tunjukkan gelang Anda", sub: "Memastikan obat ini untuk Anda", expr: idStatus === "blocked" ? "concerned" : idStatus === "ok" ? "happy" : "eager", panel: "identify" };
        if (entry.kind === "allergy") return { phase: "arrive", caption: "Perhatian: catatan alergi", sub: "Dari rekam medis Anda", expr: "concerned", panel: "allergy" };
        if (entry.kind === "summary") return { phase: "done", caption: "Jadwal obat Anda", sub: hmi.brief?.scheduleUrl ? "Keluarga bisa memindai QR untuk menyimpan jadwal" : undefined, expr: "friendly", panel: "summary" };
        const s = entry.step;
        return {
          phase: "explain", step: s, caption: s.caption,
          sub: showData ? `Obat ${entry.itemIndex + 1} dari ${entry.itemCount}: ${entry.itemName}` : undefined,
          expr: "friendly", dots: { n: entry.stepCount, i: entry.stepIndex },
        };
      }
      case "IN_CALL": return { phase: "call", caption: "Menghubungi perawat", sub: "Mohon tunggu sebentar", expr: "calling" };
      case "ROTATING": return { phase: "rotate", caption: "Robot berputar", sub: "Tempat obat ada di belakang. Mohon beri ruang.", expr: "turning" };
      case "WAITING_PICKUP": {
        const elapsed = now - hmi.since;
        return {
          phase: "pickup",
          caption: elapsed >= PICKUP_REMINDER_MS ? "Mohon ambil obat Anda" : "Silakan ambil obat Anda",
          sub: elapsed >= PICKUP_TIMEOUT_MS ? "Bila perlu bantuan, tunggu perawat di dekat robot" : hmi.brief?.placement ? `Ambil di ${placementText(hmi.brief.placement)}, di belakang robot` : "Obat ada di tempat obat, di belakang robot",
          panel: hmi.brief?.placement ? "tray" : undefined,
          expr: "waiting", ring: { fraction: elapsed / PICKUP_TIMEOUT_MS, label: "Sisa waktu mengambil obat" },
        };
      }
      case "COLLECTED": return { phase: "thanks", caption: "Terima kasih", sub: "Cepat sembuh", expr: "happy", panel: takenShown ? "tray" : undefined };
      case "NOT_COLLECTED": if (hmi.skip?.held) return { phase: "notCollected", caption: "Menunggu perawat", sub: "Petugas: buka Mode Perawat di pojok kanan atas untuk melanjutkan robot", expr: "waiting" };
        if (hmi.skip && !hmi.skip.ready) return { phase: "rotate", caption: "Robot berputar", sub: "Mohon beri ruang. Jangan ambil obat dari robot.", expr: "turning" };
        return { phase: "notCollected", caption: "Obat tidak diambil", sub: "Perawat akan datang membantu Anda", expr: "sad" };
      case "MAPPING": return { caption: "", expr: flagFlash ? "happy" : "focused" };
      default: return { caption: "", expr: expressionFor(hmi.state) };
    }
  })();

  // Lirikan: saat gambar tray muncul, mata melirik ke gambar (kanan bawah) sebentar lalu kembali ke pasien.
  const trayUp = view.panel === "tray" && hmi.state === "WAITING_PICKUP";
  const [glance, setGlance] = useState(false);
  useEffect(() => {
    if (!trayUp || reduced) { setGlance(false); return; }
    const a = setTimeout(() => setGlance(true), GLANCE_DELAY_MS);
    const b = setTimeout(() => setGlance(false), GLANCE_DELAY_MS + GLANCE_MS);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [trayUp, reduced]);
  const night = useNight(timeOfDay);
  // Bersiap & Memetakan: "layar warna" penuh; wajah di atas (Lentera langsung di atas warna, mode lain dibingkai)
  const field = hmi.state === "BOOTING" ? "boot" : hmi.state === "MAPPING" ? "map" : undefined;

  const sceneKey = hmi.state === "ARRIVED" || hmi.state === "PRESENTING" ? (recipe ? `item${recipe.item}` : `p${entryIdx}`) : hmi.state;
  const expression = override ?? view.expr;
  const hasPanel = !override && (view.phase !== undefined || view.caption !== "");

  // B2 "portal": wajah penuh layar → mata membuka portal (lingkaran membesar dari titik mata) ke adegan layar penuh,
  // wajah menyusut jadi gelembung di pojok; saat adegan selesai portal menutup kembali ke gelembung.
  return (
    <div className="stage-root cinema" data-field={field} data-tone={night ? "malam" : "pagi"}>
      <AnimatePresence>
        {hasPanel && (
          <motion.div key="portal" className="portal" aria-live="polite"
            initial={r ? { opacity: 0 } : { clipPath: "circle(0% at 50% 46%)" }}
            animate={r ? { opacity: 1 } : { clipPath: "circle(150% at 50% 46%)", transition: { duration: DUR.portalOpen, delay: DELAY.portalOpen, ease: EASE.inOut } }}
            exit={r ? { opacity: 0 } : { clipPath: "circle(0% at 14% 13%)", transition: { duration: DUR.portalClose, ease: EASE.inOut } }}>
            {view.phase && <div className="world3d"><Suspense fallback={null}><World3D phase={view.phase} reduced={r} timeOfDay={timeOfDay} /></Suspense></div>}
            <AnimatePresence>{view.step && <motion.div key="scrim" className="stepScrim" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: DUR.slow, ease: EASE.out } }} exit={{ opacity: 0, transition: { duration: DUR.base, ease: EASE.in } }} />}</AnimatePresence>
            <AnimatePresence mode="wait" initial={false}>
              {view.step && (
                <motion.div key={sceneKey} className="sceneShot card3d" variants={SCENE_VARIANTS} initial="initial" animate="animate" exit="exit">{recipe ? <RecipeCard steps={recipe.steps} index={recipe.index} reduced={r} onCue={onCue} /> : <MotionCard step={view.step} reduced={r} />}</motion.div>
              )}
            </AnimatePresence>
            {showData && view.panel === "identify" && hmi.brief?.patient && <IdentifyPanel mrnHash={hmi.brief.patient.mrnHash} initials={hmi.brief.patient.initials} status={idStatus} onResult={onScan}
              onRescan={() => { setIdStatus("waiting"); voice?.speak(SAY.identify); }}
              onCallNurse={askNurse} nurseCalled={nurseAskedAt !== null}
              onStaff={() => setStaffRequest((n) => n + 1)} />}
            {showData && view.panel === "allergy" && entry.kind === "allergy" && <AllergyCard allergies={entry.allergies} />}
            {showData && view.panel === "summary" && hmi.brief && <SummaryPanel brief={hmi.brief} onQrShown={() => track(() => ({ scheduleQrShown: true }))} />}
            {/* letak kompartemen bukan data identitas: boleh tampil juga sesaat setelah COLLECTED */}
            {(showData || takenShown) && view.panel === "tray" && hmi.brief?.placement && <TrayPanel placement={hmi.brief.placement} taken={hmi.state === "COLLECTED"} />}
            {showData && rescanOpen && hmi.brief?.patient && <RescanCard mrnHash={hmi.brief.patient.mrnHash} onResult={(v) => { onCue?.(v === "match" ? "scanOk" : "scanFail"); if (v === "match") handOver("WRISTBAND_RESCAN"); }} />}
            {view.ring && <Ring fraction={view.ring.fraction} label={view.ring.label} />}
            <div className="lower3rd">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view.caption} className="caption" aria-label={view.caption} variants={CAPTION_WORDS} initial="initial" animate="animate" exit="exit" style={{ perspective: 600 }}>
                  {view.caption.split(" ").map((w, i) => (
                    <motion.span key={i} aria-hidden="true" variants={CAPTION_WORD} style={{ display: "inline-block", whiteSpace: "pre" }}>{w}{" "}</motion.span>
                  ))}
                </motion.div>
              </AnimatePresence>
              {view.sub && <div className="sub">{view.sub}</div>}
              {view.dots && (
                <div className="dots" aria-hidden="true">
                  {Array.from({ length: view.dots.n }, (_, i) => (
                    <motion.span key={i} initial={false} animate={{ scale: i === view.dots!.i ? 1.5 : 1, backgroundColor: i === view.dots!.i ? "#22d3ee" : "#2a3544" }} transition={SPRING.pop} />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div layout className={`faceBox${hasPanel ? " bubble" : field ? ` field${mode === "lentera" ? "" : " framed"}` : ""}`}
        transition={{ layout: r ? { duration: 0 } : { ...SPRING.portal, delay: hasPanel ? DELAY.faceShrink : DELAY.faceGrow } }}>
        <Face mode={mode} expression={expression} gaze={glance ? GLANCE_AT : gaze} reducedMotion={reduced} blinkEverySec={blinkEverySec} speaking={voice?.speaking} onCue={onCue}
          night={night} plain={!!field && mode === "lentera"} />
      </motion.div>
      {field === "boot" && <BootScreen init={hmi.init} reduced={r} />}
      <RobotStatus hmi={hmi} reduced={r} />
      <RouteCard dest={currentDestination(hmi)} reduced={r} />
      {hmi.state === "MAPPING" && <MappingScreen mapping={hmi.mapping} reduced={r} />}
      {hmi.state === "EMERGENCY_STOP" && (
        // henti darurat: tanpa animasi, menutup semua (kontrak hmi.md §10.4)
        <div className="estop" role="alert" aria-live="assertive">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z" fill="currentColor" /><path d="M12 7.5v6M12 16.5h.01" stroke="#b3122a" strokeWidth="2.6" strokeLinecap="round" /></svg>
          <h1>Robot berhenti darurat</h1>
          <p>Mohon tetap di tempat. Perawat akan membantu.</p>
          {hmi.estopLatched && <small>Petugas: lepas henti darurat dari web setelah area aman.</small>}
          {hmi.error && <small>{hmi.error}</small>}
        </div>
      )}
      <NurseHotspot hmi={hmi} onOpenSettings={onOpenSettings} openRequest={staffRequest}
        onStage={(st) => { setPanelOpen(st !== "closed"); if (st === "open") setNurseAskedAt(null); }}
        teachBack={report.current?.teachBack ?? null} actions={{
        clearEstop: onLocalFrame ? () => onLocalFrame({ code: ESTOP_CLEAR, data: {} }) : undefined,
        emergencyStop: () => {
          onSend("EMERGENCY_STOP", { reason: "HMI_PERAWAT" });
          // Robot belum tentu memantulkan status henti: tampilkan layar henti darurat lokal sampai perawat menanganinya.
          onLocalFrame?.({ code: "EMERGENCY_STOP", data: { reason: "Ditekan perawat di tablet" } });
        },
        overrideIdentity: () => { setIdStatus("ok"); track((r) => ({ outcome: "IN_PROGRESS", identity: { ...r.identity, verified: true, method: "nurse_override" } })); },
        replayAll: () => { track((r) => ({ replays: r.replays + 1 })); goTo(0); },
        skipToSummary: () => { const i = timeline.findIndex((e) => e.kind === "summary"); if (i >= 0) goTo(i); },
        callNurse: hmi.brief ? askNurse : undefined,
        recordTeachBack: (correct) => track(() => ({ teachBack: { asked: true, correct } })),
        confirmHandedOver: () => handOver("NURSE_MANUAL"),
        skipStop: () => skipStop("NURSE_SKIP"),
      }} />
    </div>
  );
}
