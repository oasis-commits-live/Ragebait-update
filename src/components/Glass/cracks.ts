import { BufferGeometry, Float32BufferAttribute } from "three";
import { rng } from "@/components/Environment/textures";
import { PHYSICS } from "@/physics/PhysicsConfig";

export type Crack = { x: number; y: number; severity: number; seed: number };

const HW = PHYSICS.glass.width / 2 - 0.02;
const HH = PHYSICS.glass.height / 2 - 0.02;
const clampX = (x: number) => Math.max(-HW, Math.min(HW, x));
const clampY = (y: number) => Math.max(-HH, Math.min(HH, y));

/** Radial fracture lines that grow from each impact point, with branching and a spider ring. */
export function buildCrackGeometry(cracks: Crack[]) {
  const pts: number[] = [];
  const seg = (ax: number, ay: number, bx: number, by: number) => pts.push(ax, ay, 0, bx, by, 0);
  for (const c of cracks) {
    const r = rng(c.seed);
    const rays = 4 + Math.floor(Math.min(70, c.severity) / 7);
    const reach = Math.min(1.9, 0.18 + c.severity * 0.018);
    const tips: [number, number][] = [];
    const base = r() * Math.PI * 2;
    for (let i = 0; i < rays; i++) {
      let a = base + (i / rays) * Math.PI * 2 + (r() - 0.5) * 0.5;
      let x = c.x;
      let y = c.y;
      const len = reach * (0.45 + r() * 0.75);
      const steps = 4 + Math.floor(r() * 3);
      for (let s = 0; s < steps; s++) {
        a += (r() - 0.5) * 0.6;
        const nx = clampX(x + Math.cos(a) * (len / steps));
        const ny = clampY(y + Math.sin(a) * (len / steps));
        seg(x, y, nx, ny);
        if (s === 1) tips.push([nx, ny]);
        if (r() > 0.72) {
          const ba = a + (r() > 0.5 ? 0.7 : -0.7);
          const bl = (len / steps) * (0.6 + r());
          seg(nx, ny, clampX(nx + Math.cos(ba) * bl), clampY(ny + Math.sin(ba) * bl));
        }
        x = nx;
        y = ny;
      }
    }
    if (c.severity > 12 && tips.length > 2) {
      for (let i = 0; i < tips.length; i++) {
        const [ax, ay] = tips[i];
        const [bx, by] = tips[(i + 1) % tips.length];
        seg(ax, ay, bx, by);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pts, 3));
  return g;
}
