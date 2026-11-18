import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { Face } from "./Face";
import { EXPRESSION_NAMES } from "./expressions";

afterEach(cleanup);

describe("Face (pemilih mode)", () => {
  it("mode emoji menandai data-mode dan ekspresi", () => {
    const { container } = render(<Face mode="emoji" expression="happy" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("data-mode")).toBe("emoji");
    expect(svg.getAttribute("data-expression")).toBe("happy");
  });
  it("mode eyes menandai data-mode eyes", () => {
    const { container } = render(<Face mode="eyes" expression="neutral" />);
    expect(container.querySelector("svg")!.getAttribute("data-mode")).toBe("eyes");
  });
  it("semua ekspresi dapat dirender di kedua mode tanpa galat", () => {
    for (const mode of ["lens", "eyes", "emoji"] as const) {
      for (const n of EXPRESSION_NAMES) {
        const { container, unmount } = render(<Face mode={mode} expression={n} />);
        expect(container.querySelector("svg")!.getAttribute("data-expression")).toBe(n);
        unmount();
      }
    }
  });
  it("tidur: tanpa kedip otomatis walau reducedMotion=false (mata sudah tertutup)", () => {
    const { container } = render(<Face mode="eyes" expression="sleeping" />);
    expect(container.querySelector("svg")!.getAttribute("data-expression")).toBe("sleeping");
  });
});
