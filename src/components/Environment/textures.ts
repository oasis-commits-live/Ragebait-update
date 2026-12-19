import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

/** Small deterministic PRNG so procedural art is identical on every run. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const cache = new Map<string, CanvasTexture>();

function make(key: string, w: number, h: number, draw: Draw, color = true) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, w, h);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  if (color) tex.colorSpace = SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

function speckle(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  r: () => number,
  count: number,
  alpha: number,
) {
  for (let i = 0; i < count; i++) {
    const light = r() > 0.5;
    c.fillStyle = light
      ? `rgba(255,250,240,${alpha * (0.4 + r())})`
      : `rgba(30,28,25,${alpha * (0.4 + r())})`;
    const s = 1 + r() * 2;
    c.fillRect(r() * w, r() * h, s, s);
  }
}

function blotches(
  c: CanvasRenderingContext2D,
  w: number,
  h: number,
  r: () => number,
  count: number,
  dark: string,
  light: string,
) {
  for (let i = 0; i < count; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 20 + r() * 110;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() > 0.45 ? dark : light);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

export const concrete = () =>
  make("concrete", 512, 512, (c, w, h) => {
    const r = rng(7);
    c.fillStyle = "#a7a29a";
    c.fillRect(0, 0, w, h);
    blotches(c, w, h, r, 46, "rgba(60,55,50,0.2)", "rgba(255,250,240,0.12)");
    speckle(c, w, h, r, 9000, 0.08);
    for (let i = 0; i < 34; i++) {
      const x = r() * w;
      const g = c.createLinearGradient(0, 0, 0, h * 0.7);
      g.addColorStop(0, "rgba(45,40,34,0.16)");
      g.addColorStop(1, "rgba(45,40,34,0)");
      c.fillStyle = g;
      c.fillRect(x, 0, 2 + r() * 7, h * (0.2 + r() * 0.5));
    }
    for (let i = 0; i < 180; i++) {
      c.fillStyle = "rgba(40,36,32,0.38)";
      c.beginPath();
      c.arc(r() * w, r() * h, 0.6 + r() * 1.8, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = "rgba(40,36,32,0.25)";
    for (let i = 0; i < 6; i++) {
      c.lineWidth = 0.8;
      c.beginPath();
      let x = r() * w;
      let y = r() * h;
      c.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (r() - 0.5) * 40;
        y += r() * 25;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });

export const wood = () =>
  make("wood", 256, 256, (c, w, h) => {
    const r = rng(11);
    const planks = 4;
    const ph = h / planks;
    const tones = ["#c98f55", "#b97e47", "#d39b62", "#bf8650"];
    for (let p = 0; p < planks; p++) {
      c.fillStyle = tones[p % tones.length];
      c.fillRect(0, p * ph, w, ph);
      for (let g = 0; g < 22; g++) {
        c.strokeStyle = `rgba(90,52,24,${0.08 + r() * 0.14})`;
        c.lineWidth = 0.6 + r() * 1.2;
        c.beginPath();
        const y = p * ph + r() * ph;
        const amp = r() * 2.4;
        c.moveTo(0, y);
        for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.03 + g) * amp);
        c.stroke();
      }
      if (r() > 0.4) {
        const kx = r() * w;
        const ky = p * ph + ph * 0.5;
        const grd = c.createRadialGradient(kx, ky, 0, kx, ky, 8);
        grd.addColorStop(0, "rgba(80,45,20,.65)");
        grd.addColorStop(1, "rgba(80,45,20,0)");
        c.fillStyle = grd;
        c.fillRect(kx - 9, ky - 9, 18, 18);
      }
      c.fillStyle = "rgba(50,28,12,0.7)";
      c.fillRect(0, p * ph, w, 2);
    }
  });

export const stripes = (key: string, a: string, b: string, count: number, diagonal = true) =>
  make(key, 256, 256, (c, w, h) => {
    c.fillStyle = a;
    c.fillRect(0, 0, w, h);
    c.fillStyle = b;
    const s = w / count;
    for (let i = -count; i < count * 2; i += 2) {
      c.beginPath();
      if (diagonal) {
        c.moveTo(i * s, 0);
        c.lineTo(i * s + s, 0);
        c.lineTo(i * s + s + h, h);
        c.lineTo(i * s + h, h);
      } else {
        c.rect(i * s, 0, s, h);
      }
      c.fill();
    }
    const r = rng(key.length * 13);
    speckle(c, w, h, r, 1500, 0.08);
  });

/** Vertical gradient. Stop position 0 is the top of the texture. */
export const gradient = (key: string, stops: [number, string][]) =>
  make(key, 8, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, col]) => g.addColorStop(p, col));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });

export const radial = () =>
  make("radial", 128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });

/** Painted stencil labels for signage, drawn with system fonts so they never wait on a font load. */
export const label = (
  key: string,
  text: string,
  fg: string,
  bg: string,
  width = 512,
  height = 128,
) =>
  make(key, width, height, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = fg;
    c.lineWidth = 6;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = fg;
    // Long words shrink to fit inside the border instead of running off the sign.
    const font = (px: number) => `900 ${px}px Impact, "Arial Black", sans-serif`;
    let size = Math.floor(h * 0.48);
    c.font = font(size);
    const room = w - 52;
    const wide = c.measureText(text).width;
    if (wide > room) {
      size = Math.max(10, Math.floor((size * room) / wide));
      c.font = font(size);
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2 + 4);
    const r = rng(key.length * 7);
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.4})`;
      c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
    }
    c.globalCompositeOperation = "source-over";
  });
