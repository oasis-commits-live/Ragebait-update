import { CanvasTexture, DoubleSide, RepeatWrapping, SRGBColorSpace } from "three";
import { glow, std, triplanar } from "@/components/Environment/materials";
import * as T from "@/components/Environment/textures";

const cache = new Map<string, CanvasTexture>();
function canvas(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const tex = new CanvasTexture(el);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/** Running-bond brick with soot toward the bottom of each course. */
const brick = (key: string, base: string, mortar: string) =>
  canvas(key, 256, 256, (c) => {
    const r = T.rng(key.length * 31);
    c.fillStyle = mortar;
    c.fillRect(0, 0, 256, 256);
    const bw = 64;
    const bh = 32;
    for (let row = 0; row < 8; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col < 5; col++) {
        const x = col * bw + off;
        const shade = 0.82 + r() * 0.3;
        c.fillStyle = base;
        c.globalAlpha = 1;
        c.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
        c.fillStyle = shade > 1 ? "rgba(255,240,220,0.12)" : `rgba(20,10,8,${(1 - shade) * 1.2})`;
        c.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(0,0,0,${r() * 0.18})`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
  });

/** Square tiles with thin grout, for the site office and the client's building. */
const tiles = (key: string, base: string, grout: string, n = 4) =>
  canvas(key, 256, 256, (c) => {
    const r = T.rng(key.length * 17);
    c.fillStyle = grout;
    c.fillRect(0, 0, 256, 256);
    const s = 256 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        c.fillStyle = base;
        c.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
        c.fillStyle = `rgba(0,0,0,${r() * 0.08})`;
        c.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      }
  });

/** Painted lane line on asphalt or concrete. */
const asphalt = (key: string) =>
  canvas(key, 256, 256, (c) => {
    const r = T.rng(91);
    c.fillStyle = "#3b3d42";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 40 + r() * 60;
      c.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + r() * 0.4})`;
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
  });

const repeat = (tex: CanvasTexture, x: number, y: number) => {
  const t = tex.clone();
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
};

/** Materials for the stages beyond the warehouse hall. */
export const SM = {
  brick: triplanar(std({ map: brick("brick", "#8c4b3a", "#5b4a44"), roughness: 0.95 }), 0.5, 0.3),
  brickDark: triplanar(std({ map: brick("brickd", "#5e3a33", "#3d3533"), roughness: 0.95 }), 0.5, 0.4),
  brickPale: triplanar(std({ map: brick("brickp", "#b9a28a", "#8e8378"), roughness: 0.95 }), 0.5, 0.25),
  asphalt: triplanar(std({ map: asphalt("asphalt"), roughness: 0.97 }), 0.35, 0),
  paving: triplanar(std({ map: tiles("paving", "#9d9a92", "#6f6c66", 3), roughness: 0.95 }), 0.6, 0.1),
  tile: triplanar(std({ map: tiles("tile", "#c9c3b6", "#9a948a", 5), roughness: 0.6 }), 0.55, 0),
  tileBlue: triplanar(std({ map: tiles("tileb", "#7d8fa6", "#56657a", 6), roughness: 0.55 }), 0.55, 0),
  carpet: std({ color: "#4a5263", roughness: 1 }),
  plaster: std({ color: "#c9c2b4", roughness: 0.95 }),
  plasterGreen: std({ color: "#7c8f7c", roughness: 0.95 }),
  plasterDark: std({ color: "#545c58", roughness: 0.95 }),
  paint: std({ color: "#d9d4ca", roughness: 0.8 }),
  plywood: triplanar(std({ map: T.wood(), color: "#d9b07c", roughness: 0.85 }), 0.45, 0),
  scaffold: std({ color: "#b9bec4", metalness: 0.7, roughness: 0.35 }),
  scaffoldYellow: std({ color: "#e0a524", metalness: 0.35, roughness: 0.45 }),
  corrugated: std({
    map: repeat(T.stripes("corr", "#8e98a4", "#6f7884", 24, false), 1, 1),
    metalness: 0.55,
    roughness: 0.5,
  }),
  shutter: std({
    map: T.stripes("shutter", "#a8a296", "#7e796f", 30, false),
    metalness: 0.4,
    roughness: 0.55,
    side: DoubleSide,
  }),
  truckWhite: std({ color: "#e8e4dc", roughness: 0.5, metalness: 0.15 }),
  fireDoor: std({ color: "#a8322a", roughness: 0.55, metalness: 0.35 }),
  truckRed: std({ color: "#b8382d", roughness: 0.45, metalness: 0.2 }),
  truckBlue: std({ color: "#33557e", roughness: 0.45, metalness: 0.25 }),
  tyre: std({ color: "#18191b", roughness: 0.9 }),
  chrome: std({ color: "#c8ccd2", metalness: 0.9, roughness: 0.2 }),
  windowGlass: std({ color: "#253447", metalness: 0.7, roughness: 0.12 }),
  awningRed: std({ map: T.stripes("awnr", "#c9483c", "#efe6d6", 8, false), side: DoubleSide }),
  awningGreen: std({ map: T.stripes("awng", "#2f7a55", "#efe6d6", 8, false), side: DoubleSide }),
  tarp: std({ color: "#2f6fa8", roughness: 0.8, side: DoubleSide }),
  rebar: std({ color: "#6b4a36", metalness: 0.6, roughness: 0.6 }),
  cable: std({ color: "#15161a", roughness: 0.7 }),
  green: glow("#9cf28e", "#46d43a", 3),
  red: glow("#ff8a7a", "#ff3020", 3),
  amber: glow("#ffd08a", "#ff9b3a", 2.6),
  neonPink: glow("#ffb3e6", "#ff3fb4", 3.2),
  neonCyan: glow("#b3fbff", "#2fd8ff", 3.2),
  sky: std({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0, roughness: 1 }),
  paper: std({ color: "#f2ede2", roughness: 0.9 }),
  clipboard: std({ color: "#7a5532", roughness: 0.7 }),
  desk: std({ color: "#6b5a48", roughness: 0.7 }),
  rubber: std({ color: "#1f2124", roughness: 0.95 }),
  padYellow: std({ color: "#f0c23a", roughness: 0.7 }),
  coatA: std({ color: "#4f6d8f", roughness: 0.9 }),
  coatB: std({ color: "#9a4f3e", roughness: 0.9 }),
  coatC: std({ color: "#3f6b4f", roughness: 0.9 }),
  coatD: std({ color: "#8d7a52", roughness: 0.9 }),
  skin: std({ color: "#d2a07c", roughness: 0.8 }),
  jeans: std({ color: "#2e3a52", roughness: 0.9 }),
};

/** Text on a sign: cached by key, so every instance shares one texture. */
/**
 * `aspect` is the sign's width over its height: the texture is drawn at that
 * shape, so lettering is never stretched or cropped on a long, thin sign.
 */
export const signMaterial = (key: string, text: string, fg: string, bg: string, aspect = 4) => {
  const width = Math.min(2048, Math.max(128, Math.round((128 * aspect) / 32) * 32));
  return std({
    map: T.label(`${key}@${width}`, text, fg, bg, width, 128),
    roughness: 0.75,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
};
