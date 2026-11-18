import { describe, it, expect, vi, afterEach } from "vitest";
import { render, renderHook, act, cleanup } from "@testing-library/react";
import { EyesFace } from "./EyesFace";
import { useIdleLife } from "./useIdleLife";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("EyesFace", () => {
  it("menggambar dua mata dan menandai ekspresi", () => {
    const { container } = render(<EyesFace expression="neutral" />);
    expect(container.querySelectorAll('[data-part="eye"]').length).toBe(2);
    expect(container.querySelector("svg")?.getAttribute("data-expression")).toBe("neutral");
  });
  it("pergantian cepat beruntun berakhir di ekspresi terakhir", () => {
    const { container, rerender } = render(<EyesFace expression="neutral" />);
    rerender(<EyesFace expression="happy" />);
    rerender(<EyesFace expression="sad" />);
    expect(container.querySelector("svg")?.getAttribute("data-expression")).toBe("sad");
  });
});

describe("useIdleLife", () => {
  it("nonaktif (reduced motion): tidak pernah berkedip dan pandangan diam", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useIdleLife(false));
    const seen: boolean[] = [];
    for (let i = 0; i < 100; i++) { act(() => { vi.advanceTimersByTime(100); }); seen.push(result.current.blink); }
    expect(seen.every((b) => b === false)).toBe(true);
    expect(result.current.gaze).toEqual({ x: 0, y: 0 });
  });
  it("aktif: berkedip dalam 6 detik", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useIdleLife(true));
    let blinked = false;
    for (let i = 0; i < 70; i++) { act(() => { vi.advanceTimersByTime(100); }); blinked ||= result.current.blink; }
    expect(blinked).toBe(true);
  });
});
