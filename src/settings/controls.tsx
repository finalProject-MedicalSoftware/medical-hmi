import { isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../ui/Icon";

/** Kontrol dasar dunia nevo (Pengaturan). Satu kosakata untuk semua submenu. */

export function Panel({ icon, tone, title, desc, aside, children }: { icon?: IconName; tone?: "teal" | "amber" | "red" | "slate"; title: string; desc?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="nvPanel">
      <header className="nvPanelHead">
        {icon && <span className="nvTile" data-tone={tone} aria-hidden="true"><Icon name={icon} /></span>}
        <div><h2>{title}</h2>{desc && <p>{desc}</p>}</div>
        <span className="nvSpacer" />{aside}
      </header>
      {children}
    </section>
  );
}

export function Row({ title, desc, children, stack }: { title: ReactNode; desc?: ReactNode; children?: ReactNode; stack?: boolean }) {
  // Baris berisi saklar jadi <label>: seluruh baris area sentuh (saklar sendiri hanya 32 px) dan judulnya label terlihat.
  const Tag = isValidElement(children) && children.type === Switch ? "label" : "div";
  return (
    <Tag className="nvRow" data-stack={stack ? "" : undefined}>
      <div><b>{title}</b>{desc && <small>{desc}</small>}</div>
      {children}
    </Tag>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <input type="checkbox" role="switch" className="nvSwitch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

/** Penggeser. Di dalam Row judulnya sudah ada, jadi label hanya untuk pembaca layar dan yang tampil cuma nilainya. */
export function Range({ label, value, min, max, step = 1, unit = "", onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className="nvRange">
      <output className="num">{value}{unit}</output>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} style={{ ["--p" as string]: `${p}%` }} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="nvSeg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}

export function Btn({ children, kind, icon, busy, block, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "primary" | "danger" | "quiet"; icon?: IconName; busy?: boolean; block?: boolean }) {
  return (
    <button type="button" className="nvBtn" data-kind={kind} data-busy={busy ? "" : undefined} data-block={block ? "" : undefined} {...rest}>
      {icon && !busy && <Icon name={icon} />}{children}
    </button>
  );
}

/** Tombol berbahaya dua langkah: ketuk pertama minta konfirmasi di tempat (tanpa modal), ketuk kedua menjalankan. */
export function ConfirmBtn({ children, confirm, onConfirm, icon, kind = "danger", disabled }: { children: ReactNode; confirm: string; onConfirm: () => void; icon?: IconName; kind?: "danger" | "primary"; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return (
    <Btn kind={kind} icon={armed ? "alert" : icon} disabled={disabled} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirm : children}
    </Btn>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className="nvField">
      <span>{label}</span>{children}
      {error ? <em data-error="">{error}</em> : hint ? <em>{hint}</em> : null}
    </label>
  );
}

export function Note({ tone, icon = "info", children }: { tone?: "warn" | "bad" | "ok"; icon?: IconName; children: ReactNode }) {
  return <div className="nvNote" data-tone={tone}><Icon name={icon} /><div>{children}</div></div>;
}

/** Hitung mundur detik sampai `deadline` (ms epoch); null bila tidak ada. */
export function useCountdown(deadline: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

/** Enam kotak digit: ketik/tempel kode, auto-lanjut, Backspace mundur. */
export function CodeInput({ value, onChange, onComplete, error, disabled }: { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; error?: boolean; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (v: string) => {
    const clean = v.replace(/\D/g, "").slice(0, 6);
    onChange(clean);
    if (clean.length === 6) onComplete?.(clean);
    refs.current[Math.min(clean.length, 5)]?.focus();
  };
  return (
    <div className="nvCode" data-error={error ? "" : undefined} role="group" aria-label="Kode pairing 6 digit">
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} disabled={disabled}
          aria-label={`Digit ${i + 1}`} value={value[i] ?? ""}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); if (d.length > 1) set(value.slice(0, i) + d); else set((value.slice(0, i) + d + value.slice(i + 1)).slice(0, 6)); }}
          onKeyDown={(e) => { if (e.key === "Backspace" && !value[i] && i > 0) { e.preventDefault(); set(value.slice(0, i - 1)); } }}
          onFocus={(e) => e.target.select()} />
      ))}
    </div>
  );
}
