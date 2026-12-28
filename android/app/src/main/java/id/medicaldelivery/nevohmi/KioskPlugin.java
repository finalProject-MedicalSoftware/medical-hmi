package id.medicaldelivery.nevohmi;

import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Mode kiosk (lock task): tombol Home dan Recents tidak bisa meninggalkan aplikasi. Hanya aktif bila tablet
 * dijadikan milik aplikasi lewat ADB; tanpa itu semua perilaku tetap seperti semula.
 */
@CapacitorPlugin(name = "Kiosk")
public class KioskPlugin extends Plugin {
    /** Dibuka petugas dari Pengaturan: tidak dikunci lagi sampai diminta atau aplikasi dimulai ulang. */
    private static boolean paused = false;

    private static DevicePolicyManager policy(Context c) {
        return (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    static void enter(Activity a) {
        if (paused) return;
        try {
            DevicePolicyManager dpm = policy(a);
            String pkg = a.getPackageName();
            if (dpm.isDeviceOwnerApp(pkg)) dpm.setLockTaskPackages(new ComponentName(a, KioskAdmin.class), new String[] { pkg });
            if (dpm.isLockTaskPermitted(pkg)) a.startLockTask();
        } catch (RuntimeException e) {
            Log.w("NevoKiosk", "Mode kiosk tidak aktif", e);
        }
    }

    private JSObject state() {
        JSObject o = new JSObject();
        DevicePolicyManager dpm = policy(getContext());
        o.put("available", dpm.isLockTaskPermitted(getContext().getPackageName()));
        o.put("locked", !paused);
        return o;
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(state()); }

    @PluginMethod
    public void lock(PluginCall call) {
        getActivity().runOnUiThread(() -> { paused = false; enter(getActivity()); call.resolve(state()); });
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            paused = true;
            try { getActivity().stopLockTask(); } catch (RuntimeException e) { Log.w("NevoKiosk", "Belum terkunci", e); }
            call.resolve(state());
        });
    }
}
