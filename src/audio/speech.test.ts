import { describe, it, expect } from "vitest";
import { speakable, estimateSpeechMs } from "./speech";

describe("speakable", () => {
  it("nama obat SIMRS", () => {
    expect(speakable("Paracetamol 500mg Tablet")).toBe("Paracetamol 500 miligram Tablet");
    expect(speakable("Cairan Infus Normal Saline 0.9% 500ml")).toBe("Cairan Infus Normal Saline 0 koma 9 persen 500 mililiter");
    expect(speakable("Insulin Rapid-Acting 100 IU/ml Vial")).toBe("Insulin Rapid Acting 100 unit per mililiter Vial");
    expect(speakable("Morfin 10mg/ml Ampul")).toBe("Morfin 10 miligram per mililiter Ampul");
  });
  it("pecahan dan desimal", () => {
    expect(speakable("Minum 1/2 tablet")).toBe("Minum setengah tablet");
    expect(speakable("Minum 1 1/2 tablet")).toBe("Minum 1 setengah tablet");
    expect(speakable("Minum 2,5 ml")).toBe("Minum 2 koma 5 mililiter");
    expect(speakable("3/4 tablet")).toBe("tiga perempat tablet");
  });
  it("perkiraan durasi naik dengan panjang teks dan turun dengan kecepatan", () => {
    expect(estimateSpeechMs("Obat 1 dari 2: Paracetamol 500mg Tablet.")).toBeGreaterThan(estimateSpeechMs("Minum."));
    expect(estimateSpeechMs("Minum satu tablet", 0.7)).toBeGreaterThan(estimateSpeechMs("Minum satu tablet", 1.2));
  });
});
