import { Box, Crate, Lamp, Machine, Pallet, SteelColumn } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { MAZE_WALLS, MAZE_WALL_HEIGHT, type MazeWall } from "@/game/maze";
import { SM } from "../materials";
import { Backwall, Block, Ceiling, FloorMark, Sign, Slab } from "../parts";

const H = MAZE_WALL_HEIGHT;

/** Renders one maze wall/rack/partition with solid collider + crisp top coping cap for top-down clarity. */
function MazePartition({ w }: { w: MazeWall }) {
  const mat = w.kind === "rack" ? M.steel : w.kind === "partition" ? SM.brick : M.blockDark;
  const h = w.height ?? H;
  const cx = (w.x0 + w.x1) / 2;
  const cz = (w.z0 + w.z1) / 2;
  const sx = w.x1 - w.x0;
  const sz = w.z1 - w.z0;
  const capMat = w.kind === "rack" ? M.blueSteel : M.concreteDark;
  return (
    <group>
      <Block
        x0={w.x0}
        x1={w.x1}
        y0={0}
        y1={h}
        z0={w.z0}
        z1={w.z1}
        material={mat}
        label={w.label ?? "a maze wall"}
      />
      {/* Architectural top coping strip — makes corridors razor-sharp from the top-down view */}
      <Box
        position={[cx, h + 0.045, cz]}
        size={[sx + 0.04, 0.09, sz + 0.04]}
        material={capMat}
        collide={false}
      />
      {/* Subtle hazard kick-stripe along the base of interior dividers */}
      {w.kind !== "wall" && (
        <Box
          position={[cx, 0.14, cz]}
          size={[sx + 0.03, 0.12, sz + 0.03]}
          material={M.hazard}
          collide={false}
        />
      )}
    </group>
  );
}

/**
 * STAGE 3 — The Storage Maze (placed right before The Staircase).
 * Enters from Loading Dock Goods-In (x = 0), glides cinematically into an
 * overhead top-down view across the 26 m × 15.2 m enclosed warehouse maze,
 * and glides smoothly back to side view exiting directly into The Staircase (x = 38).
 */
export function StorageMaze() {
  return (
    <group>
      {/* Continuous enclosed warehouse floor + deep foundation skirt aligned to stage span */}
      <Slab x0={-1} x1={39} top={0} z0={-16.5} z1={16.5} thick={0.6} material={M.concrete} />
      <Box position={[19, -3.6, 0]} size={[38, 6.2, 33]} material={M.concreteDark} collide={false} />

      {/* Outer enclosing warehouse shell walls far around the arena so top-down view stays enclosed */}
      <Backwall x0={-1} x1={39} y0={-2} y1={10} z={-16.2} material={M.wallHall} />
      <Backwall x0={-1} x1={39} y0={-2} y1={10} z={16.2} material={M.wallHall} />
      {[0, 7, 14, 21, 28, 35].map((x) => (
        <group key={`col${x}`}>
          <SteelColumn x={x} z={-15.6} y0={0} height={10} material={M.steelDark} />
          <SteelColumn x={x} z={15.6} y0={0} height={10} material={M.steelDark} />
        </group>
      ))}

      {/* ---- Open entry corridor (x = 0..5.8) flowing seamlessly from Loading Dock Goods-In ---- */}
      <Block x0={0} x1={5.8} y0={0} y1={H} z0={-2.2} z1={-1.6} material={M.blockDark} label="the corridor wall" />
      {/* Low safety curb on the camera-facing (+Z) side so side-view entry is completely unobstructed */}
      <Block x0={0} x1={5.8} y0={0} y1={0.32} z0={1.6} z1={1.95} material={M.concreteDark} label="the corridor curb" />
      <FloorMark x={2.9} y={0.325} z={1.775} w={5.8} d={0.28} />
      {/* Open steel header beam over entry (no separating wall) */}
      <Box position={[0.4, 4.45, -0.2]} size={[0.32, 0.36, 4.0]} material={M.beamSteel} collide={false} />
      <Ceiling x0={0} x1={2.2} y={4.6} z0={-3.35} z1={1.65} thick={1.4} material={M.steelDark} label="the vestibule ceiling" />
      <Lamp position={[1.3, 4.4, -0.5]} cable={0.2} />
      <Sign position={[2.8, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} text="STORAGE MAZE  ·  W A S D" w={2.8} h={0.5} fg="#1c1c1c" bg="#e8b021" />
      <FloorMark x={5.4} y={0} z={0} w={0.35} d={3.0} />

      {/* ---- Maze perimeter + interior partitions (all solid & breakable-glass colliders) ---- */}
      {MAZE_WALLS.map((w) => (
        <MazePartition key={w.id} w={w} />
      ))}

      {/* Painted concrete aisle landmarks & directional floor stencils */}
      <Sign position={[8.0, 0.008, -2.6]} rotation={[-Math.PI / 2, 0, 0]} text="BAY A" w={1.6} h={0.44} fg="#efe9de" bg="#2f3b52" />
      <Sign position={[14.2, 0.008, -5.5]} rotation={[-Math.PI / 2, 0, 0]} text="BAY B  ->" w={1.9} h={0.44} fg="#efe9de" bg="#2f3b52" />
      <Sign position={[18.0, 0.008, 2.6]} rotation={[-Math.PI / 2, 0, 0]} text="BAY C" w={1.6} h={0.44} fg="#efe9de" bg="#2f3b52" />
      <Sign position={[25.8, 0.008, 2.3]} rotation={[-Math.PI / 2, 0, 0]} text="EXIT  ->" w={1.8} h={0.44} fg="#efe9de" bg="#2f6e3a" />
      <Sign position={[29.8, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} text="STAIRCASE  ->" w={2.2} h={0.44} fg="#efe9de" bg="#2f6e3a" />

      {/* Subtle safety floor stripes outlining the main maze floor */}
      <FloorMark x={19} y={0} z={-7.35} w={25.5} d={0.14} />
      <FloorMark x={19} y={0} z={7.35} w={25.5} d={0.14} />

      {/* Warm perimeter warehouse lamps mounted outside the maze walls (never occluding top-down view) */}
      {[8, 15, 22, 29].map((x) => (
        <group key={`ml${x}`}>
          <Lamp position={[x, 6.2, -9.2]} cable={2.4} glow={3.2} />
          <Lamp position={[x, 6.2, 9.2]} cable={2.4} glow={3.2} />
        </group>
      ))}

      {/* Rich industrial warehouse dressing surrounding the maze perimeter (visible in top-down framing) */}
      {[7.5, 12.5, 19.5, 26.5, 31.0].map((x, i) => (
        <group key={`north-prop${x}`}>
          <Pallet position={[x, 0, -10.4 - (i % 2) * 1.4]} collide={false} />
          <Crate position={[x, 0.16, -10.4 - (i % 2) * 1.4]} size={1.05} rotationY={i * 0.25} collide={false} />
          <Crate position={[x + 1.1, 0, -12.8]} size={1.25} rotationY={-0.15 * i} collide={false} />
        </group>
      ))}
      {[9.5, 16.5, 24.5, 30.5].map((x, i) => (
        <group key={`south-prop${x}`}>
          <Machine position={[x, 0, 10.6 + (i % 2) * 1.2]} size={[2.2, 1.7, 1.3]} />
          <Crate position={[x + 2.4, 0, 11.4]} size={1.15} rotationY={0.3 * i} collide={false} />
        </group>
      ))}

      {/* ---- Open exit corridor (x = 32.2..38) flowing directly into The Staircase ---- */}
      <Block x0={32.2} x1={38} y0={0} y1={H} z0={-2.2} z1={-1.6} material={M.blockDark} label="the exit corridor wall" />
      {/* Low safety curb on camera-facing (+Z) side so gliding back into side view stays unobstructed */}
      <Block x0={32.2} x1={38} y0={0} y1={0.32} z0={1.6} z1={1.95} material={M.concreteDark} label="the exit curb" />
      <FloorMark x={35.1} y={0.325} z={1.775} w={5.8} d={0.28} />
      <FloorMark x={32.6} y={0} z={0} w={0.35} d={3.0} />
      <Sign position={[35.0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} text="TO STAIRCASE  ->" w={2.4} h={0.44} fg="#efe9de" bg="#2f6e3a" />
      {/* Open overhead portal beam marking the entrance to the mezzanine stairs (no separating wall) */}
      <Box position={[37.6, 4.55, -0.2]} size={[0.32, 0.36, 4.0]} material={M.beamSteel} collide={false} />
      <Sign position={[37.42, 4.55, 0]} rotation={[0, -Math.PI / 2, 0]} text="STAIRCASE" w={1.3} h={0.28} fg="#efe9de" bg="#2f6e3a" />
      <Lamp position={[36.7, 4.6, -0.5]} cable={0.2} />
    </group>
  );
}
