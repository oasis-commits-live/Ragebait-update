import { CylinderCollider, RigidBody } from "@react-three/rapier";
import { Box, Lamp, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { Cart } from "../mechanisms";
import { Backwall, Block, Bumps, Ceiling, Doorway, Ground, Sign, Skyline, Slab } from "../parts";

/** Layout of the alley, shared with nothing else: every obstacle reads its x from here. */
export const ALLEY = {
  bins: [
    { x0: 3.0, x1: 3.8, z0: -1.4, z1: -0.05, h: 1.15 },
    { x0: 6.4, x1: 7.2, z0: 0.1, z1: 1.3, h: 1.1 },
  ],
  /** Sagging cables: high on one side of the lane, low on the other. */
  cables: [
    { x: 9.4, back: 3.5, front: 2.7 },
    { x: 10.9, back: 2.7, front: 3.5 },
  ],
  ac: [
    { x0: 15.0, x1: 15.9, y0: 1.5, y1: 2.3, z1: -0.15 },
    { x0: 17.2, x1: 18.2, y0: 2.5, y1: 3.3, z1: 0.1 },
  ],
  meter: { x0: 17.0, x1: 18.4, h: 1.3, z0: 0.6 },
  narrows: { x0: 20.0, x1: 27.0, back: -0.3, front: 0.45 },
  cart: { x: 22.0, z: 0.075, width: 0.7 },
  door: { x: 33.4, top: 3.0, open: [-0.7, 0.4] as [number, number] },
  corner: { x0: 34.3, x1: 34.9, z1: 0.1 },
} as const;
const A = ALLEY;
const LANE = { z0: -1.45, z1: 1.4 };

/** A cable strung across the lane: a true cylinder, sloping from the back wall to the front pole. */
function Cable({ x, back, front }: { x: number; back: number; front: number }) {
  const a: [number, number, number] = [x, back, LANE.z0];
  const b: [number, number, number] = [x, front, LANE.z1];
  const dy = front - back;
  const dz = LANE.z1 - LANE.z0;
  const len = Math.hypot(dy, dz);
  return (
    <group>
      <RigidBody
        type="fixed"
        colliders={false}
        position={[x, (back + front) / 2, (LANE.z0 + LANE.z1) / 2]}
        rotation={[Math.atan2(dz, dy), 0, 0]}
        userData={{ label: "a hanging cable" }}
      >
        <CylinderCollider args={[len / 2, 0.035]} />
      </RigidBody>
      <Tube a={a} b={b} r={0.022} material={SM.cable} />
      <Box position={[x, back, LANE.z0 + 0.04]} size={[0.14, 0.1, 0.08]} material={M.steelDark} collide={false} />
      <Box position={[x, front, LANE.z1 + 0.03]} size={[0.12, 0.08, 0.06]} material={M.steelDark} collide={false} />
    </group>
  );
}

/** A wall-mounted condenser: casing, grille and the bracket holding it out over the lane. */
function Condenser({ x0, x1, y0, y1, z1 }: { x0: number; x1: number; y0: number; y1: number; z1: number }) {
  const cx = (x0 + x1) / 2;
  return (
    <group>
      <Block x0={x0} x1={x1} y0={y0} y1={y1} z0={LANE.z0} z1={z1} material={M.white} label="an air-conditioning unit" rounded={0.03} />
      <mesh position={[cx, (y0 + y1) / 2, z1 + 0.003]} material={M.steelDark}>
        <circleGeometry args={[Math.min(x1 - x0, y1 - y0) * 0.38, 24]} />
      </mesh>
      <Tube a={[x0 + 0.08, y0 - 0.02, LANE.z0]} b={[x0 + 0.08, y0 - 0.02, z1 - 0.05]} r={0.025} material={M.steelDark} />
      <Tube a={[x1 - 0.08, y0 - 0.02, LANE.z0]} b={[x1 - 0.08, y0 - 0.02, z1 - 0.05]} r={0.025} material={M.steelDark} />
      <Tube a={[cx, y0, z1 - 0.2]} b={[cx, 0.05, z1 - 0.2]} r={0.015} material={M.black} />
    </group>
  );
}

/** STAGE 4 — cobbles, bins, cables, condensers, the cart in the narrows, and a service door. */
export function BackAlley() {
  return (
    <group>
      <Ground x0={-32} x1={82} y={-0.002} z0={-55} z1={28} material={SM.paving} />
      <Skyline x0={-32} x1={82} z={-18} seed={11} tall={22} />
      <Slab x0={-0.5} x1={44} top={0} z0={LANE.z0} z1={LANE.z1} thick={0.4} material={SM.paving} />
      {/* The pale yard wall takes over at x 27: the two must not share a face. */}
      <Backwall x0={-0.5} x1={27} y0={-0.2} y1={10.8} z={LANE.z0 - 0.16} material={SM.brick} />
      {/* Architectural cornice and upper-story windows along the alley wall */}
      <Box position={[13.25, 10.9, LANE.z0 - 0.04]} size={[27.5, 0.36, 0.56]} material={M.concreteDark} collide={false} />
      {[3.2, 8.2, 13.4, 18.6, 23.8].map((x, i) => (
        <group key={`win${x}`}>
          <mesh position={[x, 5.8, LANE.z0 - 0.002]} material={i % 2 === 0 ? M.windowDim : M.windowCool}>
            <planeGeometry args={[1.4, 1.9]} />
          </mesh>
          <Box position={[x, 4.78, LANE.z0 + 0.02]} size={[1.56, 0.12, 0.14]} material={M.concreteDark} collide={false} />
          <mesh position={[x, 8.6, LANE.z0 - 0.002]} material={i % 3 === 0 ? M.windowCool : M.windowDim}>
            <planeGeometry args={[1.4, 1.7]} />
          </mesh>
          <Box position={[x, 7.68, LANE.z0 + 0.02]} size={[1.56, 0.12, 0.14]} material={M.concreteDark} collide={false} />
        </group>
      ))}

      {/* ---- Cobbles and bins ---- */}
      <Bumps x0={1.2} x1={7.6} top={0} count={10} seed={44} max={0.06} z0={LANE.z0} z1={LANE.z1} material={SM.paving} />
      {A.bins.map((b, i) => (
        <group key={i}>
          <Block x0={b.x0} x1={b.x1} y0={0} y1={b.h} z0={b.z0} z1={b.z1} material={i ? SM.green : M.black} label="a wheelie bin" rounded={0.04} />
          <Box position={[(b.x0 + b.x1) / 2, b.h + 0.03, (b.z0 + b.z1) / 2]} size={[b.x1 - b.x0 + 0.06, 0.06, b.z1 - b.z0 + 0.04]} material={i ? SM.green : M.black} collide={false} />
        </group>
      ))}
      <Sign position={[5.2, 2.6, LANE.z0 + 0.002]} text="NO TIPPING" w={1.0} h={0.3} fg="#efe9de" bg="#7a2a24" />

      {/* ---- Cables ---- */}
      {A.cables.map((c) => (
        <Cable key={c.x} {...c} />
      ))}
      <Tube a={[10.15, 0, LANE.z1 + 0.12]} b={[10.15, 3.7, LANE.z1 + 0.12]} r={0.05} material={M.woodDark} />
      <Block x0={9.9} x1={10.4} y0={3.3} y1={3.8} z0={LANE.z0} z1={LANE.z0 + 0.12} material={M.steelDark} label="a junction box" />

      {/* ---- Condensers ---- */}
      {A.ac.map((u) => (
        <Condenser key={u.x0} {...u} />
      ))}
      <Block x0={A.meter.x0} x1={A.meter.x1} y0={0} y1={A.meter.h} z0={A.meter.z0} z1={LANE.z1} material={M.steel} label="a gas meter cabinet" rounded={0.03} />
      <Sign position={[(A.meter.x0 + A.meter.x1) / 2, 0.9, A.meter.z0 - 0.002]} rotation={[0, Math.PI, 0]} text="GAS" w={0.4} h={0.18} />
      <Lamp position={[16.6, 4.4, -1.0]} cable={0.2} />

      {/* ---- The narrows: a wall pier behind, a planter in front, and the cart ---- */}
      <Block x0={A.narrows.x0} x1={A.narrows.x1} y0={0} y1={4.2} z0={LANE.z0} z1={A.narrows.back} material={SM.brickDark} label="the wall" />
      <Block x0={A.narrows.x0} x1={A.narrows.x1} y0={0} y1={0.55} z0={A.narrows.front} z1={0.8} material={M.concreteDark} label="a planter" />
      {[20.6, 22.2, 23.8, 25.4, 26.6].map((x, i) => (
        <mesh key={x} position={[x, 0.55 + 0.18, 0.62]} material={SM.green}>
          <sphereGeometry args={[0.2 + (i % 2) * 0.05, 10, 8]} />
        </mesh>
      ))}
      <Cart x={A.cart.x} z={A.cart.z} width={A.cart.width} label="the cart" />
      <Sign position={[23.4, 2.6, A.narrows.back + 0.002]} text="DELIVERIES" w={1.1} h={0.28} fg="#efe9de" bg="#2f3b52" />

      {/* ---- Yard and service door ---- */}
      <Lamp position={[30, 4.6, -0.9]} cable={0.3} />
      <Backwall x0={27} x1={33.3} y0={-0.2} y1={10.8} z={LANE.z0 - 0.16} material={SM.brickPale} />
      <Box position={[30.15, 10.9, LANE.z0 - 0.04]} size={[6.3, 0.36, 0.56]} material={M.concreteDark} collide={false} />
      <Doorway x={A.door.x} floor={0} top={A.door.top} open={A.door.open} z0={LANE.z0} z1={LANE.z1} wallTop={10.8} material={SM.brickDark} label="the service door" />
      <Sign position={[A.door.x - 0.13, A.door.top + 0.35, -0.15]} rotation={[0, -Math.PI / 2, 0]} text="SERVICE" w={0.9} h={0.22} fg="#efe9de" bg="#2f3b52" />

      {/* ---- Inside: the corner, then the service corridor ---- */}
      <Block x0={A.corner.x0} x1={A.corner.x1} y0={0} y1={3.9} z0={LANE.z0} z1={A.corner.z1} material={M.concreteDark} label="the corner" />
      <Ceiling x0={A.door.x + 0.12} x1={44} y={3.9} z0={LANE.z0} z1={LANE.z1} thick={1.2} />
      {/* Solid upper facade above the indoor corridor */}
      <Backwall x0={A.door.x} x1={44} y0={-0.2} y1={10.8} z={LANE.z0 - 0.16} material={SM.plasterGreen} />
      <Lamp position={[38.5, 3.8, -0.4]} cable={0.05} />
      <Box position={[42.8, 1.1, -1.2]} size={[0.8, 2.2, 0.3]} material={M.steelDark} collide={false} />
    </group>
  );
}
