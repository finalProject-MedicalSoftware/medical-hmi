import { cylinder, depthOf, iso, slabOf, solidSvg, type Point3, type Projection } from "./iso-kit";

export type Mat = "white" | "dark" | "red" | "cyan" | "orange" | "skin" | "gold";
interface Opt { r?: number; steps?: number; bevel?: number; halo?: boolean; base?: boolean }
interface Part { c: Point3; svg: string }

/** Kanvas 3D kecil: kumpulan prisma diberi bahan, diurutkan dari belakang ke depan (painter's order). */
export class World {
  readonly P: Projection;
  private parts: Part[] = [];
  private floor: string[] = [];
  private base: string[] = [];
  constructor(azimuth: number, elevation = 28, origin: [number, number] = [200, 236], scale = 0.7) {
    this.P = { origin, scale, azimuth, elevation };
  }
  /** Kotak dari x0..x1, y0..y1, z0..z1. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, o: Opt = {}) {
    const paths = slabOf({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r: Math.min(o.r ?? 3, (x1 - x0) / 2, (y1 - y0) / 2) }, z0, z1 - z0, this.P, o.steps ?? 3, o.bevel ?? 0.6);
    const svg = solidSvg(paths, { className: `iso-${mat}`, halo: o.halo });
    if (o.base) this.base.push(svg); else this.parts.push({ c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], svg });
  }
  /** Silinder tegak. */
  post(cx: number, cy: number, r: number, z0: number, z1: number, mat: Mat, o: Opt = {}) {
    const svg = solidSvg(cylinder(cx, cy, r, z0, z1 - z0, this.P, o.steps ?? 22, o.bevel ?? 0.5), { className: `iso-${mat}`, halo: o.halo });
    if (o.base) this.base.push(svg); else this.parts.push({ c: [cx, cy, (z0 + z1) / 2], svg });
  }
  /** Lapisan dasar (digambar sebelum semua benda). */
  under(svg: string) { this.floor.push(svg); }
  /** Titik layar dari koordinat dunia. */
  at(p: Point3) { return iso(p, this.P); }
  flush(): string {
    const sorted = [...this.parts].sort((a, b) => depthOf(a.c, this.P) - depthOf(b.c, this.P));
    return this.base.join("") + this.floor.join("") + sorted.map((p) => p.svg).join("");
  }
}

/** Matriks SVG yang menempelkan kotak 240×160 ke bidang tegak x=px (arah depan robot), lebar y0..y1, tinggi z top→bottom. */
export function frontPlane(P: Projection, px: number, y0: number, y1: number, zTop: number, zBot: number): string {
  const o = iso([px, y0, zTop], P), u = iso([px, y1, zTop], P), v = iso([px, y0, zBot], P);
  return `matrix(${(u[0] - o[0]) / 240} ${(u[1] - o[1]) / 240} ${(v[0] - o[0]) / 160} ${(v[1] - o[1]) / 160} ${o[0]} ${o[1]})`;
}
