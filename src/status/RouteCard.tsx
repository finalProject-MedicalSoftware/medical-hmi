import { AnimatePresence, motion } from "framer-motion";
import { SPRING } from "../motion";
import { Icon } from "../ui/Icon";

export interface RouteCardProps {
  /** Tujuan yang sedang ditempuh (null = tidak tampil). Hanya kode ruangan, tidak ada data pasien. */
  dest: { room: string; index: number; total: number } | null;
  reduced?: boolean;
}

/**
 * Info perjalanan di layar koridor: "Berjalan menuju ruangan R-301".
 * Sengaja kecil dan diam di bawah wajah (wajah tetap tokoh utamanya); kode ruangan besar agar terbaca dari ±1,5 m.
 * Tanpa data pasien: layar koridor dilihat siapa saja.
 */
export function RouteCard({ dest, reduced }: RouteCardProps) {
  return (
    <AnimatePresence>
      {dest && (
        <motion.div key="route" className={`routeCard${reduced ? " still" : ""}`} role="status" aria-live="polite" aria-label={`Berjalan menuju ruangan ${dest.room}`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 36, scale: 0.97 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={reduced ? { duration: 0.15 } : SPRING.soft}>
          <span className="rcBadge" aria-hidden="true"><Icon name="pin" size="58%" strokeWidth={2.4} /></span>
          <div className="rcText">
            <span className="rcEyebrow">Berjalan menuju ruangan</span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.strong key={dest.room} className="rcRoom"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10 }} transition={{ duration: reduced ? 0.12 : 0.28 }}>{dest.room}</motion.strong>
            </AnimatePresence>
          </div>
          {dest.total > 1 && <span className="rcCount" aria-label={`Tujuan ${dest.index} dari ${dest.total}`}>{dest.index}<i>/</i>{dest.total}</span>}
          <span className="rcRail" aria-hidden="true"><i /></span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
