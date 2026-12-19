import { CylinderCollider, RigidBody } from "@react-three/rapier";
import {
  ConcreteRun,
  Cone,
  Crate,
  IBeam,
  Machine,
  Pallet,
  PipeRun,
  Railing,
  Stairs,
  Steam,
  Tube,
} from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { LooseCone } from "@/components/Environment/Props";
import { FLOOR, ROUTE } from "./route";

/** SECTION 1 — the loading bay from the key art, and the first beam over the pit. */
export function LoadingBay() {
  const { bay, beam1 } = ROUTE;
  const pipeY = 3.53;
  return (
    <group>
      <ConcreteRun x0={bay.x0} x1={bay.x1} top={bay.top} height={bay.top - FLOOR} />
      <IBeam x0={beam1.x0 - 0.3} x1={beam1.x1 + 0.3} y={beam1.y} width={beam1.width} />

      {/* Foreground ledge, crate and cone: bottom-left of the key art */}
      <ConcreteRun
        x0={-8.5}
        x1={1.2}
        top={-0.95}
        z0={1.75}
        z1={3.4}
        height={2.25}
        collide={false}
      />
      <Crate position={[-5.2, -0.95, 2.55]} size={1.15} rotationY={0.06} collide={false} />
      <Crate position={[-4.0, -0.95, 2.7]} size={0.8} rotationY={-0.1} collide={false} />

      {/* Props on the platform, kept clear of the walking lane */}
      <Crate position={[-5.4, 0, -0.85]} size={1.05} rotationY={0.04} />
      <Crate position={[-5.35, 1.05, -0.9]} size={0.75} rotationY={-0.14} />
      <Crate position={[-4.15, 0, -0.98]} size={0.7} rotationY={0.18} />
      <Cone position={[-2.7, 0, -1.0]} />
      <LooseCone position={[3.1, 0, 0.2]} rotationY={0.3} />
      <Pallet position={[2.6, 0, -0.98]} />
      <Crate position={[2.6, 0.16, -0.98]} size={0.6} rotationY={0.3} />
      <Cone position={[8.4, 0, 1.0]} />
      <Cone position={[8.4, 0, -1.0]} />

      {/* Low pipe: the first reason to lower your hands or crouch */}
      {/* Round collider matching the round pipe: no invisible corners to graze. */}
      <RigidBody
        type="fixed"
        colliders={false}
        position={[5.6, pipeY, -0.1]}
        rotation={[Math.PI / 2, 0, 0]}
        userData={{ label: "the low pipe" }}
      >
        <CylinderCollider args={[2.5, 0.18]} />
      </RigidBody>
      <Tube a={[5.6, pipeY, -2.6]} b={[5.6, pipeY, 2.4]} r={0.18} material={M.steel} />
      {[-1.2, 0.9].map((z) => (
        <group key={z}>
          <mesh position={[5.6, pipeY, z]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
            <cylinderGeometry args={[0.24, 0.24, 0.08, 16]} />
          </mesh>
          <Tube a={[5.6, pipeY + 0.2, z]} b={[5.6, 12, z]} r={0.025} material={M.steelDark} />
        </group>
      ))}
      <mesh position={[5.6, pipeY, -0.15]} rotation={[0, Math.PI / 2, 0]} material={M.hazard}>
        <cylinderGeometry args={[0.185, 0.185, 0.3, 16, 1, true]} />
      </mesh>

      {/* Railings at the pit edge */}
      <Railing
        points={[
          [6.4, 0],
          [7.8, 0],
          [9.1, 0],
        ]}
        z={-1.18}
      />

      {/* Pit below the first beam */}
      <PipeRun
        points={[
          [8.6, FLOOR + 0.6, -0.5],
          [13.2, FLOOR + 0.6, -0.5],
        ]}
        r={0.2}
      />
      <PipeRun
        points={[
          [8.6, FLOOR + 1.1, 0.5],
          [10.8, FLOOR + 1.1, 0.5],
          [10.8, FLOOR + 2.2, 0.5],
          [13.2, FLOOR + 2.2, 0.5],
        ]}
        r={0.12}
        material={M.rust}
      />
      <Machine position={[10.1, FLOOR, -1.6]} size={[1.4, 1.5, 0.9]} />
      <Steam position={[11.2, FLOOR, 0.1]} height={4} scale={1.8} />

      {/* Background concrete stair with yellow rails, right of the key art */}
      <group position={[0, 0, -3.3]}>
        <Stairs x0={3.8} y0={FLOOR + 3.2} y1={2.6} steps={7} run={0.42} z0={-0.7} z1={0.7} />
        <ConcreteRun x0={6.74} x1={9.8} top={2.6} height={0.7} z0={-0.9} z1={0.9} collide={false} />
        <mesh position={[8.6, 0.6, 0]} material={M.steel}>
          <boxGeometry args={[0.3, 4, 0.3]} />
        </mesh>
        <Railing
          points={[
            [3.8, 0],
            [6.74, 2.6],
            [9.6, 2.6],
          ]}
          z={0.75}
          collide={false}
        />
      </group>
    </group>
  );
}
