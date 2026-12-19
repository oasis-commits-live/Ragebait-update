import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { GustLamps, IndustrialFan, WindScreen, WindStreaks } from "@/components/Environment/Hazards";
import { Box, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { runtime } from "@/game/runtime";
import { gust } from "@/game/wind";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { useStageFrame } from "../frame";
import { SM } from "../materials";
import { ExhaustDampers } from "../mechanisms";
import { STAGES } from "../meta";
import { Backwall, Block, CrossPipe, Doorway, Ground, Rail, Sign, Skyline, Slab } from "../parts";

const ROOF = { z0: -1.6, z1: 0.9 };
/** The yard far below: the same ground the construction site stands on. */
const LOWER = -6.9;
const WALL = 3.4;

/** Roof layout. The ledge and the gangway are the only ground between the two buildings. */
export const ROOF_PLAN = {
  tank: { x0: 2.4, x1: 4.4, beam: 3.1, belly: 3.3, legs: 0.55 },
  outlet: { x0: 6.0, x1: 6.3, y: 1.3, z1: -0.05 },
  vent: { x0: 7.4, x1: 7.8, z0: 0.35 },
  deck: { x0: 9.6, x1: 17.0, duct: 13.2, ductUnder: 3.1 },
  dishes: [
    { x0: 17.8, x1: 18.8, y0: 1.6, y1: 2.8, z0: ROOF.z0, z1: -0.2 },
    { x0: 19.4, x1: 20.1, y0: 0.4, y1: 1.2, z0: 0.3, z1: ROOF.z1 },
  ],
  /** Damper plates 1 and 2 on the roof, plate 3 in the alcove halfway along the ledge. */
  plates: [
    [21.0, 0.0, 0],
    [21.9, 0.0, 0],
    [29.0, -0.62, 0],
  ] as [number, number, number][],
  ledge: { x0: 23.4, x1: 34.0, back: -0.3, edge: 0.35, alcove: [28.6, 31.4] as [number, number] },
  louvres: [
    { x0: 24.2, x1: 26.0 },
    { x0: 26.6, x1: 28.2 },
    { x0: 31.8, x1: 33.4 },
  ],
  stack: { x: 30.0, z: -1.1, top: WALL + 1.8 },
  gap: { x0: 34.0, x1: 37.0 },
  housing: { x: 41.4, top: 3.2 },
  end: 45.4,
} as const;
const P = ROOF_PLAN;

/** A windsock that fills a second before the gust it forecasts arrives. */
function Windsock({ position, phase }: { position: [number, number, number]; phase: number }) {
  const sock = useRef<Group>(null);
  useFrame(() => {
    if (!sock.current) return;
    const soon = gust(runtime.time + phase + PHYSICS.wind.forecast);
    // Limp, it hangs; filling, it swings out toward the camera, the way the wind will push.
    sock.current.rotation.x = 0.25 + soon * 1.2;
    sock.current.scale.set(0.7 + soon * 0.3, 1, 0.7 + soon * 0.3);
  });
  return (
    <group position={position}>
      <Tube a={[0, -1.4, 0]} b={[0, 0.1, 0]} r={0.03} material={M.steelDark} />
      <group ref={sock}>
        <mesh position={[0, -0.3, 0]} material={M.orange}>
          <coneGeometry args={[0.13, 0.6, 12, 1, true]} />
        </mesh>
      </group>
    </group>
  );
}

/** STAGE 9 — tanks, the plant deck in the fan's wind, dishes, the exhaust dampers on the ledge, the gangway. */
export function Rooftop() {
  const frame = useStageFrame();
  const zones = STAGES[frame.index]?.wind ?? [];
  const fan = zones[0];
  const louvres = zones.filter((z) => z.gate);
  const gap = zones[zones.length - 1];
  const L = P.ledge;
  return (
    <group>
      {/* The yard all around, far below: what you land on if you leave the route */}
      <Ground x0={-55} x1={115} y={LOWER} z0={-95} z1={48} material={M.concreteDark} />
      <Skyline x0={-55} x1={115} y0={LOWER} z={-26} seed={37} tall={36} />
      <Slab x0={-0.5} x1={L.x0} top={0} z0={ROOF.z0} z1={ROOF.z1} thick={-LOWER} material={SM.asphalt} label="the roof" />
      {/* Building cornice & lower facade depth behind the roof edge */}
      <Box position={[(L.x0 - 0.5) / 2, -0.14, ROOF.z1 + 0.04]} size={[L.x0 + 0.6, 0.28, 0.14]} material={M.concreteDark} collide={false} />
      <Box position={[(L.x0 - 0.5) / 2, LOWER / 2, ROOF.z0 - 3.6]} size={[L.x0 + 0.6, -LOWER, 7.2]} material={SM.brickDark} collide={false} cast={false} />
      <Box position={[(L.x0 - 0.5) / 2, 0.01, ROOF.z1 - 0.04]} size={[L.x0 + 0.5, 0.02, 0.08]} material={M.hazard} collide={false} />

      {/* ---- Water tanks: between the legs and under the beams ---- */}
      {[-P.tank.legs, P.tank.legs].flatMap((z) =>
        [P.tank.x0, P.tank.x1].map((x) => (
          <Block key={`${x}${z}`} x0={x - 0.05} x1={x + 0.05} y0={0} y1={P.tank.beam} z0={z - 0.05} z1={z + 0.05} material={M.rust} label="a tank leg" />
        )),
      )}
      {[P.tank.x0, P.tank.x1].map((x) => (
        <Block key={x} x0={x - 0.08} x1={x + 0.08} y0={P.tank.beam} y1={P.tank.belly} z0={-0.7} z1={0.7} material={M.rust} label="a tank beam" />
      ))}
      <Block x0={P.tank.x0 - 0.2} x1={P.tank.x1 + 0.2} y0={P.tank.belly} y1={P.tank.belly + 2.2} z0={-1.1} z1={0.8} material={M.steel} label="the water tank" rounded={0.06} />
      <Block x0={P.outlet.x0} x1={P.outlet.x1} y0={P.outlet.y - 0.15} y1={P.outlet.y + 0.15} z0={ROOF.z0} z1={P.outlet.z1} material={M.blueSteel} label="a tank outlet" rounded={0.05} />
      <Block x0={5.0} x1={6.8} y0={0} y1={2.6} z0={ROOF.z0} z1={-0.9} material={M.steel} label="a tank" rounded={0.05} />
      <Block x0={P.vent.x0} x1={P.vent.x1} y0={0} y1={1.6} z0={P.vent.z0} z1={0.75} material={M.steelDark} label="a vent stack" rounded={0.05} />

      {/* ---- Plant deck: the fan, the screens, a duct ---- */}
      <Block x0={P.deck.x0} x1={P.deck.x1} y0={0} y1={2.4} z0={ROOF.z0} z1={-1.0} material={M.machine} label="an air handling unit" />
      <IndustrialFan position={[13.6, 1.4, -0.98]} radius={1.0} />
      {fan?.shelters.map(([a, b]) => (
        <WindScreen key={a} x0={a} x1={b} y={0} z={-0.95} />
      ))}
      {fan && <WindStreaks x0={fan.start} x1={fan.end} y0={0.4} y1={3.6} zone={fan} />}
      {fan && <GustLamps position={[10.2, 2.9, -0.98]} phase={fan.phase ?? 0} />}
      <CrossPipe x={P.deck.duct} y={P.deck.ductUnder + 0.2} r={0.2} z0={ROOF.z0} z1={ROOF.z1} material={M.steel} label="a duct" />

      {/* ---- Dishes ---- */}
      {P.dishes.map((d, i) => (
        <group key={i}>
          <Block {...d} material={M.white} label="a satellite dish" rounded={0.05} />
          <Tube a={[(d.x0 + d.x1) / 2, 0, (d.z0 + d.z1) / 2]} b={[(d.x0 + d.x1) / 2, d.y0, (d.z0 + d.z1) / 2]} r={0.04} material={M.steelDark} />
        </group>
      ))}

      {/* ---- The ledge: the plant room behind, its exhaust louvres, nothing in front ---- */}
      <Slab x0={L.x0} x1={L.x1} top={0} z0={L.back} z1={L.edge} thick={-LOWER} material={SM.asphalt} label="the ledge" />
      <Block x0={L.x0} x1={L.alcove[0]} y0={0} y1={WALL} z0={ROOF.z0} z1={L.back} material={SM.brick} label="the plant room wall" />
      <Block x0={L.alcove[1]} x1={L.x1} y0={0} y1={WALL} z0={ROOF.z0} z1={L.back} material={SM.brick} label="the plant room wall" />
      <Slab x0={L.alcove[0]} x1={L.alcove[1]} top={0} z0={-1.0} z1={L.back} thick={-LOWER} material={SM.asphalt} label="the alcove" />
      <Block x0={L.alcove[0]} x1={L.alcove[1]} y0={0} y1={WALL} z0={ROOF.z0} z1={-1.0} material={SM.brickDark} label="the alcove" />
      <Block x0={L.x0} x1={L.x1} y0={WALL} y1={WALL + 0.2} z0={ROOF.z0} z1={L.back + 0.05} material={M.concreteDark} label="the plant room roof" />
      <Box position={[(L.x0 + L.x1) / 2, 0.01, L.edge - 0.03]} size={[L.x1 - L.x0, 0.02, 0.06]} material={M.hazard} collide={false} />
      {/* The stack the exhaust should be going up */}
      <Box position={[P.stack.x, (WALL + P.stack.top) / 2, P.stack.z]} size={[0.5, P.stack.top - WALL, 0.5]} material={M.steel} collide={false} />
      <Box position={[P.stack.x, P.stack.top + 0.05, P.stack.z]} size={[0.62, 0.1, 0.62]} material={M.steelDark} collide={false} />
      <ExhaustDampers
        louvres={P.louvres.map((l, i) => ({ ...l, y0: 0.3, y1: 2.5, gate: louvres[i]?.gate ?? `roof-louvre-${i + 1}` }))}
        plates={P.plates}
        start={[true, true, true]}
        floor={0}
        wall={L.back}
        stack={[P.stack.x, P.stack.top + 0.1, P.stack.z]}
      />
      {louvres.map((z) => (
        <WindStreaks key={z.gate} x0={z.start} x1={z.end} y0={0.4} y1={2.6} zone={z} />
      ))}
      <Sign position={[L.x0 + 0.42, 2.85, L.back + 0.02]} text="EXHAUST" w={0.7} h={0.18} fg="#efe9de" bg="#2f3b52" />
      <Sign position={[L.x0 + 0.42, 2.55, L.back + 0.02]} text="FAN > 1 > 2 > 3 > STACK" w={0.78} h={0.3} fg="#14161c" bg="#e9e3d6" />
      <Block x0={21.35} x1={21.55} y0={0} y1={1.3} z0={-1.35} z1={-1.05} material={M.machine} label="the damper panel" />
      <Sign position={[21.45, 1.5, -1.04]} text="DAMPERS" w={0.6} h={0.16} fg="#efe9de" bg="#2f3b52" />

      {/* ---- The gangway between the buildings ---- */}
      <Slab x0={P.gap.x0} x1={P.gap.x1} top={0} z0={L.back} z1={L.edge} thick={0.1} material={M.steelDark} label="the gangway" />
      <Rail x0={P.gap.x0} x1={P.gap.x1} y={0} z={L.back - 0.03} />
      <Box position={[(P.gap.x0 + P.gap.x1) / 2, -0.25, 0]} size={[P.gap.x1 - P.gap.x0, 0.12, 0.12]} material={M.steelDark} collide={false} />
      <Backwall x0={P.gap.x0 - 0.4} x1={P.gap.x1 + 0.4} y0={LOWER} y1={0} z={-2.0} material={SM.brickDark} />
      {gap && <WindStreaks x0={gap.start} x1={gap.end} y0={0.3} y1={3.2} zone={gap} />}
      {gap && <Windsock position={[P.gap.x0 - 0.3, WALL + 1.5, -0.7]} phase={gap.phase ?? 0} />}
      {gap && (
        <group>
          <Tube a={[P.gap.x1 + 0.8, 0, -1.2]} b={[P.gap.x1 + 0.8, 2.4, -1.2]} r={0.04} material={M.steelDark} />
          <GustLamps position={[P.gap.x1 + 0.8, 2.6, -1.15]} phase={gap.phase ?? 0} />
        </group>
      )}

      {/* ---- Next roof and the stair housing ---- */}
      <Slab x0={P.gap.x1} x1={P.end} top={0} z0={ROOF.z0} z1={ROOF.z1} thick={-LOWER} material={SM.asphalt} label="the roof" />
      <Box position={[(P.gap.x1 + P.end) / 2, -0.14, ROOF.z1 + 0.04]} size={[P.end - P.gap.x1, 0.28, 0.14]} material={M.concreteDark} collide={false} />
      <Box position={[(P.gap.x1 + P.end) / 2, LOWER / 2, ROOF.z0 - 3.6]} size={[P.end - P.gap.x1, -LOWER, 7.2]} material={SM.brickDark} collide={false} cast={false} />
      <Doorway x={P.housing.x} floor={0} top={P.housing.top} open={[-0.6, 0.6]} z0={ROOF.z0} z1={ROOF.z1} wallTop={3.8} material={SM.brickPale} label="the stair housing" />
      <Block x0={P.housing.x} x1={P.end} y0={3.8} y1={4.4} z0={ROOF.z0} z1={ROOF.z1} material={M.concreteDark} label="the housing roof" />
      <Backwall x0={P.housing.x} x1={P.end} y0={0} y1={4.4} z={-1.7} material={SM.brickPale} />
      <Sign position={[P.housing.x - 0.13, P.housing.top + 0.3, 0]} rotation={[0, -Math.PI / 2, 0]} text="CLIENT  LEVEL 7" w={1.2} h={0.22} fg="#efe9de" bg="#2f3b52" />
    </group>
  );
}
