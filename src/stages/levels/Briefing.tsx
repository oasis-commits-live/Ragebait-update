import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group, MeshStandardMaterial } from "three";
import { Box, Crate, Lamp, Pallet, Rack, WindowGrid } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { runtime } from "@/game/runtime";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { SM } from "../materials";
import { STAGES } from "../meta";
import { Backwall, Block, Ceiling, Doorway, FloorMark, Header, Sign, Slab } from "../parts";

/** Rear edge of the pane where it stands in the rack (see the stage's rest pose). */
const RACK = { rear: 10.6, z: -0.62, bottom: 0.64 };

/** Warehouse door, and the line short of it that empty hands do not cross (see the stage's gate). */
const DOOR_X = 26.6;
const GATE_X = STAGES[0].gate ?? DOOR_X - 0.7;

/**
 * A striped barrier arm across the warehouse door. It stays down until the
 * pane is in his hands, then swings up out of the way; it also lifts for him
 * walking back in for a new one. The real stop is in the character controller.
 */
function DoorBarrier() {
  const arm = useRef<Group>(null);
  const angle = useRef(0);
  /** Set once he is through the door on the warehouse side, cleared once he is well back inside. */
  const through = useRef(false);
  const ARM = { x: GATE_X + 0.36, y: 1.02, z0: -1.12, length: 2.28 };
  useFrame((_, dt) => {
    const carrying = runtime.glassIntact && !runtime.pickup && (runtime.grip[0] || runtime.grip[1]);
    const x = runtime.feet.x;
    if (runtime.stageIndex !== 0 || x > GATE_X + 0.15) through.current = true;
    else if (x < GATE_X - 0.35) through.current = false;
    // Down while he is on the office side with nothing in his hands; up for the
    // pane, and for him walking back in from the warehouse for a new one.
    const up = carrying || through.current;
    const target = up ? -Math.PI * 0.47 : 0;
    const step = Math.min(1, dt * 3.2);
    angle.current += (target - angle.current) * step;
    if (arm.current) arm.current.rotation.x = angle.current;
  });
  return (
    <group>
      {/* Post */}
      <Box
        position={[ARM.x, 0.55, ARM.z0]}
        size={[0.14, 1.1, 0.14]}
        material={M.steelDark}
        collide={false}
      />
      <Box
        position={[ARM.x, 0.02, ARM.z0]}
        size={[0.34, 0.04, 0.34]}
        material={M.steelDark}
        collide={false}
      />
      {/* Arm, hinged at the post */}
      <group ref={arm} position={[ARM.x, ARM.y, ARM.z0]}>
        <Box
          position={[0, 0, ARM.length / 2]}
          size={[0.07, 0.07, ARM.length]}
          material={M.hazard}
          collide={false}
        />
        {/* Hung off the near end, facing the camera, so it reads while the arm is down. */}
        <Sign
          position={[-0.08, -0.14, ARM.length - 0.12]}
          text="PANE FIRST"
          w={0.5}
          h={0.15}
          fg="#efe9de"
          bg="#b8382d"
        />
      </group>
    </group>
  );
}

/**
 * Two pads on the pane's rear edge where the hands go. Amber until the hand
 * aimed at each is close enough to take hold, then green. Gone once held.
 */
function GripPads() {
  const group = useRef<Group>(null);
  const mats = useMemo(() => [SM.amber.clone(), SM.amber.clone()] as MeshStandardMaterial[], []);
  const refs = useRef<(Group | null)[]>([]);
  useFrame((st) => {
    if (group.current) group.current.visible = runtime.pickup;
    if (!runtime.pickup) return;
    const pulse = 0.6 + 0.4 * Math.sin(st.clock.elapsedTime * 5);
    for (let i = 0; i < 2; i++) {
      const pad = refs.current[i];
      if (pad) pad.position.copy(runtime.anchors[i]);
      const near =
        runtime.anchors[i].distanceTo(runtime.handTargets[i]) < PHYSICS.grip.regripDistance;
      const held = runtime.grip[i];
      mats[i].emissive.set(held || near ? "#46d43a" : "#ff9b3a");
      mats[i].color.set(held || near ? "#9cf28e" : "#ffd08a");
      mats[i].emissiveIntensity = held ? 3 : near ? 2.4 + pulse : 0.8 + pulse * 1.6;
    }
  });
  return (
    <group ref={group}>
      {[0, 1].map((i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
        >
          <mesh position={[0, 0, 0.05]} material={mats[i]}>
            <torusGeometry args={[0.07, 0.014, 8, 24]} />
          </mesh>
          <mesh position={[0, 0, -0.05]} material={mats[i]}>
            <torusGeometry args={[0.07, 0.014, 8, 24]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** The slot rack the pane waits in: a rubber plinth and padded bars either face. */
function GlassRack() {
  const x0 = RACK.rear;
  const x1 = RACK.rear + PHYSICS.glass.width;
  const { z, bottom } = RACK;
  const t = PHYSICS.glass.thickness / 2;
  const posts = [x0 + 0.15, x1 - 0.15];
  return (
    <group>
      <Block
        x0={x0}
        x1={x1}
        y0={0}
        y1={bottom - 0.004}
        z0={z - 0.16}
        z1={z + 0.16}
        material={M.steelDark}
        label="the glass rack"
      />
      <Block
        x0={x0 + 0.02}
        x1={x1 - 0.02}
        y0={bottom - 0.03}
        y1={bottom - 0.004}
        z0={z - 0.12}
        z1={z + 0.12}
        material={SM.rubber}
        label="the rack's rubber pad"
      />
      {posts.map((x) => (
        <group key={x}>
          {/* Back bar: tall, the pane leans on nothing else. */}
          <Block
            x0={x - 0.03}
            x1={x + 0.03}
            y0={bottom}
            y1={1.6}
            z0={z - t - 0.055}
            z1={z - t - 0.015}
            material={SM.padYellow}
            label="the rack's padded bar"
          />
          {/* Front bar: low enough to lift the pane over, if you lift it upright. */}
          <Block
            x0={x - 0.03}
            x1={x + 0.03}
            y0={bottom}
            y1={0.95}
            z0={z + t + 0.015}
            z1={z + t + 0.055}
            material={SM.padYellow}
            label="the rack's padded bar"
          />
        </group>
      ))}
      <Box
        position={[(x0 + x1) / 2, 1.58, z - t - 0.035]}
        size={[x1 - x0, 0.05, 0.05]}
        material={SM.padYellow}
        collide={false}
      />
      {/* A-frame behind, holding the next panes nobody will let you carry */}
      <Box
        position={[(x0 + x1) / 2, 1.3, -1.45]}
        size={[2.6, 2.6, 0.08]}
        material={M.decorGlass}
        collide={false}
      />
      <Box
        position={[(x0 + x1) / 2, 0.12, -1.35]}
        size={[2.8, 0.24, 0.7]}
        material={M.steelDark}
        collide={false}
      />
      <Sign
        position={[(x0 + x1) / 2, 2.9, -2.18]}
        text="PANE 0417"
        w={1.5}
        h={0.36}
        fg="#efe9de"
        bg="#2f6e3a"
      />
      <FloorMark x={RACK.rear - 0.4} y={0} z={z} w={0.42} d={0.42} material={M.hazard} />
      <Sign
        position={[RACK.rear - 0.4, 0.006, z + 0.42]}
        rotation={[-Math.PI / 2, 0, 0]}
        text="FEET HERE"
        w={0.6}
        h={0.15}
      />
    </group>
  );
}

/** STAGE 0 — the site office, the glass rack and a practice yard. */
export function Briefing() {
  return (
    <group>
      {/* Floors + deep foundation plinth so the stage never floats in open air */}
      <Slab x0={-1.5} x1={7.2} top={0} z0={-2.35} z1={1.8} thick={0.5} material={SM.tile} />
      <Slab x0={7.2} x1={31} top={0} z0={-2.35} z1={1.8} thick={0.5} material={M.concrete} />
      <Box position={[13.55, -3.5, -0.3]} size={[30.1, 6.2, 4.4]} material={M.concreteDark} collide={false} />

      {/* ---- Site office ---- */}
      <Backwall x0={-1.5} x1={7.2} y0={-2} y1={6.8} z={-2.35} material={SM.paint} />
      <Block x0={-1.7} x1={-1.2} y0={-2} y1={6.8} z0={-2.4} z1={1.8} material={SM.paint} />
      <Ceiling x0={-1.5} x1={7.2} y={4.05} z0={-2.4} z1={1.8} thick={2.5} material={SM.plaster} label="the office ceiling" />
      {[1.2, 4.6].map((x) => (
        <mesh key={x} position={[x, 4.02, -0.6]} rotation={[Math.PI / 2, 0, 0]} material={M.bulb}>
          <planeGeometry args={[1.4, 0.12]} />
        </mesh>
      ))}
      <WindowGrid position={[0.8, 2.3, -2.18]} w={2.2} h={1.5} cols={3} rows={2} material={M.windowCool} />
      {/* Desk with the paperwork */}
      <Box position={[2.9, 0.76, -1.45]} size={[1.9, 0.06, 0.8]} material={SM.desk} />
      {[-0.85, 0.85].map((dx) => (
        <Box
          key={dx}
          position={[2.9 + dx, 0.37, -1.45]}
          size={[0.06, 0.74, 0.7]}
          material={M.steelDark}
          collide={false}
        />
      ))}
      <Box position={[2.6, 0.8, -1.4]} size={[0.32, 0.015, 0.44]} material={SM.paper} collide={false} rotation={[0, 0.2, 0]} />
      <Box position={[2.95, 0.81, -1.32]} size={[0.3, 0.02, 0.42]} material={SM.paper} collide={false} rotation={[0, -0.12, 0]} />
      <Box position={[3.45, 0.8, -1.4]} size={[0.26, 0.02, 0.38]} material={SM.clipboard} collide={false} />
      <Sign position={[3.45, 0.812, -1.4]} rotation={[-Math.PI / 2, 0, 0]} text="ORDER 0417" w={0.24} h={0.08} fg="#1c1c1c" bg="#f2ede2" />
      <Box position={[6.1, 0.7, -1.75]} size={[0.55, 1.4, 0.6]} material={M.steel} rounded={0.02} />
      {/* The order, pinned up */}
      <Sign position={[4.7, 2.35, -2.18]} text="ORDER 0417 · 1 PANE" w={2.4} h={0.5} fg="#1c1c1c" bg="#efe9de" />
      <Sign position={[4.7, 1.82, -2.18]} text="1300 × 2500 · 14 KG" w={2.0} h={0.36} fg="#1c1c1c" bg="#efe9de" />
      <Sign position={[4.7, 1.38, -2.18]} text="HANDLE WITH CARE" w={2.0} h={0.36} fg="#efe9de" bg="#b8382d" />
      <Doorway x={7.2} floor={0} top={3.6} open={[-0.9, 0.9]} z0={-2.2} z1={1.6} wallTop={4.4} material={SM.paint} />

      {/* ---- Glass rack & enclosed practice yard roof ---- */}
      <Backwall x0={7.2} x1={31} y0={-2} y1={7.2} z={-2.35} material={SM.brickPale} />
      <Ceiling x0={7.2} x1={31} y={6.4} z0={-2.45} z1={1.8} thick={1.2} material={M.steelDark} label="the hall ceiling" />
      {[10, 14.5, 19, 23.5, 28].map((x) => (
        <group key={`raf${x}`}>
          <Box position={[x, 6.26, -0.3]} size={[0.24, 0.28, 4.1]} material={M.beamSteel} collide={false} />
          <Box position={[x, 3.2, -2.18]} size={[0.26, 6.4, 0.18]} material={M.steelDark} collide={false} />
        </group>
      ))}
      <GlassRack />
      <GripPads />
      <Lamp position={[11.2, 5.6, -0.6]} cable={0.8} />

      {/* ---- Practice yard ---- */}
      <Sign position={[15.8, 2.4, -2.18]} text="STEP" w={0.9} h={0.32} />
      <Block x0={15.4} x1={17.6} y0={0} y1={0.15} z0={-2.2} z1={1.6} material={M.concreteDark} label="the practice step" />
      <FloorMark x={15.48} y={0.15} w={0.14} d={3.8} />
      <FloorMark x={17.52} y={0.15} w={0.14} d={3.8} />
      <Sign position={[20.6, 2.4, -2.18]} text="LOW BEAM · LOWER OR CROUCH" w={2.6} h={0.32} />
      <Header x={20.6} y={3.15} z0={-2.2} z1={1.6} label="the practice beam" />
      <Lamp position={[18.4, 5.6, -0.6]} cable={0.8} />
      <Lamp position={[24.2, 5.6, -0.6]} cable={0.8} />
      <Crate position={[13.6, 0, -1.6]} size={0.9} rotationY={0.1} />
      <Pallet position={[22.8, 0, -1.55]} />
      <Crate position={[22.8, 0.16, -1.6]} size={0.7} rotationY={-0.2} />

      {/* ---- Into the warehouse ---- */}
      <Doorway x={DOOR_X} floor={0} top={3.55} open={[-0.95, 0.95]} z0={-2.2} z1={1.6} wallTop={6.5} material={SM.brickPale} />
      <Sign position={[DOOR_X, 4.2, 1.62]} text="WAREHOUSE · AISLE 4" w={2.4} h={0.36} />
      <DoorBarrier />
      <Rack x={29} z={-1.9} width={3} levels={4} seed={4} y0={0} />
      <Backwall x0={30.6} x1={31} y0={0} y1={6.5} z={-0.3} material={SM.brickDark} />
    </group>
  );
}
