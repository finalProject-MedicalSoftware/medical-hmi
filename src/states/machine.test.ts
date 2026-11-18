import { describe, it, expect } from "vitest";
import { initial, reduce, tick, expressionFor, shouldShowPatientData, SLEEP_AFTER_MS, type HmiState } from "./machine";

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
});
