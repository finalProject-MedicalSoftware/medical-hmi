# NEVO HMI

Antarmuka tablet di kepala robot pengantar obat NEVO: **wajah ekspresif**, panduan aturan pakai, serah-terima steril (tanpa sentuh), video call dokter. Desain: [`medical-delivery-system/docs/hmi/DESAIN-HMI.md`](https://github.com/finalProject-MedicalSoftware/medical-delivery-system) (disetujui 2026-11-18).

## Status: M1 (wajah + simulator di browser)
| Tahap | Isi | Status |
|---|---|---|
| **M1** | wajah `eyes` + `emoji`, 17 ekspresi, mesin status dari frame robot, simulator | **selesai** |
| M2 | alur tiba → informasi → putar → tunggu, animasi aturan pakai (`items[].dose`) | berikutnya |
| M3 | klien WS lokal robot (8765) + `fake-robot` / TFRB5 | |
| M4 | kamera tablet: kehadiran, mata mengikuti, isyarat tangan | |
| M5 | video call dokter (WebRTC, signaling lewat gateway) | |
| M6 | mode wajah `friendly` dan `realistic` | |
| M7 | Capacitor + Gradle APK, mode kiosk | |

## Menjalankan
```sh
npm install
npm run dev          # http://localhost:5175  (simulator: panel kontrol + wajah)
npm test             # 23 tes (model ekspresi, mesin status, renderer, demo)
npm run build        # tsc + vite build
```
- Simulator: `http://localhost:5175/` — pilih mode wajah, paksa state, "Jalankan demo pengantaran", semua ekspresi, arah pandang, log frame, indikator privasi.
- Layar kiosk penuh (yang dilihat pasien): `?view=face&mode=eyes|emoji[&expr=happy]`.
- Docker (statis): `docker build -t nevo-hmi . && docker run -p 3200:80 nevo-hmi`.

## Struktur
- `src/face/` — `expressions.ts` (model parameter), `EyesFace.tsx`, `EmojiFace.tsx`, `Face.tsx` (pemilih mode), `useIdleLife.ts` (kedip, pandangan).
- `src/states/machine.ts` — `reduce(state, frame, now)`: frame robot `{code,data}` → state + ekspresi; tidur 15 menit; baterai < 20 %; **privasi**: `shouldShowPatientData`.
- `src/sim/` — skrip demo dan simulator.

## Prinsip
Layar koridor = wajah saja; data obat baru muncul saat robot `ARRIVED`/`PRESENTING`/`WAITING_PICKUP`. Tidak merekam, tidak mengenali identitas. Hormati `prefers-reduced-motion`. Frame tak dikenal diabaikan.

## Frame yang dimengerti (M1)
`ACK{command_id:"OP",status:"ENQUEUED"}`, `POSITION`, `GOAL_COMPLETE{sequence}`, `PHASE{phase}` (`IDLE|ARRIVED|PRESENTING|IN_CALL|ROTATING|WAITING_PICKUP|COLLECTED|NOT_COLLECTED`), `ROBOT_STUCK`, `ERROR`, `READY`, baterai di `data.battery`. `PHASE` adalah permintaan baru untuk dev robotik (lihat `docs/untuk-dev-robotik/GERAK-PUTAR-DAN-SERAH-TERIMA.md`).
