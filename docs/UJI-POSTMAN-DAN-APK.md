# Uji HMI: robot tiruan, Postman, dan APK tablet

## A. Robot tiruan (paling cepat, tanpa Postman)
1. Komputer dan tablet satu Wi-Fi/hotspot. Cari IP komputer (`ipconfig getifaddr en0`).
2. `npm run fake-robot -- --auto` (port 8765, semua antarmuka).
3. HMI → ketuk dua kali → **Sambungan** → "WS lokal robot", URL `ws://<IP komputer>:8765`, **Sambungkan**.
4. Di terminal fake-robot ketik `demo`: tugas → jalan → BRIEF (Paracetamol, Amoxicillin, Insulin dari format SIMRS `items[]`) → tiba → HMI menjelaskan dan berbicara → robot berputar → tunggu → diambil → pulang. Perintah lain: `help`.
5. Obat lain: `brief berkas.json` (bentuk sama dengan `scripts/sample-brief.json` = keluaran SIMRS `mapItems`).

## B. Postman sebagai robot (mode Gateway)
Prasyarat: stack jalan (`medical-ws` :8083), gateway mengizinkan UI dengan token (`WS_UI_TOKEN`). HMI: Sambungan → **Gateway (SI UI)**, URL `ws://<IP>:8083/ws/v1/deliveries`, robot_id `TFRB5`, ui_id `TFUI5`, isi token → Sambungkan.

Postman → New → **WebSocket** → URL yang sama. Kirim berurutan (Message type: JSON):

| # | Pesan | Efek di HMI |
|---|---|---|
| 1 | `{"code":"SI","data":{"type":"ROBOT","robot_id":"TFRB5"}}` | robot terdaftar |
| 2 | `{"code":"ACK","data":{"robot_id":"TFRB5","command_id":"OP","status":"ENQUEUED"}}` | menerima tugas |
| 3 | `{"code":"POSITION","data":{"robot_id":"TFRB5","x":1.2,"y":0.4,"battery":82}}` | berjalan (wajah fokus) |
| 4 | `{"code":"BRIEF","data":{"robot_id":"TFRB5", ...isi scripts/sample-brief.json...}}` | data obat disiapkan (belum tampil) |
| 5 | `{"code":"GOAL_COMPLETE","data":{"robot_id":"TFRB5","sequence":1}}` | tiba → animasi kamar + penjelasan + suara per obat |
| 6 | (HMI mengirim `PRESENT_DONE` setelah selesai; lihat di panel Postman "Messages") | — |
| 7 | `{"code":"PHASE","data":{"robot_id":"TFRB5","sequence":1,"phase":"ROTATING"}}` | robot berputar 180° |
| 8 | `{"code":"PHASE","data":{"robot_id":"TFRB5","sequence":1,"phase":"WAITING_PICKUP"}}` | tunggu obat diambil (ring 120 dtk) |
| 9 | `{"code":"PHASE","data":{"robot_id":"TFRB5","sequence":1,"phase":"COLLECTED"}}` | terima kasih (atau `NOT_COLLECTED` → perawat) |
| 10 | `{"code":"PHASE","data":{"robot_id":"TFRB5","phase":"IDLE"}}` | kembali diam |

Lain-lain: `{"code":"POSITION","data":{"robot_id":"TFRB5","battery":12}}` (baterai rendah saat diam), `{"code":"ROBOT_STUCK","data":{"robot_id":"TFRB5","sequence":1}}`, `{"code":"ERROR","data":{"robot_id":"TFRB5","error_code":"SIM"}}`. Panggilan video: `CALL_REQUEST` dari dokter/web, lihat `docs/untuk-rekan/HTTPS-DAN-VIDEO-CALL-DOKTER.md` di repo hub.

## C. Build APK (di komputer yang punya Android Studio / JDK 17 + Android SDK)
```bash
npm install            # sekali
npm run android:sync   # build web + salin ke proyek android/
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk  (pasang: adb install -r app-debug.apk)
```
Atau `npx cap open android` lalu Run di Android Studio. Konfigurasi: `capacitor.config.json` (appId `id.medicaldelivery.nevohmi`, `cleartext: true` agar `ws://` lokal jalan). Manifest sudah berisi izin kamera/mikrofon, layar tetap landscape, dan cleartext. Plugin: kecerahan layar asli dan layar-selalu-menyala (`src/native.ts`).

Di tablet: (1) izinkan Kamera dan Mikrofon saat diminta; (2) pastikan **Google Text-to-Speech** terpasang dengan suara Bahasa Indonesia (Pengaturan Android → Output text-to-speech) agar robot berbicara; (3) robot lokal via ADB: `adb reverse tcp:8765 tcp:8765` lalu URL `ws://localhost:8765`.

Catatan: `https` untuk video call: APK memakai skema `https://localhost` sehingga `getUserMedia` diizinkan tanpa sertifikat.
