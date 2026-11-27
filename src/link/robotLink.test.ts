import { describe, it, expect, vi, afterEach } from "vitest";
import { classifyFrame, outbound, RobotLink, type LinkInfo, type SocketLike, RECONNECT_MAX_ATTEMPTS } from "./robotLink";
import { endpoint, migrate, validate, type LinkConfig } from "./config";

const CFG: LinkConfig = { transport: "gateway", gatewayUrl: "ws://gw.test/ws/v1/deliveries", localUrl: "ws://robot.test:8765", usbPort: 12345, robotId: "TFRB5", uiId: "TFUI5" };

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: { code: string; data: Record<string, unknown> }[] = [];
  closedWith: number | null = null;
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  constructor(public url: string) {}
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close(code = 1000) { this.closedWith = code; this.readyState = 3; }
  // sisi "server"
  open() { this.readyState = 1; this.onopen?.(); }
  recv(code: string, data: Record<string, unknown> = {}) { this.onmessage?.({ data: JSON.stringify({ code, data }) }); }
  serverClose(code: number) { this.readyState = 3; this.onclose?.({ code }); }
  last() { return this.sent[this.sent.length - 1]; }
}

function setup(cfg: LinkConfig = CFG, token: string | null = "tok-abcd-1234") {
  const sockets: FakeSocket[] = [];
  const infos: LinkInfo[] = [];
  const frames: { code: string; data: Record<string, unknown> }[] = [];
  const saved: (string | null)[] = [];
  const link = new RobotLink(cfg, {
    instanceId: "inst-0001-tablet", token, saveToken: (t) => saved.push(t), random: () => 0,
    createSocket: (url) => { const s = new FakeSocket(url); sockets.push(s); return s; },
  }, { onFrame: (f) => frames.push(f), onInfo: (i) => infos.push(i) });
  return { link, sockets, infos, frames, saved, cur: () => sockets[sockets.length - 1], info: () => infos[infos.length - 1], status: () => infos[infos.length - 1]?.status };
}

afterEach(() => { vi.useRealTimers(); });

describe("konfigurasi sambungan", () => {
  it("alamat per transport + validasi", () => {
    expect(endpoint(CFG)).toBe("ws://gw.test/ws/v1/deliveries");
    expect(endpoint({ ...CFG, transport: "usb" })).toBe("ws://127.0.0.1:12345");
    expect(endpoint({ ...CFG, transport: "sim" })).toBe("");
    expect(validate(CFG)).toEqual([]);
    expect(validate({ ...CFG, gatewayUrl: "http://x" })).toHaveLength(1);
    expect(validate({ ...CFG, transport: "usb", usbPort: 0 })[0]).toMatch(/Port USB/);
    expect(validate({ ...CFG, robotId: "" })[0]).toMatch(/Robot ID/);
  });
  it("format lama {mode,url,token} dimigrasikan, token lama dibuang", () => {
    const m = migrate({ mode: "gateway", url: "ws://lama/ws", robotId: "TFRB5", uiId: "TFUI5", token: "rahasia" });
    expect(m.transport).toBe("gateway");
    expect(m.gatewayUrl).toBe("ws://lama/ws");
    expect(JSON.stringify(m)).not.toContain("rahasia");
  });
});

describe("klasifikasi frame", () => {
  it("frame robot sendiri lolos; robot lain dan tanpa bentuk diabaikan", () => {
    expect(classifyFrame({ code: "GOAL_COMPLETE", data: { robot_id: "TFRB5", sequence: 1 } }, "TFRB5").kind).toBe("robot");
    expect(classifyFrame({ code: "POSITION", data: { x: 1 } }, "TFRB5").kind).toBe("robot");
    expect(classifyFrame({ code: "POSITION", data: { robot_id: "TFRB1" } }, "TFRB5").kind).toBe("ignore");
    for (const bad of [null, 5, "x", {}, { code: 1 }, { code: "X" }, { type: "SNAPSHOT_REQUIRED" }]) expect(classifyFrame(bad, "TFRB5").kind).toBe("ignore");
  });
  it("ERROR gateway & ACK_SOFT = pesan gateway; ERROR robot tetap frame robot", () => {
    expect(classifyFrame({ code: "ERROR", data: { error: "UNAUTHORIZED" } }, "TFRB5").kind).toBe("gateway");
    expect(classifyFrame({ code: "ACK_SOFT", data: { ui_id: "TFUI5" } }, "TFRB5").kind).toBe("gateway");
    expect(classifyFrame({ code: "ERROR", data: { robot_id: "TFRB5", error_code: "MOTOR_FAIL" } }, "TFRB5").kind).toBe("robot");
    expect(classifyFrame({ code: "EMERGENCY_STOP", data: { robot_id: "TFRB5" } }, "TFRB5").kind).toBe("robot");
  });
  it("outbound menambah robot_id dan ui_id", () => {
    expect(outbound("PRESENT_DONE", { sequence: 1 }, CFG)).toEqual({ code: "PRESENT_DONE", data: { sequence: 1, robot_id: "TFRB5", ui_id: "TFUI5" } });
  });
});

describe("RobotLink gateway", () => {
  it("SI membawa ui_id + instance_id + device_token; sesi aktif baru setelah ACK_SOFT", () => {
    const t = setup();
    t.link.connect();
    expect(t.status()).toBe("connecting");
    t.cur().open();
    expect(t.cur().last()).toEqual({ code: "SI", data: { type: "UI", ui_id: "TFUI5", instance_id: "inst-0001-tablet", device_token: "tok-abcd-1234" } });
    expect(t.status()).toBe("open");
    expect(t.link.send("PRESENT_DONE", {})).toBe(false); // belum ACK
    t.cur().recv("ACK_SOFT", { ui_id: "TFUI5", auth: "device" });
    expect(t.info()).toMatchObject({ status: "session", auth: "device" });
    expect(t.link.send("PRESENT_DONE", { sequence: 1 })).toBe(true);
    expect(t.cur().last().data).toMatchObject({ robot_id: "TFRB5", ui_id: "TFUI5", sequence: 1 });
  });

  it("tanpa token: status unpaired; pair() → PAIR → PAIR_OK simpan token → SI otomatis", async () => {
    const t = setup(CFG, null);
    t.link.connect();
    t.cur().open();
    expect(t.status()).toBe("unpaired");
    const p = t.link.pair("123456");
    expect(t.cur().last()).toEqual({ code: "PAIR", data: { ui_id: "TFUI5", code: "123456", instance_id: "inst-0001-tablet" } });
    t.cur().recv("PAIR_OK", { ui_id: "TFUI5", device_token: "baru-token-xyz" });
    expect(await p).toEqual({ ok: true });
    expect(t.saved).toEqual(["baru-token-xyz"]);
    expect(t.cur().last()).toMatchObject({ code: "SI", data: { device_token: "baru-token-xyz" } });
  });

  it("pair() saat belum tersambung membuka soket lalu mengirim PAIR; kode salah → PAIR_INVALID", async () => {
    const t = setup(CFG, null);
    const p = t.link.pair("654321");
    t.cur().open();
    expect(t.cur().last().code).toBe("PAIR");
    t.cur().recv("ERROR", { error: "PAIR_INVALID" });
    expect(await p).toEqual({ ok: false, error: "PAIR_INVALID" });
    expect(await t.link.pair("12ab")).toEqual({ ok: false, error: "PAIR_INVALID" }); // format salah tidak dikirim
  });

  it("DEVICE_UNPAIRED menghapus token & minta pairing ulang", () => {
    const t = setup();
    t.link.connect(); t.cur().open();
    t.cur().recv("ERROR", { error: "DEVICE_UNPAIRED" });
    expect(t.status()).toBe("unpaired");
    expect(t.saved).toEqual([null]);
    expect(t.link.hasToken).toBe(false);
  });

  it("close 4001 (sesi diganti) → replaced, TIDAK reconnect", () => {
    vi.useFakeTimers();
    const t = setup();
    t.link.connect(); t.cur().open(); t.cur().recv("ACK_SOFT", { auth: "device" });
    t.cur().serverClose(4001);
    expect(t.status()).toBe("replaced");
    vi.advanceTimersByTime(120_000);
    expect(t.sockets).toHaveLength(1);
  });

  it("close 4002 (dicabut) → revoked, token dihapus, tidak reconnect", () => {
    vi.useFakeTimers();
    const t = setup();
    t.link.connect(); t.cur().open();
    t.cur().serverClose(4002);
    expect(t.status()).toBe("revoked");
    expect(t.saved).toEqual([null]);
    vi.advanceTimersByTime(120_000);
    expect(t.sockets).toHaveLength(1);
  });

  it("DUPLICATE_UI_ID → coba lagi 3 s, 5 s, 10 s (tanpa force); ambil alih manual kirim force:true", () => {
    vi.useFakeTimers();
    const t = setup();
    t.link.connect(); t.cur().open();
    t.cur().recv("ERROR", { error: "DUPLICATE_UI_ID" });
    expect(t.info()).toMatchObject({ status: "duplicate", retryInMs: 3000 });
    vi.advanceTimersByTime(3000);
    expect(t.sockets).toHaveLength(2);
    t.cur().open();
    expect(t.cur().last().data.force).toBeUndefined();
    t.cur().recv("ERROR", { error: "DUPLICATE_UI_ID" });
    expect(t.info()).toMatchObject({ retryInMs: 5000 });
    t.link.connect({ force: true });
    t.cur().open();
    expect(t.cur().last().data.force).toBe(true);
    t.cur().recv("ACK_SOFT", { auth: "device" });
    expect(t.status()).toBe("session");
  });

  it("putus biasa → reconnect 3 s, 6 s, 12 s … maks 30 s; berhenti setelah batas percobaan", () => {
    vi.useFakeTimers();
    const t = setup();
    t.link.connect(); t.cur().open();
    const delays: number[] = [];
    for (let i = 0; i < RECONNECT_MAX_ATTEMPTS; i++) {
      t.cur().serverClose(1006);
      const info = t.info();
      expect(info.status).toBe("retrying");
      delays.push(info.retryInMs!);
      vi.advanceTimersByTime(info.retryInMs!);
    }
    expect(delays.slice(0, 5)).toEqual([3000, 6000, 12_000, 24_000, 30_000]);
    t.cur().serverClose(1006);
    expect(t.status()).toBe("failed");
  });

  it("reconnect berhasil (ACK_SOFT) mengulang hitungan percobaan", () => {
    vi.useFakeTimers();
    const t = setup();
    t.link.connect(); t.cur().open();
    t.cur().serverClose(1006); vi.advanceTimersByTime(3000);
    t.cur().open(); t.cur().recv("ACK_SOFT", {});
    t.cur().serverClose(1006);
    expect(t.info()).toMatchObject({ status: "retrying", attempt: 1, retryInMs: 3000 });
  });

  it("unpair(): UNPAIR → UNPAIR_OK → token dihapus, sambungan ditutup", async () => {
    const t = setup();
    t.link.connect(); t.cur().open(); t.cur().recv("ACK_SOFT", { auth: "device" });
    const p = t.link.unpair();
    expect(t.cur().last().code).toBe("UNPAIR");
    t.cur().recv("UNPAIR_OK", { ui_id: "TFUI5" });
    expect(await p).toBe(true);
    expect(t.saved).toContain(null);
    expect(t.status()).toBe("off");
  });

  it("frame robot diteruskan; robot lain diabaikan", () => {
    const t = setup();
    t.link.connect(); t.cur().open(); t.cur().recv("ACK_SOFT", {});
    t.cur().recv("EMERGENCY_STOP", { robot_id: "TFRB5" });
    t.cur().recv("POSITION", { robot_id: "TFRB9" });
    expect(t.frames.map((f) => f.code)).toEqual(["EMERGENCY_STOP"]);
  });
});

describe("RobotLink lokal / USB", () => {
  it("tanpa SI: soket terbuka = sesi; USB membuka 127.0.0.1:<port>", () => {
    const t = setup({ ...CFG, transport: "usb" });
    t.link.connect();
    expect(t.cur().url).toBe("ws://127.0.0.1:12345");
    t.cur().open();
    expect(t.cur().sent).toEqual([]);
    expect(t.status()).toBe("session");
    expect(t.link.send("PRESENT_DONE", {})).toBe(true);
  });
  it("alamat kosong → error dengan petunjuk", () => {
    const t = setup({ ...CFG, transport: "local", localUrl: "" });
    t.link.connect();
    expect(t.info()).toMatchObject({ status: "error" });
    expect(t.sockets).toHaveLength(0);
  });
});
