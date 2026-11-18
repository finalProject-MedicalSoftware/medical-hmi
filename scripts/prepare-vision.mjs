// Menyiapkan aset visi (offline di tablet): salin WASM MediaPipe dan unduh model jika belum ada.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
const MODELS = {
  "face_landmarker.task": "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  "gesture_recognizer.task": "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
};
mkdirSync("public/models", { recursive: true });
if (existsSync("node_modules/@mediapipe/tasks-vision/wasm")) cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe", { recursive: true });
for (const [name, url] of Object.entries(MODELS)) {
  const out = `public/models/${name}`;
  if (existsSync(out)) continue;
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    writeFileSync(out, Buffer.from(await r.arrayBuffer()));
    console.log("unduh", name);
  } catch (e) { console.warn(`gagal unduh ${name}: ${e.message}. Fitur kamera (M4) nonaktif sampai model ada.`); }
}
