# Prompt desain animasi HMI NEVO

Kumpulan prompt siap tempel untuk vibe coding animasi di `medical-hmi` (Claude Code / Cowork / agent lain).
Pakai **Prompt induk** sekali di awal sesi, lalu satu **prompt per adegan** per iterasi. Akhiri tiap iterasi dengan **Prompt QA**.

---

## 0. Prompt induk (tempel pertama kali)

```
Kamu bekerja di repo medical-hmi (React 18 + Vite + TypeScript, @react-three/fiber 8 + three 0.169, framer-motion 11,
@remotion/player untuk kartu obat). Target layar: tablet Android di kepala robot NEVO (Capacitor), landscape, dilihat pasien
lansia/sakit dari jarak 0,5–1,5 m. Baca dulu: README.md, src/Stage.tsx, src/states/machine.ts, src/meds/timeline.ts,
src/meds/steps.ts, src/motion.ts, src/world3d/World3D.tsx, src/world3d/Robot.tsx, src/world3d/Character.tsx, src/cards/compositions.tsx.

Alur yang sudah ada (jangan diubah logikanya, hanya tampilannya):
IDLE/MOVING (wajah saja) → ARRIVED/PRESENTING: greet → ask (lambaikan tangan = panggil dokter) → langkah tiap obat
(what, times, meal, duration, note, special) → done → ROTATING → WAITING_PICKUP (pengingat 60 dtk, batas 120 dtk)
→ COLLECTED (terima kasih) atau NOT_COLLECTED (perawat datang, malam). IN_CALL kapan saja.
Stage memetakan state ke WorldPhase: arrive, explain, done, call, rotate, pickup, thanks, notCollected.
Wajah membuka "portal" lingkaran ke adegan 3D, lalu menyusut jadi gelembung di pojok.

Aturan gerak (wajib):
1. Semua durasi/easing/spring HANYA dari src/motion.ts (EASE, DUR, SPRING, STAGGER). Tambah token baru di sana bila perlu.
2. Di 3D pakai anim.ts (seg, easeInOutCubic, easeOutBack, damp, Smooth). Jangan setState per frame; animasi 3D di useFrame dengan ref.
3. Satu fokus per layar: hanya satu hal yang bergerak besar dalam satu waktu; sisanya gerak napas kecil (idle).
4. Prinsip animasi: anticipation sebelum gerak besar, follow-through/overshoot kecil saat berhenti, squash & stretch halus,
   gerak berbusur (arc), ease-in-out untuk kamera. Tidak ada gerak linear kecuali progress ring.
5. Tempo untuk pasien: tidak terburu-buru, transisi 0,45–1,2 dtk, jeda baca 1,2 dtk setelah ucapan selesai.
Kamu bekerja di repo medical-hmi (React 18 + Vite + TypeScript, @react-three/fiber 8 + three 0.169, framer-motion 11,
@remotion/player untuk kartu obat). Target layar: tablet Android di kepala robot NEVO (Capacitor), landscape, dilihat pasien
lansia/sakit dari jarak 0,5–1,5 m. Baca dulu: README.md, src/Stage.tsx, src/states/machine.ts, src/meds/timeline.ts,
src/meds/steps.ts, src/motion.ts, src/world3d/World3D.tsx, src/world3d/Robot.tsx, src/world3d/Character.tsx, src/cards/compositions.tsx.

Alur yang sudah ada (jangan diubah logikanya, hanya tampilannya):
IDLE/MOVING (wajah saja) → ARRIVED/PRESENTING: greet → ask (lambaikan tangan = panggil dokter) → langkah tiap obat
(what, times, meal, duration, note, special) → done → ROTATING → WAITING_PICKUP (pengingat 60 dtk, batas 120 dtk)
→ COLLECTED (terima kasih) atau NOT_COLLECTED (perawat datang, malam). IN_CALL kapan saja.
Stage memetakan state ke WorldPhase: arrive, explain, done, call, rotate, pickup, thanks, notCollected.
Wajah membuka "portal" lingkaran ke adegan 3D, lalu menyusut jadi gelembung di pojok.

Aturan gerak (wajib):
1. Semua durasi/easing/spring HANYA dari src/motion.ts (EASE, DUR, SPRING, STAGGER). Tambah token baru di sana bila perlu.
2. Di 3D pakai anim.ts (seg, easeInOutCubic, easeOutBack, damp, Smooth). Jangan setState per frame; animasi 3D di useFrame dengan ref.
3. Satu fokus per layar: hanya satu hal yang bergerak besar dalam satu waktu; sisanya gerak napas kecil (idle).
4. Prinsip animasi: anticipation sebelum gerak besar, follow-through/overshoot kecil saat berhenti, squash & stretch halus,
   gerak berbusur (arc), ease-in-out untuk kamera. Tidak ada gerak linear kecuali progress ring.
5. Tempo untuk pasien: tidak terburu-buru, transisi 0,45–1,2 dtk, jeda baca 1,2 dtk setelah ucapan selesai.
6. prefers-reduced-motion (prop `reduced`): ganti gerak dengan fade/potong langsung, tanpa kamera handheld, tanpa confetti.
7. Performa tablet: target 60 fps di GPU kelas menengah. Batas: ≤ 150 draw call per adegan, bayangan satu lampu,
   tanpa postprocessing berat (bloom hanya bila ada flag dan diuji fps). Jangan buat geometri/material di useFrame.
8. Data pasien tetap dijaga: data obat hanya tampil bila shouldShowPatientData(state) true.
9. Teks: caption besar (≥ 44 px), kontras tinggi, kata muncul bertahap (CAPTION_WORDS). Bahasa Indonesia sederhana.

Cara kerja: rencanakan dulu dalam daftar singkat (adegan → beat per detik → elemen yang bergerak → token yang dipakai),
lalu ubah kode sekecil mungkin, jalankan `npm test` dan `npm run typecheck`, lalu buka
http://localhost:5175 (simulator → Jalankan demo) dan ambil screenshot/rekaman untuk dicek sebelum lanjut.
```

---

## 1. Prompt per adegan

Ganti isi `[...]` sesuai kebutuhan. Tiap prompt mendeskripsikan **beat** (apa terjadi di detik berapa) supaya hasil bisa diulang dan diuji.

### 1a. Tiba (phase `arrive`, state ARRIVED, entry `greet`)
```
Perbaiki adegan tiba di World3D (phase "arrive") dan pembukaan portal di Stage.
Beat: 0,0–0,3 dtk wajah berkedip senang + bunyi chime → 0,2–1,4 portal lingkaran membuka dari titik mata (EASE.inOut)
→ 0,3–3,9 robot masuk dari kiri dengan perlambatan (anticipation: badan condong ke belakang sedikit saat mulai,
condong ke depan saat rem, roda berputar sesuai jarak) → 3,7–4,5 mendarat: squash 6 % lalu kembali (SPRING.pop)
→ 2,6 dst pasien menoleh dan melambai (IK tangan kiri), gelembung 👋 muncul easeOutBack.
Kamera: dolly pelan dari lebar ke medium, handheld halus ±2 cm. Caption "Obat Anda sudah tiba" muncul per kata setelah 0,8 dtk.
Jangan ubah durasi GREET_MS; animasi harus selesai sebelum ucapan selesai.
```

### 1b. Jeda tanya (entry `ask`)
```
Saat entry.kind === "ask": robot menatap pasien (mata layar sedikit membesar, ekspresi "eager"), progress ring berjalan.
Tambahkan isyarat visual "lambaikan tangan" yang lembut: ikon tangan bergoyang 3× lalu diam 2 dtk, berulang,
di dekat ring. Saat kamera mendeteksi lambaian (waves bertambah), beri umpan balik instan < 150 ms:
ring berdenyut sekali (SPRING.bouncy) dan caption berganti "Memanggil dokter…". Reduced motion: tanpa goyang, hanya ikon statis.
```

### 1c. Penjelasan obat (phase `explain`, kartu MotionCard per langkah)
```
Rapikan kartu langkah obat (src/cards/compositions.tsx) agar terasa satu sistem:
- Masuk kartu: SCENE_VARIANTS (naik + zoom + blur singkat). Isi kartu masuk berurutan STAGGER.base: ikon → angka → label.
- what: bentuk obat (kapsul/tablet/sirup/tetes/oles/hirup/suntik) muncul "pop", lalu peragaan cara pakai 1× (tangan
  membawa obat ke mulut/mata/kulit) dengan gerak berbusur, lalu diam.
- times: N ikon jam/matahari muncul satu per satu (pop), yang aktif menyala bergiliran, total ≤ 2,5 dtk.
- meal: piring + panah waktu (sebelum/sesudah/bersama) bergeser ke posisi yang benar dengan SPRING.soft.
- duration: kalender, hari-hari tercentang beruntun cepat (STAGGER.tight), hari terakhir diberi penekanan bouncy.
- special/note: kartu peringatan dengan denyut lembut 2× (bukan berkedip terus).
Sinkron dengan suara: elemen utama tiap langkah muncul saat kata kuncinya diucapkan (perkiraan dari estimateSpeechMs).
Di 3D (phase explain) robot hanya bergerak napas kecil, pasien mengangguk sesekali; jangan bersaing dengan kartu.
```

### 1d. Selesai lalu berputar (phase `done` → `rotate`)
```
Buat peralihan done → rotate terasa satu gerakan:
done: robot memantul gembira 1× (squash/stretch 4 %), mata "happy", caption "Sudah jelas? Terima kasih".
rotate (3,4 dtk): anticipation 0,3 dtk (badan sedikit memutar arah berlawanan) → yaw 180° dengan EASE.inOut
→ follow-through overshoot 3° lalu kembali. Cincin cyan di lantai berputar dan memudar mengikuti sin(progress·π).
Kamera naik sedikit dan mengorbit agar tray di belakang robot terlihat jelas di akhir putaran.
Tanda chevron merah di sisi layar wajah berkedip pelan (1 Hz) selama berputar. Caption: "Robot berputar", sub "Mohon beri ruang".
```

### 1e. Menunggu diambil (phase `pickup`, state WAITING_PICKUP)
```
Pickup loop 5,6 dtk sudah ada (tangan pasien meraih cangkir, membawa ke dada). Tingkatkan keterbacaan:
- Panah cyan di atas cangkir memantul (abs(sin)), hilang saat cangkir sudah di tangan.
- Glow cangkir berdenyut 0,55–1,0 hanya sebelum diambil.
- Ring progres: cyan ≤ 50 %, kuning > 50 %. Saat 60 dtk (pengingat) caption berganti dengan getaran kecil 2× (x ±4 px, SPRING.snap).
- Saat tray kosong terdeteksi (COLLECTED) potong ke thanks tanpa jeda canggung (≤ 300 ms).
```

### 1f. Terima kasih (phase `thanks`)
```
Adegan terima kasih 3–4 dtk: confetti 70 keping sekali (sudah ada) + 5 hati naik lembut, robot lompat kecil 2× lalu tenang,
pasien melambai tangan kiri sambil memegang cangkir di tangan kanan. Wajah "happy". Lalu portal menutup ke gelembung wajah
(EASE.inOut 0,9 dtk). Reduced motion: tanpa confetti/hati, hanya caption dan wajah senang.
```

### 1g. Tidak diambil (phase `notCollected`)
```
Transisi siang → malam 2,2 dtk (hemi/sun/environment turun, lampu kamar hangat naik), pasien rebah tidur (mata model
menutup lewat skala eye_L/eye_R), selimut muncul easeOutBack, huruf Z naik pelan. Perawat berjalan masuk 4,2 dtk
(siklus langkah dari pose.walk, lengan berayun), berhenti, menoleh ke pasien, menunjuk tray. Lonceng berayun.
Nada visual tetap tenang (bukan alarm): warna merah hanya di lonceng/aksen, tidak di seluruh layar.
```

### 1h. Telepon dokter (phase `call`)
```
Saat IN_CALL: layar wajah robot berganti ikon dokter (scale cross-fade yang sudah ada), gelombang sinyal cyan memancar
dari kepala (3 cincin, opacity 1−k). Kamera mendekat ke kepala robot (fov 36). Presentasi ditahan (paused).
Saat panggilan berakhir, kembali ke langkah yang sama dengan kartu masuk ulang (bukan mulai dari awal).
```

### 1i. Wajah robot (src/face/*, semua state)
```
Hidupkan wajah Care/Klasik tanpa mengubah API Face:
idle: kedip 2–5 dtk acak (dua mata), mikro-sakade pandangan tiap 1–3 dtk, napas (skala 1–1,5 %).
Perpindahan ekspresi: alis dan kelopak bergerak ala servo (SPRING.snap), pupil membesar saat senang.
Bicara: mulut bergerak bertahap mengikuti speaking. Mata mengikuti orang (gaze dari kamera) dengan Smooth time 0,25.
Tidak ada ekspresi yang menempel setelah berganti (bersihkan aksen saat expression berubah).
```

---

## 2. Prompt aset 3D (karakter & robot)

```
Karakter ada di public/models3d/{patient,nurse}.glb, dibangun dari kode di scripts/chibi/ (lib.js, chibi.js).
Robot dibangun prosedural di src/world3d/Robot.tsx (buildNevo). Referensi foto ada di assett-src/reference/.
Ubah [bagian] supaya [tujuan, mis. "masker lebih menutup hidung", "bando lebih tipis", "panel depan lebih ramping"].
Syarat: nama tulang dan node wajah tetap (hips…foot_*, eye_L/R, mouth, mask*), robot tetap menghadap +x,
CUP_LOCAL tetap valid, segmen geometri secukupnya (tablet). Setelah mengubah karakter jalankan
`node scripts/chibi/build.mjs`, lalu cek `?view=char&who=patient&pose=sit` dan `?view=glb&src=/models3d/patient.glb`.
```

---

## 3. Prompt QA (akhir tiap iterasi)

```
Verifikasi animasi yang baru diubah:
1. npm test dan npm run typecheck harus lulus.
2. Buka simulator, Jalankan demo, ambil screenshot di tiap phase (arrive, explain, done, rotate, pickup, thanks, notCollected, call).
3. Periksa: tidak ada elemen yang muncul/hilang mendadak, tidak ada dua gerak besar bersamaan, caption terbaca,
   tidak ada z-fighting/kedip material, wajah tidak tertinggal ekspresi lama, reduced motion (?reduced=1 atau setelan OS) aman.
4. Ukur fps di Chrome DevTools Performance (CPU 4× slowdown) dan sebutkan frame yang drop > 20 ms beserta penyebabnya.
5. Laporkan apa yang berubah, apa yang belum, dan satu saran perbaikan berikutnya. Jangan tandai selesai bila ada poin gagal.
```

---

## 4. Alat animasi yang cocok (selain Remotion)

| Kebutuhan | Pakai | Catatan untuk repo ini |
|---|---|---|
| UI 2D, caption, portal, kartu | **framer-motion** (sudah ada) | semua token di `src/motion.ts` |
| Adegan 3D, kamera, karakter | **@react-three/fiber + three** (sudah ada) | tween dengan `anim.ts`, IK di `Character.tsx` |
| Timeline kompleks banyak elemen | **GSAP** (opsional) | `gsap.timeline()` di dalam `useEffect`, bersihkan saat unmount |
| Wajah robot sebagai state machine visual | **Rive** (opsional) | satu file `.riv` dengan state idle/senang/sedih/bicara, dikendalikan dari `expression` |
| Tuning kamera/gerak 3D secara visual | **Theatre.js** (opsional, hanya dev) | ekspor keyframe ke JSON, lalu dibaca di produksi |
| Kartu obat | **Remotion Player** (sudah ada) atau ganti framer-motion | bila ingin bundle lebih ringan di tablet, porting komposisi ke framer-motion |
