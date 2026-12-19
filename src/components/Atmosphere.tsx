import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  Fog,
  MathUtils,
  Vector3,
  type DirectionalLight,
  type HemisphereLight,
  type PointLight,
} from "three";
import { LAMP_LIGHT, LAMP_SETS, type LitLamp } from "@/game/lamps";
import { runtime } from "@/game/runtime";
import { STAGES, type Lighting } from "@/stages/meta";
import { useGameStore } from "@/store/gameStore";

const tint = new Color();

/**
 * The lamp pool (see game/lamps): a fixed number of point lights that hang
 * from whichever hall lamps are nearest the middle of the view. A lamp's light
 * reaches about 9 m along the walkway, and the lamps are 7 m apart, so only the
 * nearest few ever light anything on screen. Within FULL metres of the view's
 * centre a lamp burns at full strength; it fades out by REACH. At 7 m spacing
 * no more than POOL lamps are ever inside REACH, so a lamp is always dark when
 * it gains or loses its light, and nothing pops.
 */
const POOL = 4;
const LAMP_FULL = 10.5;
const LAMP_REACH = 13.9;
const nearest: (LitLamp | null)[] = Array(POOL).fill(null);
const nearestD: number[] = Array(POOL).fill(Infinity);
const viewDir = new Vector3();

/** The last look out of the client's window: low gold sun, and the whole city in view. */
const ENDING_LIGHT: Lighting = {
  fog: "#e9b58e",
  near: 30,
  far: 190,
  hemiSky: "#ffdcb4",
  hemiGround: "#4b3a38",
  hemi: 1.15,
  key: "#ffb27a",
  keyIntensity: 3.3,
  lamp: 0.45,
  rim: "#ffc796",
  rimIntensity: 1.1,
};

/**
 * A cinematic grade on top of every stage's light: far less flat sky and
 * front light, so the key light and its shadows shape each room, warm
 * practical lamps pool on the walkway, and the fog falls off into a darker
 * distance.
 */
const GRADE = { fog: 0.66, hemi: 0.5, key: 0.95, rim: 0.9, lamp: 1.35 };

/** Per-stage fog, sky light, key light and lamp intensity. */
export function Atmosphere() {
  const { scene } = useThree();
  const key = useRef<DirectionalLight>(null);
  const rim = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const lamp = useRef<PointLight>(null);
  const fill = useRef<DirectionalLight>(null);
  const pool = useRef<(PointLight | null)[]>([]);
  const fog = useMemo(() => new Fog("#5a62a4", 7, 32), []);
  const background = useMemo(() => new Color("#5a62a4"), []);

  useEffect(() => {
    scene.fog = fog;
    scene.background = background;
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, fog, background]);

  const first = useRef(true);
  const shown = useRef(-1);
  useFrame((state, delta) => {
    // The ending's storyboards light the place on screen, and cut to it at once.
    const view = useGameStore.getState().endingView ?? runtime.stageIndex;
    const L = runtime.endingLight ? ENDING_LIGHT : STAGES[view].light;
    const cut = view !== shown.current && useGameStore.getState().status === "COMPLETED";
    shown.current = view;
    // Walking from one stage into the next, the light changes over a few steps, not at a line.
    const k =
      first.current || cut ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * (runtime.endingLight ? 0.6 : 1.4));
    first.current = false;
    const ease = (from: number, to: number) => from + (to - from) * k;
    fog.color.lerp(tint.set(L.fog).multiplyScalar(GRADE.fog), k);
    background.copy(fog.color);
    fog.near = ease(fog.near, L.near);
    fog.far = ease(fog.far, L.far);
    const focus = runtime.cineFocus ?? runtime.feet;
    const fx = focus.x;
    const fy = focus.y;
    if (hemi.current) {
      hemi.current.color.lerp(tint.set(L.hemiSky), k);
      hemi.current.groundColor.lerp(tint.set(L.hemiGround), k);
      hemi.current.intensity = ease(hemi.current.intensity, L.hemi * GRADE.hemi);
    }
    if (key.current) {
      key.current.color.lerp(tint.set(L.key), k);
      key.current.intensity = ease(key.current.intensity, L.keyIntensity * GRADE.key);
      key.current.position.set(fx - 6, fy + 11, -3.5);
      key.current.target.position.set(fx + 1, fy, 0);
      key.current.target.updateMatrixWorld();
    }
    if (rim.current) {
      rim.current.color.lerp(tint.set(L.rim), k);
      rim.current.intensity = ease(rim.current.intensity, L.rimIntensity * GRADE.rim);
      rim.current.position.set(fx + 5, fy + 4.5, 10);
      rim.current.target.position.set(fx, fy + 1.5, 0);
      rim.current.target.updateMatrixWorld();
    }
    if (fill.current) {
      fill.current.position.set(fx - 5, fy + 3.5, 9);
      fill.current.target.position.set(fx + 1, fy + 0.5, 0);
      fill.current.target.updateMatrixWorld();
    }
    if (lamp.current) {
      lamp.current.intensity = ease(lamp.current.intensity, L.lamp * 15 * GRADE.lamp);
      lamp.current.position.set(fx + 0.6, fy + 5.6, -0.6);
    }

    // The hall lamps nearest where the camera is looking, drawn stages only.
    const store = useGameStore.getState();
    const drawn = store.endingView ?? store.stage;
    const cam = state.camera;
    cam.getWorldDirection(viewDir);
    nearest.fill(null);
    nearestD.fill(Infinity);
    for (const lamps of LAMP_SETS) {
      for (const l of lamps) {
        if (Math.abs(l.stage - drawn) > 1) continue;
        // Where the line of sight crosses the lamp's own depth.
        const t = viewDir.z < -0.05 ? MathUtils.clamp((l.z - cam.position.z) / viewDir.z, 0, 40) : 0;
        const d = Math.abs(l.x - (cam.position.x + viewDir.x * t));
        if (d >= LAMP_REACH || d >= nearestD[POOL - 1]) continue;
        let i = POOL - 1;
        for (; i > 0 && nearestD[i - 1] > d; i--) {
          nearestD[i] = nearestD[i - 1];
          nearest[i] = nearest[i - 1];
        }
        nearestD[i] = d;
        nearest[i] = l;
      }
    }
    for (let i = 0; i < POOL; i++) {
      const light = pool.current[i];
      const l = nearest[i];
      if (!light) continue;
      if (!l) {
        light.intensity = 0;
        continue;
      }
      light.position.set(l.x, l.y, l.z);
      light.intensity =
        LAMP_LIGHT.intensity * (1 - MathUtils.smoothstep(nearestD[i], LAMP_FULL, LAMP_REACH));
    }
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={["#a2afd8", "#3b2d25", 0.9]} />
      <ambientLight intensity={0.05} />
      <directionalLight
        ref={key}
        castShadow
        intensity={2.6}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={9}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      <directionalLight ref={rim} intensity={1} />
      {/* Warm bounce from the lamps in front of the walkway, so block faces read as lit concrete. */}
      <directionalLight ref={fill} color="#ffcf9e" intensity={0.6} />
      <pointLight ref={lamp} color="#ffb36b" intensity={26} distance={11} decay={1.6} />
      {/* Always all of them, lit or not: the light count is part of every shader. */}
      {Array.from({ length: POOL }, (_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            pool.current[i] = l;
          }}
          color={LAMP_LIGHT.color}
          intensity={0}
          distance={LAMP_LIGHT.distance}
          decay={LAMP_LIGHT.decay}
        />
      ))}
    </>
  );
}
