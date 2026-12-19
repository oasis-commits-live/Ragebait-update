import { CuboidCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { propGroups } from "@/physics/collisionGroups";
import { M } from "./materials";

type V3 = [number, number, number];

/** A traffic cone that is actually loose: the worker kicks it, the pane bumps it. */
export function LooseCone({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  return (
    <RigidBody
      colliders={false}
      position={position}
      rotation={[0, rotationY, 0]}
      userData={{ label: "a loose traffic cone" }}
      linearDamping={0.3}
      angularDamping={0.6}
    >
      <CuboidCollider
        args={[0.21, 0.025, 0.21]}
        position={[0, 0.025, 0]}
        mass={1.2}
        friction={0.8}
        collisionGroups={propGroups}
      />
      <CylinderCollider
        args={[0.3, 0.12]}
        position={[0, 0.35, 0]}
        mass={0.8}
        friction={0.6}
        collisionGroups={propGroups}
      />
      <mesh position={[0, 0.025, 0]} material={M.orangeDark} castShadow receiveShadow>
        <boxGeometry args={[0.44, 0.05, 0.44]} />
      </mesh>
      <mesh position={[0, 0.36, 0]} material={M.orange} castShadow>
        <cylinderGeometry args={[0.03, 0.17, 0.64, 24]} />
      </mesh>
      <mesh position={[0, 0.3, 0]} material={M.white}>
        <cylinderGeometry args={[0.116, 0.134, 0.1, 24]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={M.white}>
        <cylinderGeometry args={[0.07, 0.087, 0.08, 24]} />
      </mesh>
    </RigidBody>
  );
}

/** A taped cardboard box. Light enough to shove, heavy enough to topple a stack. */
export function LooseBox({
  position,
  size = 0.42,
  rotationY = 0,
  mass = 3,
}: {
  position: V3;
  size?: number;
  rotationY?: number;
  mass?: number;
}) {
  const h = size / 2;
  return (
    <RigidBody
      colliders={false}
      position={position}
      rotation={[0, rotationY, 0]}
      userData={{ label: "a loose crate" }}
      linearDamping={0.2}
      angularDamping={0.4}
    >
      <CuboidCollider
        args={[h, h, h]}
        position={[0, h, 0]}
        mass={mass}
        friction={0.7}
        collisionGroups={propGroups}
      />
      <mesh position={[0, h, 0]} material={M.cardboard} castShadow receiveShadow>
        <boxGeometry args={[size, size, size]} />
      </mesh>
      <mesh position={[0, size + 0.002, 0]} material={M.woodFrame}>
        <boxGeometry args={[size * 1.002, 0.004, size * 0.18]} />
      </mesh>
      <mesh position={[0, h, h + 0.002]} material={M.white}>
        <planeGeometry args={[size * 0.42, size * 0.26]} />
      </mesh>
    </RigidBody>
  );
}
