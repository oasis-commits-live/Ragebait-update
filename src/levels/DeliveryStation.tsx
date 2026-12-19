import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, MeshBasicMaterial, type Group, type Mesh } from "three";
import {
  Box,
  ConcreteRun,
  Cone,
  Gear,
  Machine,
  Railing,
  Steam,
  Tube,
} from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { LooseCone } from "@/components/Environment/Props";
import { runtime } from "@/game/runtime";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { FLOOR, ROUTE } from "./route";

function Flag({ position }: { position: [number, number, number] }) {
  const cloth = useRef<Mesh>(null);
  useFrame((state) => {
    if (!cloth.current) return;
    const t = state.clock.elapsedTime;
    cloth.current.rotation.y = Math.sin(t * 2.2) * 0.25;
    cloth.current.scale.x = 1 + Math.sin(t * 3.1) * 0.04;
  });
  return (
    <group position={position}>
      <Tube a={[0, 0, 0]} b={[0, 1.6, 0]} r={0.025} material={M.steel} />
      <mesh ref={cloth} position={[0.32, 1.38, 0]} material={M.flag}>
        <planeGeometry args={[0.62, 0.42, 6, 2]} />
      </mesh>
    </group>
  );
}

/** Lights up green as the pane is seated, like the video's delivery terminal. */
function Terminal({ position }: { position: [number, number, number] }) {
  const lamp = useRef<Mesh>(null);
  useFrame((state) => {
    if (!lamp.current) return;
    const p = runtime.installProgress;
    const pulse = 0.6 + Math.sin(state.clock.elapsedTime * 4) * 0.4;
    const mat = lamp.current.material as typeof M.greenGlow;
    mat.emissiveIntensity = 1.2 + p * 4 + pulse * (p > 0 ? 1.5 : 0.5);
  });
  const [x, y, z] = position;
  return (
    <group>
      <Box position={[x, y + 0.6, z]} size={[0.62, 1.2, 0.5]} material={M.machine} rounded={0.05} />
      <mesh position={[x, y + 0.86, z + 0.26]} material={M.tealGlow}>
        <planeGeometry args={[0.4, 0.22]} />
      </mesh>
      <mesh position={[x, y + 0.45, z + 0.26]} material={M.hazard}>
        <planeGeometry args={[0.5, 0.08]} />
      </mesh>
      <mesh ref={lamp} position={[x, y + 1.3, z]} material={M.greenGlow.clone()}>
        <sphereGeometry args={[0.1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <Flag position={[x + 0.2, y + 1.2, z - 0.1]} />
    </group>
  );
}

/** Outline of where the pane belongs: a pulsing green ghost that fades once it is seated. */
function TargetGhost({ x, y }: { x: number; y: number }) {
  const group = useRef<Group>(null);
  const mat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#8af07a",
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      }),
    [],
  );
  useFrame((state) => {
    const p = runtime.installProgress;
    const fade = runtime.installed ? 0 : 1;
    mat.opacity = fade * (0.22 + Math.sin(state.clock.elapsedTime * 3) * 0.08 + p * 0.5);
    if (group.current) group.current.visible = mat.opacity > 0.01;
  });
  const w = PHYSICS.glass.width;
  const h = PHYSICS.glass.height;
  const t = 0.018;
  return (
    <group ref={group} position={[x, y + h / 2, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={`v${s}`} position={[(s * w) / 2, 0, 0]} material={mat}>
          <boxGeometry args={[t, h, t]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`h${s}`} position={[0, (s * h) / 2, 0]} material={mat}>
          <boxGeometry args={[w, t, t]} />
        </mesh>
      ))}
    </group>
  );
}

/** Guide strips along the channel lips: amber while you line up, green as it seats. */
function GuideStrips({ x, y, length }: { x: number; y: number; length: number }) {
  const mat = useMemo(() => M.greenGlow.clone(), []);
  useFrame((state) => {
    const p = runtime.installProgress;
    const near = Math.max(0, 1 - Math.abs(runtime.glassPosition.x - PHYSICS.delivery.x) / 1.5);
    const pulse = 0.5 + Math.sin(state.clock.elapsedTime * 6) * 0.5;
    mat.color.set(p > 0 || runtime.installed ? "#7dd66b" : "#ffc35a");
    mat.emissive.set(p > 0 || runtime.installed ? "#46b83a" : "#ff9b3a");
    mat.emissiveIntensity = runtime.installed ? 3 : 0.5 + near * 1.2 * pulse + p * 4;
  });
  const w = PHYSICS.delivery.channelWidth / 2 + 0.045;
  return (
    <>
      {[-w, w].map((z) => (
        <mesh key={z} position={[x, y, z]} material={mat}>
          <boxGeometry args={[length, 0.015, 0.012]} />
        </mesh>
      ))}
    </>
  );
}

/**
 * SECTION 5 — the glazing station. Push the pane's leading edge to the stop,
 * straighten it, and lower it into the rubber channel. Hold still: clamps engage.
 */
export function DeliveryStation() {
  const { station } = ROUTE;
  const top = station.top;
  const d = PHYSICS.delivery;
  const channel = top + d.channelHeight;
  const cw = d.channelWidth / 2;
  const x0 = d.x - 0.66;
  const x1 = d.x + 0.74;
  const cx = (x0 + x1) / 2;
  const len = x1 - x0;
  const lip = 0.14;
  const stopX = x1 + 0.03;
  const stopH = 2.75;
  return (
    <group>
      <ConcreteRun x0={station.x0} x1={station.x1} top={top} height={top - FLOOR} />

      {/* Glazing cradle: two pedestals, a rubber-lined channel, flared guides and an end stop */}
      {[d.x - 0.42, d.x + 0.5].map((x) => (
        <group key={x}>
          <Box
            position={[x, top + (channel - 0.06 - top) / 2, 0]}
            size={[0.12, channel - 0.06 - top, 0.16]}
            material={M.steel}
            label="a cradle pedestal"
          />
          <Box position={[x, top + 0.02, 0]} size={[0.36, 0.04, 0.62]} material={M.steelDark} />
        </group>
      ))}
      <Box
        position={[cx, channel - 0.03, 0]}
        size={[len, 0.06, 0.32]}
        material={M.steelDark}
        label="the glazing channel"
      />
      <mesh position={[cx, channel + 0.004, 0]} material={M.rubberPad}>
        <boxGeometry args={[len, 0.008, cw * 2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box
            position={[cx, channel + lip / 2, s * (cw + 0.02)]}
            size={[len, lip, 0.04]}
            material={M.steel}
            slick
          />
          <Box
            position={[cx, channel + lip + 0.05, s * (cw + 0.055)]}
            size={[len, 0.12, 0.03]}
            rotation={[s * 0.6, 0, 0]}
            material={M.rubber}
          />
        </group>
      ))}
      <GuideStrips x={cx} y={channel + lip + 0.005} length={len} />
      {/* Slick so the leading edge slides down it instead of pivoting on a snag */}
      <Box
        position={[stopX, channel + stopH / 2, 0]}
        size={[0.06, stopH, 0.32]}
        material={M.yellow}
        slick
      />
      <Box
        position={[stopX - 0.035, channel + stopH / 2, 0]}
        size={[0.012, stopH * 0.94, 0.14]}
        material={M.rubberPad}
        collide={false}
      />
      <Box
        position={[stopX, top + (channel - top) / 2, 0]}
        size={[0.06, channel - top, 0.32]}
        material={M.yellow}
      />
      <TargetGhost x={d.x + 0.07} y={channel} />

      {/* Glazing wall behind: neighbouring bays already fitted */}
      {[d.x - 3.2, d.x - 1.6, d.x + 1.6, d.x + 3.2].map((x, i) => (
        <group key={x}>
          <Box
            position={[x, top + 2.6, -1.5]}
            size={[0.1, 5.2, 0.24]}
            material={M.steel}
            collide={false}
          />
          {i !== 1 && (
            <mesh position={[x + 0.8, top + 2.3, -1.5]} material={M.decorGlass}>
              <boxGeometry args={[1.46, 3.6, 0.04]} />
            </mesh>
          )}
        </group>
      ))}
      <Box
        position={[d.x, top + 5.3, -1.5]}
        size={[7.6, 0.3, 0.3]}
        material={M.steel}
        collide={false}
      />
      <mesh position={[d.x, top + 5.3, -1.34]} material={M.deliverySign}>
        <planeGeometry args={[2.2, 0.28]} />
      </mesh>

      {/* Green mat where the worker stands to set the pane down */}
      <mesh
        position={[d.x - 1.15, top + 0.006, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={M.greenMat}
      >
        <planeGeometry args={[1.4, 1.3]} />
      </mesh>
      <mesh
        position={[d.x - 1.15, top + 0.008, 0.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={M.matLabel}
      >
        <planeGeometry args={[1.25, 0.28]} />
      </mesh>

      <Terminal position={[d.x + 3.0, top, -0.9]} />
      <Cone position={[d.x - 3.9, top, 1.0]} />
      <Cone position={[d.x + 4.4, top, 1.0]} />
      <LooseCone position={[d.x - 3.2, top, -0.35]} rotationY={0.4} />

      {/* Hazard barrier closing the end of the platform */}
      <Box
        position={[station.x1 - 0.5, top + 0.55, 0]}
        size={[0.2, 0.5, 2.4]}
        material={M.hazard}
        rounded={0.02}
      />
      {[-1.05, 1.05].map((z) => (
        <mesh key={z} position={[station.x1 - 0.5, top + 0.4, z]} material={M.yellow}>
          <boxGeometry args={[0.12, 0.8, 0.12]} />
        </mesh>
      ))}
      <Railing
        points={[
          [station.x0 + 0.4, top],
          [station.x0 + 2.2, top],
        ]}
        z={1.18}
      />

      {/* Machinery behind the station */}
      <Gear position={[d.x - 3.4, top + 2.6, -3.4]} radius={1.1} speed={0.25} />
      <Gear position={[d.x - 1.4, top + 3.7, -3.6]} radius={0.75} teeth={11} speed={-0.37} />
      <Gear
        position={[d.x + 2.6, top + 2.2, -3.3]}
        radius={1.25}
        teeth={16}
        speed={0.2}
        material={M.steel}
      />
      <Machine position={[d.x - 4.8, top, -2.2]} size={[1.8, 1.6, 1.2]} />
      <Machine position={[d.x + 4.6, top, -2.3]} size={[1.4, 2.0, 1.0]} />
      <Steam position={[d.x + 5.6, top, -2.4]} height={3.5} scale={1.4} />
    </group>
  );
}
