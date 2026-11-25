import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { sha256Hex } from "./sha256";
import { mrnFromScan, verifyScan } from "./wristband";

const nodeHash = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

describe("sha256 (murni JS) sama dengan node:crypto / SIMRS", () => {
  it.each(["", "abc", "SYN-MRN-001", "x".repeat(55), "y".repeat(56), "z".repeat(64), "ümlaut-MRN"])("%s", (s) => {
    expect(sha256Hex(s)).toBe(nodeHash(s));
  });
});

describe("scan gelang", () => {
  const hash = nodeHash("SYN-MRN-001");
  it("Code 128 berisi MRN mentah", () => {
    expect(mrnFromScan(" SYN-MRN-001\n")).toBe("SYN-MRN-001");
    expect(verifyScan("SYN-MRN-001", hash)).toBe("match");
  });
  it("QR serah-terima: MRN dari path /scan/{mrn}", () => {
    expect(verifyScan("https://simrs.local/scan/SYN-MRN-001?t=123.abc", hash)).toBe("match");
    expect(verifyScan("http://10.0.0.2:3000/scan/SYN-MRN-002?t=1.x", hash)).toBe("mismatch");
  });
  it("gelang pasien lain = mismatch; kode asing = unreadable", () => {
    expect(verifyScan("SYN-MRN-002", hash)).toBe("mismatch");
    expect(verifyScan("https://example.com/promo", hash)).toBe("unreadable");
    expect(verifyScan("", hash)).toBe("unreadable");
  });
});
