import {
  AdditiveBlending,
  DoubleSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SpriteMaterial,
  type MeshStandardMaterialParameters,
  type Texture,
} from "three";
import * as T from "./textures";

const repeat = (tex: Texture, x: number, y: number) => {
  const t = tex.clone();
  t.repeat.set(x, y);
  t.needsUpdate = true;
  return t;
};
export const std = (p: MeshStandardMaterialParameters) =>
  new MeshStandardMaterial({ roughness: 0.85, ...p });
export const glow = (color: string, emissive: string, intensity: number) =>
  new MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, toneMapped: false });

/**
 * World-space triplanar mapping, so concrete keeps the same grain on every
 * block and face regardless of its size, with grime gathering toward the base
 * of each block (local y).
 */
export function triplanar(material: MeshStandardMaterial, scale: number, grime = 0.35) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTriScale = { value: scale };
    shader.uniforms.uGrime = { value: grime };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying float vLocalY;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTriNormal = normalize(mat3(modelMatrix) * objectNormal);\nvLocalY = transformed.y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uTriScale;\nuniform float uGrime;\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nvarying float vLocalY;",
      )
      .replace(
        "#include <map_fragment>",
        `vec3 triW = pow(abs(vTriNormal), vec3(4.0));
        triW /= (triW.x + triW.y + triW.z);
        vec3 tp = vTriPos * uTriScale;
        vec4 triC = texture2D(map, tp.zy) * triW.x + texture2D(map, tp.xz + 0.37) * triW.y + texture2D(map, tp.xy) * triW.z;
        float grime = mix(1.0, 0.62, uGrime * smoothstep(0.1, -0.45, vLocalY) * (1.0 - triW.y));
        diffuseColor *= vec4(triC.rgb * grime, triC.a);`,
      );
  };
  material.customProgramCacheKey = () => `triplanar-${scale}-${grime}`;
  return material;
}

export const M = {
  block: triplanar(std({ map: T.concrete(), color: "#a9a8a8", roughness: 0.93 }), 0.42),
  blockDark: triplanar(std({ map: T.concrete(), color: "#7b7a7c", roughness: 0.95 }), 0.42),
  blockStep: triplanar(std({ map: T.concrete(), color: "#a2a1a1", roughness: 0.93 }), 0.5, 0.15),
  pitFloor: triplanar(std({ map: T.concrete(), color: "#55545c", roughness: 0.97 }), 0.22, 0),
  wallHall: triplanar(std({ map: T.concrete(), color: "#5c6178", roughness: 1 }), 0.12, 0),
  rust: std({ color: "#5a4334", metalness: 0.45, roughness: 0.7 }),
  beamSteel: std({ color: "#4a4a4c", metalness: 0.65, roughness: 0.5 }),
  machine: std({ color: "#4b5a5a", metalness: 0.5, roughness: 0.55 }),
  machineDark: std({ color: "#2c3436", metalness: 0.5, roughness: 0.6 }),
  brass: std({ color: "#9a7a44", metalness: 0.75, roughness: 0.4 }),
  tealGlow: glow("#8ff5e6", "#2ad4c2", 2.4),
  amberGlow: glow("#ffd08a", "#ff9b3a", 2.6),
  greenMat: std({
    map: T.stripes("greenMat", "#3d8a4c", "#367b44", 14, false),
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  flag: std({ color: "#3fb24c", roughness: 0.8, side: DoubleSide }),
  rubberPad: std({
    color: "#1d2124",
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  concrete: std({ map: T.concrete(), color: "#bdb6aa", roughness: 0.95 }),
  concreteDark: std({ map: T.concrete(), color: "#8b857c", roughness: 0.95 }),
  steel: std({ color: "#59606a", metalness: 0.6, roughness: 0.45 }),
  steelDark: std({ color: "#2f343c", metalness: 0.55, roughness: 0.55 }),
  blueSteel: std({ color: "#3e5a7d", metalness: 0.4, roughness: 0.5 }),
  yellow: std({ color: "#e7a72b", metalness: 0.3, roughness: 0.4 }),
  orange: std({ color: "#ee6b2c", roughness: 0.55 }),
  orangeDark: std({ color: "#b5461f" }),
  white: std({ color: "#efe9de", roughness: 0.6 }),
  black: std({ color: "#1d1e22", roughness: 0.7 }),
  rubber: std({ color: "#232326", roughness: 0.9 }),
  wood: std({ map: T.wood(), color: "#e2ae79", roughness: 0.85 }),
  woodFrame: std({ map: T.wood(), color: "#f2c38d" }),
  woodDark: std({ map: T.wood(), color: "#8f5c34" }),
  cardboard: std({ color: "#b38b5d" }),
  lampShade: std({ color: "#2c3134", metalness: 0.6, roughness: 0.4, side: DoubleSide }),
  bulb: glow("#fff1d6", "#ffc77a", 12),
  lampUnder: glow("#fff0d0", "#ffb866", 4),
  windowCool: glow("#d6e4ff", "#b4c9ff", 1.9),
  windowDim: glow("#c9d4e6", "#7f93b5", 0.55),
  windowDark: std({ color: "#26303c", metalness: 0.6, roughness: 0.15 }),
  hazard: std({
    map: T.stripes("hazard", "#e8b021", "#1c1c1c", 8),
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  barrier: std({
    map: T.stripes("barrier", "#e9e2d6", "#d8432a", 6),
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  decorGlass: new MeshPhysicalMaterial({
    color: "#a6d9d1",
    transparent: true,
    opacity: 0.32,
    roughness: 0.05,
    metalness: 0.1,
    envMapIntensity: 1.6,
  }),
  greenGlow: glow("#7dd66b", "#46b83a", 2.2),
  deliverySign: std({
    map: T.label("delivery", "GLAZING STATION", "#1c1c1c", "#7dd66b"),
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  matLabel: std({
    map: T.label("matlabel", "DELIVER HERE", "#e9f5e2", "#2f6e3a"),
    roughness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
  ventSign: std({
    map: T.label("vent", "CAUTION  AIRFLOW", "#1c1c1c", "#e8b021"),
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }),
};

export const shaftMaterial = new MeshBasicMaterial({
  map: T.gradient("shaft", [
    [0, "#ffffff"],
    [1, "#000000"],
  ]),
  color: "#b9cdff",
  transparent: true,
  opacity: 0.11,
  blending: AdditiveBlending,
  depthWrite: false,
  side: DoubleSide,
  fog: false,
});

export const fadeUpTexture = () =>
  T.gradient("fadeUp", [
    [0, "rgba(255,255,255,0)"],
    [1, "rgba(255,255,255,1)"],
  ]);

export const glowSprite = new SpriteMaterial({
  map: T.radial(),
  color: "#ffb35c",
  blending: AdditiveBlending,
  depthWrite: false,
  transparent: true,
  opacity: 1,
  fog: false,
});
