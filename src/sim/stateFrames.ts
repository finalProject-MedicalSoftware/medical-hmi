import type { RobotState } from "../states/machine";

/** Frame yang memaksa state tertentu (coba tiap layar tanpa robot). */
export const STATE_FRAMES: Partial<Record<RobotState, unknown>> = {
  // persis frame nevo_diagnostic_node saat ini (tanpa checks/mode); varian rinci kontrak §10.3 ada di machine.test.ts
  BOOTING: { code: "INIT", data: { robot_id: "TFRB2", ui_id: "TFUI2", status: "INITIALIZING", init_message: "Checking system topics… elapsed 18 s." } },
  IDLE: { code: "PHASE", data: { phase: "IDLE" } },
  TASK_RECEIVED: { code: "ACK", data: { command_id: "OP", status: "ENQUEUED" } },
  MOVING: { code: "POSITION", data: { x: 1, y: 1 } },
  ARRIVED: { code: "GOAL_COMPLETE", data: { sequence: 1 } },
  IN_CALL: { code: "PHASE", data: { sequence: 1, phase: "IN_CALL" } },
  ROTATING: { code: "PHASE", data: { sequence: 1, phase: "ROTATING" } },
  WAITING_PICKUP: { code: "PHASE", data: { sequence: 1, phase: "WAITING_PICKUP" } },
  COLLECTED: { code: "PHASE", data: { sequence: 1, phase: "COLLECTED" } },
  NOT_COLLECTED: { code: "PHASE", data: { sequence: 1, phase: "NOT_COLLECTED" } },
  STUCK: { code: "ROBOT_STUCK", data: { sequence: 1, reason: "simulasi" } },
  LOW_BATTERY: { code: "POSITION", data: { battery: 12 } },
  MAPPING: { code: "READY", data: { mode: "mapping", ready: true } },
  ERROR: { code: "INIT", data: { status: "FAILED", init_message: "Global timeout (60 s). No /amcl_pose received." } },
};

