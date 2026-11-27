package id.medicaldelivery.nevohmi;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * WebSocket native untuk jalur USB (ADB forward/reverse ke 127.0.0.1:&lt;port&gt;).
 * WebView https:// sering menolak ws:// campuran, jadi soket dibuka di sisi Android (OkHttp) lalu
 * pesannya diteruskan ke JS lewat event open/message/close/error (src/link/usbSocket.ts).
 * Hanya alamat loopback yang diizinkan: plugin ini bukan jalan pintas untuk membuka koneksi ke luar tablet.
 * Satu soket aktif per aplikasi.
 */
@CapacitorPlugin(name = "UsbWs")
public class UsbWsPlugin extends Plugin {
    private final OkHttpClient client = new OkHttpClient.Builder()
            .pingInterval(15, TimeUnit.SECONDS)
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .build();
    private WebSocket socket;

    private static boolean isLoopback(String url) {
        return url != null && (url.startsWith("ws://127.0.0.1:") || url.startsWith("ws://localhost:"));
    }

    @PluginMethod
    public void connect(PluginCall call) {
        String url = call.getString("url");
        if (!isLoopback(url)) {
            call.reject("Hanya ws://127.0.0.1:<port> yang diizinkan untuk jalur USB");
            return;
        }
        closeSocket(1000, "reconnect");
        final WebSocket[] self = new WebSocket[1];
        self[0] = client.newWebSocket(new Request.Builder().url(url).build(), new WebSocketListener() {
            @Override public void onOpen(WebSocket ws, Response response) {
                if (ws != socket) return;
                notifyListeners("open", new JSObject());
            }
            @Override public void onMessage(WebSocket ws, String text) {
                if (ws != socket) return;
                JSObject o = new JSObject();
                o.put("data", text);
                notifyListeners("message", o);
            }
            @Override public void onClosing(WebSocket ws, int code, String reason) {
                ws.close(code, reason);
            }
            @Override public void onClosed(WebSocket ws, int code, String reason) {
                if (ws != socket) return;
                socket = null;
                JSObject o = new JSObject();
                o.put("code", code);
                o.put("reason", reason);
                notifyListeners("close", o);
            }
            @Override public void onFailure(WebSocket ws, Throwable t, Response response) {
                if (ws != socket) return;
                socket = null;
                JSObject e = new JSObject();
                e.put("message", t.getMessage() == null ? "gagal" : t.getMessage());
                notifyListeners("error", e);
            }
        });
        socket = self[0];
        call.resolve();
    }

    @PluginMethod
    public void send(PluginCall call) {
        String message = call.getString("message");
        if (socket == null || message == null || !socket.send(message)) {
            call.reject("Soket USB belum terbuka");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        Integer code = call.getInt("code", 1000);
        String reason = call.getString("reason", "client");
        closeSocket(code == null ? 1000 : code, reason);
        call.resolve();
    }

    private void closeSocket(int code, String reason) {
        WebSocket s = socket;
        socket = null;
        if (s != null) {
            try { s.close(code >= 1000 && code < 5000 ? code : 1000, reason); } catch (Exception ignored) { s.cancel(); }
        }
    }

    @Override
    protected void handleOnDestroy() {
        closeSocket(1001, "app destroyed");
        super.handleOnDestroy();
    }
}
