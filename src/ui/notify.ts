import { gooeyToast } from "goey-toast";

/**
 * Notifikasi singkat untuk perawat/teknisi (goey-toast di atas sonner).
 * Hanya dibuat saat Pengaturan atau penyiapan terbuka: layar pasien tetap tenang.
 * Selama henti darurat semua notifikasi ditutup dan yang baru ditolak, supaya layar merah tidak tertutup.
 * Galat isian tetap ditulis di dekat isiannya (Note/Field), bukan lewat notifikasi.
 */
const gate = { staff: false, estop: false };

export function setNotifyGate(next: { staff: boolean; estop: boolean }) {
  gate.staff = next.staff;
  gate.estop = next.estop;
  // keluar dari Pengaturan tidak menutup notifikasi terakhir (mis. "Penyiapan selesai"); ia hilang sendiri dalam 4 dtk
  if (next.estop) gooeyToast.dismiss();
}

type Kind = "success" | "error" | "warning" | "info";
function show(kind: Kind, title: string, description?: string, id?: string) {
  if (!gate.staff || gate.estop) return;
  gooeyToast[kind](title, { description, id });
}

export const notify = {
  success: (title: string, description?: string, id?: string) => show("success", title, description, id),
  error: (title: string, description?: string, id?: string) => show("error", title, description, id),
  warning: (title: string, description?: string, id?: string) => show("warning", title, description, id),
  info: (title: string, description?: string, id?: string) => show("info", title, description, id),
};
