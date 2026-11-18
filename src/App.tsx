import { useEffect, useState } from "react";
import { Face, type FaceMode } from "./face/Face";
import { EXPRESSION_NAMES, type Expression } from "./face/expressions";
import { Simulator } from "./sim/Simulator";

const params = new URLSearchParams(window.location.search);
const reducedPref = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * `?view=face` = layar kiosk penuh (yang dilihat pasien). Opsi: `&mode=eyes|emoji`,
 * `&expr=<ekspresi>` untuk menahan satu ekspresi (uji visual). Tanpa `view` = simulator.
 */
export function App() {
  const [reduced] = useState(reducedPref);
  if (params.get("view") === "face") {
    const mode = (params.get("mode") === "emoji" ? "emoji" : "eyes") as FaceMode;
    const expr = params.get("expr") as Expression | null;
    return <Kiosk mode={mode} fixed={expr && EXPRESSION_NAMES.includes(expr) ? expr : null} reduced={reduced} />;
  }
  return <Simulator reducedMotion={reduced} />;
}

function Kiosk({ mode, fixed, reduced }: { mode: FaceMode; fixed: Expression | null; reduced: boolean }) {
  // Tampilan kiosk mandiri (M1): tanpa sumber data, hanya wajah. M3 menyambungkan WS lokal robot.
  const [expr, setExpr] = useState<Expression>(fixed ?? "neutral");
  useEffect(() => { if (fixed) setExpr(fixed); }, [fixed]);
  return (
    <div className="kiosk">
      <Face mode={mode} expression={expr} reducedMotion={reduced} />
    </div>
  );
}
