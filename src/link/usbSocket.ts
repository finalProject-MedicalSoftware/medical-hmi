import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { SocketLike } from "./robotLink";

/**
 * Soket USB (ADB forward): WebSocket native Android ke 127.0.0.1:<port> lewat plugin `UsbWs`
 * (android/app/src/main/java/.../UsbWsPlugin.java). Konsepnya sama dengan ADBWebSocket nevo-app:
 * WebView `https://` sering menolak `ws://` campuran, jadi soket dibuka di sisi native.
 * Satu soket aktif per aplikasi (cukup untuk HMI).
 */
interface UsbWsPlugin {
  connect(o: { url: string }): Promise<void>;
  send(o: { message: string }): Promise<void>;
  disconnect(o: { code?: number; reason?: string }): Promise<void>;
  addListener(ev: "open", fn: () => void): Promise<PluginListenerHandle>;
  addListener(ev: "message", fn: (e: { data: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "close", fn: (e: { code: number; reason?: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "error", fn: (e: { message?: string }) => void): Promise<PluginListenerHandle>;
}

const UsbWs = registerPlugin<UsbWsPlugin>("UsbWs");

export function createUsbSocket(url: string): SocketLike {
  const handles: Promise<PluginListenerHandle>[] = [];
  let closed = false;
  const s: SocketLike & { readyState: number } = {
    readyState: 0,
    onopen: null, onmessage: null, onclose: null, onerror: null,
    send(data: string) { if (s.readyState === 1) void UsbWs.send({ message: data }).catch(() => undefined); },
    close(code = 1000, reason = "client") {
      if (closed) return;
      closed = true; s.readyState = 3;
      void UsbWs.disconnect({ code, reason }).catch(() => undefined);
      handles.forEach((h) => void h.then((x) => x.remove()).catch(() => undefined));
    },
  };
  const finish = (code: number, reason?: string) => {
    if (closed) return;
    closed = true; s.readyState = 3;
    handles.forEach((h) => void h.then((x) => x.remove()).catch(() => undefined));
    s.onclose?.({ code, reason });
  };
  handles.push(UsbWs.addListener("open", () => { if (!closed) { s.readyState = 1; s.onopen?.(); } }));
  handles.push(UsbWs.addListener("message", (e) => { if (!closed) s.onmessage?.({ data: e.data }); }));
  handles.push(UsbWs.addListener("close", (e) => finish(e.code ?? 1006, e.reason)));
  handles.push(UsbWs.addListener("error", () => { s.onerror?.(); finish(1006, "error"); }));
  void UsbWs.connect({ url }).catch(() => finish(1006, "connect failed"));
  return s;
}
