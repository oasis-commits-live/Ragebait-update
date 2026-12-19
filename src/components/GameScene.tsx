import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  BrightnessContrast,
  DepthOfField,
  EffectComposer,
  HueSaturation,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { Physics, useRapier } from "@react-three/rapier";
import { ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import { Suspense, useEffect, useRef } from "react";
import { WebGLRenderTarget, type Material, type Texture } from "three";
import { Atmosphere } from "@/components/Atmosphere";
import { CameraController } from "@/components/Camera/CameraController";
import { CharacterController } from "@/components/Character/CharacterController";
import { LevelManager } from "@/components/Environment/LevelManager";
import { GlassController } from "@/components/Glass/GlassController";
import { shatterWarmup } from "@/components/Glass/ShatterSystem";
import { cameraFocus } from "@/game/cinematics";
import { runtime } from "@/game/runtime";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { useGameStore } from "@/store/gameStore";

/**
 * Steps the world ourselves so time can slow down: each rendered frame is split
 * into equal substeps no longer than PHYSICS.maxSubstep, scaled by the current
 * time scale. Every physics callback reads runtime.dt for the step in flight.
 */
function PhysicsDriver() {
  const rapier = useRapier();
  const { step, world } = rapier;
  const fixedCheck = useRef({ bodies: -1, frames: 0 });
  // Dev-only: the physics world, for profiling from the console.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign((window as { __hwc?: object }).__hwc ?? {}, { physics: rapier });
  }, [rapier]);
  useFrame((_, delta) => {
    const status = useGameStore.getState().status;
    if (status === "PAUSED") return;
    // Scenery bodies never move, but Rapier leaves fixed bodies awake, and the
    // physics bindings copy every awake body's pose back to its mesh after
    // every substep: hundreds of walls and blocks, twice a frame, for nothing.
    // Asleep they are skipped. Sleep changes nothing else about a fixed body:
    // it still collides, blocks the worker and answers ray casts, and nothing
    // wakes it again (only dynamic bodies are woken by contact).
    const check = fixedCheck.current;
    const bodies = world.bodies.len();
    if (bodies !== check.bodies || ++check.frames >= 60) {
      check.bodies = bodies;
      check.frames = 0;
      world.forEachRigidBody((body) => {
        if (body.isFixed() && !body.isSleeping()) body.sleep();
      });
    }
    const real = Math.min(delta, 0.1);
    runtime.realTime += real;
    const target = runtime.realTime < runtime.slowUntil ? runtime.slowScale : 1;
    runtime.timeScale +=
      (target - runtime.timeScale) * (1 - Math.exp(-real * (target < 1 ? 14 : 5)));
    const span = real * runtime.timeScale;
    const n = Math.max(1, Math.ceil(span / PHYSICS.maxSubstep - 1e-6));
    const h = span / n;
    for (let i = 0; i < n; i++) {
      runtime.dt = h;
      step(h);
      runtime.time += h;
    }
  }, 0.1);
  return null;
}

/** Dev-only ?nofx: plain rendering without post effects or shadows, for fast automated checks. */
const NOFX =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).has("nofx");

function PlainRender() {
  useFrame(({ gl, scene, camera }) => gl.render(scene, camera), 1);
  return null;
}

/** Textures uploaded per frame once the shaders are compiled: a few at a time, never a stall. */
const UPLOADS_PER_FRAME = 4;

/**
 * Gets the GPU ready for the whole route while the title screen is up. three.js
 * compiles a material's shaders and uploads its textures the first time it is
 * drawn, and each of those is a stall: walking into a new stage, or the pane
 * breaking, would hitch. So every material on the route is compiled now, in
 * view or not (renderer.compile walks the whole scene), along with the shatter
 * shards, which only exist after a breakage; then every texture is uploaded,
 * a few per frame.
 */
function Precompile() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const frames = useRef(0);
  const pending = useRef<Texture[] | null>(null);
  useFrame(() => {
    if (pending.current) {
      for (let i = 0; i < UPLOADS_PER_FRAME && pending.current.length; i++) {
        gl.initTexture(pending.current.pop()!);
      }
      return;
    }
    // Fog and the environment map are part of every lit shader, and both arrive
    // in the first frames (the fog from an effect, which can land after a frame).
    const ready = !!scene.environment && !!scene.fog && frames.current >= 5;
    if (!ready && ++frames.current < 240) return;
    frames.current = Infinity;
    // Whether a pass draws into a render target is part of the shader too. The
    // composer and the pane's transmission pass both do; ?nofx draws to the screen.
    const target = new WebGLRenderTarget(1, 1);
    const previous = gl.getRenderTarget();
    const shatter = shatterWarmup();
    const compiling: Promise<unknown>[] = [];
    for (const into of NOFX ? [null, target] : [target]) {
      gl.setRenderTarget(into);
      compiling.push(gl.compileAsync(scene, camera), gl.compileAsync(shatter, camera, scene));
    }
    gl.setRenderTarget(previous);
    void Promise.all(compiling).then(() => {
      target.dispose();
      shatter.traverse((o) => (o as { geometry?: { dispose(): void } }).geometry?.dispose());
    });
    const textures = new Set<Texture>();
    scene.traverse((o) => {
      const m = (o as { material?: Material | Material[] }).material;
      for (const material of Array.isArray(m) ? m : m ? [m] : []) {
        for (const value of Object.values(material)) {
          if ((value as Texture | null)?.isTexture) textures.add(value as Texture);
        }
      }
    });
    pending.current = [...textures];
  });
  return null;
}

/**
 * The pane's see-through look comes from a second render of everything behind
 * it. On a high-density screen that copy is kept near one texel per CSS pixel,
 * which the eye cannot tell from full density through tinted, refracting glass.
 */
function TransmissionResolution() {
  const gl = useThree((s) => s.gl);
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => {
    gl.transmissionResolutionScale = Math.min(1, 1.25 / dpr);
  }, [gl, dpr]);
  return null;
}

function World() {
  const resetKey = useGameStore((s) => s.resetKey);
  // A replacement pane remounts only the pane; the route and its mechanisms stay as they are.
  const paneKey = useGameStore((s) => s.paneKey);
  const dof = useRef<DepthOfFieldEffect>(null);
  // Keep whatever the director is framing pin-sharp; the hall behind falls off into soft bokeh.
  useFrame(() => {
    const effect = dof.current;
    if (!effect) return;
    effect.target?.copy(cameraFocus.point);
    effect.bokehScale = cameraFocus.bokeh;
  }, 0.4);
  return (
    <>
      <Atmosphere />
      {/* Procedural studio environment for glass reflections; no network fetch.
          Narrow strips give the pane crisp highlights without washing every surface in fill. */}
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={2.4} color="#ffd2a0" position={[0, 6, -3]} scale={[12, 1, 1]} />
        <Lightformer intensity={1.2} color="#a9c4ff" position={[-6, 3, -6]} scale={[1.6, 7, 1]} />
        <Lightformer
          intensity={1}
          color="#ffffff"
          position={[6, 3, 5]}
          rotation-y={-Math.PI / 2}
          scale={[5, 1.2, 1]}
        />
        <Lightformer
          intensity={0.12}
          color="#7f8bb8"
          position={[0, -3, 0]}
          rotation-x={Math.PI / 2}
          scale={[20, 20, 1]}
        />
      </Environment>
      <Physics
        key={resetKey}
        gravity={[0, PHYSICS.gravity, 0]}
        timeStep="vary"
        interpolate={false}
        paused
      >
        <PhysicsDriver />
        <LevelManager />
        <CharacterController />
        <GlassController key={paneKey} />
      </Physics>
      <CameraController />
      <Precompile />
      <TransmissionResolution />
      {NOFX ? (
        <PlainRender />
      ) : (
        <EffectComposer multisampling={4}>
          <DepthOfField
            ref={dof}
            target={[0, 1.5, 0]}
            worldFocusRange={6}
            focalLength={0.05}
            bokehScale={4.5}
            height={540}
          />
          {/* Only lamps and glass highlights bloom; a heavier vignette frames the shot. */}
          <Bloom mipmapBlur intensity={0.5} luminanceThreshold={0.88} luminanceSmoothing={0.22} />
          <HueSaturation saturation={0.04} />
          <BrightnessContrast brightness={-0.01} contrast={0.14} />
          <Vignette offset={0.26} darkness={0.72} />
          <ToneMapping mode={ToneMappingMode.AGX} />
        </EffectComposer>
      )}
    </>
  );
}

export function GameScene() {
  return (
    <Canvas
      shadows={!NOFX}
      flat
      dpr={NOFX ? 0.5 : [1, 1.75]}
      camera={{ position: [-1.15, 1.25, 7.6], fov: 38, near: 0.1, far: 220 }}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      onCreated={(state) => {
        // Shader errors are a development concern; checking them makes the driver finish each compile on the spot.
        if (import.meta.env.PROD) state.gl.debug.checkShaderErrors = false;
        // Dev-only: the renderer, for profiling from the console.
        if (import.meta.env.DEV) Object.assign((window as { __hwc?: object }).__hwc ?? {}, { three: state });
      }}
    >
      <Suspense fallback={null}>
        <World />
      </Suspense>
    </Canvas>
  );
}
