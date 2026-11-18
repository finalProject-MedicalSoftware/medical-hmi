# HMI M1 — Wajah + Simulator Browser Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wajah robot NEVO (mode `eyes` dan `emoji`) dengan semua ekspresi state, digerakkan oleh frame robot, plus simulator di browser — tanpa tablet/robot.

**Architecture:** Model ekspresi berparameter (data murni) → renderer per mode (SVG + framer-motion) → mesin status murni `reduce(state, frame, now)` yang memetakan frame protokol robot (TIFA) ke state dan ekspresi → simulator (panel kontrol + skrip demo) menyuntik frame. Tidak ada jaringan di M1 (klien WS = M3).

**Tech Stack:** Vite 5, React 18, TypeScript (strict), framer-motion 11, Vitest + jsdom + @testing-library/react.

**Spec:** `medical-delivery-system/docs/hmi/DESAIN-HMI.md` (disetujui 2026-11-18), §5, §11, §12 M1.

## Global Constraints
- Layar landscape 16:10, dasar hitam, aksen merah `#E1251B` dan cyan `#22D3EE` (sesuai robot); mata mode `eyes` persegi membulat putih.
- Bahasa UI Indonesia. Tanpa hardcode alamat/ID robot (M1 tidak memakai jaringan).
- Layar koridor = wajah saja: `shouldShowPatientData(state)` false kecuali state `ARRIVED`/`PRESENTING`/`WAITING_PICKUP`.
- Tidur setelah 15 menit tanpa tugas; baterai rendah < 20 %.
- Hormati `prefers-reduced-motion` (tanpa kedip/pandangan melayang, transisi singkat).

## Review Focus
1. Frame tak dikenal / tanpa `data` / bukan objek → diabaikan, state tidak berubah (tes di Task 2).
2. Pergantian ekspresi cepat beruntun di tengah transisi → render tetap ekspresi terakhir (tes di Task 3).
3. Ukuran jendela bukan 16:10 (browser, tablet) → wajah tetap utuh di tengah (viewBox + `preserveAspectRatio`, cek visual Task 5).
4. `prefers-reduced-motion` → tidak ada kedip otomatis (tes di Task 3).
5. Tugas baru datang saat tidur → bangun ke `TASK_RECEIVED` (tes di Task 2).

---

### Task 1: Model ekspresi
**Files:** Create `src/face/expressions.ts`; Test `src/face/expressions.test.ts`; plus scaffold (`package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`).
**Interfaces — Produces:** `type Expression = 'neutral'|'eager'|'focused'|'greeting'|'friendly'|'calling'|'turning'|'waiting'|'happy'|'sad'|'confused'|'tired'|'sleeping'|'concerned'|'angry'|'surprised'|'love'`; `interface FaceParams { eyeW; eyeH; eyeR; lidTop; lidBottom; lidSlant; browY; browTilt; browShow; mouthCurve; mouthOpen; accent }` (angka, `accent: 'none'|'red'|'cyan'`); `EXPRESSIONS: Record<Expression, FaceParams>`; `EMOJI: Record<Expression, string>` (deskripsi untuk mode emoji); `EXPRESSION_NAMES: Expression[]`.
- [ ] Tes: setiap nama punya params; `lidTop`,`lidBottom` ∈ [0,1]; `eyeW,eyeH` > 0; `sleeping.lidTop >= 0.9`; `happy.mouthCurve > 0 > sad.mouthCurve`.
- [ ] Jalankan `npx vitest run src/face` → FAIL, lalu implementasi → PASS. Commit.

### Task 2: Mesin status
**Files:** Create `src/states/machine.ts`; Test `src/states/machine.test.ts`.
**Interfaces — Produces:** `type RobotState = 'IDLE'|'TASK_RECEIVED'|'MOVING'|'ARRIVED'|'PRESENTING'|'IN_CALL'|'ROTATING'|'WAITING_PICKUP'|'COLLECTED'|'NOT_COLLECTED'|'STUCK'|'LOW_BATTERY'|'SLEEPING'|'ERROR'`; `interface HmiState { state; since: number; lastTaskAt: number; battery: number|null; sequence: number|null }`; `initial(now): HmiState`; `reduce(s, frame: unknown, now): HmiState`; `tick(s, now): HmiState` (tidur setelah `SLEEP_AFTER_MS = 15*60_000` di IDLE); `expressionFor(state): Expression`; `shouldShowPatientData(state): boolean`.
Pemetaan frame: `ACK{command_id:'OP',status:'ENQUEUED'}`→TASK_RECEIVED; `POSITION` saat TASK_RECEIVED→MOVING; `GOAL_COMPLETE{sequence>=1}`→ARRIVED; `PHASE{phase}` (ARRIVED/PRESENTING/IN_CALL/ROTATING/WAITING_PICKUP/COLLECTED/NOT_COLLECTED) → state sama; `ROBOT_STUCK`→STUCK; `ERROR`→ERROR; `READY` → IDLE (kecuali sedang tugas); baterai dari `data.battery` (frame apa pun) < 20 → LOW_BATTERY bila IDLE.
- [ ] Tes: tiap pemetaan di atas; frame tak dikenal/`null`/tanpa data tidak mengubah state; tidur tepat setelah 15 mnt; `ACK OP` saat SLEEPING → TASK_RECEIVED; privasi: MOVING false, PRESENTING true.
- [ ] FAIL → implementasi → PASS. Commit.

### Task 3: Renderer mode `eyes` + kehidupan
**Files:** Create `src/face/EyesFace.tsx`, `src/face/useIdleLife.ts`; Test `src/face/EyesFace.test.tsx`.
**Interfaces — Consumes:** `EXPRESSIONS`. **Produces:** `<EyesFace expression gaze?={x,y} reducedMotion? />` (SVG `viewBox="0 0 1600 1000"`, `data-expression`), `useIdleLife(enabled): { blink: boolean; gaze: {x,y} }` (kedip acak 3–6 dtk, pandangan melayang; nonaktif saat `enabled=false`).
- [ ] Tes: render memuat 2 mata (`data-part="eye"`) dan atribut `data-expression`; rerender beruntun neutral→happy→sad → `data-expression="sad"`; `useIdleLife(false)` tidak pernah `blink=true` (fake timers 10 dtk).
- [ ] FAIL → implementasi (kelopak = path hitam yang dianimasikan; alis merah) → PASS. Commit.

### Task 4: Renderer mode `emoji` + pemilih mode
**Files:** Create `src/face/EmojiFace.tsx`, `src/face/Face.tsx`; Test `src/face/Face.test.tsx`.
**Interfaces — Produces:** `<EmojiFace expression />` (SVG wajah bulat; mata/mulut/aksesoris per ekspresi: air mata, zzz, hati, keringat, tanda tanya); `type FaceMode = 'eyes'|'emoji'`; `<Face mode expression gaze? reducedMotion? />`.
- [ ] Tes: `mode='emoji'` merender `data-mode="emoji"`; semua `EXPRESSION_NAMES` dirender tanpa galat di kedua mode.
- [ ] FAIL → implementasi → PASS. Commit.

### Task 5: Simulator + demo pengantaran
**Files:** Create `src/sim/demo.ts`, `src/sim/Simulator.tsx`, `src/App.tsx`, `src/styles.css`; Test `src/sim/demo.test.ts`.
**Interfaces — Consumes:** `reduce`, `expressionFor`, `Face`. **Produces:** `DEMO_STEPS: { atMs: number; frame: object; label: string }[]` (ACK OP → POSITION → GOAL_COMPLETE 1 → PHASE PRESENTING → ROTATING → WAITING_PICKUP → COLLECTED → READY); `App` dengan dua tampilan: `?view=face` (layar kiosk penuh) dan default (wajah + panel: pilih mode, tombol tiap state, tombol "Jalankan demo pengantaran", log frame, slider pandangan, panel status privasi).
- [ ] Tes: menjalankan `DEMO_STEPS` lewat `reduce` menghasilkan urutan state TASK_RECEIVED→MOVING→ARRIVED→PRESENTING→ROTATING→WAITING_PICKUP→COLLECTED→IDLE.
- [ ] `npm run build` sukses; tangkapan layar headless Chrome `?view=face&expr=<nama>` untuk beberapa ekspresi di 1280×800 dan 1920×1080 → periksa visual (wajah utuh, tengah). Commit.

### Task 6: Pengemasan uji web
**Files:** Create `Dockerfile` (build → nginx statis), `.dockerignore`, `README.md` (cara jalan, struktur, tahap M1–M7, tautan desain).
- [ ] `docker build` sukses (opsional bila Docker hidup). Commit.
