import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { DeliveryVanVisual, DetailedStreetLamp } from "@/components/Environment/Assets";
import { Box, Lamp, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { CarParkVan, FootwaySignal, Walkers, type Person } from "../mechanisms";
import { Backwall, Block, Bumps, FloorMark, Ground, Sign, Skyline, Slab } from "../parts";

const KERB = 0.15;
const PAVE = { z0: -1.4, z1: 0.9 };
/** Shop fronts along the back of the pavement: solid at street level. */
const FRONT = { z0: -1.72, z1: -1.42, top: KERB + 3.4 };

type P3 = [number, number, number];

/** Street layout, in the stage's own coordinates. The road is toward the camera. */
export const STREET = {
  /** Shop doors the market crowd comes out of and goes into. */
  doors: { marketIn: 4.4, marketOut: 14.6 },
  /** Stalls both sides of the pavement leave one lane between them, and no way round. */
  pinch: { x0: 6.4, x1: 10.4, lane: 0.3 },
  /** The van's sweep across the pavement is painted on it: stand clear of it, glass and all. */
  carPark: { x0: 17.2, x1: 20.8, van: 19.0 },
  shelter: { x0: 21.8, x1: 23.8 },
  /** A lamp post by the railing, then a parked van's rear door open across the pavement. */
  lamp: { x: 26.0, z0: 0.74, z1: 0.84 },
  van: { x0: 25.0, x1: 29.4, z1: -0.5, door: 0.42 },
  wait: 30.8,
  works: { x0: 33.6, x1: 41.6 },
  channel: { x0: 32.6, x1: 42.6, z0: 1.05, z1: 1.85 },
  /** Where the footway's users cross the road into it and out again, clear of the pavement. */
  ends: { near: 34.0, far: 42.3 },
  plates: { x0: 35.4, x1: 37.2 },
  signal: [32.2, 2.3, 2.25] as P3,
  passage: { x0: 45.0, x1: 52.6, bracket: 46.0 },
} as const;
const S = STREET;

/** Out of a shop door, along the lane through the stalls, in at the other door, round the back. */
const MARKET_PATH: P3[] = [
  [S.doors.marketOut, KERB, -2.6],
  [S.doors.marketOut, KERB, 0],
  [S.doors.marketIn, KERB, 0],
  [S.doors.marketIn, KERB, -2.6],
  [S.doors.marketIn, KERB, -6.0],
  [S.doors.marketOut, KERB, -6.0],
];
/**
 * One crowd of three, round and round. Head-on in the lane there is no getting
 * past them; behind them, there is just time to get through before they are back.
 */
const MARKET_PEOPLE: Person[] = [0, 1.5, 3.0].map((offset) => ({ offset, speed: 1.15 }));

/**
 * Across the road from the far pavement (behind the camera), in at the far end
 * of the works footway, along it against the worker, and back across the road.
 */
const WORKS_PATH: P3[] = [
  [S.ends.far, 0, 9.5],
  [S.ends.far, 0, 1.45],
  [S.ends.near, 0, 1.45],
  [S.ends.near, 0, 9.5],
  [S.ends.near, 0, 11.5],
  [S.ends.far, 0, 11.5],
];
const WORKS_PEOPLE: Person[] = [
  { offset: 0, speed: 1.2 },
  { offset: 1.6, speed: 1.2 },
];
/** The footway the signal guards: the channel, and the last of the road before it. */
const FOOTWAY = { x0: S.channel.x0, x1: S.channel.x1 + 0.4, zMin: 0.7, zMax: 2.6 };

/** Pedestrian guardrail along the kerb: keeps the worker on the pavement. */
function Guardrail({ x0, x1 }: { x0: number; x1: number }) {
  const n = Math.max(1, Math.round((x1 - x0) / 2));
  return (
    <group>
      <Block x0={x0} x1={x1} y0={KERB + 0.9} y1={KERB + 0.96} z0={1.0} z1={1.06} material={M.steelDark} label="the guardrail" />
      <Block x0={x0} x1={x1} y0={KERB + 0.3} y1={KERB + 0.34} z0={1.0} z1={1.06} material={M.steelDark} label="the guardrail" />
      {Array.from({ length: n + 1 }, (_, i) => {
        const x = x0 + ((x1 - x0) * i) / n;
        return <Block key={i} x0={x - 0.03} x1={x + 0.03} y0={KERB} y1={KERB + 0.96} z0={1.0} z1={1.06} material={M.steelDark} label="the guardrail" />;
      })}
    </group>
  );
}

/** A market stall on one side of the lane: table, goods, a striped awning that stops short of the lane. */
/** `raise` lifts this awning over its neighbour's where the two canvases overlap. */
function Stall({
  x0,
  x1,
  side,
  awning,
  raise = 0,
}: {
  x0: number;
  x1: number;
  side: "back" | "front";
  awning: typeof SM.awningRed;
  raise?: number;
}) {
  const lane = S.pinch.lane;
  const t = side === "back" ? { z0: PAVE.z0, z1: -lane } : { z0: lane, z1: PAVE.z1 };
  const aw = side === "back" ? { z0: PAVE.z0, z1: -lane - 0.05 } : { z0: lane + 0.05, z1: PAVE.z1 + 0.08 };
  const pole = side === "back" ? -lane - 0.08 : lane + 0.08;
  return (
    <group>
      <Block x0={x0} x1={x1} y0={KERB} y1={KERB + 0.9} z0={t.z0} z1={t.z1} material={SM.desk} label="a market stall" />
      {[0.2, 0.45, 0.7].map((u, i) => (
        <Box key={u} position={[x0 + (x1 - x0) * u, KERB + 1.02, (t.z0 + t.z1) / 2]} size={[0.5, 0.24, (t.z1 - t.z0) * 0.7]} material={i % 2 ? SM.red : SM.amber} collide={false} />
      ))}
      <Block x0={x0 - 0.1} x1={x1 + 0.1} y0={KERB + 2.25 + raise} y1={KERB + 2.33 + raise} z0={aw.z0} z1={aw.z1} material={awning} label="a market awning" />
      {[x0 + 0.06, x1 - 0.06].map((x) => (
        <Block key={x} x0={x - 0.03} x1={x + 0.03} y0={KERB + 0.9} y1={KERB + 2.25} z0={pole - 0.03} z1={pole + 0.03} material={M.steelDark} label="an awning pole" />
      ))}
    </group>
  );
}

/** Road barrier panel, red and white, the kind that lives at every set of roadworks. */
function BarrierLine({ x0, x1, z, y = 0 }: { x0: number; x1: number; z: number; y?: number }) {
  const feet = Math.max(2, Math.round((x1 - x0) / 1.4) + 1);
  return (
    <group>
      <Block x0={x0} x1={x1} y0={y + 0.55} y1={y + 1.0} z0={z - 0.05} z1={z + 0.05} material={M.barrier} label="a road barrier" />
      <Block x0={x0} x1={x1} y0={y} y1={y + 0.55} z0={z - 0.03} z1={z + 0.03} material={M.steelDark} label="a road barrier" />
      {Array.from({ length: feet }, (_, i) => {
        const x = x0 + ((x1 - x0) * i) / (feet - 1);
        return <Box key={i} position={[x, y + 0.05, z]} size={[0.5, 0.1, 0.36]} material={M.black} collide={false} />;
      })}
    </group>
  );
}

/** A dark shop doorway in the frontage, with a lintel over it. */
function ShopDoor({ x }: { x: number }) {
  return (
    <group>
      <mesh position={[x, KERB + 1.2, FRONT.z0 - 0.02]} material={M.black}>
        <planeGeometry args={[1.0, 2.4]} />
      </mesh>
      <Block x0={x - 0.5} x1={x + 0.5} y0={KERB + 2.4} y1={FRONT.top} z0={FRONT.z0} z1={FRONT.z1} material={SM.brickPale} label="a shop front" />
    </group>
  );
}

/** STAGE 5 — a market lane, the car park exit, a parked van, the roadworks footway, a side passage. */
export function Street() {
  const fronts: [number, number][] = [
    [-0.5, S.doors.marketIn - 0.5],
    [S.doors.marketIn + 0.5, S.doors.marketOut - 0.5],
    [S.doors.marketOut + 0.5, S.carPark.x0],
    [S.carPark.x1, S.passage.x0],
  ];
  return (
    <group>
      <Ground x0={-45} x1={105} y={-0.002} z0={-65} z1={40} material={SM.asphalt} />
      <Skyline x0={-45} x1={105} z={-16} seed={17} tall={28} />

      {/* Shop fronts: solid at street level, the upper floors above with cornices & windows */}
      {fronts.map(([a, b], i) => (
        <Block key={a} x0={a} x1={b} y0={KERB} y1={FRONT.top} z0={FRONT.z0} z1={FRONT.z1} material={i < 3 ? SM.brickPale : SM.brick} label="a shop front" />
      ))}
      <Backwall x0={-0.5} x1={S.carPark.x1} y0={FRONT.top} y1={11.5} z={-1.56} material={SM.brickPale} />
      <Backwall x0={S.carPark.x1} x1={S.passage.x0} y0={FRONT.top} y1={11.5} z={-1.56} material={SM.brick} />
      <Box position={[22.2, 11.65, -1.48]} size={[46, 0.34, 0.5]} material={M.concreteDark} collide={false} />
      {[2, 6, 10, 14, 22, 26, 30, 34, 38, 42].map((x) => (
        <group key={`uw${x}`}>
          <mesh position={[x, 5.4, -1.39]} material={M.windowDim}>
            <planeGeometry args={[1.4, 1.8]} />
          </mesh>
          <mesh position={[x, 8.6, -1.39]} material={x % 4 === 0 ? M.windowCool : M.windowDim}>
            <planeGeometry args={[1.4, 1.8]} />
          </mesh>
        </group>
      ))}
      {Object.values(S.doors).map((x) => (
        <ShopDoor key={x} x={x} />
      ))}
      {[1.6, 12.0, 22.0, 27.4, 37.6, 40.2].map((x) => (
        <mesh key={x} position={[x, KERB + 1.6, FRONT.z1 + 0.005]} material={SM.windowGlass}>
          <planeGeometry args={[2.2, 1.9]} />
        </mesh>
      ))}

      {/* Pavements, the road, and the pit where the pavement used to be */}
      <Slab x0={-0.5} x1={S.works.x0} top={KERB} z0={PAVE.z0} z1={PAVE.z1} thick={0.5} material={SM.paving} />
      <Slab x0={S.works.x1} x1={S.passage.x1} top={KERB} z0={PAVE.z0} z1={PAVE.z1} thick={0.5} material={SM.paving} />
      <Slab x0={S.works.x0} x1={S.works.x1} top={-0.6} z0={PAVE.z0} z1={PAVE.z1} thick={0.3} material={M.concreteDark} />
      <Slab x0={-0.5} x1={S.passage.x1} top={0} z0={PAVE.z1} z1={9} thick={0.4} material={SM.asphalt} />
      <mesh position={[24, 0.004, 4.6]} rotation={[-Math.PI / 2, 0, 0]} material={M.white}>
        <planeGeometry args={[48, 0.12]} />
      </mesh>
      <Guardrail x0={-0.5} x1={S.carPark.x0 - 0.2} />
      {/* It ends beside the wait line: the pane rides ahead of him, so he has to step out early. */}
      <Guardrail x0={S.carPark.x1 + 0.2} x1={S.wait - 0.6} />
      <Guardrail x0={43.4} x1={S.passage.x0} />

      {/* ---- Market: stalls both sides, one lane, and nobody stepping aside ---- */}
      <Stall x0={S.pinch.x0} x1={8.4} side="back" awning={SM.awningRed} />
      <Stall x0={8.4} x1={S.pinch.x1} side="back" awning={SM.awningGreen} raise={0.02} />
      <Stall x0={S.pinch.x0} x1={8.5} side="front" awning={SM.awningGreen} />
      <Stall x0={8.5} x1={S.pinch.x1} side="front" awning={SM.awningRed} raise={0.02} />
      <Walkers path={MARKET_PATH} people={MARKET_PEOPLE} />

      {/* ---- Car park exit: a van that backs out across the pavement, on a timetable ---- */}
      <Slab x0={S.carPark.x0} x1={S.carPark.x1} top={KERB} z0={-9} z1={PAVE.z0} thick={0.4} material={SM.asphalt} />
      {[S.carPark.x0 - 0.3, S.carPark.x1].map((x) => (
        <Block key={x} x0={x} x1={x + 0.3} y0={KERB} y1={KERB + 3.2} z0={-9} z1={FRONT.z0} material={M.concreteDark} label="the car park wall" />
      ))}
      <Box position={[(S.carPark.x0 + S.carPark.x1) / 2, KERB + 3.35, -5.3]} size={[S.carPark.x1 - S.carPark.x0 + 0.6, 0.3, 7.6]} material={M.concreteDark} collide={false} />
      <mesh position={[(S.carPark.x0 + S.carPark.x1) / 2, KERB + 1.6, -8.95]} material={M.black}>
        <planeGeometry args={[S.carPark.x1 - S.carPark.x0, 3.2]} />
      </mesh>
      <Lamp position={[S.carPark.van, KERB + 3.1, -4.6]} cable={0.05} />
      <Sign position={[(S.carPark.x0 + S.carPark.x1) / 2, FRONT.top + 0.4, -1.38]} text="CAR PARK  EXIT" w={2.2} h={0.36} fg="#efe9de" bg="#2f3b52" />
      <FloorMark x={S.carPark.van} y={KERB} z={-0.25} w={2.4} d={2.3} />
      <Sign position={[S.carPark.x0 - 0.35, KERB + 1.6, FRONT.z1 + 0.02]} text="KEEP CLEAR" w={0.7} h={0.22} fg="#1c1c1c" bg="#e8b021" />
      <CarParkVan x={S.carPark.van} zIn={-6.4} zOut={0.4} wait={5.5} warn={2.4} hold={2.5} speed={1.8} floor={KERB} barrierZ={-1.9} />

      {/* ---- Bus shelter, detailed street lamp post, parked van with its rear door open ---- */}
      <Block x0={S.shelter.x0} x1={S.shelter.x1} y0={KERB + 2.3} y1={KERB + 2.4} z0={PAVE.z0} z1={-0.3} material={M.steelDark} label="the bus shelter" />
      <Block x0={S.shelter.x1 - 0.1} x1={S.shelter.x1} y0={KERB} y1={KERB + 2.3} z0={PAVE.z0} z1={-0.4} material={SM.paper} label="the bus shelter" />
      {/* Keep exact lamp post collider + upgraded architectural street lamp */}
      <RigidBody type="fixed" colliders={false} position={[S.lamp.x, (KERB + 5.2) / 2, (S.lamp.z0 + S.lamp.z1) / 2]} userData={{ label: "a lamp post" }}>
        <CuboidCollider args={[0.05, (5.2 - KERB) / 2, (S.lamp.z1 - S.lamp.z0) / 2]} />
      </RigidBody>
      <DetailedStreetLamp x={S.lamp.x} y={KERB} z={(S.lamp.z0 + S.lamp.z1) / 2} height={5.05} arm={0.85} facing={-1} />
      {/* Keep exact parked van collider + detailed procedural DeliveryVanVisual */}
      <RigidBody
        type="fixed"
        colliders={false}
        position={[(S.van.x0 + S.van.x1) / 2, KERB + 1.4, (PAVE.z0 + S.van.z1) / 2]}
        userData={{ label: "the parked van" }}
      >
        <CuboidCollider args={[(S.van.x1 - S.van.x0) / 2, 1.1, (S.van.z1 - PAVE.z0) / 2]} />
      </RigidBody>
      <group position={[(S.van.x0 + S.van.x1) / 2, KERB, (PAVE.z0 + S.van.z1) / 2]} rotation={[0, Math.PI / 2, 0]}>
        <DeliveryVanVisual width={S.van.z1 - PAVE.z0} height={2.5} length={S.van.x1 - S.van.x0} showRearDoorRight={false} />
      </group>
      <Block x0={S.van.x1} x1={S.van.x1 + 0.08} y0={KERB + 0.45} y1={KERB + 2.2} z0={S.van.z1} z1={S.van.door} material={SM.truckWhite} label="the van's open door" />

      {/* ---- Roadworks: pavement shut, a footway in the road, a signal that tells the truth ---- */}
      <FloorMark x={S.wait} y={KERB} z={-0.25} w={0.1} d={2.2} />
      <Sign position={[S.wait - 0.3, KERB + 2.5, FRONT.z1 + 0.02]} text="WAIT FOR GREEN" w={1.2} h={0.26} fg="#efe9de" bg="#1f2a3a" />
      <FootwaySignal path={WORKS_PATH} people={WORKS_PEOPLE} zone={FOOTWAY} cross={9.5} position={S.signal} />
      <Block x0={S.works.x0} x1={S.works.x0 + 0.1} y0={KERB} y1={KERB + 1.0} z0={PAVE.z0} z1={PAVE.z1} material={M.barrier} label="the closed pavement" />
      <Block x0={S.works.x1 - 0.1} x1={S.works.x1} y0={KERB} y1={KERB + 1.0} z0={PAVE.z0} z1={PAVE.z1} material={M.barrier} label="the closed pavement" />
      {[35.4, 38.6].map((x, i) => (
        <mesh key={x} position={[x, -0.6, -0.6 + i * 0.4]} material={M.cardboard}>
          <sphereGeometry args={[0.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      <BarrierLine x0={S.works.x0} x1={S.works.x1} z={0.95} />
      {/* Open at both ends, where the footway's users come and go across the road */}
      <BarrierLine x0={S.ends.near + 0.5} x1={S.ends.far - 0.5} z={S.channel.z1 + 0.05} />
      <Bumps x0={S.plates.x0} x1={S.plates.x1} top={0} count={3} seed={8} max={0.05} z0={S.channel.z0} z1={S.channel.z1} material={M.steelDark} />
      <Sign position={[S.works.x0 - 0.06, KERB + 1.35, 0]} rotation={[0, -Math.PI / 2, 0]} text="FOOTWAY CLOSED" w={1.3} h={0.3} fg="#efe9de" bg="#b5301f" />
      <Sign position={[S.ends.near + 1.4, 1.3, S.channel.z1 + 0.11]} text="PEDESTRIANS  >" w={1.2} h={0.26} fg="#1c1c1c" bg="#efe9de" />
      <DetailedStreetLamp x={38.0} y={0} z={2.6} height={4.9} arm={0.85} facing={-1} />

      {/* ---- Side passage between the buildings, and a sign bracket across it ---- */}
      <Block x0={S.passage.x0} x1={S.passage.x1} y0={KERB} y1={10} z0={PAVE.z0} z1={-0.35} material={SM.brickDark} label="the passage wall" />
      <Block x0={S.passage.x0} x1={S.passage.x1} y0={KERB} y1={KERB + 1.0} z0={0.35} z1={1.4} material={SM.brickDark} label="the passage wall" />
      <Block x0={S.passage.bracket - 0.06} x1={S.passage.bracket + 0.06} y0={KERB + 2.95} y1={KERB + 3.1} z0={-0.35} z1={0.35} material={M.steelDark} label="a sign bracket" />
      <Tube a={[S.passage.bracket, KERB + 3.1, 0.35]} b={[S.passage.bracket, KERB + 3.6, 0.35]} r={0.02} material={M.steelDark} />
      <Sign position={[S.passage.bracket, KERB + 3.4, 0.37]} text="CAFE  >" w={0.8} h={0.3} fg="#efe9de" bg="#7a2a24" />
      <Backwall x0={S.passage.x0} x1={S.passage.x1} y0={0} y1={12} z={-1.56} material={SM.brickDark} />
    </group>
  );
}
