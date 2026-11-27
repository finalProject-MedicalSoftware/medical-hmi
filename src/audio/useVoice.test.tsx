// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useVoice } from "./useVoice";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function stubAudio(endsItself: boolean) {
  const played: string[] = [];
  vi.stubGlobal("Audio", class {
    onended: (() => void) | null = null; onerror: (() => void) | null = null;
    volume = 1; playbackRate = 1; preservesPitch = true;
    constructor(public src: string) {}
    play() { played.push(this.src); if (endsItself) setTimeout(() => this.onended?.(), 500); return Promise.resolve(); }
    pause() {}
  });
  return played;
}
const synth = () => { const s = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] }; vi.stubGlobal("speechSynthesis", s); return s; };

describe("useVoice (hanya klip)", () => {
  it("kalimat tanpa klip tidak diucapkan TTS perangkat, kalimat berklip diputar", async () => {
    const s = synth();
    const played = stubAudio(true);
    vi.stubGlobal("fetch", () => Promise.resolve({ ok: true, json: () => Promise.resolve({ "minum 1 tablet": "minum-1-tablet.m4a" }) }));
    const { result } = renderHook(() => useVoice({ enabled: true, volume: 1, rate: 0.75 }));
    await waitFor(() => expect(result.current.clips).toBe(1));
    vi.useFakeTimers();
    act(() => result.current.speak("Obat Baru 5mg Sirup. Minum 1 tablet."));
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(played).toEqual(["/voice/minum-1-tablet.m4a"]);
    expect(s.speak).not.toHaveBeenCalled();
    expect(result.current.missing).toEqual(["Obat Baru 5mg Sirup."]);
    expect(result.current.speaking).toBe(false);
  });

  it("audio yang tidak pernah memberi onended tidak menahan layar selamanya", async () => {
    stubAudio(false);
    vi.stubGlobal("fetch", () => Promise.resolve({ ok: true, json: () => Promise.resolve({ "sudah jelas": "a.m4a", "terima kasih": "b.m4a" }) }));
    const { result } = renderHook(() => useVoice({ enabled: true, volume: 1, rate: 0.75 }));
    await waitFor(() => expect(result.current.clips).toBe(2));
    vi.useFakeTimers();
    act(() => result.current.speak("Sudah jelas? Terima kasih."));
    expect(result.current.speaking).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(result.current.speaking).toBe(false);
  });

  it("tanpa manifest: robot diam, ucapan tetap selesai", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("tanpa manifest")));
    const { result } = renderHook(() => useVoice({ enabled: true, volume: 1, rate: 0.75 }));
    await act(async () => { result.current.speak("Terima kasih."); });
    await waitFor(() => expect(result.current.speaking).toBe(false));
    expect(result.current.supported).toBe(false);
  });
});
