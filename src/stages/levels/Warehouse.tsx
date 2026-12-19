import { Box, ConcreteRun, Crate, Lamp, Pallet, Rack } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { rng } from "@/components/Environment/textures";
import { HallBackdrop } from "@/levels/HallBackdrop";
import { LoadingBay } from "@/levels/LoadingBay";
import { FLOOR } from "@/levels/route";
import { SM } from "../materials";
import { BayPallet } from "../mechanisms";
import { Block, Doorway, FloorMark, Header, Sign, Slab } from "../parts";

/** Pallet bay at floor level in the back racking, and the pallet left sticking out of it. */
const BAY = { x0: -21.6, x1: -20.0, face: -0.45, back: -1.45 };

/**
 * Racking along one side of the lane, its aisle face at depth `face`. Every
 * deck, upright, shelf and box is solid. The camera side (`face` > 0) keeps
 * only the floor deck, the uprights and a top shelf so the pane stays in view.
 */
function RackRun({
  x0,
  x1,
  face,
  depth = 0.95,
  tall = 4.4,
  gap,
  seed = 1,
}: {
  x0: number;
  x1: number;
  face: number;
  depth?: number;
  tall?: number;
  /** A floor-level bay left open (x0, x1). */
  gap?: [number, number];
  seed?: number;
}) {
  const side = Math.sign(face);
  const back = face + side * depth;
  const z0 = Math.min(face, back);
  const z1 = Math.max(face, back);
  const front = side > 0;
  const bays = Math.max(1, Math.round((x1 - x0) / 1.8));
  // Uprights frame an open bay instead of standing in it.
  const posts = Array.from({ length: bays + 1 }, (_, i) => x0 + ((x1 - x0) * i) / bays)
    .filter((x) => !gap || x < gap[0] - 0.3 || x > gap[1] + 0.3)
    .concat(gap ? [gap[0] - 0.06, gap[1] + 0.06] : [])
    .sort((a, b) => a - b);
  // Near the camera only the floor deck, thin uprights and solid end panels
  // remain, so the worker stays in view; the far side is full racking.
  const shelves = front ? [] : [1.6, 3.0, tall - 0.5];
  const decks: [number, number][] = gap
    ? [
        [x0, gap[0]],
        [gap[1], x1],
      ]
    : [[x0, x1]];
  const r = rng(seed);
  const boxes = shelves.flatMap((y, l) =>
    posts.slice(0, -1).flatMap((px, i) => {
      const w = posts[i + 1] - px;
      if (front && l === 0) return [];
      return r() > 0.25
        ? [
            {
              x: px + w * (0.3 + r() * 0.4),
              y: y + 0.08,
              w: 0.5 + r() * 0.5,
              h: 0.4 + r() * 0.6,
              key: `${l}-${i}`,
              m: r() > 0.5 ? M.cardboard : M.wood,
            },
          ]
        : [];
    }),
  );
  return (
    <group>
      {decks
        .filter(([a, b]) => b - a > 0.05)
        .map(([a, b]) => (
          <Block key={a} x0={a} x1={b} y0={0} y1={0.42} z0={z0} z1={z1} material={M.blueSteel} label="the racking" />
        ))}
      {front &&
        [x0, x1].map((x) => (
          <Block
            key={`end${x}`}
            x0={x - 0.04}
            x1={x + 0.04}
            y0={0}
            y1={tall}
            z0={z0}
            z1={z1}
            material={SM.corrugated}
            label="the rack end panel"
          />
        ))}
      {posts.map((x) => (
        <group key={x}>
          {(front ? [face] : [face, back - side * 0.08]).map((z) => (
            <Block
              key={z}
              x0={x - 0.05}
              x1={x + 0.05}
              y0={0}
              y1={tall}
              z0={Math.min(z, z + side * 0.08)}
              z1={Math.max(z, z + side * 0.08)}
              material={M.blueSteel}
              label="a racking upright"
            />
          ))}
        </group>
      ))}
      {shelves.map((y) => (
        <Block key={y} x0={x0} x1={x1} y0={y} y1={y + 0.08} z0={z0} z1={z1} material={SM.scaffoldYellow} label="a racking shelf" />
      ))}
      {boxes.map((b) => (
        <Box
          key={b.key}
          position={[b.x, b.y + b.h / 2, (z0 + z1) / 2]}
          size={[b.w, b.h, depth - 0.2]}
          material={b.m}
          label="a box on the racking"
        />
      ))}
    </group>
  );
}

/** STAGE 1 — aisle four, the narrow gap, the pallet bay, the stacks, the dock door, the loading floor. */
export function Warehouse() {
  return (
    <group>
      <HallBackdrop />
      <ConcreteRun x0={-34.5} x1={-6.5} top={0} height={-FLOOR} />
      {/* The bay's floor runs back under the rack */}
      <Slab x0={BAY.x0 - 0.2} x1={BAY.x1 + 0.2} top={0} z0={-1.7} z1={-1.3} thick={0.3} material={M.block} />
      {[-33, -27.5, -22, -16.5, -11].map((x, i) => (
        <Rack key={x} x={x} z={-3.4} width={4.6} levels={4} seed={11 + i} y0={FLOOR} />
      ))}
      {[-31.5, -25.8, -20.2, -14.4, -8.6].map((x) => (
        <Lamp key={x} position={[x, 6.2, -0.4]} cable={1.0} />
      ))}

      {/* ---- Aisle four: wide, easy, for now ---- */}
      <Sign position={[-31.4, 3.6, -1.32]} text="AISLE 4" w={1.2} h={0.32} />
      <Crate position={[-32.4, 0, -1.0]} size={0.8} rotationY={0.1} />
      <Crate position={[-30.6, 0, 1.0]} size={0.6} rotationY={-0.2} />
      <Pallet position={[-29.4, 0, -0.95]} />
      <Crate position={[-29.4, 0.16, -0.95]} size={0.7} rotationY={0.3} />

      {/* ---- Narrow gap between the racks, a racking beam overhead at each end ---- */}
      <RackRun x0={-28.0} x1={-24.4} face={-0.32} seed={3} />
      <RackRun x0={-28.0} x1={-24.4} face={0.32} seed={4} />
      <Header x={-27.95} y={3.3} w={0.12} h={0.18} z0={-1.3} z1={1.3} material={M.blueSteel} label="the racking beam" />
      <Header x={-24.45} y={3.3} w={0.12} h={0.18} z0={-1.3} z1={1.3} material={M.blueSteel} label="the racking beam" />

      {/* ---- Pallet bay: a loaded pallet on its roller lane, half out in the aisle ---- */}
      <RackRun x0={-24.4} x1={-18.6} face={BAY.face} depth={1.0} gap={[BAY.x0, BAY.x1]} seed={5} />
      <Block x0={BAY.x0} x1={BAY.x1} y0={0} y1={1.4} z0={BAY.back - 0.12} z1={BAY.back} material={M.steelDark} label="the back of the pallet bay" />
      <Block x0={-24.4} x1={-18.6} y0={0} y1={0.42} z0={0.85} z1={1.3} material={M.blueSteel} label="the racking" />
      <BayPallet x={(BAY.x0 + BAY.x1) / 2} z={-0.2} clear={BAY.face} />
      <FloorMark x={(BAY.x0 + BAY.x1) / 2} y={0} z={BAY.face} w={BAY.x1 - BAY.x0} d={0.06} />
      <FloorMark x={BAY.x0 + 0.03} y={0} z={(BAY.face + BAY.back) / 2} w={0.06} d={1.0} />
      <FloorMark x={BAY.x1 - 0.03} y={0} z={(BAY.face + BAY.back) / 2} w={0.06} d={1.0} />
      <Sign position={[(BAY.x0 + BAY.x1) / 2, 1.42, BAY.face - 0.02]} text="BAY 4-07" w={0.9} h={0.22} />

      {/* ---- Second gap, straight after: the pane has to be lined up before it ---- */}
      <RackRun x0={-18.6} x1={-15.0} face={-0.35} seed={7} />
      <RackRun x0={-18.6} x1={-15.0} face={0.35} seed={8} />

      {/* ---- Stacks: tall on the far side, low on the near ---- */}
      <Pallet position={[-14.0, 0, -0.7]} collide={false} />
      <Block x0={-14.6} x1={-13.4} y0={0} y1={1.75} z0={-1.3} z1={-0.05} material={M.cardboard} label="a stack of boxes" />
      <Box position={[-14.0, 1.9, -0.75]} size={[0.8, 0.3, 0.7]} material={M.wood} collide={false} />
      <Pallet position={[-11.6, 0, 0.7]} collide={false} />
      <Block x0={-12.2} x1={-11.0} y0={0} y1={0.45} z0={0.05} z1={1.3} material={M.woodDark} label="a low stack of pallets" />

      {/* ---- Dock door, half blocked by a shelf unit someone leant against it ---- */}
      <Doorway x={-8.0} floor={0} top={3.2} sill={0.15} open={[-0.75, 0.15]} z0={-1.4} z1={1.3} wallTop={7.4} material={M.concreteDark} frontJamb={false} label="the dock door frame" />
      <Block x0={-8.22} x1={-7.78} y0={0} y1={2.5} z0={0.15} z1={1.3} material={SM.plywood} label="the leaning shelf unit" />
      <Box position={[-8.0, 2.7, 0.75]} size={[0.4, 0.4, 0.5]} material={M.cardboard} label="a box on the shelf unit" />
      <Sign position={[-8.0, 4.2, 1.32]} text="DOCK DOOR" w={1.3} h={0.3} />

      {/* ---- Chain hoist left hanging low just inside ---- */}
      <Block x0={-7.15} x1={-6.65} y0={2.95} y1={3.45} z0={-0.45} z1={0.45} material={M.yellow} label="the chain hoist" rounded={0.04} />
      <Box position={[-6.9, 5.3, 0]} size={[0.05, 3.7, 0.05]} material={M.steelDark} collide={false} />
      <Box position={[-6.9, 2.8, 0.2]} size={[0.06, 0.3, 0.06]} material={M.steelDark} collide={false} />

      <LoadingBay />
      {/* Landing at the far end opening seamlessly onto the loading bay */}
      <ConcreteRun x0={12.6} x1={16.6} top={0} height={-FLOOR} />
      <Box position={[16.1, 4.35, -0.05]} size={[0.32, 0.38, 2.9]} material={M.beamSteel} collide={false} />
      <Sign position={[16.1, 4.35, 1.42]} text="LOADING BAY" w={1.5} h={0.3} />
    </group>
  );
}
