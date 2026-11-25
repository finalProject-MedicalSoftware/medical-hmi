// Robot tiruan untuk menguji HMI di tablet/browser TANPA robot atau Postman.
// HMI mode "WS lokal robot" -> ws://<IP komputer>:8765. Jalankan: npm run fake-robot [-- --port 8765 --auto]
// Perintah (ketik di terminal ini):
//   demo            urutan lengkap: tugas -> jalan -> BRIEF -> tiba (HMI menjelaskan) -> berputar -> tunggu -> diambil -> pulang
//   ack | move | brief [berkas.json] | arrive | phase <NAMA> | battery <N> | stuck | error | ready | help
// Dengan --auto, robot membalas PRESENT_DONE dari HMI dengan ROTATING -> WAITING_PICKUP -> COLLECTED -> IDLE.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { WebSocketServer } from "ws";

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : d; };
const PORT = Number(opt("port", process.env.PORT ?? 8765));
const AUTO = argv.includes("--auto");
const loadBrief = (f = new URL("./sample-brief.json", import.meta.url)) => JSON.parse(readFileSync(f, "utf8"));

const wss = new WebSocketServer({ port: PORT, host: "0.0.0.0" });
const clients = new Set();
const send = (code, data = {}) => { const m = JSON.stringify({ code, data }); clients.forEach((c) => c.readyState === 1 && c.send(m)); console.log("→ HMI", m); };
const phase = (p, seq = 1) => send("PHASE", { sequence: seq, phase: p });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

wss.on("connection", (ws, req) => {
  clients.add(ws);
  console.log(`HMI tersambung dari ${req.socket.remoteAddress}`);
  send("READY", { battery: 80 });
  ws.on("message", async (raw) => {
    console.log("← HMI", String(raw));
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (AUTO && m.code === "PRESENT_DONE") await afterPresent();
  });
  ws.on("close", () => { clients.delete(ws); console.log("HMI terputus"); });
});

async function afterPresent() {
  await wait(1200); phase("ROTATING");
  await wait(9000); phase("WAITING_PICKUP");
  await wait(9000); phase("COLLECTED");
  await wait(6000); send("POSITION", { x: 0.4, y: 0.1, battery: 78 });
  await wait(5000); phase("IDLE");
}
async function demo() {
  send("ACK", { command_id: "OP", status: "ENQUEUED" });
  await wait(3000); send("POSITION", { x: 1.2, y: 0.4, yaw: 0, battery: 82 });
  await wait(5000); send("BRIEF", loadBrief());
  await wait(500); send("GOAL_COMPLETE", { sequence: 1 });
  console.log(AUTO ? "(menunggu PRESENT_DONE dari HMI...)" : "(jalankan dengan --auto agar robot melanjutkan otomatis setelah penjelasan)");
}

const rl = createInterface({ input: process.stdin });
rl.on("line", async (line) => {
  const [cmd, arg] = line.trim().split(/\s+/);
  switch (cmd) {
    case "demo": return demo();
    case "ack": return send("ACK", { command_id: "OP", status: "ENQUEUED" });
    case "move": return send("POSITION", { x: 1.2, y: 0.4, yaw: 0, battery: 82 });
    case "brief": return send("BRIEF", loadBrief(arg));
    case "arrive": return send("GOAL_COMPLETE", { sequence: 1 });
    case "phase": return phase(arg ?? "IDLE");
    case "battery": return send("POSITION", { battery: Number(arg ?? 12) });
    case "stuck": return send("ROBOT_STUCK", { sequence: 1, reason: "rintangan" });
    case "error": return send("ERROR", { error_code: "SIM", error_message: "simulasi" });
    case "ready": return send("READY", { battery: 80 });
    default: console.log("perintah: demo | ack | move | brief [berkas] | arrive | phase NAMA | battery N | stuck | error | ready");
  }
});
console.log(`Robot tiruan mendengarkan ws://0.0.0.0:${PORT}${AUTO ? " (--auto)" : ""}. Ketik "demo".`);
