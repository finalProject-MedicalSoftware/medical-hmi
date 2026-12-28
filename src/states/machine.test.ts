import { describe, it, expect } from "vitest";
import { initial, reduce, tick, expressionFor, shouldShowPatientData, SLEEP_AFTER_MS, ESTOP_CLEAR, SKIP_STOP, RESUME_MAX_MS, type HmiState } from "./machine";

const T0 = 1_000_000;
const run = (frames: unknown[], s: HmiState = initial(T0)) => frames.reduce<HmiState>((acc, f, i) => reduce(acc, f, T0 + i * 1000), s);
const opAck = { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } };

describe("mesin status HMI", () => {
  it("alur pengantaran lengkap", () => {
    const states: string[] = [];
    let s = initial(T0);
    for (const f of [
      opAck,
      { code: "POSITION", data: { x: 1, y: 2 } },
      { code: "GOAL_COMPLETE", data: { sequence: 1 } },
      { code: "PHASE", data: { sequence: 1, phase: "PRESENTING" } },
      { code: "PHASE", data: { sequence: 1, phase: "IN_CALL" } },
      { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } },
      { code: "PHASE", data: { sequence: 1, phase: "WAITING_PICKUP" } },
      { code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } },
    ]) { s = reduce(s, f, T0); states.push(s.state); }
    expect(states).toEqual(["TASK_RECEIVED", "MOVING", "ARRIVED", "PRESENTING", "IN_CALL", "ROTATING", "WAITING_PICKUP", "COLLECTED"]);
    expect(s.sequence).toBe(1);
  });

  it("GOAL_COMPLETE pulang ke home (-1) tidak dianggap tiba di pasien", () => {
    expect(run([opAck, { code: "GOAL_COMPLETE", data: { sequence: -1 } }]).state).toBe("TASK_RECEIVED");
  });

  it("tersangkut, galat, dan obat tidak diambil", () => {
    expect(run([opAck, { code: "ROBOT_STUCK", data: { sequence: 1 } }]).state).toBe("STUCK");
    expect(run([{ code: "ERROR", data: { error_code: "X" } }]).state).toBe("ERROR");
    expect(run([{ code: "PHASE", data: { phase: "NOT_COLLECTED" } }]).state).toBe("NOT_COLLECTED");
  });

  it("PHASE IDLE (sampai home base) mengembalikan ke diam dari berjalan", () => {
    expect(run([opAck, { code: "POSITION", data: {} }, { code: "PHASE", data: { phase: "IDLE" } }]).state).toBe("IDLE");
  });

  it("READY mengembalikan ke IDLE bila tidak sedang bertugas", () => {
    expect(run([{ code: "ERROR", data: {} }, { code: "READY", data: { ready: true } }]).state).toBe("IDLE");
    expect(run([opAck, { code: "READY", data: {} }]).state).toBe("TASK_RECEIVED");
  });

  it("baterai rendah (< 20%) saat diam", () => {
    expect(run([{ code: "POSITION", data: { battery: 15 } }]).state).toBe("LOW_BATTERY");
    expect(run([{ code: "POSITION", data: { battery: 50 } }]).state).toBe("IDLE");
  });

  it("frame tak dikenal / rusak tidak mengubah state", () => {
    const s = run([opAck]);
    for (const bad of [null, undefined, 42, "x", {}, { code: "WAT", data: {} }, { code: "PHASE" }, { code: "PHASE", data: { phase: "NOPE" } }]) {
      expect(reduce(s, bad, T0).state).toBe("TASK_RECEIVED");
    }
  });

  it("tidur setelah 15 menit diam, bangun saat tugas baru", () => {
    const s = initial(T0);
    expect(tick(s, T0 + SLEEP_AFTER_MS - 1).state).toBe("IDLE");
    const asleep = tick(s, T0 + SLEEP_AFTER_MS);
    expect(asleep.state).toBe("SLEEPING");
    expect(reduce(asleep, opAck, T0 + SLEEP_AFTER_MS + 1).state).toBe("TASK_RECEIVED");
    expect(SLEEP_AFTER_MS).toBe(15 * 60_000);
  });

  it("privasi: data pasien hanya di depan pasien", () => {
    expect(shouldShowPatientData("MOVING")).toBe(false);
    expect(shouldShowPatientData("TASK_RECEIVED")).toBe(false);
    expect(shouldShowPatientData("IDLE")).toBe(false);
    for (const st of ["ARRIVED", "PRESENTING", "WAITING_PICKUP"] as const) expect(shouldShowPatientData(st)).toBe(true);
  });

  it("setiap state punya ekspresi", () => {
    expect(expressionFor("SLEEPING")).toBe("sleeping");
    expect(expressionFor("COLLECTED")).toBe("happy");
    expect(expressionFor("NOT_COLLECTED")).toBe("sad");
    expect(expressionFor("STUCK")).toBe("confused");
    expect(expressionFor("IN_CALL")).toBe("calling");
  });

  it("BRIEF disimpan, dibuang saat robot berangkat lagi; BRIEF rusak diabaikan", () => {
    const brief = { code: "BRIEF", data: { sequence: 1, items: [{ name: "Paracetamol", quantity: 3, unit: "tablet" }] } };
    const arrived = run([opAck, { code: "POSITION", data: {} }, { code: "GOAL_COMPLETE", data: { sequence: 1 } }, brief]);
    expect(arrived.brief?.items[0].name).toBe("Paracetamol");
    expect(reduce(arrived, { code: "BRIEF", data: { items: [] } }, T0).brief?.items[0].name).toBe("Paracetamol");
    const gone = reduce({ ...arrived, state: "COLLECTED", since: 0 }, { code: "POSITION", data: {} }, 10_000);
    expect(gone.state).toBe("MOVING");
    expect(gone.brief).toBeNull();
  });
  it("INIT robot: persiapan → siap; gagal → galat dengan alasan; rincian checks disimpan", () => {
    let s = initial(0);
    s = reduce(s, { code: "INIT", data: { status: "INITIALIZING", init_message: "Checking", mode: "NAVIGATION", elapsed_sec: 12, timeout_sec: 60,
      checks: [{ id: "nav_service", label: "Service navigasi", state: "active", required: false }, { id: "amcl", label: "Lokalisasi", state: "WAIT", required: true }, { bad: 1 }] } }, 1);
    expect(s.state).toBe("BOOTING");
    expect(s.init?.checks.map((c) => [c.id, c.state])).toEqual([["nav_service", "ACTIVE"], ["amcl", "WAIT"]]);
    expect(s.init?.elapsedSec).toBe(12);
    s = reduce(s, { code: "INIT", data: { status: "READY", init_message: "ok" } }, 2);
    expect(s.state).toBe("IDLE");
    s = reduce(s, { code: "INIT", data: { status: "FAILED", init_message: "Global timeout (60 s). No /map received." } }, 3);
    expect(s.state).toBe("ERROR");
    expect(s.error).toContain("No /map");
  });
  // Frame persis dari robot (nevo_diagnostic_node HEAD 0143a36 + nevo_robot_api): tanpa checks/mode/elapsed_sec.
  const diag = (status: string, init_message: string) => ({ code: "INIT", data: { robot_id: "TFRB2", ui_id: "TFUI2", status, init_message } });
  it("INIT robot nyata: tahap boot → periksa (detik dari pesan) → siap", () => {
    let s = reduce(initial(0), diag("INITIALIZING", "System boot started. Waiting for grace period."), 1000);
    expect(s.state).toBe("BOOTING");
    expect(s.init?.stage).toBe("BOOT");
    s = reduce(s, diag("INITIALIZING", "Grace period elapsed. Checking system readiness."), 31_000);
    expect(s.init?.stage).toBe("CHECK");
    s = reduce(s, diag("INITIALIZING", "Checking system topics… elapsed 42 s."), 42_000);
    expect(s.init?.elapsedSec).toBe(42);
    s = reduce(s, diag("READY", "All systems operational. Robot is ready."), 50_000);
    expect(s.state).toBe("IDLE");
  });
  it("READY dari robot_api (tiap 5 dtk) tidak memotong persiapan yang masih berjalan; mode dicatat", () => {
    let s = reduce(initial(0), diag("INITIALIZING", "Checking system topics… elapsed 25 s."), 1000);
    s = reduce(s, { code: "READY", data: { robot_id: "TFRB2", ui_id: "TFUI2", mode: "mapping", ready: true } }, 2000);
    expect(s.state).toBe("BOOTING");
    expect(s.init?.mode).toBe("MAPPING");
    // tanpa INIT baru terlalu lama (diagnostic sudah siap tapi frame READY-nya terlewat) → READY robot_api mengakhiri persiapan
    s = reduce(s, { code: "READY", data: { mode: "mapping", ready: true } }, 1000 + 31_000);
    expect(s.state).toBe("MAPPING"); // stack mapping → layar MAPPING (sebelumnya IDLE)
  });
  it("waiting for: map amcl odom → daftar periksa; status lain dari tifa/nevo-app dinormalkan", () => {
    let s = reduce(initial(0), diag("INITIALIZING", "Checking system readiness (12s) — waiting for: amcl odom "), 1);
    expect(s.init?.elapsedSec).toBe(12);
    expect(s.init?.checks.map((c) => [c.id, c.state])).toEqual([["map", "OK"], ["amcl", "WAIT"], ["odom", "WAIT"]]);
    s = reduce(s, { code: "INIT", data: { status: "checking_sensors", init_message: "Sensor check" } }, 2);
    expect(s.state).toBe("BOOTING");
    s = reduce(s, { code: "INIT", data: { status: "ERROR", init_message: "Global timeout (300 s). No /amcl_pose received." } }, 3);
    expect(s.state).toBe("ERROR");
  });
  it("persiapan basi (link putus / frame hilang) tidak menahan layar selamanya", () => {
    let s = reduce(initial(0), diag("INITIALIZING", "Checking system topics… elapsed 40 s."), 1000);
    expect(tick(s, 1000 + 20_000).state).toBe("BOOTING");
    expect(tick(s, 1000 + 61_000).state).toBe("IDLE");
    // masa tenggang boleh sunyi lebih lama (diagnostic hanya mengirim sekali di awal)
    s = reduce(initial(0), diag("INITIALIZING", "System boot started. Waiting for grace period."), 1000);
    expect(tick(s, 1000 + 61_000).state).toBe("BOOTING");
  });
  it("INIT tidak mengganggu robot yang sedang bertugas", () => {
    let s = reduce(initial(0), { code: "GOAL_COMPLETE", data: { sequence: 1 } }, 1);
    s = reduce(s, { code: "INIT", data: { status: "INITIALIZING" } }, 2);
    expect(s.state).toBe("ARRIVED");
  });

  it("EMERGENCY_STOP: dari state apa pun, data obat dibuang, frame lain diabaikan sampai reset/perawat", () => {
    const brief = { code: "BRIEF", data: { sequence: 1, items: [{ name: "A", dose: null }] } };
    let s = run([opAck, { code: "GOAL_COMPLETE", data: { sequence: 1 } }, brief, { code: "PHASE", data: { sequence: 1, phase: "PRESENTING" } }]);
    expect(s.brief).not.toBeNull();
    s = reduce(s, { code: "EMERGENCY_STOP", data: { reason: "tombol merah" } }, T0 + 9000);
    expect(s.state).toBe("EMERGENCY_STOP");
    expect(s.brief).toBeNull();
    expect(s.error).toBe("tombol merah");
    expect(shouldShowPatientData(s.state)).toBe(false);
    for (const f of [{ code: "PHASE", data: { phase: "WAITING_PICKUP" } }, { code: "GOAL_COMPLETE", data: { sequence: 2 } }, { code: "POSITION", data: { x: 1 } }]) {
      s = reduce(s, f, T0 + 10_000);
      expect(s.state).toBe("EMERGENCY_STOP");
    }
    s = reduce(s, { code: "BATTERY", data: { battery: 10 } }, T0 + 11_000);
    expect(s.state).toBe("EMERGENCY_STOP"); // baterai dicatat, wajah tetap henti darurat
    expect(s.battery).toBe(10);
    // READY berkala robot_api (tiap 5 dtk) & STATUS tidak boleh menghapus layar henti
    expect(reduce(s, { code: "STATUS", data: { status: "IDLE" } }, T0 + 12_000).state).toBe("EMERGENCY_STOP");
    expect(reduce(s, { code: "READY", data: { mode: "nav", ready: true } }, T0 + 12_000).state).toBe("EMERGENCY_STOP");
    expect(reduce(s, { code: "INIT", data: { status: "READY" } }, T0 + 12_000).state).toBe("EMERGENCY_STOP");
    expect(reduce(s, { code: ESTOP_CLEAR, data: {} }, T0 + 12_000).state).not.toBe("EMERGENCY_STOP");
    expect(expressionFor("EMERGENCY_STOP")).toBe("concerned");
  });
});

describe("mapping (layar MAPPING + titik bendera)", () => {
  const init = (status: string) => ({ code: "INIT", data: { status, init_message: "x" } });
  it("mulai → restart → siap → tandai titik → hentikan → navigasi", () => {
    let s = run([
      { code: "ACK", data: { command_id: "MAPPING_START", status: "STARTED" } },
      init("INITIALIZING"),
    ]);
    expect(s.state).toBe("BOOTING");
    s = run([init("READY"), { code: "READY", data: { mode: "mapping", ready: true } }], s);
    expect(s.state).toBe("MAPPING");
    expect(expressionFor("MAPPING")).toBe("focused");
    s = run([
      { code: "POSITION", data: { x: 1.25, y: -0.5, yaw: 0 } },
      { code: "ACK", data: { command_id: "MAPPING_FLAG", status: "FLAGGED", goal_name: "R-UJI-101:A" } },
      { code: "ACK", data: { command_id: "MAPPING_FLAG", status: "FLAGGED" } },
    ], s);
    expect(s.state).toBe("MAPPING");
    expect(s.mapping?.flags).toEqual([
      expect.objectContaining({ n: 1, label: "R-UJI-101:A", x: 1.25, y: -0.5 }),
      expect.objectContaining({ n: 2, label: null }),
    ]);
    s = run([{ code: "ACK", data: { command_id: "MAPPING_STOP", status: "STOPPED" } }, init("INITIALIZING"), init("READY")], s);
    expect(s.state).toBe("IDLE");
  });
  it("READY mode=mapping saat tablet baru tersambung langsung ke layar MAPPING; mode nav kembali IDLE", () => {
    const s = run([{ code: "READY", data: { mode: "mapping" } }]);
    expect(s.state).toBe("MAPPING");
    expect(run([{ code: "READY", data: { mode: "nav" } }], s).state).toBe("IDLE");
  });
  it("layar persiapan saat restart stack menyebut mode TUJUAN, bukan mode lama (INIT tanpa field mode)", () => {
    // robot sedang navigasi (READY nav) → web mulai mapping → INIT restart tanpa mode
    let s = run([{ code: "READY", data: { mode: "nav" } }, { code: "ACK", data: { command_id: "MAPPING_START", status: "STARTED" } }, init("INITIALIZING")]);
    expect(s.state).toBe("BOOTING");
    expect(s.init?.mode).toBe("MAPPING");
    s = run([init("READY"), { code: "READY", data: { mode: "mapping" } }], s);
    expect(s.state).toBe("MAPPING");
    // web hentikan mapping → restart ke navigasi
    s = run([{ code: "ACK", data: { command_id: "MAPPING_STOP", status: "STOPPED" } }, init("INITIALIZING")], s);
    expect(s.state).toBe("BOOTING");
    expect(s.init?.mode).toBe("NAVIGATION");
    s = run([init("READY"), { code: "READY", data: { mode: "nav" } }], s);
    expect(s.state).toBe("IDLE");
  });
  it("tidak mengganggu misi: MAPPING_STATUS saat berjalan diabaikan", () => {
    expect(run([opAck, { code: "MAPPING_STATUS", data: { status: "RUNNING" } }]).state).toBe("TASK_RECEIVED");
  });
});

describe("E-stop dari web", () => {
  it("EMERGENCY_STOP (siaran gateway) → layar henti; ESTOP_RESET → wajah biasa tanpa INIT", () => {
    let s = run([{ code: "EMERGENCY_STOP", data: { reason: "WEB", source: "GATEWAY" } }]);
    expect(s.state).toBe("EMERGENCY_STOP");
    s = run([{ code: "ACK", data: { command_id: "EMERGENCY_STOP", status: "STOPPED" } }, { code: "POSITION", data: { x: 1, y: 1 } }], s);
    expect(s.state).toBe("EMERGENCY_STOP");
    s = run([{ code: "ESTOP_RESET", data: { source: "GATEWAY" } }], s);
    expect(s.state).toBe("IDLE");
    expect(s.error).toBeNull();
  });
  it("ACK ESTOP_RESET RESET juga mengakhiri; saat mapping kembali ke layar MAPPING", () => {
    let s = run([{ code: "READY", data: { mode: "mapping" } }, { code: "EMERGENCY_STOP", data: {} }]);
    expect(s.state).toBe("EMERGENCY_STOP");
    s = run([{ code: "ACK", data: { command_id: "ESTOP_RESET", status: "RESET" } }], s);
    expect(s.state).toBe("MAPPING");
  });
});

describe("kunci henti darurat dan lewati pasien", () => {
  const brief = { code: "BRIEF", data: { sequence: 1, rotateSequence: 2, items: [{ name: "A", dose: null }] } };
  const stop = { code: "EMERGENCY_STOP", data: { reason: "WEB", source: "GATEWAY", latched: true } };
  const reset = { code: "ESTOP_RESET", data: { source: "GATEWAY" } };
  const goal = (sequence: number) => ({ code: "GOAL_COMPLETE", data: { sequence } });

  it("tombol perawat tidak membuka kunci gateway; reset memulihkan pelayanan dari awal", () => {
    let s = run([goal(1), brief, { code: "PHASE", data: { sequence: 1, phase: "PRESENTING" } }, stop, { code: ESTOP_CLEAR, data: {} }]);
    expect(s.state).toBe("EMERGENCY_STOP");
    expect(s.brief).toBeNull();
    s = run([reset], s);
    expect(s.state).toBe("ARRIVED");
    expect(s.brief).not.toBeNull();
  });
  it("denyut gateway menyelaraskan kunci saat siaran terlewat", () => {
    let s = run([{ code: "ROBOT_PRESENCE", data: { online: true, estop_latched: true } }]);
    expect(s.state).toBe("EMERGENCY_STOP");
    s = run([{ code: "ROBOT_PRESENCE", data: { online: true, estop_latched: false } }], s);
    expect(s.state).toBe("IDLE");
  });
  it("robot selesai berputar saat layar merah → kembali ke layar ambil obat", () => {
    const s = run([goal(1), brief, { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } }, stop, goal(2), reset]);
    expect(s.state).toBe("WAITING_PICKUP");
  });
  it("robot baru tiba saat layar merah → BRIEF tidak hilang", () => {
    const s = run([stop, goal(1), brief, reset]);
    expect(s).toMatchObject({ state: "ARRIVED", sequence: 1 });
    expect(s.brief).not.toBeNull();
  });
  it("lewati pasien yang terpotong henti darurat ditahan sampai perawat menekan lagi", () => {
    let s = run([goal(1), brief, { code: SKIP_STOP, data: { goal: 2, ready: false } }]);
    expect(s).toMatchObject({ state: "NOT_COLLECTED", brief: null, skip: { goal: 2, ready: false } });
    s = run([stop, goal(2), reset], s);
    expect(s).toMatchObject({ state: "NOT_COLLECTED", skip: { goal: 2, ready: true, held: true } });
  });
  it("lewat batas waktu: data obat dibuang, jalan keluar tetap ada", () => {
    const s = run([goal(1), brief, stop]);
    expect(reduce(s, reset, s.since + RESUME_MAX_MS + 5_000)).toMatchObject({ state: "NOT_COLLECTED", brief: null, skip: { goal: 2, ready: false, held: true } });
  });
  it("dipulangkan operator → berjalan, pelayanan di bed berakhir", () => {
    const s = run([goal(1), brief, { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } }, stop, reset, { code: "ACK", data: { command_id: "INTERRUPT_CONFIRM", status: "RETURNING_HOME" } }]);
    expect(s).toMatchObject({ state: "MOVING", brief: null, skip: null });
  });
});

describe("pemulihan tablet dari catatan gateway (HMI_RESUME)", () => {
  const ID = "11111111-1111-4111-8111-111111111111";
  const data = { missionId: ID, sequence: 1, rotateSequence: 2, items: [{ name: "A", dose: null }] };
  const brief = { code: "BRIEF", data };
  const goal = (sequence: number) => ({ code: "GOAL_COMPLETE", data: { sequence } });
  const resume = (phase: string, patch = {}) => ({ code: "HMI_RESUME", data: { missionId: ID, sequence: 1, rotateSequence: 2, phase, held: false, skipped: false, brief: data, ...patch } });

  it("tablet kosong melanjutkan di fase robot", () => {
    expect(run([resume("WAITING_PICKUP")])).toMatchObject({ state: "WAITING_PICKUP", sequence: 1, brief: { missionId: ID } });
  });
  it("fase tidak pasti atau pasien dilewati → menunggu perawat tanpa data obat", () => {
    expect(run([resume("UNKNOWN", { held: true, brief: null })])).toMatchObject({ state: "NOT_COLLECTED", brief: null, skip: { goal: 2, ready: false, held: true } });
    expect(run([resume("WAITING_PICKUP", { held: true, brief: null })])).toMatchObject({ state: "NOT_COLLECTED", skip: { ready: true, held: true } });
  });
  it("tablet yang masih hidup hanya boleh maju, dan BRIEF ulang tidak mengganti objeknya", () => {
    const s = run([goal(1), brief, { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } }]);
    expect(run([resume("ARRIVED")], s).state).toBe("ROTATING");
    expect(run([resume("WAITING_PICKUP")], s).state).toBe("WAITING_PICKUP");
    expect(run([brief], s).brief).toBe(s.brief);
  });
  it("misi yang baru dilepas tidak ditampilkan lagi", () => {
    const s = run([goal(1), brief, { code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } }, { code: "PHASE", data: { phase: "IDLE" } }, resume("WAITING_PICKUP")]);
    expect(s).toMatchObject({ state: "IDLE", brief: null });
  });
  it("terkunci saat tersambung: layar merah dulu, pelayanan pulih setelah reset", () => {
    let s = run([resume("ARRIVED"), { code: "ROBOT_PRESENCE", data: { online: true, estop_latched: true } }]);
    expect(s).toMatchObject({ state: "EMERGENCY_STOP", brief: null });
    s = run([{ code: "ROBOT_PRESENCE", data: { online: true, estop_latched: false } }], s);
    expect(s).toMatchObject({ state: "ARRIVED", brief: { missionId: ID } });
  });
  it("tiba di bed lain sebelum BRIEF datang: obat pasien sebelumnya tidak tampil", () => {
    expect(run([goal(1), brief, goal(3)])).toMatchObject({ state: "ARRIVED", brief: null });
  });
});
