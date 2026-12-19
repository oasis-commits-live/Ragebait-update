import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import {
  AdditiveBlending,
  CanvasTexture,
  MeshStandardMaterial,
  SpriteMaterial,
  type Group,
  type Material,
} from "three";
import { M } from "./materials";
import { SM } from "@/stages/materials";

/* Shared PBR materials crafted specifically for vehicles, street furniture, and characters. */
const AM = {
  rim: new MeshStandardMaterial({ color: "#b7c1cc", roughness: 0.34, metalness: 0.78 }),
  hub: new MeshStandardMaterial({ color: "#3d4450", roughness: 0.55, metalness: 0.6 }),
  chassis: new MeshStandardMaterial({ color: "#232832", roughness: 0.78, metalness: 0.35 }),
  headlight: new MeshStandardMaterial({
    color: "#fff4d6",
    emissive: "#ffe4a8",
    emissiveIntensity: 1.6,
    roughness: 0.15,
  }),
  taillight: new MeshStandardMaterial({
    color: "#c82620",
    emissive: "#ff2d1f",
    emissiveIntensity: 1.1,
    roughness: 0.2,
  }),
  indicator: new MeshStandardMaterial({
    color: "#e6921c",
    emissive: "#ff9b1a",
    emissiveIntensity: 0.65,
    roughness: 0.25,
  }),
  windshield: new MeshStandardMaterial({
    color: "#223447",
    roughness: 0.08,
    metalness: 0.45,
  }),
  grille: new MeshStandardMaterial({ color: "#191d24", roughness: 0.62, metalness: 0.55 }),
  trimAlu: new MeshStandardMaterial({ color: "#cfd6de", roughness: 0.32, metalness: 0.7 }),
  plate: new MeshStandardMaterial({ color: "#f0cb48", roughness: 0.55, metalness: 0.1 }),
  lampPost: new MeshStandardMaterial({ color: "#2b323d", roughness: 0.5, metalness: 0.68 }),
  lampLens: new MeshStandardMaterial({
    color: "#fff4d2",
    emissive: "#ffd586",
    emissiveIntensity: 2.8,
    roughness: 0.12,
  }),
  /* Security guard uniform & accessories */
  guardNavy: new MeshStandardMaterial({ color: "#1f2e48", roughness: 0.82 }),
  guardShirt: new MeshStandardMaterial({ color: "#4e6d94", roughness: 0.8 }),
  guardTie: new MeshStandardMaterial({ color: "#141d2e", roughness: 0.72 }),
  guardVisor: new MeshStandardMaterial({ color: "#14171e", roughness: 0.22, metalness: 0.35 }),
  guardBadge: new MeshStandardMaterial({ color: "#e5c158", roughness: 0.28, metalness: 0.85 }),
  guardLeather: new MeshStandardMaterial({ color: "#1c1c20", roughness: 0.45, metalness: 0.15 }),
  /* Pedestrian hair & shoes */
  hairDark: new MeshStandardMaterial({ color: "#2d241f", roughness: 0.88 }),
  hairBrown: new MeshStandardMaterial({ color: "#5c402c", roughness: 0.86 }),
  hairGrey: new MeshStandardMaterial({ color: "#8c929c", roughness: 0.85 }),
  shoe: new MeshStandardMaterial({ color: "#26282e", roughness: 0.78 }),
  shirtLight: new MeshStandardMaterial({ color: "#d8d4c8", roughness: 0.84 }),
  vestHiVis: new MeshStandardMaterial({ color: "#d9a722", roughness: 0.7 }),
};

function makeLampHaloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,228,166,0.95)");
  grad.addColorStop(0.35, "rgba(255,196,112,0.38)");
  grad.addColorStop(1, "rgba(255,168,76,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

const streetHaloMaterial = new SpriteMaterial({
  map: makeLampHaloTexture(),
  color: "#ffcf86",
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
  blending: AdditiveBlending,
});

/** Detailed wheel assembly: tyre, stepped metallic rim, hubcap and lug ring. */
export function Wheel({
  position,
  radius = 0.36,
  width = 0.24,
  axis = "z",
}: {
  position: [number, number, number];
  radius?: number;
  width?: number;
  axis?: "x" | "z";
}) {
  const rot: [number, number, number] = axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
  return (
    <group position={position} rotation={rot}>
      <mesh material={SM.tyre} castShadow>
        <cylinderGeometry args={[radius, radius, width, 20]} />
      </mesh>
      <mesh material={AM.rim}>
        <cylinderGeometry args={[radius * 0.6, radius * 0.6, width + 0.02, 16]} />
      </mesh>
      <mesh material={AM.hub}>
        <cylinderGeometry args={[radius * 0.26, radius * 0.26, width + 0.045, 12]} />
      </mesh>
    </group>
  );
}

/**
 * Detailed multi-part box delivery truck (visual only — callers keep exact physics colliders).
 * Coordinates match LoadingDock's ParkedTruck footprint: cargo center at (17.9, 2.0, -1.75),
 * cab center at (20.3, 1.45, -1.75), facing +X.
 */
export function DeliveryTruckVisual() {
  return (
    <group>
      {/* Steel chassis rails & underbody */}
      <mesh position={[18.85, 0.56, -1.75]} material={AM.chassis} castShadow>
        <boxGeometry args={[4.7, 0.24, 1.6]} />
      </mesh>
      {/* Fuel tank & exhaust stack */}
      <mesh position={[19.15, 0.62, -0.78]} rotation={[0, 0, Math.PI / 2]} material={AM.rim}>
        <cylinderGeometry args={[0.16, 0.16, 0.72, 12]} />
      </mesh>
      <mesh position={[19.45, 2.1, -0.72]} material={AM.trimAlu}>
        <cylinderGeometry args={[0.045, 0.045, 2.5, 10]} />
      </mesh>

      {/* Corrugated insulated cargo box */}
      <RoundedBox
        args={[3.0, 2.92, 2.28]}
        radius={0.05}
        smoothness={2}
        position={[17.9, 2.04, -1.75]}
        material={SM.truckWhite}
        castShadow
        receiveShadow
      />
      {/* Aluminium corner extrusions & lower rub rail */}
      {[16.41, 19.39].map((x) => (
        <mesh key={`cr${x}`} position={[x, 2.04, -0.605]} material={AM.trimAlu}>
          <boxGeometry args={[0.07, 2.9, 0.04]} />
        </mesh>
      ))}
      {[0.66, 3.46].map((y) => (
        <mesh key={`hr${y}`} position={[17.9, y, -0.605]} material={AM.trimAlu}>
          <boxGeometry args={[3.0, 0.08, 0.04]} />
        </mesh>
      ))}
      {/* Cargo side ribs & subtle livery stripe */}
      {[-1.1, -0.55, 0, 0.55, 1.1].map((dx) => (
        <mesh key={`rib${dx}`} position={[17.9 + dx, 2.04, -0.6]} material={AM.trimAlu}>
          <boxGeometry args={[0.04, 2.74, 0.025]} />
        </mesh>
      ))}
      <mesh position={[17.9, 1.48, -0.598]} material={SM.truckRed}>
        <boxGeometry args={[2.92, 0.28, 0.015]} />
      </mesh>
      {/* Rear ICC bumper & taillights */}
      <mesh position={[16.34, 0.62, -1.75]} material={AM.chassis}>
        <boxGeometry args={[0.14, 0.16, 2.2]} />
      </mesh>
      {[-0.9, -2.6].map((z) => (
        <mesh key={`tl${z}`} position={[16.39, 0.86, z]} material={AM.taillight}>
          <boxGeometry args={[0.04, 0.14, 0.24]} />
        </mesh>
      ))}

      {/* Red cab body + sloped upper roofline + aerodynamic roof fairing */}
      <RoundedBox
        args={[1.76, 2.18, 2.24]}
        radius={0.09}
        smoothness={3}
        position={[20.3, 1.5, -1.75]}
        material={SM.truckRed}
        castShadow
        receiveShadow
      />
      {/* Flush aerodynamic cab roof fairing & amber clearance markers */}
      <RoundedBox
        args={[1.15, 0.36, 2.08]}
        radius={0.08}
        smoothness={2}
        position={[19.92, 2.72, -1.75]}
        material={SM.truckRed}
        castShadow
      />
      <RoundedBox
        args={[0.58, 0.56, 2.04]}
        radius={0.07}
        smoothness={2}
        position={[19.66, 3.0, -1.75]}
        material={SM.truckWhite}
        castShadow
      />
      {[-2.35, -1.75, -1.15].map((z) => (
        <mesh key={`cl${z}`} position={[20.52, 2.62, z]} material={AM.indicator}>
          <boxGeometry args={[0.08, 0.06, 0.12]} />
        </mesh>
      ))}
      {/* Front windshield & cab side windows */}
      <mesh position={[21.18, 1.98, -1.75]} rotation={[0, 0, -0.06]} material={AM.windshield}>
        <boxGeometry args={[0.05, 0.72, 1.96]} />
      </mesh>
      {[-0.62, -2.88].map((z) => (
        <group key={`win${z}`}>
          <mesh position={[20.52, 1.96, z]} material={AM.windshield}>
            <boxGeometry args={[0.92, 0.64, 0.04]} />
          </mesh>
          {/* Door seam, handle & recessed step */}
          <mesh position={[20.22, 1.38, z + (z > -1.75 ? 0.01 : -0.01)]} material={AM.chassis}>
            <boxGeometry args={[0.16, 0.05, 0.03]} />
          </mesh>
          <mesh position={[20.42, 0.62, z + (z > -1.75 ? 0.02 : -0.02)]} material={AM.chassis}>
            <boxGeometry args={[0.52, 0.14, 0.06]} />
          </mesh>
        </group>
      ))}
      {/* Radiator grille, steel front bumper, headlights & indicators */}
      <mesh position={[21.19, 1.15, -1.75]} material={AM.grille}>
        <boxGeometry args={[0.06, 0.56, 1.5]} />
      </mesh>
      {[1.0, 1.15, 1.3].map((y) => (
        <mesh key={`slat${y}`} position={[21.22, y, -1.75]} material={AM.trimAlu}>
          <boxGeometry args={[0.02, 0.03, 1.4]} />
        </mesh>
      ))}
      <RoundedBox
        args={[0.22, 0.28, 2.34]}
        radius={0.04}
        smoothness={2}
        position={[21.22, 0.64, -1.75]}
        material={AM.chassis}
        castShadow
      />
      <mesh position={[21.335, 0.64, -1.75]} material={AM.plate}>
        <boxGeometry args={[0.015, 0.11, 0.42]} />
      </mesh>
      {[-0.92, -2.58].map((z) => (
        <group key={`hl${z}`}>
          <mesh position={[21.21, 0.92, z]} material={AM.headlight}>
            <boxGeometry args={[0.05, 0.18, 0.28]} />
          </mesh>
          <mesh position={[21.21, 0.92, z + (z > -1.75 ? 0.2 : -0.2)]} material={AM.indicator}>
            <boxGeometry args={[0.05, 0.18, 0.1]} />
          </mesh>
        </group>
      ))}
      {/* Six detailed wheels + wheel arches */}
      {[16.9, 18.9, 20.5].map((x) => (
        <group key={`axle${x}`}>
          <Wheel position={[x, 0.45, -0.66]} radius={0.45} width={0.28} axis="z" />
          <Wheel position={[x, 0.45, -2.84]} radius={0.45} width={0.28} axis="z" />
        </group>
      ))}
    </group>
  );
}

/**
 * Detailed articulated semi-trailer backed up to the loading dock.
 * Matches LoadingDock's dock trailer bounds at [4.5, dockTop + 1.5, -2.9].
 */
export function DockTrailerVisual({ dockTop }: { dockTop: number }) {
  return (
    <group position={[4.5, dockTop, -2.9]}>
      {/* Main insulated trailer box */}
      <RoundedBox
        args={[8.6, 2.94, 2.38]}
        radius={0.05}
        smoothness={2}
        position={[0, 1.53, 0]}
        material={SM.truckWhite}
        castShadow
        receiveShadow
      />
      {/* Top & bottom aluminium extrusion rails */}
      {[0.1, 2.96].map((y) => (
        <mesh key={y} position={[0, y, 1.2]} material={AM.trimAlu}>
          <boxGeometry args={[8.62, 0.1, 0.05]} />
        </mesh>
      ))}
      {/* Blue livery band & vertical stiffening ribs */}
      <mesh position={[0, 1.24, 1.202]} material={SM.truckBlue}>
        <boxGeometry args={[8.48, 0.48, 0.02]} />
      </mesh>
      {[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((x) => (
        <mesh key={x} position={[x, 1.53, 1.198]} material={AM.trimAlu}>
          <boxGeometry args={[0.04, 2.76, 0.02]} />
        </mesh>
      ))}
      {/* Amber side marker lights */}
      {[-3.8, 0, 3.8].map((x) => (
        <mesh key={`mk${x}`} position={[x, 0.12, 1.23]} material={AM.indicator}>
          <boxGeometry args={[0.14, 0.06, 0.03]} />
        </mesh>
      ))}
      {/* Under-chassis beam, landing gear legs & tandem bogie wheels */}
      <mesh position={[0, -0.14, 0]} material={AM.chassis}>
        <boxGeometry args={[8.2, 0.24, 1.5]} />
      </mesh>
      {[-2.8, -2.2].map((x) => (
        <group key={`leg${x}`}>
          <mesh position={[x, -dockTop / 2, 0.8]} material={AM.chassis}>
            <boxGeometry args={[0.12, dockTop, 0.12]} />
          </mesh>
          <mesh position={[x, -dockTop + 0.04, 0.8]} material={AM.chassis}>
            <boxGeometry args={[0.3, 0.08, 0.3]} />
          </mesh>
        </group>
      ))}
      {[1.9, 3.1].map((x) => (
        <group key={`bog${x}`}>
          <Wheel position={[x, -dockTop + 0.48, 1.08]} radius={0.48} width={0.32} axis="z" />
          <Wheel position={[x, -dockTop + 0.48, -1.08]} radius={0.48} width={0.32} axis="z" />
        </group>
      ))}
    </group>
  );
}

/**
 * Detailed commercial delivery panel van.
 * Local space: grounded at y = 0, centered on X/Z, front nose toward -Z, rear doors at +Z.
 * Fits exactly within width = 2.0, height = 2.35, length = 4.8.
 */
export function DeliveryVanVisual({
  bodyMaterial = SM.truckWhite,
  reverseMaterial = M.bulb,
  width = 2.0,
  height = 2.35,
  length = 4.8,
  showRearDoorRight = true,
}: {
  bodyMaterial?: Material;
  reverseMaterial?: Material;
  width?: number;
  height?: number;
  length?: number;
  showRearDoorRight?: boolean;
}) {
  const hw = width / 2;
  const hl = length / 2;
  const cargoLen = length * 0.72;
  const noseLen = length * 0.28;
  return (
    <group>
      {/* Underbody chassis & side sills */}
      <mesh position={[0, 0.34, 0]} material={AM.chassis}>
        <boxGeometry args={[width * 0.86, 0.2, length * 0.88]} />
      </mesh>
      {/* Main cargo body */}
      <RoundedBox
        args={[width, height - 0.34, cargoLen]}
        radius={0.08}
        smoothness={3}
        position={[0, 0.32 + (height - 0.34) / 2, hl - cargoLen / 2]}
        material={bodyMaterial}
        castShadow
        receiveShadow
      />
      {/* Lower body protective moulding stripe on both sides */}
      {[-1, 1].map((sx) => (
        <group key={`side${sx}`}>
          <mesh position={[sx * (hw + 0.005), 0.62, 0.15]} material={AM.chassis}>
            <boxGeometry args={[0.025, 0.18, length * 0.76]} />
          </mesh>
          {/* Sliding door track & recessed handles */}
          <mesh position={[sx * (hw + 0.008), 1.3, 0.55]} material={AM.chassis}>
            <boxGeometry args={[0.02, 0.04, cargoLen * 0.55]} />
          </mesh>
          <mesh position={[sx * (hw + 0.015), 1.24, -0.5]} material={AM.chassis}>
            <boxGeometry args={[0.04, 0.05, 0.18]} />
          </mesh>
          {/* Side cab windows */}
          <mesh position={[sx * (hw + 0.006), 1.66, -hl + noseLen + 0.16]} material={AM.windshield}>
            <boxGeometry args={[0.03, 0.56, 0.88]} />
          </mesh>
          {/* Side wing mirrors */}
          <mesh position={[sx * (hw + 0.1), 1.54, -hl + noseLen - 0.1]} material={AM.chassis}>
            <boxGeometry args={[0.14, 0.22, 0.08]} />
          </mesh>
        </group>
      ))}
      {/* Sloped front hood & cab */}
      <RoundedBox
        args={[width * 0.98, 1.06, noseLen + 0.12]}
        radius={0.09}
        smoothness={3}
        position={[0, 0.86, -hl + noseLen / 2 + 0.04]}
        material={bodyMaterial}
        castShadow
      />
      {/* Raked windshield & roof rack bars */}
      <mesh
        position={[0, 1.72, -hl + noseLen * 0.72]}
        rotation={[0.36, 0, 0]}
        material={AM.windshield}
      >
        <boxGeometry args={[width * 0.88, 0.68, 0.05]} />
      </mesh>
      {[-0.4, 0.65, 1.65].map((z) => (
        <mesh key={`rk${z}`} position={[0, height + 0.04, z]} material={AM.chassis}>
          <boxGeometry args={[width * 0.84, 0.04, 0.05]} />
        </mesh>
      ))}
      {[-hw * 0.78, hw * 0.78].map((x) => (
        <mesh key={`rl${x}`} position={[x, height + 0.06, 0.62]} material={AM.chassis}>
          <boxGeometry args={[0.04, 0.05, cargoLen * 0.78]} />
        </mesh>
      ))}
      {/* Front grille, bumper, headlights & plate */}
      <mesh position={[0, 0.94, -hl - 0.01]} material={AM.grille}>
        <boxGeometry args={[width * 0.58, 0.34, 0.04]} />
      </mesh>
      <RoundedBox
        args={[width * 1.02, 0.24, 0.18]}
        radius={0.04}
        smoothness={2}
        position={[0, 0.46, -hl + 0.02]}
        material={AM.chassis}
      />
      {[-hw * 0.74, hw * 0.74].map((x) => (
        <mesh key={`fhl${x}`} position={[x, 0.94, -hl - 0.01]} material={AM.headlight}>
          <boxGeometry args={[0.26, 0.16, 0.05]} />
        </mesh>
      ))}
      {/* Rear doors seam, rear windows, taillights, reverse lamps & rear step bumper */}
      {showRearDoorRight && (
        <mesh position={[0, 1.32, hl + 0.008]} material={AM.chassis}>
          <boxGeometry args={[0.03, height - 0.55, 0.02]} />
        </mesh>
      )}
      {[-hw * 0.42, hw * 0.42].map((x) => (
        <mesh key={`rw${x}`} position={[x, 1.72, hl + 0.008]} material={AM.windshield}>
          <boxGeometry args={[width * 0.34, 0.48, 0.02]} />
        </mesh>
      ))}
      {[-hw * 0.82, hw * 0.82].map((x) => (
        <group key={`rlamp${x}`}>
          <mesh position={[x, 1.02, hl + 0.01]} material={AM.taillight}>
            <boxGeometry args={[0.16, 0.32, 0.04]} />
          </mesh>
          <mesh position={[x, 0.76, hl + 0.012]} material={reverseMaterial}>
            <boxGeometry args={[0.16, 0.12, 0.04]} />
          </mesh>
        </group>
      ))}
      <RoundedBox
        args={[width * 1.02, 0.2, 0.16]}
        radius={0.04}
        smoothness={2}
        position={[0, 0.44, hl - 0.01]}
        material={AM.chassis}
      />
      <mesh position={[0, 0.88, hl + 0.012]} material={AM.plate}>
        <boxGeometry args={[0.42, 0.11, 0.015]} />
      </mesh>
      {/* Four detailed wheels */}
      {[-1, 1].flatMap((sx) =>
        [-hl * 0.62, hl * 0.58].map((zz) => (
          <Wheel
            key={`vw${sx}${zz}`}
            position={[sx * (hw - 0.04), 0.34, zz]}
            radius={0.34}
            width={0.24}
            axis="x"
          />
        )),
      )}
    </group>
  );
}

/**
 * Architectural industrial street lamp with cast base, tapered column,
 * curved outreach arm, gusset brace, cobra-head luminaire and warm glow halo.
 */
export function DetailedStreetLamp({
  x,
  y = 0,
  z,
  height = 6.2,
  arm = 1.15,
  facing = 1,
}: {
  x: number;
  y?: number;
  z: number;
  height?: number;
  arm?: number;
  /** Direction of the luminaire outreach along X (+1 or -1). */
  facing?: 1 | -1;
}) {
  return (
    <group position={[x, y, z]}>
      {/* Grounded cast-iron plinth & flared collar */}
      <mesh position={[0, 0.12, 0]} material={AM.lampPost} castShadow>
        <cylinderGeometry args={[0.16, 0.21, 0.24, 8]} />
      </mesh>
      <mesh position={[0, 0.78, 0]} material={AM.lampPost} castShadow>
        <cylinderGeometry args={[0.11, 0.15, 1.1, 10]} />
      </mesh>
      {/* Service access door & collar ring */}
      <mesh position={[0, 0.72, 0.125]} material={AM.chassis}>
        <boxGeometry args={[0.09, 0.34, 0.025]} />
      </mesh>
      <mesh position={[0, 1.35, 0]} material={AM.trimAlu}>
        <cylinderGeometry args={[0.12, 0.12, 0.06, 12]} />
      </mesh>
      {/* Tapered main pole */}
      <mesh position={[0, 1.35 + (height - 1.35) / 2, 0]} material={AM.lampPost} castShadow>
        <cylinderGeometry args={[0.055, 0.095, height - 1.35, 12]} />
      </mesh>
      {/* Finial cap */}
      <mesh position={[0, height + 0.06, 0]} material={AM.lampPost}>
        <sphereGeometry args={[0.065, 10, 8]} />
      </mesh>
      {/* Outreach arm & triangular gusset brace */}
      <mesh
        position={[facing * (arm * 0.45), height + 0.06, 0]}
        rotation={[0, 0, facing * 0.16]}
        material={AM.lampPost}
      >
        <cylinderGeometry args={[0.036, 0.044, arm, 10]} />
      </mesh>
      <mesh
        position={[facing * (arm * 0.25), height - 0.18, 0]}
        rotation={[0, 0, facing * -0.78]}
        material={AM.lampPost}
      >
        <cylinderGeometry args={[0.022, 0.022, arm * 0.65, 8]} />
      </mesh>
      {/* Cobra-head luminaire housing, heatsink fins & glowing diffuser */}
      <group position={[facing * arm, height + 0.12, 0]}>
        <RoundedBox
          args={[0.58, 0.13, 0.28]}
          radius={0.045}
          smoothness={2}
          material={AM.lampPost}
          castShadow
        />
        <mesh position={[-facing * 0.12, 0.07, 0]} material={AM.trimAlu}>
          <boxGeometry args={[0.24, 0.03, 0.2]} />
        </mesh>
        <mesh position={[facing * 0.06, -0.068, 0]} material={AM.lampLens}>
          <boxGeometry args={[0.38, 0.04, 0.2]} />
        </mesh>
        <sprite position={[facing * 0.06, -0.22, 0]} scale={[2.6, 2.6, 1]} material={streetHaloMaterial} />
      </group>
    </group>
  );
}

/**
 * Articulated stylized Security Guard character matching worker.glb proportions (~1.82m tall).
 * Stands alert at security gates and goods-in checkpoints with gentle breathing & watchful head scan.
 */
export function SecurityGuard({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const head = useRef<Group>(null);
  const upper = useRef<Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.7) * 0.32;
      head.current.rotation.x = Math.sin(t * 0.35) * 0.05;
    }
    if (upper.current) {
      upper.current.position.y = 0.94 + Math.sin(t * 1.9) * 0.008;
    }
  });
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Grounded boots & navy trousers */}
      {[-0.1, 0.1].map((lx) => (
        <group key={`leg${lx}`} position={[lx, 0, 0]}>
          <RoundedBox
            args={[0.12, 0.11, 0.24]}
            radius={0.03}
            smoothness={2}
            position={[0, 0.055, 0.04]}
            material={AM.guardLeather}
            castShadow
          />
          <mesh position={[0, 0.48, 0]} material={AM.guardNavy} castShadow>
            <cylinderGeometry args={[0.078, 0.066, 0.78, 12]} />
          </mesh>
        </group>
      ))}
      {/* Pelvis & duty belt with silver buckle and radio */}
      <mesh position={[0, 0.9, 0]} material={AM.guardNavy} castShadow>
        <boxGeometry args={[0.34, 0.16, 0.2]} />
      </mesh>
      <mesh position={[0, 0.95, 0]} material={AM.guardLeather}>
        <boxGeometry args={[0.36, 0.06, 0.22]} />
      </mesh>
      <mesh position={[0, 0.95, 0.115]} material={AM.guardBadge}>
        <boxGeometry args={[0.07, 0.055, 0.02]} />
      </mesh>
      <mesh position={[0.19, 0.94, 0.02]} material={AM.guardLeather}>
        <boxGeometry args={[0.05, 0.14, 0.08]} />
      </mesh>
      <mesh position={[0.195, 1.07, 0.02]} material={AM.chassis}>
        <cylinderGeometry args={[0.008, 0.008, 0.16, 6]} />
      </mesh>

      {/* Breathing upper body: shirt, tie, badge, epaulettes, arms & head */}
      <group ref={upper} position={[0, 0.94, 0]}>
        <RoundedBox
          args={[0.38, 0.52, 0.22]}
          radius={0.06}
          smoothness={2}
          position={[0, 0.26, 0]}
          material={AM.guardShirt}
          castShadow
        />
        {/* Tie & collar */}
        <mesh position={[0, 0.34, 0.112]} material={AM.guardTie}>
          <boxGeometry args={[0.055, 0.34, 0.015]} />
        </mesh>
        {/* Brass breast badge */}
        <mesh position={[-0.1, 0.38, 0.116]} material={AM.guardBadge}>
          <cylinderGeometry args={[0.032, 0.032, 0.015, 6]} />
        </mesh>
        {/* Epaulettes & shoulder mic */}
        {[-0.18, 0.18].map((sx) => (
          <mesh key={`ep${sx}`} position={[sx, 0.51, 0]} material={AM.guardNavy}>
            <boxGeometry args={[0.1, 0.03, 0.14]} />
          </mesh>
        ))}
        <mesh position={[0.12, 0.44, 0.115]} material={AM.guardLeather}>
          <boxGeometry args={[0.055, 0.075, 0.035]} />
        </mesh>

        {/* Left arm relaxed with torch/flashlight */}
        <group position={[-0.24, 0.44, 0]} rotation={[0.14, 0, 0.08]}>
          <mesh position={[0, -0.15, 0]} material={AM.guardShirt} castShadow>
            <cylinderGeometry args={[0.058, 0.05, 0.3, 10]} />
          </mesh>
          <mesh position={[0, -0.38, 0.03]} rotation={[-0.2, 0, 0]} material={SM.skin} castShadow>
            <cylinderGeometry args={[0.044, 0.038, 0.24, 10]} />
          </mesh>
          <mesh position={[0, -0.51, 0.06]} material={SM.skin}>
            <sphereGeometry args={[0.046, 10, 8]} />
          </mesh>
          <mesh position={[0, -0.52, 0.14]} rotation={[Math.PI / 2, 0, 0]} material={AM.chassis}>
            <cylinderGeometry args={[0.022, 0.026, 0.22, 10]} />
          </mesh>
        </group>

        {/* Right arm resting with clipboard */}
        <group position={[0.24, 0.44, 0]} rotation={[-0.45, 0, -0.1]}>
          <mesh position={[0, -0.15, 0]} material={AM.guardShirt} castShadow>
            <cylinderGeometry args={[0.058, 0.05, 0.3, 10]} />
          </mesh>
          <mesh position={[0, -0.34, 0.1]} rotation={[-0.65, 0, 0]} material={SM.skin} castShadow>
            <cylinderGeometry args={[0.044, 0.038, 0.24, 10]} />
          </mesh>
          <mesh position={[-0.02, -0.4, 0.22]} material={SM.skin}>
            <sphereGeometry args={[0.046, 10, 8]} />
          </mesh>
          <mesh position={[-0.04, -0.36, 0.28]} rotation={[-0.7, 0.15, 0]} material={SM.clipboard}>
            <boxGeometry args={[0.2, 0.28, 0.02]} />
          </mesh>
          <mesh position={[-0.04, -0.35, 0.295]} rotation={[-0.7, 0.15, 0]} material={SM.paper}>
            <boxGeometry args={[0.16, 0.22, 0.008]} />
          </mesh>
        </group>

        {/* Neck + sculpted head + peaked security cap */}
        <mesh position={[0, 0.56, 0]} material={SM.skin}>
          <cylinderGeometry args={[0.055, 0.06, 0.09, 10]} />
        </mesh>
        <group ref={head} position={[0, 0.69, 0]}>
          <mesh material={SM.skin} castShadow>
            <sphereGeometry args={[0.118, 14, 12]} />
          </mesh>
          {/* Nose & ears */}
          <mesh position={[0, -0.01, 0.115]} material={SM.skin}>
            <sphereGeometry args={[0.024, 8, 6]} />
          </mesh>
          {[-0.112, 0.112].map((ex) => (
            <mesh key={`ear${ex}`} position={[ex, 0, 0]} material={SM.skin}>
              <sphereGeometry args={[0.024, 8, 6]} />
            </mesh>
          ))}
          {/* Peaked officer cap */}
          <mesh position={[0, 0.09, -0.01]} material={AM.guardNavy} castShadow>
            <cylinderGeometry args={[0.135, 0.116, 0.095, 14]} />
          </mesh>
          <mesh position={[0, 0.048, 0]} material={AM.guardBadge}>
            <cylinderGeometry args={[0.12, 0.12, 0.016, 14]} />
          </mesh>
          <mesh position={[0, 0.036, 0.11]} rotation={[0.16, 0, 0]} material={AM.guardVisor}>
            <boxGeometry args={[0.19, 0.022, 0.12]} />
          </mesh>
          <mesh position={[0, 0.095, 0.125]} material={AM.guardBadge}>
            <boxGeometry args={[0.036, 0.042, 0.016]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * Articulated multi-part pedestrian / worker / caretaker figure for Walkers in mechanisms.tsx.
 * Oriented facing +X in local space (matching Walkers's atan2(-dz, dx) rotation).
 * Child layout: [0]=legA, [1]=legB, [2]=armA, [3]=armB, [4]=bodyGroup so Walkers
 * can animate counter-swinging legs and arms smoothly without extra allocations.
 */
export function WalkerFigure({ coat, variant }: { coat: Material; variant: number }) {
  const hair = variant % 3 === 0 ? AM.hairDark : variant % 3 === 1 ? AM.hairBrown : AM.hairGrey;
  const hasCap = variant % 2 === 1;
  return (
    <>
      {/* [0] Left leg, [1] Right leg — pivot at hip (y = 0.88) */}
      {[0.095, -0.095].map((lz) => (
        <group key={`leg${lz}`} position={[0, 0.88, lz]}>
          <mesh position={[0, -0.4, 0]} material={SM.jeans} castShadow>
            <cylinderGeometry args={[0.072, 0.058, 0.78, 10]} />
          </mesh>
          <RoundedBox
            args={[0.22, 0.1, 0.11]}
            radius={0.025}
            smoothness={2}
            position={[0.035, -0.83, 0]}
            material={AM.shoe}
          />
        </group>
      ))}
      {/* [2] Left arm, [3] Right arm — pivot at shoulder (y = 1.44) */}
      {[0.23, -0.23].map((az) => (
        <group key={`arm${az}`} position={[0, 1.44, az]}>
          <mesh position={[0, -0.17, 0]} material={coat} castShadow>
            <cylinderGeometry args={[0.056, 0.048, 0.34, 10]} />
          </mesh>
          <mesh position={[0.015, -0.4, 0]} material={SM.skin}>
            <cylinderGeometry args={[0.044, 0.038, 0.18, 8]} />
          </mesh>
          <mesh position={[0.02, -0.51, 0]} material={SM.skin}>
            <sphereGeometry args={[0.044, 8, 6]} />
          </mesh>
        </group>
      ))}
      {/* [4] Torso, collar, belt, head & hair/cap */}
      <group>
        <RoundedBox
          args={[0.22, 0.56, 0.36]}
          radius={0.06}
          smoothness={2}
          position={[0, 1.2, 0]}
          material={coat}
          castShadow
        />
        <mesh position={[0, 0.93, 0]} material={AM.guardLeather}>
          <boxGeometry args={[0.23, 0.055, 0.37]} />
        </mesh>
        <mesh position={[0.02, 1.5, 0]} material={AM.shirtLight}>
          <cylinderGeometry args={[0.075, 0.09, 0.07, 10]} />
        </mesh>
        {variant % 4 === 2 && (
          <mesh position={[0, 1.24, 0]} material={AM.vestHiVis}>
            <boxGeometry args={[0.235, 0.32, 0.37]} />
          </mesh>
        )}
        <mesh position={[0, 1.57, 0]} material={SM.skin}>
          <cylinderGeometry args={[0.052, 0.056, 0.08, 10]} />
        </mesh>
        <mesh position={[0, 1.71, 0]} material={SM.skin} castShadow>
          <sphereGeometry args={[0.115, 14, 10]} />
        </mesh>
        {/* Nose facing +X */}
        <mesh position={[0.11, 1.7, 0]} material={SM.skin}>
          <sphereGeometry args={[0.022, 8, 6]} />
        </mesh>
        {/* Hair crown or work cap */}
        {hasCap ? (
          <>
            <mesh position={[-0.01, 1.78, 0]} material={AM.guardNavy}>
              <sphereGeometry args={[0.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            </mesh>
            <mesh position={[0.095, 1.755, 0]} rotation={[0, 0, -0.15]} material={AM.guardNavy}>
              <boxGeometry args={[0.12, 0.02, 0.16]} />
            </mesh>
          </>
        ) : (
          <mesh position={[-0.015, 1.75, 0]} material={hair}>
            <sphereGeometry args={[0.122, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          </mesh>
        )}
      </group>
    </>
  );
}
