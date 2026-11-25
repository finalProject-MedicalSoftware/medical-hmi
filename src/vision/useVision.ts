import { useEffect, useRef, useState } from "react";
import { WaveDetector, handInfo, isRaised, type Sensitivity } from "./wave";

export interface VisionState {
  status: "off" | "loading" | "on" | "error";
  present: boolean;
  /** Arah pandang robot ke orang (-1..1), undefined bila tak ada orang. */
  gaze?: { x: number; y: number };
  /** Naik 1 tiap lambaian terdeteksi. */
  waves: number;
  /** Aliran kamera (untuk pratinjau uji) dan posisi hidung mentah 0..1 (debug). */
  stream?: MediaStream;
  nose?: { x: number; y: number };
  /** Meter latihan lambaian: tangan terlihat/terangkat/terbuka, ayunan terkumpul dari yang dibutuhkan. */
  hand?: { seen: boolean; raised: boolean; open: boolean; swings: number; need: number };
  error: string | null;
}
const OFF: VisionState = { status: "off", present: false, waves: 0, error: null };

const BASE = import.meta.env.BASE_URL;
const PRESENT_HOLD_MS = 2000;
const FRAME_MS = 80; // ±12 fps: tatapan mengikuti terasa mulus, masih hemat baterai tablet

/**
 * M4: kamera tablet untuk (1) kehadiran + tatapan mengikuti wajah, (2) lambaian tangan.
 * Semua diproses di perangkat (MediaPipe WASM); tidak ada bingkai yang disimpan atau dikirim. Opt-in dari pengaturan.
 */
export function useVision(enabled: boolean, flipX = false, sensitivity: Sensitivity = "mid"): VisionState {
  const sensRef = useRef(sensitivity);
  sensRef.current = sensitivity;
  const flipRef = useRef(flipX);
  flipRef.current = flipX;
  const [st, setSt] = useState<VisionState>(OFF);
  const wavesRef = useRef(0);

  useEffect(() => {
    if (!enabled) { setSt(OFF); return; }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    const closers: Array<() => void> = [];
    setSt({ ...OFF, status: "loading" });

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("Kamera butuh HTTPS atau localhost.");
        const { FilesetResolver, FaceLandmarker, GestureRecognizer } = await import("@mediapipe/tasks-vision");
        const fs = await FilesetResolver.forVisionTasks(`${BASE}mediapipe`);
        const face = await FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: `${BASE}models/face_landmarker.task` }, runningMode: "VIDEO", numFaces: 1 });
        closers.push(() => face.close());
        const hands = await GestureRecognizer.createFromOptions(fs, { baseOptions: { modelAssetPath: `${BASE}models/gesture_recognizer.task` }, runningMode: "VIDEO", numHands: 1 });
        closers.push(() => hands.close());
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: false });
        if (stopped) return;
        const video = document.createElement("video");
        video.srcObject = stream; video.muted = true; video.playsInline = true;
        await video.play();

        const wave = new WaveDetector();
        let lastSeen = 0, lastWave = 0, prev: VisionState = { ...OFF, status: "on", stream };
        let sx = 0, sy = 0; // gaze dihaluskan (EMA) agar tidak patah-patah
        setSt(prev);
        const step = () => {
          if (stopped) return;
          const now = performance.now();
          if (video.readyState >= 2) {
            const fr = face.detectForVideo(video, now);
            const lm = fr.faceLandmarks[0];
            if (lm) lastSeen = now;
            const present = now - lastSeen < PRESENT_HOLD_MS;
            const nose = lm?.[1];
            let gaze: { x: number; y: number } | undefined;
            if (nose) {
              const dir = flipRef.current ? -1 : 1;
              const tx = Math.max(-1, Math.min(1, (0.5 - nose.x) * 2.4 * dir)), ty = Math.max(-1, Math.min(1, (nose.y - 0.45) * 2));
              sx += (tx - sx) * 0.45; sy += (ty - sy) * 0.45;
              gaze = { x: sx, y: sy };
            } else if (present) gaze = prev.gaze;

            // lambaian: telapak (dari titik tangan, bukan klasifikasi gestur yang sering meleset) terbuka + terangkat
            // setinggi wajah, lalu berayun kiri-kanan. Bingkai yang hilang sesaat tidak mereset hitungan.
            wave.setSensitivity(sensRef.current);
            const gr = hands.recognizeForVideo(video, now);
            const hl = gr.landmarks[0];
            let hand: VisionState["hand"] = { seen: false, raised: false, open: false, swings: wave.swings, need: wave.needed };
            if (hl) {
              const h = handInfo(hl);
              const raised = isRaised(h.cy, lm?.[152]?.y);
              const open = h.open || gr.gestures[0]?.[0]?.categoryName === "Open_Palm";
              if (raised && open) {
                if (wave.push(now / 1000, h.tx, h.size) && now - lastWave > 2500) { lastWave = now; wavesRef.current += 1; }
              } else wave.miss(now / 1000);
              hand = { seen: true, raised, open, swings: wave.swings, need: wave.needed };
            } else wave.miss(now / 1000);

            const moved = (!!gaze !== !!prev.gaze) || (gaze && prev.gaze && (Math.abs(gaze.x - prev.gaze.x) > 0.03 || Math.abs(gaze.y - prev.gaze.y) > 0.03));
            const handChanged = JSON.stringify(hand) !== JSON.stringify(prev.hand);
            if (present !== prev.present || moved || handChanged || wavesRef.current !== prev.waves) {
              prev = { status: "on", present, gaze, waves: wavesRef.current, error: null, stream, nose: nose ? { x: nose.x, y: nose.y } : undefined, hand };
              setSt(prev);
            }
          }
          timer = setTimeout(step, FRAME_MS);
        };
        step();
      } catch (e) {
        if (!stopped) setSt({ ...OFF, status: "error", error: e instanceof Error ? e.message : String(e) });
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      closers.forEach((c) => { try { c(); } catch { /* abaikan */ } });
    };
  }, [enabled]);

  return st;
}
