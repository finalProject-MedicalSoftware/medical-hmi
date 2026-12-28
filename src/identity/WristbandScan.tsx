import { useEffect, useRef, useState } from "react";
import { verifyScan, type ScanVerdict } from "./wristband";

/**
 * Pemindai gelang: (1) kamera tablet + BarcodeDetector (Chrome/WebView Android) dengan cadangan ZXing,
 * (2) scanner genggam USB/Bluetooth mode keyboard (HID): karakter cepat diakhiri Enter.
 * Hanya hasil (cocok / tidak cocok) yang keluar dari komponen; teks MRN tidak disimpan.
 */
export type ScanMethod = "camera" | "keyboard";

interface Props { mrnHash: string; active: boolean; onResult: (v: Exclude<ScanVerdict, "unreadable">, method: ScanMethod) => void }

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function WristbandScan({ mrnHash, active, onResult }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [camState, setCamState] = useState<"starting" | "on" | "off">("starting");
  const lastRaw = useRef<{ raw: string; at: number }>({ raw: "", at: 0 });
  const cb = useRef(onResult);
  cb.current = onResult;

  const handle = (raw: string, method: ScanMethod) => {
    const now = Date.now();
    // gelang yang terus ditahan di depan kamera dihitung satu percobaan: jeda diukur dari pembacaan terakhir
    if (raw === lastRaw.current.raw && now - lastRaw.current.at < 2500) { lastRaw.current.at = now; return; }
    lastRaw.current = { raw, at: now };
    const v = verifyScan(raw, mrnHash);
    if (v !== "unreadable") cb.current(v, method);
  };

  // scanner genggam mode keyboard
  useEffect(() => {
    if (!active) return;
    let buf = "", last = 0;
    const onKey = (e: KeyboardEvent) => {
      const now = Date.now();
      if (now - last > 80) buf = "";
      last = now;
      if (e.key === "Enter") { if (buf.length >= 3) handle(buf, "keyboard"); buf = ""; return; }
      if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, mrnHash]);

  // kamera
  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null, stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    let zxingStop: (() => void) | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stop || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play().catch(() => {});
        setCamState("on");
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        if (BD) {
          const det = new BD({ formats: ["code_128", "qr_code", "data_matrix"] });
          const loop = async () => {
            if (stop || !video.current) return;
            try { for (const c of await det.detect(video.current)) handle(c.rawValue, "camera"); } catch { /* frame belum siap */ }
            timer = setTimeout(loop, 250);
          };
          loop();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoElement(video.current, (res) => { if (res) handle(res.getText(), "camera"); });
          zxingStop = () => controls.stop();
        }
      } catch {
        setCamState("off");
      }
    })();
    return () => { stop = true; if (timer) clearTimeout(timer); zxingStop?.(); stream?.getTracks().forEach((t) => t.stop()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, mrnHash]);

  return (
    <div className="scanBox">
      <video ref={video} muted playsInline className={camState === "on" ? "" : "hidden"} />
      {camState !== "on" && <div className="scanFallback">{camState === "starting" ? "Menyalakan kamera…" : "Kamera tidak tersedia. Gunakan scanner genggam."}</div>}
      <div className="scanFrame" aria-hidden="true" />
    </div>
  );
}
