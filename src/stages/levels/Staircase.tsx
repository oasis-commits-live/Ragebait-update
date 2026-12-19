import { Box, Lamp, Stairs, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { HallBackdrop } from "@/levels/HallBackdrop";
import { Mezzanine } from "@/levels/Mezzanine";
import { SM } from "../materials";
import { FireDoor, Walkers, type Person } from "../mechanisms";
import { Backwall, Block, Ceiling, CrossPipe, Doorway, Header, Sign, Slab } from "../parts";

/** Every flight in the stairwell shares one rise and run, so the rhythm is learnable. */
const RUN = 0.3;
const RISE = 0.17;
const BASE = -3.2;
const TOP = 11.2;

export const STAIRWELL = {
  door: 22.6,
  a: { x0: 24.0, steps: 10, y0: 1.6 },
  landingA: { x1: 29.6 },
  beam: { x: 27.5, w: 0.8, clear: 3.55 },
  b: { x0: 29.6, steps: 12 },
  soffit: { x0: 35.6, x1: 36.8, clear: 3.0 },
  c: { x0: 38.6, steps: 5 },
  hose: { x0: 39.0, x1: 39.5 },
  d: { x0: 42.4, steps: 10 },
  landingD: { x1: 46.8 },
  doorE: { clear: 3.15 },
  /*
   * The fire stair beyond the corridor: down a flight to a low header that a
   * pane only passes tipped forward, a pier that sends you to the front lane,
   * a front-lane flight up to a beam, and a back-lane flight down with a
   * waist-high stringer and a drop beside it, to a low exit door.
   */
  /** On a closer: a release plate in the corridor, a short hold, and the flight straight after. */
  doorF: { x: 50.2, top: 3.5, open: [-0.55, 0.55] as [number, number], hold: 4 },
  e: { x0: 51.0, steps: 8 },
  headerE: { x: 55.0, w: 0.5, clear: 3.45 },
  pier: { x0: 56.6, x1: 57.0, z1: -0.1 },
  f: { x0: 57.6, steps: 12 },
  beamF: { x: 62.0, w: 0.6, clear: 3.55 },
  g: { x0: 63.8, steps: 10, z1: -0.05 },
  /** A hose reel on the wall over flight G: with the stringer, it leaves a narrow lane down. */
  reelG: { x0: 65.0, x1: 65.5, z1: -0.5 },
  /*
   * A pipe across flight A and a duct across flight B, both just high enough
   * over the stair line for a pane tipped back for the steps with very little
   * lift to spare: lift it enough for the treads, and no more.
   */
  pipeA: { x: 25.5, clear: 3.55, r: 0.1 },
  ductB: { x: 31.6, w: 0.4, clear: 3.55 },
  /** The plant room on landing B: someone crosses the landing, right where the soffit says stop. */
  plant: { x: 34.4 },
  /** The caretaker: in from the corridor, through door E, up flight D, into the level 4 door. */
  caretaker: { side: 49.8, top: 41.0, z: 0.45 },
  doorH: { x: 69.2, clear: 3.25 },
  end: 73,
} as const;

const S = STAIRWELL;
const topA = S.a.y0 + S.a.steps * RISE;
const endA = S.a.x0 + S.a.steps * RUN;
const topB = topA + S.b.steps * RISE;
const endB = S.b.x0 + S.b.steps * RUN;
const topC = topB + S.c.steps * RISE;
const endC = S.c.x0 + S.c.steps * RUN;
const bottomD = topC - S.d.steps * RISE;
const endD = S.d.x0 + S.d.steps * RUN;
const bottomE = bottomD - S.e.steps * RISE;
const endE = S.e.x0 + S.e.steps * RUN;
const topF = bottomE + S.f.steps * RISE;
const endF = S.f.x0 + S.f.steps * RUN;
const bottomG = topF - S.g.steps * RISE;
const endG = S.g.x0 + S.g.steps * RUN;

/** Height of a flight's nosing line at x: the slope a carried pane has to clear. */
const nosing = (x0: number, y0: number, x: number) => y0 + RISE + ((x - x0) * RISE) / RUN;
/** Top of the tread of a flight going down from (x0, y0), under x. */
const treadDown = (x0: number, y0: number, x: number) =>
  y0 - RISE * (Math.floor((x - x0) / RUN) + 1);

const SPEED_PLANT = 0.8;
const PLANT_PATH: [number, number, number][] = [
  [S.plant.x + 2.0, topB, -2.4],
  [S.plant.x, topB, -2.4],
  [S.plant.x, topB, -0.95],
  [S.plant.x, topB, 0.7],
  [S.plant.x - 0.2, topB, 0.7],
  [S.plant.x - 0.2, topB, -0.95],
  [S.plant.x - 0.2, topB, -2.4],
  [S.plant.x + 2.0, topB, -2.4],
];
const PLANT: Person[] = [{ offset: 0, speed: SPEED_PLANT }];

const CT = S.caretaker;
const CARETAKER_PATH: [number, number, number][] = [
  [CT.side, bottomD, -2.4],
  [CT.side, bottomD, -0.95],
  [CT.side - 0.6, bottomD, CT.z],
  [S.landingD.x1 + 0.2, bottomD, CT.z],
  [endD, bottomD, CT.z],
  [S.d.x0, topC, CT.z],
  [S.d.x0 - 0.8, topC, CT.z],
  [CT.top, topC, -0.95],
  [CT.top, topC, -2.4],
  [CT.top + 3.0, topC, -2.4],
];
const CARETAKER: Person[] = [{ offset: 0, speed: 0.7 }];

/** A dark doorway painted on the stairwell wall, for someone to come and go through. */
function WallDoor({ x, floor, text }: { x: number; floor: number; text: string }) {
  return (
    <group>
      <mesh position={[x, floor + 1.05, -0.895]} material={M.black}>
        <planeGeometry args={[0.9, 2.1]} />
      </mesh>
      <Sign position={[x, floor + 2.35, -0.89]} text={text} w={0.9} h={0.18} fg="#efe9de" bg="#3c4a63" />
    </group>
  );
}

/** A painted floor number on the stairwell wall. */
function Level({ x, y, n }: { x: number; y: number; n: string }) {
  return <Sign position={[x, y, -0.88]} text={n} w={0.5} h={0.5} fg="#efe9de" bg="#3c4a63" />;
}

/** A handrail that follows a flight: visual only, the lane edge already stops the worker. */
function FlightRail({ x0, x1, y0, y1, z }: { x0: number; x1: number; y0: number; y1: number; z: number }) {
  return (
    <group>
      <Tube a={[x0, y0 + 1.0, z]} b={[x1, y1 + 1.0, z]} r={0.03} material={M.yellow} />
      <Tube a={[x0, y0, z]} b={[x0, y0 + 1.0, z]} r={0.03} material={M.yellow} />
      <Tube a={[x1, y1, z]} b={[x1, y1 + 1.0, z]} r={0.03} material={M.yellow} />
    </group>
  );
}

/**
 * STAGE 3 — the mezzanine stairs and duct, then a concrete stairwell: a flight
 * in the back lane that has to become the front lane, a landing beam that
 * wants the pane level, a second flight against the spine wall, a soffit to
 * crouch under, a narrow back flight, and the way down to a low door.
 */
export function Staircase() {
  return (
    <group>
      <HallBackdrop />
      <Mezzanine crane={false} />

      {/* ---- Stairwell entrance ---- */}
      <Doorway x={S.door} floor={1.6} top={3.55} open={[-0.75, -0.1]} z0={-1.4} z1={1.3} wallTop={TOP - 1.6} material={M.blockDark} label="the stairwell door" />
      <Sign position={[S.door - 0.13, 1.6 + 3.9, -0.42]} rotation={[0, -Math.PI / 2, 0]} text="STAIRS" w={0.9} h={0.24} fg="#efe9de" bg="#2f6e3a" />
      <Slab x0={22.2} x1={S.a.x0} top={1.6} z0={-0.9} z1={0.9} thick={1.6 - BASE} material={M.block} />
      <Backwall x0={22.2} x1={S.end} y0={BASE - 7} y1={TOP + 1.8} z={-1.15} material={M.wallHall} />
      {/* Solid thick roof slab & structural parapet so glass can never pop through */}
      <Ceiling x0={22.2} x1={S.end} y={TOP} z0={-1.45} z1={1.4} thick={1.8} material={M.concreteDark} label="the stairwell ceiling" />
      {/* Deep concrete foundation skirt so the stairwell never floats over an open void */}
      <Box position={[(22.2 + S.end) / 2, BASE - 3.5, -0.1]} size={[S.end - 22.2, 7, 2.7]} material={M.concreteDark} collide={false} />
      {/* Structural wall pilasters framing the stairwell */}
      {[24, 29.6, 35.6, 42.4, 46.8, 50.2, 57.6, 63.8, 69.2].map((x) => (
        <Box key={`pil${x}`} position={[x, (BASE + TOP) / 2, -0.98]} size={[0.32, TOP - BASE, 0.2]} material={M.concreteDark} collide={false} />
      ))}

      {/* ---- Flight A, full width: cross from the back lane to the front lane ---- */}
      <Stairs x0={S.a.x0} y0={S.a.y0} y1={topA} steps={S.a.steps} run={RUN} z0={-0.9} z1={0.9} base={BASE} />
      <FlightRail x0={S.a.x0} x1={endA} y0={S.a.y0} y1={topA} z={0.95} />
      <CrossPipe x={S.pipeA.x} y={nosing(S.a.x0, S.a.y0, S.pipeA.x) + S.pipeA.clear + S.pipeA.r} r={S.pipeA.r} z0={-1.0} z1={1.0} material={SM.red} label="a sprinkler pipe" />
      <Level x={23.4} y={3.6} n="1" />
      <Lamp position={[25.2, topA + 3.9, -0.4]} cable={Math.max(0.2, TOP - (topA + 3.9))} />

      {/* ---- Landing A and the downstand beam over it ---- */}
      <Slab x0={endA} x1={S.landingA.x1} top={topA} z0={-0.9} z1={0.9} thick={topA - BASE} material={M.block} />
      <Header x={S.beam.x} y={topA + S.beam.clear} w={S.beam.w} h={TOP - (topA + S.beam.clear)} z0={-1.15} z1={1.15} material={M.concreteDark} label="the landing beam" />
      <Level x={28.4} y={topA + 1.6} n="2" />

      {/* ---- Flight B: front lane only, the spine wall behind ---- */}
      <Stairs x0={S.b.x0} y0={topA} y1={topB} steps={S.b.steps} run={RUN} z0={-0.05} z1={0.9} base={BASE} />
      <Block x0={S.b.x0} x1={endB} y0={BASE} y1={TOP} z0={-1.0} z1={-0.05} material={M.block} label="the spine wall" />
      <mesh position={[(S.b.x0 + endB) / 2, topA + 1.0, -0.045]} material={M.hazard}>
        <planeGeometry args={[endB - S.b.x0, 0.06]} />
      </mesh>
      <FlightRail x0={S.b.x0} x1={endB} y0={topA} y1={topB} z={0.95} />
      <Block x0={S.ductB.x - S.ductB.w / 2} x1={S.ductB.x + S.ductB.w / 2} y0={nosing(S.b.x0, topA, S.ductB.x) + S.ductB.clear} y1={TOP} z0={-0.05} z1={1.15} material={M.steel} label="a duct" />
      <Lamp position={[31.4, topB + 3.8, 0.3]} cable={Math.max(0.2, TOP - (topB + 3.8))} />

      {/* ---- Landing B and its soffit (solid bulkhead up to TOP) ---- */}
      <Slab x0={endB} x1={S.c.x0} top={topB} z0={-0.9} z1={0.9} thick={topB - BASE} material={M.block} />
      <Ceiling x0={S.soffit.x0} x1={S.soffit.x1} y={topB + S.soffit.clear} z0={-1.15} z1={1.15} thick={TOP - (topB + S.soffit.clear)} label="the soffit" />
      <mesh position={[(S.soffit.x0 + S.soffit.x1) / 2, topB + S.soffit.clear + 0.05, 1.154]} material={M.hazard}>
        <planeGeometry args={[S.soffit.x1 - S.soffit.x0, 0.1]} />
      </mesh>
      <Level x={35.0} y={topB + 1.6} n="3" />
      <WallDoor x={S.plant.x - 0.1} floor={topB} text="PLANT ROOM" />
      <Walkers path={PLANT_PATH} people={PLANT} />

      {/* ---- Flight C: narrow, between the wall and a stringer wall ---- */}
      <Stairs x0={S.c.x0} y0={topB} y1={topC} steps={S.c.steps} run={RUN} z0={-0.35} z1={0.45} base={BASE} />
      <Block x0={S.c.x0} x1={endC} y0={BASE} y1={TOP} z0={-1.0} z1={-0.35} material={M.block} label="the stairwell wall" />
      {Array.from({ length: S.c.steps }, (_, i) => {
        const x0 = S.c.x0 + i * RUN;
        const top = topB + RISE * (i + 1);
        return (
          <Block key={i} x0={x0} x1={x0 + RUN} y0={BASE} y1={top + 1.0} z0={0.45} z1={0.6} material={M.blockDark} label="the stringer wall" />
        );
      })}
      <Block x0={S.hose.x0} x1={S.hose.x1} y0={topB + 1.9} y1={topB + 2.6} z0={-0.35} z1={-0.15} material={SM.red} label="the hose reel" rounded={0.04} />
      <mesh position={[(S.hose.x0 + S.hose.x1) / 2, topB + 2.25, -0.148]} material={M.steelDark}>
        <circleGeometry args={[0.2, 20]} />
      </mesh>

      {/* ---- Top floor, then the way down ---- */}
      <Slab x0={endC} x1={S.d.x0} top={topC} z0={-0.9} z1={0.9} thick={topC - BASE} material={M.block} />
      <Level x={41.6} y={topC + 1.6} n="4" />
      <WallDoor x={CT.top} floor={topC} text="LEVEL 4" />
      <WallDoor x={CT.side} floor={bottomD} text="STORE" />
      <Walkers path={CARETAKER_PATH} people={CARETAKER} />
      <Lamp position={[41.0, topC + 3.6, -0.4]} cable={Math.max(0.2, TOP - (topC + 3.6))} />
      <Stairs x0={S.d.x0} y0={topC} y1={bottomD} steps={S.d.steps} run={RUN} z0={-0.9} z1={0.9} base={BASE} />
      <FlightRail x0={S.d.x0} x1={endD} y0={topC} y1={bottomD} z={0.95} />
      <Slab x0={endD} x1={S.landingD.x1} top={bottomD} z0={-0.9} z1={0.9} thick={bottomD - BASE} material={M.block} />
      <Doorway x={S.landingD.x1} floor={bottomD} top={S.doorE.clear} open={[-0.7, 0.7]} z0={-1.4} z1={1.3} wallTop={TOP - bottomD} material={M.blockDark} label="the landing door" />
      <Sign position={[S.landingD.x1 - 0.13, bottomD + S.doorE.clear + 0.35, 0]} rotation={[0, -Math.PI / 2, 0]} text="LEVEL 3  EXIT" w={1.2} h={0.24} fg="#efe9de" bg="#2f6e3a" />

      {/* ---- Corridor to the fire stair (solid slab up to TOP) ---- */}
      <Slab x0={S.landingD.x1} x1={S.doorF.x} top={bottomD} z0={-1.4} z1={1.3} thick={bottomD - BASE} material={SM.tile} />
      <Ceiling x0={S.landingD.x1 + 0.12} x1={S.doorF.x - 0.12} y={bottomD + 3.7} z0={-1.45} z1={1.4} thick={TOP - (bottomD + 3.7)} />
      <Lamp position={[48.6, bottomD + 3.5, -0.3]} cable={0.2} />
      <Box position={[49.2, bottomD + 1.6, -1.2]} size={[1.2, 3.2, 0.1]} material={SM.paint} collide={false} />

      {/* ---- Fire stair: flight E down to the low header ---- */}
      <Doorway x={S.doorF.x} floor={bottomD} top={S.doorF.top} open={S.doorF.open} z0={-1.4} z1={1.3} wallTop={TOP - bottomD} material={M.blockDark} label="the fire stair door" />
      <FireDoor
        x={S.doorF.x}
        floor={bottomD}
        z0={S.doorF.open[0]}
        z1={S.doorF.open[1]}
        clear={S.doorF.top}
        hold={S.doorF.hold}
        plates={[
          [S.doorF.x - 1.8, 0, bottomD],
          [S.doorF.x + 0.45, 0.25, bottomD],
        ]}
        label="the fire stair door"
      />
      <Sign position={[S.doorF.x - 1.8, bottomD + 2.1, -0.89]} text="FIRE DOOR  RELEASE" w={1.1} h={0.2} fg="#efe9de" bg="#a8322a" />
      <Sign position={[S.doorF.x - 0.13, bottomD + S.doorF.top + 0.3, 0]} rotation={[0, -Math.PI / 2, 0]} text="FIRE STAIR" w={1.0} h={0.24} fg="#efe9de" bg="#a8322a" />
      <Slab x0={S.doorF.x} x1={S.e.x0} top={bottomD} z0={-0.9} z1={0.9} thick={bottomD - BASE} material={M.block} />
      <Stairs x0={S.e.x0} y0={bottomD} y1={bottomE} steps={S.e.steps} run={RUN} z0={-0.9} z1={0.9} base={BASE} />
      <FlightRail x0={S.e.x0} x1={endE} y0={bottomD} y1={bottomE} z={0.95} />
      <Lamp position={[52.6, bottomD + 3.6, -0.4]} cable={Math.max(0.2, TOP - (bottomD + 3.6))} />
      <Slab x0={endE} x1={S.f.x0} top={bottomE} z0={-0.9} z1={0.9} thick={bottomE - BASE} material={M.block} />
      <Header x={S.headerE.x} y={bottomE + S.headerE.clear} w={S.headerE.w} h={TOP - (bottomE + S.headerE.clear)} z0={-1.15} z1={1.15} material={M.concreteDark} label="the low header" />
      <Level x={54.0} y={bottomE + 1.6} n="2" />
      {/* The pier: the back half of the landing ends here */}
      <Block x0={S.pier.x0} x1={S.pier.x1} y0={BASE} y1={TOP} z0={-1.0} z1={S.pier.z1} material={M.block} label="the stair pier" />
      <mesh position={[S.pier.x0 - 0.003, bottomE + 1.0, (S.pier.z1 - 1.0) / 2]} rotation={[0, -Math.PI / 2, 0]} material={M.hazard}>
        <planeGeometry args={[S.pier.z1 + 1.0, 0.08]} />
      </mesh>

      {/* ---- Flight F up, front lane only, the spine wall behind ---- */}
      <Stairs x0={S.f.x0} y0={bottomE} y1={topF} steps={S.f.steps} run={RUN} z0={-0.05} z1={0.9} base={BASE} />
      <Block x0={S.f.x0} x1={endF} y0={BASE} y1={TOP} z0={-1.0} z1={-0.05} material={M.block} label="the spine wall" />
      <mesh position={[(S.f.x0 + endF) / 2, bottomE + 1.0 + ((topF - bottomE) / 2), -0.045]} rotation={[0, 0, Math.atan2(topF - bottomE, endF - S.f.x0)]} material={M.hazard}>
        <planeGeometry args={[Math.hypot(endF - S.f.x0, topF - bottomE), 0.06]} />
      </mesh>
      <FlightRail x0={S.f.x0} x1={endF} y0={bottomE} y1={topF} z={0.95} />
      <Lamp position={[59.6, topF + 3.6, 0.3]} cable={Math.max(0.2, TOP - (topF + 3.6))} />

      {/* ---- Top landing and its beam ---- */}
      <Slab x0={endF} x1={S.g.x0} top={topF} z0={-0.9} z1={0.9} thick={topF - BASE} material={M.block} />
      <Header x={S.beamF.x} y={topF + S.beamF.clear} w={S.beamF.w} h={TOP - (topF + S.beamF.clear)} z0={-1.15} z1={1.15} material={M.concreteDark} label="the landing beam" />
      <Level x={62.8} y={topF + 1.6} n="3" />

      {/* ---- Flight G down the back lane: a waist-high stringer and a drop beyond ---- */}
      <Stairs x0={S.g.x0} y0={topF} y1={bottomG} steps={S.g.steps} run={RUN} z0={-0.9} z1={S.g.z1} base={BASE} />
      {Array.from({ length: S.g.steps }, (_, i) => {
        const x0 = S.g.x0 + i * RUN;
        const top = topF - RISE * (i + 1);
        return (
          <Block key={i} x0={x0} x1={x0 + RUN} y0={BASE} y1={top + 1.0} z0={S.g.z1} z1={S.g.z1 + 0.15} material={M.blockDark} label="the stringer wall" />
        );
      })}
      <Lamp position={[65.4, topF + 3.4, -0.5]} cable={Math.max(0.2, TOP - (topF + 3.4))} />
      <Block x0={S.reelG.x0} x1={S.reelG.x1} y0={treadDown(S.g.x0, topF, (S.reelG.x0 + S.reelG.x1) / 2) + 1.9} y1={treadDown(S.g.x0, topF, (S.reelG.x0 + S.reelG.x1) / 2) + 2.6} z0={-0.9} z1={S.reelG.z1} material={SM.red} label="the hose reel" rounded={0.04} />
      <mesh position={[(S.reelG.x0 + S.reelG.x1) / 2, treadDown(S.g.x0, topF, (S.reelG.x0 + S.reelG.x1) / 2) + 2.25, S.reelG.z1 + 0.002]} material={M.steelDark}>
        <circleGeometry args={[0.2, 20]} />
      </mesh>

      {/* ---- Bottom landing, the low exit door, the corridor out (solid slab up to TOP) ---- */}
      <Slab x0={endG} x1={S.doorH.x} top={bottomG} z0={-0.9} z1={0.9} thick={bottomG - BASE} material={M.block} />
      <Doorway x={S.doorH.x} floor={bottomG} top={S.doorH.clear} open={[-0.7, 0.7]} z0={-1.4} z1={1.3} wallTop={TOP - bottomG} material={M.blockDark} label="the exit door" />
      <Sign position={[S.doorH.x - 0.13, bottomG + S.doorH.clear + 0.35, 0]} rotation={[0, -Math.PI / 2, 0]} text="LEVEL 2  EXIT" w={1.2} h={0.24} fg="#efe9de" bg="#2f6e3a" />
      <Slab x0={S.doorH.x} x1={S.end} top={bottomG} z0={-1.4} z1={1.3} thick={bottomG - BASE} material={SM.tile} />
      <Ceiling x0={S.doorH.x + 0.12} x1={S.end} y={bottomG + 3.7} z0={-1.45} z1={1.4} thick={TOP - (bottomG + 3.7)} />
      <Lamp position={[71, bottomG + 3.5, -0.3]} cable={0.2} />
    </group>
  );
}
