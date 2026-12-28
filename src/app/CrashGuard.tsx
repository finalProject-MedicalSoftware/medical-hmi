import { Component, type ReactNode } from "react";

const KEY = "nevo-hmi-crash";
const WINDOW_MS = 5 * 60_000;
const MAX_RELOADS = 3;
const RELOAD_MS = 4000;

function recentCrashes(now: number): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((t): t is number => typeof t === "number" && now - t < WINDOW_MS) : [];
  } catch { return []; }
}

/**
 * Layar gagal digambar: muat ulang sendiri, lalu gateway mengembalikan pelayanan yang berjalan (HMI_RESUME).
 * Gagal berulang kali dalam 5 menit → berhenti memuat ulang dan minta perawat. Tidak menampilkan data pasien.
 */
export class CrashGuard extends Component<{ children: ReactNode }, { failed: boolean; auto: boolean }> {
  state = { failed: false, auto: true };
  private timer?: ReturnType<typeof setTimeout>;
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    console.error("HMI gagal digambar", error);
    const now = Date.now();
    const crashes = [...recentCrashes(now), now];
    try { localStorage.setItem(KEY, JSON.stringify(crashes)); } catch { this.setState({ auto: false }); return; } // tanpa catatan, batas muat ulang tidak berlaku
    if (crashes.length > MAX_RELOADS) { this.setState({ auto: false }); return; }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => window.location.reload(), RELOAD_MS);
  }
  componentWillUnmount() { clearTimeout(this.timer); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>{this.state.auto ? "Layar sedang dimuat ulang" : "Layar robot bermasalah"}</h1>
        <p>{this.state.auto ? "Mohon tunggu sebentar." : "Mohon tunggu perawat."}</p>
        {!this.state.auto && <button type="button" onClick={() => window.location.reload()}>Muat ulang (petugas)</button>}
      </div>
    );
  }
}
