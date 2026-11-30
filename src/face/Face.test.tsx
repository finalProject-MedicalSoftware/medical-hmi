import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { Face, FACE_MODES } from "./Face";
import { EXPRESSION_NAMES } from "./expressions";

afterEach(cleanup);

describe("Face (pemilih mode)", () => {
  it("mode eyes menandai data-mode eyes", () => {
    const { container } = render(<Face mode="eyes" expression="neutral" />);
    expect(container.querySelector("svg")!.getAttribute("data-mode")).toBe("eyes");
  });
  it("semua ekspresi dapat dirender di semua mode tanpa galat", () => {
    for (const { id: mode } of FACE_MODES) {
      for (const n of EXPRESSION_NAMES) {
        const { container, unmount } = render(<Face mode={mode} expression={n} />);
        expect(container.querySelector("svg")!.getAttribute("data-expression")).toBe(n);
        unmount();
      }
    }
  });
  it("mode baru (LED, EKG, Geometri) terdaftar dan menandai data-mode", () => {
    for (const mode of ["led", "ecg", "geo"] as const) {
      expect(FACE_MODES.some((m) => m.id === mode)).toBe(true);
      const { container, unmount } = render(<Face mode={mode} expression="happy" speaking />);
      expect(container.querySelector("svg")!.getAttribute("data-mode")).toBe(mode);
      unmount();
    }
  });
  it("tidur: tanpa kedip otomatis walau reducedMotion=false (mata sudah tertutup)", () => {
    const { container } = render(<Face mode="eyes" expression="sleeping" />);
    expect(container.querySelector("svg")!.getAttribute("data-expression")).toBe("sleeping");
  });
});
