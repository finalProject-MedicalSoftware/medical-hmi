// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useVoice } from "./useVoice";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("useVoice", () => {
  it("TTS yang tidak pernah memberi onend tidak menahan layar selamanya", async () => {
    vi.useFakeTimers();
    const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [], addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    vi.stubGlobal("fetch", () => Promise.reject(new Error("tanpa manifest")));
    const { result } = renderHook(() => useVoice({ enabled: true, volume: 1, rate: 0.75 }));
    act(() => result.current.speak("Sudah jelas? Terima kasih."));
    expect(result.current.speaking).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(synth.speak).toHaveBeenCalled();
    expect(result.current.speaking).toBe(false);
  });
});
