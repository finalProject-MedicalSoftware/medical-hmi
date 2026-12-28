import { useEffect, useRef, useState } from "react";

const MAX_TRIES = 5;
const LOCK_MS = 30_000;

/** Gerbang PIN 4 digit sebelum masuk Pengaturan. 5 salah beruntun = terkunci 30 detik. */
export function PinPad({ pin, title = "Pengaturan", hint = "Masukkan PIN", reject, onSuccess, onCancel }: { /** null = terima 4 digit apa pun (membuat PIN baru) */ pin: string | null; title?: string; hint?: string; /** PIN yang tidak boleh dipakai saat membuat baru */ reject?: string; onSuccess: (pin: string) => void; onCancel: () => void }) {
  const [typed, setTypedState] = useState("");
  const typedRef = useRef("");
  const triesRef = useRef(0);
  const setTyped = (v: string | ((t: string) => string)) => { typedRef.current = typeof v === "function" ? v(typedRef.current) : v; setTypedState(typedRef.current); };
  const [tries, setTriesState] = useState(0);
  const setTries = (n: number) => { triesRef.current = n; setTriesState(n); };
  const [lockedUntil, setLockedUntil] = useState(0);
  const [shake, setShake] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!lockedUntil) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, [lockedUntil]);
  const locked = now < lockedUntil;

  const press = (d: string) => {
    if (locked) return;
    const next = (typedRef.current + d).slice(0, 4);
    setTyped(next);
    if (next.length < 4) return;
    if (pin === null ? next !== reject : next === pin) { onSuccess(next); return; }
    const t = triesRef.current + 1;
    setShake(true);
    setTimeout(() => { setShake(false); setTyped(""); }, 450);
    if (t >= MAX_TRIES) { setTries(0); setNow(Date.now()); setLockedUntil(Date.now() + LOCK_MS); } else setTries(t);
  };

  return (
    <div className="pinOverlay" role="dialog" aria-label={`Masukkan PIN ${title}`} onDoubleClick={(e) => e.stopPropagation()}>
      <div className="pinCard">
        <div className="pinTitle">{title}</div>
        <div className="pinSub">{locked ? `Terkunci ${Math.ceil((lockedUntil - now) / 1000)} detik` : hint}</div>
        <div className={`pinDots ${shake ? "shake" : ""}`} aria-live="polite">{[0, 1, 2, 3].map((i) => <span key={i} className={i < typed.length ? "on" : ""} />)}</div>
        {tries > 0 && !locked && <div className="pinErr" role="alert">{pin === null ? "PIN bawaan tidak boleh dipakai lagi" : `PIN salah (${MAX_TRIES - tries} percobaan lagi)`}</div>}
        <div className="pinKeys">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => <button key={d} onClick={() => press(d)} disabled={locked}>{d}</button>)}
          <button className="alt" onClick={onCancel}>Batal</button>
          <button onClick={() => press("0")} disabled={locked}>0</button>
          <button className="alt" onClick={() => setTyped((t) => t.slice(0, -1))} aria-label="Hapus">⌫</button>
        </div>
      </div>
    </div>
  );
}

/** Buat PIN baru: ketik, lalu ulangi. Batal pada langkah kedua kembali ke langkah pertama. */
export function PinSetup({ reject, onDone, onCancel }: { reject: string; onDone: (pin: string) => void; onCancel: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  return first === null
    ? <PinPad key="baru" pin={null} reject={reject} title="Buat PIN baru" hint="PIN bawaan harus diganti. Ketik 4 angka." onSuccess={setFirst} onCancel={onCancel} />
    : <PinPad key="ulang" pin={first} title="Ulangi PIN baru" hint="Ketik PIN yang sama sekali lagi" onSuccess={onDone} onCancel={() => setFirst(null)} />;
}
