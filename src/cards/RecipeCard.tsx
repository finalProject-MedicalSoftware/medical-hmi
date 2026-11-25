import { Player } from "@remotion/player";
import { useMemo } from "react";
import { RecipeStory, RFPS, RH, RW } from "./RecipeStory";
import type { Step } from "../meds/steps";

/**
 * Kartu aturan pakai: SATU Player Remotion per obat yang tetap hidup selama semua langkah obat itu.
 * Saat `index` berganti, RecipeStory memindahkan tata letak dengan pegas (tanpa potong/ulang dari awal).
 */
export function RecipeCard({ steps, index, reduced }: { steps: Step[]; index: number; reduced?: boolean }) {
  const inputProps = useMemo(() => ({ steps, index, settled: !!reduced }), [steps, index, reduced]);
  return (
    <Player component={RecipeStory} inputProps={inputProps} durationInFrames={RFPS * 600} fps={RFPS} compositionWidth={RW} compositionHeight={RH}
      autoPlay={!reduced} loop={false} controls={false} clickToPlay={false} doubleClickToFullscreen={false}
      style={{ width: "100%", height: "100%" }} />
  );
}
