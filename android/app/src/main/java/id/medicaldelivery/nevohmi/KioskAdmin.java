package id.medicaldelivery.nevohmi;

import android.app.admin.DeviceAdminReceiver;

/** Hanya penanda pemilik perangkat untuk mode kiosk; tidak meminta kebijakan apa pun. Diaktifkan lewat ADB. */
public class KioskAdmin extends DeviceAdminReceiver { }
