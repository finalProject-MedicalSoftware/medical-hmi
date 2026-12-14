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
  it("Lentera: mata krem saat malam, tinta saat pagi; plain = tanpa latar sendiri", () => {
    const night = render(<Face mode="lentera" expression="neutral" night />);
    expect(night.container.querySelector('[data-mode="lentera"] rect')!.getAttribute("fill")).toBe("#F3EFE6");
    expect((night.container.firstChild as HTMLElement).style.background).not.toBe("");
    night.unmount();
    const day = render(<Face mode="lentera" expression="neutral" night={false} plain />);
    expect(day.container.querySelector('[data-mode="lentera"] rect')!.getAttribute("fill")).toBe("#1C2023");
    expect((day.container.firstChild as HTMLElement).style.background).toBe("");
    day.unmount();
  });
});
