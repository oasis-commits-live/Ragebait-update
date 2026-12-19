import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, MeshBasicMaterial, MeshStandardMaterial, type Group, type Mesh } from "three";
import { SecurityGuard } from "@/components/Environment/Assets";
import { Box, Lamp, Stairs, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { runtime } from "@/game/runtime";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { CLIENT_FLOOR, DELIVERY, FRAME_LOCAL } from "../delivery";
import { SM } from "../materials";
import { Pushable, SwingGate, Walkers, type Person } from "../mechanisms";
import { Backwall, Block, Ceiling, Doorway, Ground, Header, Sign, Skyline, Slab } from "../parts";

const F = CLIENT_FLOOR;
/** Ceiling height of the client's floor, and of the stair housing above the landing. */
const HIGH = 3.8;
const HOUSING = 3.9;
const WALL = { z0: -1.35, z1: 1.0 };
/** The yard far below the client's windows, at the same height as the construction site. */
const YARD = -11.15;

/** The window wall is clear, not frosted: the whole point of it is the view through. */
const CLEAR = new MeshStandardMaterial({
  color: "#d6e6ee",
  transparent: true,
  opacity: 0.1,
  roughness: 0.04,
  metalness: 0.3,
  depthWrite: false,
});

/** The client's floor. The stair housing is at y = 0; everything past the stair is at F. */
export const CLIENT = {
  stair: { x0: 1.0, steps: 10, run: 0.3 },
  /** The stairwell stays open this far, so a pane carried down does not meet a ceiling edge. */
  well: 6.8,
  pendant: { x: 8.6, under: 3.25 },
  plinth: { x0: 10.0, x1: 10.6, h: 1.25, z1: -0.3 },
  desk: { x0: 11.6, x1: 12.6, h: 1.1, z0: 0.3 },
  gate: { x: 16.4, hinge: -0.95, leaf: 1.85, plates: [[14.0, 0.0], [18.4, 0.0]] as [number, number][] },
  /*
   * The open-plan office between the gate and the client's room: hot desks
   * with screen booms over the lane at pane height, a chair left out, then a
   * corridor of filing cabinets that a cleaner patrols: out of the far door,
   * up the corridor toward you, round, back and out of sight for a while.
   * Wait for them to go, or step into the one gap in the cabinets that is
   * long enough for the pane. Then the meeting rooms: glass either side and
   * a bulkhead to crouch under.
   */
  desks: [
    { x0: 20.4, x1: 22.2, z0: WALL.z0, z1: -0.35, boom: { x: 21.3, z: -0.05 } },
    { x0: 23.6, x1: 25.4, z0: 0.3, z1: WALL.z1, boom: { x: 24.5, z: 0.05 } },
  ],
  chair: { x: 26.0, z: 0.15 },
  cleaner: {
    x0: 28.4,
    x1: 35.6,
    /** Where the patrol turns back: short of the corridor's mouth, so waiting there is safe. */
    turn: 29.6,
    z: 0.15,
    cabinets: [
      [28.6, 30.4],
      [33.4, 35.6],
    ] as [number, number][],
    cabinetFront: -0.45,
    partition: 0.5,
  },
  meeting: { x0: 37.2, x1: 43.2, half: 0.45, bulk: { x0: 39.4, x1: 41.4, clear: 3.2 } },
  opening: { x: 44.6, top: 3.05, open: [-0.32, 0.32] as [number, number], thick: 0.4 },
  room: { x0: 44.8, x1: 58.5, glass: -1.7 },
  frame: FRAME_LOCAL.x,
  end: 58.5,
} as const;
const C = CLIENT;

/**
 * The cleaner's round: out of the door at the far end of the cabinets, down
 * the corridor toward you, round at the turn, back up it and out through the
 * same door, then a while out of sight before the next round.
 */
const CLEANER_DOOR = C.cleaner.x1 + 0.4;
const CLEANER_PATH: [number, number, number][] = [
  [CLEANER_DOOR + 3.0, F, -2.6],
  [CLEANER_DOOR, F, -2.6],
  [CLEANER_DOOR, F, -0.9],
  [C.cleaner.x1 - 0.2, F, C.cleaner.z],
  [C.cleaner.turn, F, C.cleaner.z],
  [C.cleaner.turn, F, C.cleaner.z + 0.15],
  [C.cleaner.x1 - 0.2, F, C.cleaner.z + 0.15],
  [CLEANER_DOOR, F, -0.9],
  [CLEANER_DOOR, F, -2.6],
  [CLEANER_DOOR + 3.0, F, -2.6],
];
const CLEANER: Person[] = [{ offset: 0, speed: 0.85 }];

/** A swivel chair someone pushed back from their desk and left in the aisle. */
function OfficeChair() {
  return (
    <Pushable position={[C.chair.x, F, C.chair.z]} size={[0.56, 1.0, 0.56]} mass={12} label="an office chair" rotationY={0.5}>
      <Box position={[0, 0.48, 0]} size={[0.5, 0.08, 0.5]} material={M.black} collide={false} />
      <Box position={[0, 0.8, -0.22]} size={[0.48, 0.56, 0.06]} material={M.black} collide={false} />
      <Tube a={[0, 0.06, 0]} b={[0, 0.44, 0]} r={0.025} material={M.steel} />
      <Box position={[0, 0.04, 0]} size={[0.5, 0.04, 0.08]} material={M.steelDark} collide={false} />
      <Box position={[0, 0.04, 0]} size={[0.08, 0.04, 0.5]} material={M.steelDark} collide={false} />
    </Pushable>
  );
}

/** The open-plan office: hot desks, the chair, the cleaner's corridor and the meeting rooms. */
function Office() {
  const cl = C.cleaner;
  const mt = C.meeting;
  return (
    <group>
      {/* ---- Hot desks: a screen boom over the lane on each side ---- */}
      {C.desks.map((d) => (
        <group key={d.x0}>
          <Block x0={d.x0} x1={d.x1} y0={F} y1={F + 0.74} z0={d.z0} z1={d.z1} material={SM.desk} label="a desk" />
          <Block x0={d.boom.x - 0.35} x1={d.boom.x + 0.35} y0={F + 1.05} y1={F + 1.45} z0={Math.min(d.boom.z, d.z0 < 0 ? d.z1 : d.z0)} z1={Math.max(d.boom.z, d.z0 < 0 ? d.z1 : d.z0)} material={M.black} label="a monitor on a boom" />
          <mesh position={[d.boom.x, F + 1.25, d.boom.z + (d.z0 < 0 ? 0.004 : -0.004)]} rotation={[0, d.z0 < 0 ? 0 : Math.PI, 0]} material={M.windowCool}>
            <planeGeometry args={[0.62, 0.32]} />
          </mesh>
          <Tube a={[d.boom.x, F + 0.74, d.z0 < 0 ? d.z1 - 0.1 : d.z0 + 0.1]} b={[d.boom.x, F + 1.05, d.z0 < 0 ? d.z1 - 0.1 : d.z0 + 0.1]} r={0.025} material={M.steel} />
        </group>
      ))}
      <OfficeChair />
      <Sign position={[22.2, F + 2.4, WALL.z0 + 0.02]} text="HOT DESKS  ·  CLEAR DESK POLICY" w={2.1} h={0.22} fg="#efe9de" bg="#2f3b52" />

      {/* ---- The cleaner's corridor: cabinets behind, a partition in front, one gap ---- */}
      {cl.cabinets.map(([a, b]) => (
        <Block key={a} x0={a} x1={b} y0={F} y1={F + 1.3} z0={WALL.z0} z1={cl.cabinetFront} material={M.steel} label="the filing cabinets" />
      ))}
      <Block x0={cl.x0 - 0.4} x1={cl.x1 + 0.4} y0={F} y1={F + 1.2} z0={cl.partition} z1={WALL.z1} material={SM.plasterGreen} label="a desk partition" />
      <mesh position={[CLEANER_DOOR, F + 1.05, WALL.z0 - 0.06]} material={M.black}>
        <planeGeometry args={[0.9, 2.1]} />
      </mesh>
      <Walkers path={CLEANER_PATH} people={CLEANER} />
      <Box position={[(cl.cabinets[0][1] + cl.cabinets[1][0]) / 2, F + 0.3, WALL.z0 + 0.25]} size={[0.4, 0.6, 0.3]} material={SM.red} collide={false} rounded={0.05} />
      <Sign position={[(cl.cabinets[0][1] + cl.cabinets[1][0]) / 2, F + 2.3, WALL.z0 + 0.02]} text="CLEANING IN PROGRESS" w={1.6} h={0.22} fg="#1c1c1c" bg="#e8b021" />

      {/* ---- Meeting rooms: glass either side, a bulkhead to crouch under ---- */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Block x0={mt.x0} x1={mt.x1} y0={F} y1={F + HIGH} z0={s < 0 ? -mt.half - 0.04 : mt.half} z1={s < 0 ? -mt.half : mt.half + 0.04} material={M.decorGlass} label="the meeting room glass" />
          <Box position={[(mt.x0 + mt.x1) / 2, F + 1.0, s * (mt.half + 0.02)]} size={[mt.x1 - mt.x0, 0.06, 0.05]} material={M.white} collide={false} />
        </group>
      ))}
      <Ceiling x0={mt.bulk.x0} x1={mt.bulk.x1} y={F + mt.bulk.clear} z0={WALL.z0} z1={WALL.z1} thick={HIGH - mt.bulk.clear} material={SM.plaster} label="the bulkhead" />
      <mesh position={[(mt.bulk.x0 + mt.bulk.x1) / 2, F + mt.bulk.clear + 0.05, WALL.z1 + 0.003]} material={M.hazard}>
        <planeGeometry args={[mt.bulk.x1 - mt.bulk.x0, 0.08]} />
      </mesh>
      <Sign position={[mt.x0 + 1.2, F + 2.5, -mt.half - 0.05]} text="MEETING ROOM 3" w={1.2} h={0.2} fg="#efe9de" bg="#2f3b52" />
      <Lamp position={[22.6, F + HIGH, -0.6]} cable={0.05} />
      <Lamp position={[32.0, F + HIGH, -0.6]} cable={0.05} />
      <Lamp position={[38.4, F + HIGH, -0.6]} cable={0.05} />
      {[24.6, 31.8, 39.0].map((x) => (
        <mesh key={x} position={[x, F + 1.9, WALL.z0 - 0.06]} material={SM.windowGlass}>
          <planeGeometry args={[1.6, 1.4]} />
        </mesh>
      ))}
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
    const near = Math.max(0, 1 - Math.abs(runtime.glassPosition.x - DELIVERY.x) / 1.5);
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

/** The glazing bead that closes the near side of the bay once the clamps engage. */
function Bead({ x, y0, y1 }: { x: number; y0: number; y1: number }) {
  const bead = useRef<Mesh>(null);
  const drop = useRef(1);
  useFrame((_, delta) => {
    drop.current = runtime.installed ? Math.max(0, drop.current - Math.min(delta, 0.05) * 0.9) : 1;
    if (!bead.current) return;
    bead.current.visible = runtime.installed;
    bead.current.position.y = (y0 + y1) / 2 + drop.current * 0.9;
  });
  return (
    <mesh ref={bead} position={[x, (y0 + y1) / 2, 0]} material={M.steelDark} visible={false} castShadow>
      <boxGeometry args={[0.06, y1 - y0, 0.2]} />
    </mesh>
  );
}

/**
 * The empty bay in the client's glazed partition, and the glazed bays beyond
 * it. Slide the pane's leading edge to the far mullion, stand it straight and
 * lower it into the rubber channel. Hold still: the clamps engage.
 */
function GlazingBay() {
  const d = PHYSICS.delivery;
  const x = C.frame;
  const top = F;
  const channel = top + d.channelHeight;
  const cw = d.channelWidth / 2;
  const x0 = x - 0.66;
  const x1 = x + 0.74;
  const cx = (x0 + x1) / 2;
  const len = x1 - x0;
  const lip = 0.14;
  const stopX = x1 + 0.03;
  const head = top + 3.45;
  const bays = [stopX + 0.03, stopX + 1.45, stopX + 2.87];
  return (
    <group>
      {/* Sill: two pedestals, a rubber-lined channel, flared guides */}
      {[x - 0.42, x + 0.5].map((px) => (
        <Box key={px} position={[px, top + (channel - 0.06 - top) / 2, 0]} size={[0.12, channel - 0.06 - top, 0.16]} material={M.steel} label="a sill pedestal" />
      ))}
      <Box position={[cx, channel - 0.03, 0]} size={[len, 0.06, 0.32]} material={M.steelDark} label="the glazing channel" />
      <mesh position={[cx, channel + 0.004, 0]} material={M.rubberPad}>
        <boxGeometry args={[len, 0.008, cw * 2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box position={[cx, channel + lip / 2, s * (cw + 0.02)]} size={[len, lip, 0.04]} material={M.steel} slick />
          <Box position={[cx, channel + lip + 0.05, s * (cw + 0.055)]} size={[len, 0.12, 0.03]} rotation={[s * 0.6, 0, 0]} material={M.rubber} />
        </group>
      ))}
      <GuideStrips x={cx} y={channel + lip + 0.005} length={len} />
      {/* The far mullion is the stop: slick, so the leading edge slides down it */}
      <Box position={[stopX, (top + head) / 2, 0]} size={[0.06, head - top, 0.32]} material={M.steelDark} slick label="the mullion" />
      <Box position={[cx + 0.04, head + 0.08, 0]} size={[len + 0.16, 0.16, 0.32]} material={M.steelDark} label="the window head" />
      <TargetGhost x={x + 0.07} y={channel} />
      <Bead x={x0 - 0.03} y0={top} y1={head} />

      {/* Bays already glazed, running on toward the end wall */}
      {bays.map((bx, i) => (
        <group key={bx}>
          <mesh position={[bx + 0.7, (channel + head) / 2, 0]} material={M.decorGlass}>
            <boxGeometry args={[1.36, head - channel, 0.02]} />
          </mesh>
          <Box position={[bx + 0.7, (top + channel) / 2, 0]} size={[1.42, channel - top, 0.24]} material={M.steelDark} label="the sill" />
          <Box position={[bx + 0.7, head + 0.08, 0]} size={[1.42, 0.16, 0.32]} material={M.steelDark} label="the window head" />
          {i > 0 && <Box position={[bx, (top + head) / 2, 0]} size={[0.06, head - top, 0.3]} material={M.steelDark} label="a mullion" />}
        </group>
      ))}
      <Box position={[bays[2] + 1.42, (top + head) / 2, 0]} size={[0.06, head - top, 0.3]} material={M.steelDark} label="a mullion" />

      {/* Where to stand to set it down */}
      <mesh position={[x - 1.15, top + 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.greenMat}>
        <planeGeometry args={[1.4, 1.3]} />
      </mesh>
      <mesh position={[x - 1.15, top + 0.008, 0.5]} rotation={[-Math.PI / 2, 0, 0]} material={M.matLabel}>
        <planeGeometry args={[1.25, 0.28]} />
      </mesh>
    </group>
  );
}

/** A chair at the window, turned to the view: whoever sits here will look out. */
function Chair({ x, z }: { x: number; z: number }) {
  const y = F;
  return (
    <group position={[x, y, z]} rotation={[0, Math.PI * 0.92, 0]}>
      <Box position={[0, 0.46, 0]} size={[0.52, 0.08, 0.5]} material={SM.desk} collide={false} />
      <Box position={[0, 0.82, -0.23]} size={[0.52, 0.62, 0.06]} material={SM.desk} collide={false} />
      {[-0.22, 0.22].flatMap((dx) =>
        [-0.2, 0.2].map((dz) => (
          <Tube key={`${dx}${dz}`} a={[dx, 0, dz]} b={[dx, 0.44, dz]} r={0.018} material={M.steelDark} />
        )),
      )}
    </group>
  );
}

/** STAGE 10 — down into the client's floor, reception, the security gate, the last opening, the frame. */
export function FinalDelivery() {
  const stairEnd = C.stair.x0 + C.stair.steps * C.stair.run;
  const mullions = useMemo(() => {
    const out: number[] = [];
    for (let x = C.room.x0 + 0.6; x < C.room.x1; x += 1.6) out.push(x);
    return out;
  }, []);
  return (
    <group>
      {/* The city outside, far below the client's windows */}
      <Ground x0={-30} x1={80} y={YARD} z0={-70} z1={20} material={M.concreteDark} />
      {/* Low roofs just under the window, towers far off in the haze: a view, not a wall */}
      <Skyline x0={-40} x1={100} y0={YARD} z={-36} seed={53} tall={8} />
      <Skyline x0={-90} x1={150} y0={YARD} z={-92} seed={59} tall={46} />

      {/* ---- Stair housing and the stair down ---- */}
      <Slab x0={-0.5} x1={C.stair.x0} top={0} z0={WALL.z0} z1={WALL.z1} thick={-F + 0.3} material={M.concrete} label="the landing" />
      <Stairs x0={C.stair.x0} y0={0} y1={F} steps={C.stair.steps} run={C.stair.run} z0={-0.9} z1={0.9} base={F - 0.3} />
      <Tube a={[C.stair.x0, 1.0, 0.95]} b={[stairEnd, F + 1.0, 0.95]} r={0.03} material={M.steel} />
      <Ceiling x0={-0.5} x1={C.well} y={HOUSING} z0={WALL.z0} z1={WALL.z1} thick={0.3} material={SM.plaster} />
      <Backwall x0={-0.5} x1={C.room.x0} y0={F} y1={HOUSING + 0.3} z={WALL.z0 - 0.15} material={SM.plaster} />
      <Lamp position={[2.6, HOUSING, -0.5]} cable={0.1} />
      <Sign position={[5.4, F + 2.2, WALL.z0 - 0.07]} text="LEVEL 7  ·  RECEPTION" w={1.7} h={0.26} fg="#efe9de" bg="#2f3b52" />

      {/* ---- Reception: a pendant at head height, a vase behind, the desk in front, and security guard ---- */}
      <Slab x0={stairEnd} x1={C.end} top={F} z0={WALL.z0} z1={WALL.z1} thick={0.3} material={SM.carpet} label="the floor" />
      {/* Building exterior spandrel & lower stories so the office floor does not float as an open box */}
      <Box position={[C.end / 2, F - 5.1, -0.35]} size={[C.end + 1.0, 9.6, 2.7]} material={M.concreteDark} collide={false} />
      <Ceiling x0={C.well} x1={C.end} y={F + HIGH} z0={WALL.z0} z1={WALL.z1} thick={0.85} material={SM.plaster} />
      {[7.6, 14.6].map((x) => (
        <mesh key={x} position={[x, F + 1.9, WALL.z0 - 0.06]} material={SM.windowGlass}>
          <planeGeometry args={[1.6, 1.4]} />
        </mesh>
      ))}
      <Tube a={[C.pendant.x, F + HIGH, 0]} b={[C.pendant.x, F + C.pendant.under + 0.3, 0]} r={0.008} material={M.black} />
      <Block x0={C.pendant.x - 0.3} x1={C.pendant.x + 0.3} y0={F + C.pendant.under} y1={F + C.pendant.under + 0.3} z0={-0.3} z1={0.3} material={M.lampShade} label="the client's pendant light" rounded={0.1} />
      <mesh position={[C.pendant.x, F + C.pendant.under + 0.02, 0]} material={M.bulb}>
        <sphereGeometry args={[0.08, 12, 8]} />
      </mesh>
      <Block x0={C.plinth.x0} x1={C.plinth.x1} y0={F} y1={F + C.plinth.h} z0={WALL.z0} z1={C.plinth.z1} material={M.white} label="a plinth" />
      <Block x0={C.plinth.x0 + 0.15} x1={C.plinth.x1 - 0.15} y0={F + C.plinth.h} y1={F + C.plinth.h + 0.5} z0={-0.9} z1={-0.6} material={SM.tileBlue} label="the client's vase" rounded={0.1} />
      <Block x0={C.desk.x0} x1={C.desk.x1} y0={F} y1={F + C.desk.h} z0={C.desk.z0} z1={WALL.z1} material={SM.desk} label="the reception desk" />
      {/* Security officer stationed at reception watching the pass-holder gate */}
      <SecurityGuard position={[13.2, F, -0.92]} rotationY={-0.38} />
      <Lamp position={[11.0, F + HIGH, -0.7]} cable={0.05} />

      {/* ---- The security gate: it swings toward you ---- */}
      <SwingGate x={C.gate.x} hinge={C.gate.hinge} leaf={C.gate.leaf} floor={F} plates={C.gate.plates} />
      <Header x={C.gate.x} y={F + 3.5} w={0.24} h={HIGH - 3.5} z0={WALL.z0} z1={WALL.z1} material={SM.plaster} label="the gate header" stripe={false} />
      <Sign position={[C.gate.x - 0.15, F + 2.75, WALL.z0 + 0.02]} text="PASS HOLDERS ONLY" w={1.3} h={0.22} fg="#efe9de" bg="#2f3b52" />
      <Sign position={[C.gate.plates[0][0], F + 1.5, WALL.z0 + 0.02]} text="BADGE IN  ·  GATE OPENS TOWARD YOU" w={2.0} h={0.22} fg="#14161c" bg="#e9b63a" />
      <Lamp position={[17.6, F + HIGH, -0.6]} cable={0.05} />
      <Office />

      {/* ---- The last opening into the client's room ---- */}
      <Doorway x={C.opening.x} floor={F} top={C.opening.top} open={C.opening.open} thick={C.opening.thick} z0={WALL.z0} z1={WALL.z1} wallTop={HIGH} material={SM.plaster} label="the opening" />
      <Block x0={C.opening.x - 0.2} x1={C.room.x0} y0={F} y1={F + HIGH} z0={C.room.glass - 0.1} z1={WALL.z0} material={SM.plaster} label="the wall" />
      <Sign position={[C.opening.x - 0.21, F + C.opening.top + 0.3, 0]} rotation={[0, -Math.PI / 2, 0]} text="GLAZING  THIS WAY" w={1.1} h={0.2} fg="#e9f5e2" bg="#2f6e3a" />

      {/* ---- The client's room: a wall of windows onto the city, and the frame ---- */}
      {mullions.map((x) => (
        <Box key={x} position={[x, F + HIGH / 2, C.room.glass]} size={[0.08, HIGH, 0.12]} material={M.steelDark} collide={false} />
      ))}
      <mesh position={[(C.room.x0 + C.room.x1) / 2, F + HIGH / 2, C.room.glass + 0.02]} material={CLEAR}>
        <boxGeometry args={[C.room.x1 - C.room.x0, HIGH, 0.02]} />
      </mesh>
      <Box position={[(C.room.x0 + C.room.x1) / 2, F + 0.06, C.room.glass]} size={[C.room.x1 - C.room.x0, 0.12, 0.2]} material={M.steelDark} collide={false} />
      <Slab x0={C.room.x0} x1={C.end} top={F} z0={C.room.glass - 0.1} z1={WALL.z0} thick={0.3} material={SM.carpet} />
      <Block x0={C.end - 0.3} x1={C.end} y0={F} y1={F + HIGH} z0={C.room.glass - 0.1} z1={WALL.z1} material={SM.plaster} label="the end wall" />
      <Chair x={C.room.x0 + 9.8} z={-1.1} />
      <Box position={[C.room.x0 + 11.8, F + 0.4, -1.2]} size={[0.5, 0.8, 0.5]} material={M.white} collide={false} rounded={0.04} />
      <mesh position={[C.room.x0 + 11.8, F + 1.15, -1.2]} material={SM.plasterGreen}>
        <sphereGeometry args={[0.42, 12, 10]} />
      </mesh>
      <GlazingBay />
      <Lamp position={[C.room.x0 + 3.6, F + HIGH, -0.5]} cable={0.05} />
      <Lamp position={[C.room.x0 + 8.8, F + HIGH, -0.5]} cable={0.05} />
    </group>
  );
}
