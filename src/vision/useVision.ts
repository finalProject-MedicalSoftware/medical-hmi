import { useEffect, useRef, useState } from "react";
import { WaveDetector } from "./wave";

export interface VisionState {
  status: "off" | "loading" | "on" | "error";
  present: boolean;
  /** Arah pandang robot ke orang (-1..1), undefined bila tak ada orang. */
  gaze?: { x: number; y: number };
  /** Naik 1 tiap lambaian terdeteksi. */
  waves: number;
  error: string | null;
}
const OFF: VisionState = { status: "off", present: false, waves: 0, error: null };

const BASE = import.meta.env.BASE_URL;
const PRESENT_HOLD_MS = 2000;
const FRAME_MS = 160; // ±6 fps cukup untuk tatapan halus dan hemat baterai tablet

/**
 * M4: kamera tablet untuk (1) kehadiran + tatapan mengikuti wajah, (2) lambaian tangan.
 * Semua diproses di perangkat (MediaPipe WASM); tidak ada bingkai yang disimpan atau dikirim. Opt-in dari pengaturan.
 */
export function useVision(enabled: boolean): VisionState {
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
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, facingMode: "user" }, audio: false });
        if (stopped) return;
        const video = document.createElement("video");
        video.srcObject = stream; video.muted = true; video.playsInline = true;
        await video.play();

        const wave = new WaveDetector();
        let lastSeen = 0, lastWave = 0, prev: VisionState = { ...OFF, status: "on" };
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
            const gaze = nose ? { x: Math.max(-1, Math.min(1, (0.5 - nose.x) * 2)) * 0.8, y: Math.max(-1, Math.min(1, (nose.y - 0.5) * 1.6)) * 0.7 } : present ? prev.gaze : undefined;

            const gr = hands.recognizeForVideo(video, now);
            const open = gr.gestures[0]?.[0]?.categoryName === "Open_Palm";
            const wrist = gr.landmarks[0]?.[0];
            if (open && wrist && wave.push(now / 1000, wrist.x) && now - lastWave > 4000) { lastWave = now; wavesRef.current += 1; }
            if (!open) wave.reset();

            const moved = (!!gaze !== !!prev.gaze) || (gaze && prev.gaze && (Math.abs(gaze.x - prev.gaze.x) > 0.06 || Math.abs(gaze.y - prev.gaze.y) > 0.06));
            if (present !== prev.present || moved || wavesRef.current !== prev.waves) {
              prev = { status: "on", present, gaze, waves: wavesRef.current, error: null };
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
