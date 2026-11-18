import { useMemo } from "react";
import type { Handling, MealTiming, Route } from "../../meds/types";
import type { SceneProps } from "../kit";
import { IsoScene } from "./IsoScene";
import { calendarScene, callScene, giveScene, mealScene, notCollectedScene, pickupScene, rotateScene, specialScene, thanksScene, timesScene, whatScene } from "./scenes3d";

/** Adegan isometrik (kit anatomy) dengan robot NEVO. Nama dan props sama dengan adegan 2D lama. */
export const GiveScene = ({ reduced }: SceneProps) => <IsoScene build={giveScene} reduced={reduced} label="Robot NEVO membawa obat Anda" />;
export const RotateScene = ({ reduced }: SceneProps) => <IsoScene build={rotateScene} reduced={reduced} label="Robot berputar 180 derajat agar tempat obat menghadap Anda" />;
export const PickupScene = ({ reduced }: SceneProps) => <IsoScene build={pickupScene} reduced={reduced} start={1.8} label="Ambil obat dari tempat obat di belakang robot" />;
export const ThanksScene = ({ reduced }: SceneProps) => <IsoScene build={thanksScene} reduced={reduced} label="Terima kasih" />;
export const NotCollectedScene = ({ reduced }: SceneProps) => <IsoScene build={notCollectedScene} reduced={reduced} label="Obat tidak diambil, perawat akan membantu" />;
export const CallScene = ({ reduced }: SceneProps) => <IsoScene build={callScene} reduced={reduced} label="Menelepon dokter" />;

export function WhatScene({ amount, unit, route, reduced }: { amount: number; unit: string; route: Route; reduced?: boolean }) {
  const b = useMemo(() => whatScene(amount, unit, route), [amount, unit, route]);
  return <IsoScene build={b} reduced={reduced} label={`${amount} ${unit}`} />;
}
export function TimesScene({ times, reduced }: { times: number; reduced?: boolean }) {
  const b = useMemo(() => timesScene(times), [times]);
  return <IsoScene build={b} reduced={reduced} label={`${times} kali sehari`} />;
}
export function MealScene({ timing, reduced }: { timing: MealTiming; reduced?: boolean }) {
  const b = useMemo(() => mealScene(timing), [timing]);
  return <IsoScene build={b} reduced={reduced} label="Waktu minum terhadap makan" />;
}
export function CalendarScene({ days, reduced }: { days: number; reduced?: boolean }) {
  const b = useMemo(() => calendarScene(days), [days]);
  return <IsoScene build={b} reduced={reduced} label={`${days} hari`} />;
}
export function SpecialScene({ handling, reduced }: { handling: Handling; reduced?: boolean }) {
  const b = useMemo(() => specialScene(handling), [handling]);
  return <IsoScene build={b} reduced={reduced} label="Penanganan khusus" />;
}
