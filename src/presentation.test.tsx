// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { usePresentation } from "./Stage";
import type { Entry } from "./meds/timeline";

afterEach(() => vi.useRealTimers());

describe("usePresentation", () => {
  const timeline: Entry[] = [
    { kind: "greet", ms: 1000, say: "Halo" },
    { kind: "done", ms: 3000, say: "Sudah jelas? Terima kasih." },
  ];

  it("kalimat penutup tampil penuh dulu, baru PRESENT_DONE (robot berputar)", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const busy = { current: false };
    const { result } = renderHook(() => usePresentation(true, timeline, onDone, busy));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current.entry.kind).toBe("done");
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2900); });
    expect(onDone).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("menunggu robot selesai bicara sebelum PRESENT_DONE", () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const busy = { current: false };
    renderHook(() => usePresentation(true, timeline, onDone, busy));
    act(() => { vi.advanceTimersByTime(1000); });
    busy.current = true; // suara "Terima kasih" masih diputar
    act(() => { vi.advanceTimersByTime(6000); });
    expect(onDone).not.toHaveBeenCalled();
    busy.current = false;
    act(() => { vi.advanceTimersByTime(800); }); // jeda napas penutup singkat (bukan 1,4 dtk)
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
