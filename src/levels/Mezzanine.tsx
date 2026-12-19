import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { SwingingLoad } from "@/components/Environment/Hazards";
import {
  Box,
  ConcreteRun,
  Cone,
  Crate,
  IBeam,
  Machine,
  PipeRun,
  Railing,
  Stairs,
  Steam,
} from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { LooseBox } from "@/components/Environment/Props";
import { FLOOR, ROUTE } from "./route";

/**
 * The stairs up to the mezzanine and its low duct, and optionally the crane
 * gap beyond. The staircase stage builds it without the crane.
 */
export function Mezzanine({ crane = true }: { crane?: boolean }) {
  const { landing, stairs, upper, beam2, duct } = ROUTE;
  const stairsEnd = stairs.x0 + stairs.steps * stairs.run;
  // The duct catches a pane still tipped back from the stairs; the crane load
  // sits just below the top of one carried at rest: lower, tilt or crouch.
  const ductBottom = upper.top + duct.clearance;
  const loadY = beam2.y + 3.35;
  const cable = 4.2;
  return (
    <group>
      <ConcreteRun x0={landing.x0} x1={landing.x1} top={landing.top} height={landing.top - FLOOR} />
      <Stairs
        x0={stairs.x0}
        y0={landing.top}
        y1={stairs.top}
        steps={stairs.steps}
        run={stairs.run}
      />
      <ConcreteRun x0={upper.x0} x1={upper.x1} top={upper.top} height={upper.top - FLOOR} />
      {crane && (
        <IBeam x0={beam2.x0 - 0.3} x1={beam2.x1 + 0.3} y={beam2.y} width={beam2.width} />
      )}

      {/* Stair rails */}
      {[-1.08, 1.08].map((z) => (
        <Railing
          key={z}
          points={[
            [14.6, 0],
            [stairs.x0, 0],
            [stairsEnd, stairs.top],
            [stairsEnd + 1.1, stairs.top],
          ]}
          z={z}
        />
      ))}
      <Cone position={[13.4, 0, 1.0]} />
      <LooseBox position={[19.3, upper.top, 0.27]} rotationY={0.3} />
      <LooseBox position={[19.25, upper.top + 0.42, 0.3]} size={0.34} rotationY={-0.2} mass={2} />
      <Crate position={[13.2, 0, -0.95]} size={0.7} rotationY={0.2} />

      {/* Low duct over the mezzanine — deep collider prevents high-force glass pop-through */}
      <RigidBody
        type="fixed"
        colliders={false}
        position={[duct.x, ductBottom + 0.8, 0]}
        userData={{ label: "the low duct" }}
      >
        <CuboidCollider args={[duct.halfWidth, 0.8, 2.2]} />
      </RigidBody>
      <Box
        position={[duct.x, ductBottom + 0.32, -0.4]}
        size={[duct.halfWidth * 2, 0.64, 5.2]}
        material={M.steel}
        collide={false}
        rounded={0.03}
      />
      {/* Upper plenum casing and hanger rods tying the duct cleanly into the hall structure */}
      <Box
        position={[duct.x, ductBottom + 1.12, -0.4]}
        size={[duct.halfWidth * 1.6, 0.96, 4.8]}
        material={M.steelDark}
        collide={false}
      />
      {[-1.5, 1.1].map((z) => (
        <mesh key={`hang${z}`} position={[duct.x, ductBottom + 4.8, z]} material={M.steelDark}>
          <cylinderGeometry args={[0.035, 0.035, 7.6, 8]} />
        </mesh>
      ))}
      {[-1.6, -0.2, 1.2].map((z) => (
        <mesh key={z} position={[duct.x, ductBottom + 0.32, z]} material={M.steelDark}>
          <boxGeometry args={[0.86, 0.7, 0.06]} />
        </mesh>
      ))}
      <mesh
        position={[duct.x, ductBottom - 0.005, 0.2]}
        rotation={[Math.PI / 2, 0, 0]}
        material={M.hazard}
      >
        <planeGeometry args={[0.8, 0.5]} />
      </mesh>
      <Railing
        points={[
          [20.6, upper.top],
          [22.1, upper.top],
        ]}
        z={-1.18}
      />

      {crane && (
        <>
      {/* Crane: gantry rail, trolley and the swinging load over the gap */}
      <mesh position={[24.2, loadY + cable + 0.25, 0]} material={M.yellow} castShadow>
        <boxGeometry args={[9, 0.5, 0.5]} />
      </mesh>
      <mesh position={[24.2, loadY + cable + 0.02, 0]} material={M.steelDark}>
        <boxGeometry args={[0.8, 0.35, 0.8]} />
      </mesh>
      <SwingingLoad
        pivot={[24.2, loadY + cable, 0]}
        length={cable}
        amplitude={0.26}
        floorY={beam2.y}
      />

      {/* Pit below the crane gap */}
      <PipeRun
        points={[
          [21.6, FLOOR + 0.8, -0.3],
          [26.8, FLOOR + 0.8, -0.3],
        ]}
        r={0.22}
        material={M.rust}
      />
      <PipeRun
        points={[
          [23.4, FLOOR, 0.6],
          [23.4, FLOOR + 1.8, 0.6],
          [26.8, FLOOR + 1.8, 0.6],
        ]}
        r={0.12}
      />
      <Machine position={[24.9, FLOOR, -1.5]} size={[1.6, 1.3, 1]} />
      <Steam position={[23.0, FLOOR, -0.4]} height={5} scale={2} />
        </>
      )}
    </group>
  );
}
