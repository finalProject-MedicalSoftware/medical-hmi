import { motion } from "framer-motion";
import { C, Head, Pill, SceneSvg, loop, type SceneProps } from "./kit";

/** Adegan alur di tujuan: perawat memberi obat, robot berputar, ambil obat, terima kasih, tidak diambil, telepon. */

/** Perawat mengulurkan obat ke pasien (menyapa saat robot tiba). */
export function GiveScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Perawat memberikan obat kepada pasien">
      {/* perawat */}
      <rect x={40} y={150} width={80} height={110} rx={26} fill={C.scrub} />
      <Head x={80} y={118} r={34} cap />
      <motion.rect x={108} y={168} width={70} height={16} rx={8} fill={C.scrub} style={{ transformOrigin: "108px 176px" }} {...loop(reduced, { rotate: [-20, 0, 0, -20] }, 4)} />
      {/* pasien */}
      <rect x={280} y={150} width={80} height={110} rx={26} fill={C.gown} />
      <Head x={320} y={118} r={34} hair="#6B7280" />
      <motion.rect x={226} y={168} width={70} height={16} rx={8} fill={C.gown} style={{ transformOrigin: "296px 176px" }} {...loop(reduced, { rotate: [20, 0, 0, 20] }, 4)} />
      {/* wadah obat berpindah */}
      <motion.g {...loop(reduced, { x: [0, 0, 90, 90, 0], y: [0, 0, 0, 0, 0] }, 4, { times: [0, 0.15, 0.55, 0.85, 1] })}>
        <rect x={150} y={150} width={44} height={30} rx={8} fill={C.white} /><Pill x={172} y={146} scale={0.5} />
      </motion.g>
      <motion.path d="M200 70 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 Z" fill={C.amber} {...loop(reduced, { scale: [0, 1, 1, 0], opacity: [0, 1, 1, 0] }, 4, { times: [0, 0.55, 0.85, 1] })} style={{ transformOrigin: "200px 84px" }} />
    </SceneSvg>
  );
}

/** Tampak atas: robot berputar 180°; tray (belakang) berpindah menghadap pasien. */
export function RotateScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Robot berputar agar tempat obat menghadap Anda">
      <circle cx={200} cy={150} r={118} fill="none" stroke={C.metal} strokeWidth={3} strokeDasharray="4 10" opacity={0.5} />
      <motion.g style={{ transformOrigin: "200px 150px" }} {...loop(reduced, { rotate: [0, 180, 180, 0] }, 5.2, { times: [0, 0.4, 0.75, 1] })}>
        <circle cx={200} cy={150} r={62} fill={C.white} />
        <path d="M200 70 L232 120 H168 Z" fill={C.red} />
        <rect x={168} y={188} width={64} height={30} rx={8} fill={C.cyan} />
        <rect x={176} y={194} width={48} height={18} rx={5} fill={C.panel} />
      </motion.g>
      <circle cx={200} cy={270} r={0} />
      <g transform="translate(200 285)"><path d="M-24 0 h48 m-12 -10 l12 10 -12 10" fill="none" stroke={C.amber} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" /></g>
    </SceneSvg>
  );
}

/** Tampak belakang: tangan mengambil obat dari tempat obat. Cincin hitung mundur ada di layar (bukan di adegan). */
export function PickupScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Ambil obat Anda dari tempat obat">
      <rect x={90} y={50} width={200} height={210} rx={34} fill={C.white} />
      <rect x={120} y={150} width={140} height={70} rx={14} fill={C.panel} />
      <motion.g {...loop(reduced, { opacity: [1, 1, 0, 0, 1] }, 4, { times: [0, 0.45, 0.5, 0.95, 1] })}><Pill x={190} y={188} scale={0.8} /></motion.g>
      <motion.g {...loop(reduced, { x: [140, 0, 0, 140], y: [-10, 0, 0, -10] }, 4, { times: [0, 0.35, 0.6, 1] })}>
        <rect x={250} y={170} width={90} height={34} rx={17} fill={C.skin} />
        <circle cx={248} cy={187} r={20} fill={C.skin} />
      </motion.g>
      <motion.path d="M190 120 v-40 m-14 14 l14 -14 14 14" fill="none" stroke={C.amber} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" {...loop(reduced, { y: [0, -8, 0] }, 1.2)} />
    </SceneSvg>
  );
}

export function ThanksScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Terima kasih">
      <motion.circle cx={200} cy={150} r={86} fill={C.green} initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 12 }} style={{ transformOrigin: "200px 150px" }} />
      <motion.path d="M160 150 l30 32 56 -64" fill="none" stroke={C.white} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: "spring" }} style={{ transformOrigin: "200px 150px" }} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <motion.circle key={i} cx={200 + Math.cos((i * Math.PI) / 3) * 120} cy={150 + Math.sin((i * Math.PI) / 3) * 120} r={7} fill={C.amber} {...loop(reduced, { scale: [0, 1.2, 0], opacity: [0, 1, 0] }, 1.8, { delay: i * 0.15 })} />
      ))}
    </SceneSvg>
  );
}

export function NotCollectedScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Obat tidak diambil, perawat akan diberi tahu">
      <rect x={110} y={120} width={180} height={110} rx={16} fill={C.white} /><Pill x={200} y={180} scale={0.9} />
      <motion.g {...loop(reduced, { rotate: [-14, 14, -14] }, 0.9)} style={{ transformOrigin: "200px 70px" }}>
        <path d="M200 40 q-34 0 -34 38 v18 l-12 14 h92 l-12 -14 v-18 q0 -38 -34 -38 Z" fill={C.amber} /><circle cx={200} cy={124} r={8} fill={C.amber} />
      </motion.g>
    </SceneSvg>
  );
}

/** Tempat video call (M5: video WebRTC); M2 hanya animasi telepon berdering. */
export function CallScene({ reduced }: SceneProps) {
  return (
    <SceneSvg label="Menelepon dokter">
      <circle cx={200} cy={150} r={70} fill={C.cyan} opacity={0.2} />
      {[0, 1].map((i) => <motion.circle key={i} cx={200} cy={150} r={70} fill="none" stroke={C.cyan} strokeWidth={4} {...loop(reduced, { scale: [1, 1.7], opacity: [0.8, 0] }, 1.6, { delay: i * 0.8 })} style={{ transformOrigin: "200px 150px" }} />)}
      <Head x={200} y={140} r={40} cap />
      <rect x={160} y={186} width={80} height={52} rx={22} fill={C.white} />
      <path d="M200 205 v18 M191 214 h18" stroke={C.red} strokeWidth={6} strokeLinecap="round" />
    </SceneSvg>
  );
}
