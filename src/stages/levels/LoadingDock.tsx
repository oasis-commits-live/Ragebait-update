import { CuboidCollider, RigidBody } from "@react-three/rapier";
import {
  DeliveryTruckVisual,
  DetailedStreetLamp,
  DockTrailerVisual,
  SecurityGuard,
} from "@/components/Environment/Assets";
import { Box, Lamp, Pallet, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { Shutter } from "../mechanisms";
import { Backwall, Block, Bumps, Ceiling, Doorway, FloorMark, Ground, Ramp, Sign, Skyline, Slab } from "../parts";

const DOCK_TOP = 1.2;
/** Goods-in apron: up a ramp from the yard. */
const APRON = { x0: 24, top: 0.74 };
/**
 * Length of that ramp. Gentle enough that a pane carried at rest clears it:
 * its leading bottom corner rides 0.65 above his feet and 1.6 ahead, which a
 * shorter, steeper ramp would catch and stop him with.
 */
const RAMP_RUN = 2.4;
const SHUTTER_X = 28.2;
const PEDAL_X = 25.4;
/** Inside goods-in: on the way back for a new pane, the shutter has to open from this side too. */
const RETURN_PEDAL_X = 31.0;

/** A box truck parked tight to the route, wing mirror out at exactly pane height. */
function ParkedTruck() {
  return (
    <group>
      {/* Exact physics colliders matching original truck footprint */}
      <RigidBody type="fixed" colliders={false} position={[17.9, 2.0, -1.75]} userData={{ label: "the parked truck" }}>
        <CuboidCollider args={[1.5, 1.5, 1.15]} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[20.3, 1.45, -1.75]} userData={{ label: "the parked truck" }}>
        <CuboidCollider args={[0.9, 1.15, 1.15]} />
      </RigidBody>
      <DeliveryTruckVisual />
      <Tube a={[20.95, 2.3, -0.6]} b={[20.95, 2.3, -0.3]} r={0.025} material={M.black} />
      <Block x0={20.82} x1={21.08} y0={2.02} y1={2.58} z0={-0.36} z1={-0.1} material={M.black} label="the truck's wing mirror" rounded={0.03} />
      <mesh position={[20.95, 2.3, -0.098]} material={SM.chrome}>
        <planeGeometry args={[0.2, 0.46]} />
      </mesh>
    </group>
  );
}

/** STAGE 2 — the dock, the yard, the truck, and the pedal-pumped shutter into goods-in. */
export function LoadingDock() {
  return (
    <group>
      <Ground x0={-45} x1={95} y={-0.001} z0={-110} z1={55} />
      <Skyline x0={-45} x1={95} z={-46} seed={5} tall={26} />
      {/* Warehouse behind the dock, its other doors shut, plus enclosing yard boundary wall */}
      <Backwall x0={-8} x1={14.5} y0={0} y1={10.5} z={-6} material={SM.corrugated} />
      <Box position={[6.5, 10.65, -5.85]} size={[16.0, 0.35, 0.6]} material={M.steelDark} collide={false} />
      <Backwall x0={14.5} x1={28.5} y0={0} y1={4.6} z={-6.4} material={SM.brickDark} />
      <Box position={[21.5, 4.72, -6.35]} size={[14.2, 0.24, 0.48]} material={M.concreteDark} collide={false} />
      {[0, 6.5].map((x) => (
        <Box key={x} position={[x + 2, 2.6, -5.8]} size={[3.4, 3.8, 0.1]} material={SM.shutter} collide={false} />
      ))}

      {/* ---- Dock: plates and a detailed semi-trailer backed up to it ---- */}
      <Slab x0={-1.5} x1={11} top={DOCK_TOP} z0={-1.4} z1={1.3} thick={DOCK_TOP} material={M.concrete} />
      {[1, 4, 7, 10].map((x) => (
        <Box key={x} position={[x, DOCK_TOP - 0.45, 1.36]} size={[0.5, 0.5, 0.14]} material={SM.rubber} collide={false} />
      ))}
      <DockTrailerVisual dockTop={DOCK_TOP} />
      <Bumps x0={4.6} x1={10.4} top={DOCK_TOP} count={8} seed={21} max={0.07} z0={-1.4} z1={1.3} material={M.steelDark} />
      <Sign position={[3.6, DOCK_TOP + 0.004, 1.0]} rotation={[-Math.PI / 2, 0, 0]} text="DOCK PLATES" w={1.3} h={0.26} />
      {/* Dock canopy supporting the overhead dock lamps */}
      <Box position={[5.2, 5.95, -2.0]} size={[13.6, 0.24, 4.4]} material={M.steelDark} collide={false} />
      <Lamp position={[2.5, 5.4, -0.9]} cable={0.55} />
      <Lamp position={[8.5, 5.4, -0.9]} cable={0.55} />

      {/* ---- Down the ramp into the yard ---- */}
      <Ramp x0={11} x1={14} y0={DOCK_TOP} y1={0} z0={-1.4} z1={1.3} material={M.concreteDark} />
      <Slab x0={14} x1={APRON.x0 - RAMP_RUN} top={0} z0={-3.2} z1={2.2} thick={0.3} material={SM.asphalt} />
      <Bumps x0={14.4} x1={17.6} top={0} count={6} seed={33} max={0.06} z0={-1.4} z1={1.3} material={SM.asphalt} />

      {/* Parked truck on one side, a pallet stack on the other: thread between */}
      <ParkedTruck />
      {[19.6, 20.9].map((x) => (
        <group key={x}>
          <Pallet position={[x, 0, 0.85]} collide={false} />
          <Box position={[x, 0.15 + 0.28, 0.85]} size={[1.1, 0.56, 0.95]} material={M.cardboard} label="a pallet of boxes" />
        </group>
      ))}
      <Block x0={19.0} x1={21.5} y0={0} y1={0.15} z0={0.37} z1={1.33} material={M.woodDark} label="the pallets" />
      <DetailedStreetLamp x={15} z={-3.1} facing={1} />
      <DetailedStreetLamp x={24.5} z={-4.0} facing={1} />

      {/* ---- Up the ramp to the goods-in apron ---- */}
      <Ramp x0={APRON.x0 - RAMP_RUN} x1={APRON.x0} y0={0} y1={APRON.top} z0={-1.4} z1={1.3} material={M.concreteDark} />
      <Slab x0={APRON.x0} x1={45} top={APRON.top} z0={-3.2} z1={1.6} thick={APRON.top + 0.3} material={M.concrete} label="the apron edge" />

      {/* Goods-in gatehouse desk & Security Guard on duty */}
      <Box position={[26.5, APRON.top + 0.52, -2.55]} size={[1.5, 1.04, 0.7]} material={M.steelDark} collide={false} rounded={0.02} />
      <SecurityGuard position={[26.5, APRON.top, -1.95]} rotationY={-0.35} />
      <Sign position={[26.5, APRON.top + 1.95, -3.15]} text="SECURITY  CHECK-IN" w={1.3} h={0.22} fg="#efe9de" bg="#1f2e48" />

      {/* Goods-in: brick front, roller shutter, pedal pump outside */}
      <Doorway x={SHUTTER_X - 0.2} floor={APRON.top} top={3.6} open={[-1.25, 1.25]} z0={-3.2} z1={1.6} wallTop={7.5} material={SM.brick} label="the goods-in wall" />
      <Shutter x={SHUTTER_X} floor={APRON.top} open={3.55} z0={-1.25} z1={1.25} pedals={[[PEDAL_X, 0], [RETURN_PEDAL_X, 0]]} rate={0.55} slip={0.18} start={1.35} />
      <FloorMark x={PEDAL_X} y={APRON.top} z={0.62} w={0.7} d={0.12} />
      {/* The same pump inside, for the walk back out to the rack */}
      <FloorMark x={RETURN_PEDAL_X} y={APRON.top} z={0.62} w={0.7} d={0.12} />
      <Sign position={[PEDAL_X, APRON.top + 1.45, -0.74]} text="PUMP" w={0.44} h={0.16} />
      <Sign position={[SHUTTER_X - 0.34, APRON.top + 4.4, 1.62]} text="GOODS IN" w={1.6} h={0.4} fg="#efe9de" bg="#2f3b52" />
      <Backwall x0={SHUTTER_X - 0.2} x1={45} y0={APRON.top - 1} y1={8.6} z={-3.35} material={SM.brickDark} />
      {/* Solid collidable Goods-In roof slab */}
      <Ceiling x0={SHUTTER_X - 0.2} x1={45} y={APRON.top + 4.6} z0={-3.35} z1={1.65} thick={1.4} material={M.steelDark} label="the goods-in roof" />
      <Lamp position={[32, APRON.top + 4.4, -0.8]} cable={0.2} />
      <Lamp position={[37, APRON.top + 4.4, -0.8]} cable={0.2} />
      {[31.2, 36.4].map((x) => (
        <group key={x}>
          <Pallet position={[x, APRON.top, -2.2]} collide={false} />
          <Box position={[x, APRON.top + 0.7, -2.2]} size={[1.1, 1.1, 0.9]} material={M.cardboard} collide={false} />
        </group>
      ))}
    </group>
  );
}
