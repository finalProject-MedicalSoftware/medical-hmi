import { validate } from "../link/config";
import { notify } from "../ui/notify";
import { ConnectionPage } from "./Connection";
import { Btn } from "./controls";
import type { SettingsCtx } from "./context";
import "./settings.css";

/**
 * Penyiapan pertama kali (tablet baru, belum ada konfigurasi sambungan tersimpan dan belum dipasangkan).
 * Memakai halaman Koneksi yang sama dengan Pengaturan. Setelah selesai atau dilewati, penanda disimpan
 * dan penyiapan tidak muncul lagi; perubahan berikutnya lewat Mode Perawat (PIN).
 */
export const KEY_SETUP_DONE = "nevo-hmi-setup-done";

export function SetupSheet({ ctx, onDone }: { ctx: SettingsCtx; onDone: () => void }) {
  const { cfg, info, setCfg, disconnect } = ctx.hmi;
  const ready = cfg.transport !== "sim" && validate(cfg).length === 0;
  const live = info.status === "session";

  const finish = (sim: boolean) => {
    if (sim) { setCfg({ ...cfg, transport: "sim" }); disconnect(); } else setCfg(cfg);
    try { localStorage.setItem(KEY_SETUP_DONE, "1"); } catch { /* abaikan */ }
    notify.success(sim ? "Berjalan dalam mode simulasi" : "Penyiapan selesai", sim ? "Ubah jalur kapan saja di Pengaturan, Koneksi." : undefined);
    onDone();
  };

  return (
    <div className="nv nvShell nvSetup" role="dialog" aria-modal="true" aria-labelledby="nvSetupTitle">
      <header className="nvTop">
        <div className="nvBrand">
          <span className="nvMark"><img src={`${import.meta.env.BASE_URL}brand/nevo-head.png`} alt="" width={48} height={33} style={{ objectFit: "contain" }} /></span>
          <span className="nvBrandName">NEVO</span>
          <span className="nvSep" aria-hidden="true" />
          <h1 className="nvTitle" id="nvSetupTitle">Siapkan tablet</h1>
        </div>
        <p className="nvSetupLead">Pilih cara tablet menjangkau robot, lalu pasangkan. Langkah ini hanya muncul sekali.</p>
      </header>
      <main className="nvMain"><ConnectionPage ctx={ctx} /></main>
      <footer className="nvSetupBar">
        <p>{live ? "Tablet sudah tersambung ke robot. Tekan Selesai untuk mulai melayani." : ready ? "Pengaturan tersimpan. Pasangkan atau sambungkan di atas, atau selesai dulu." : "Belum ada robot? Jalankan simulasi dulu."}</p>
        <div className="nvActions">
          <Btn kind="quiet" onClick={() => finish(true)}>Lewati, pakai simulasi</Btn>
          <Btn kind="primary" icon="check" disabled={!ready} onClick={() => finish(false)}>Selesai</Btn>
        </div>
      </footer>
    </div>
  );
}
