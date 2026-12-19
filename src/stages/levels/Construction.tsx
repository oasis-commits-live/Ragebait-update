import { SwingingLoad } from "@/components/Environment/Hazards";
import { Box, Cone, Lamp, Pallet, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { Hoist, TimedLoad } from "../mechanisms";
import { Backwall, Block, Ceiling, CrossPipe, Doorway, FloorMark, Ground, Rail, Sign, Skyline, Slab } from "../parts";

const DECK = 3.0;

/** Site layout. Ground level is 0; the scaffold walkway and the building slab are at DECK. */
export const SITE = {
  gate: { x: 2.0 },
  bricks: { x0: 3.2, x1: 4.2, z1: -0.25 },
  rebar: { x0: 3.8, x1: 5.6, z0: 0.3 },
  standards: [5.4, 7.2, 9.0],
  puncheon: { x: 8.1, z: -0.15 },
  transom: { x: 7.2, under: 3.05 },
  hoist: { x0: 10.6, x1: 13.2, stand: 10.9 },
  walk: { x0: 13.2, x1: 30.0, z0: -0.42, z1: 0.42 },
  drop: { x: 18.0, w: 1.2 },
  swing: { x: 24.2 },
  door: { x: 30.3, top: 2.95, open: [-0.45, 0.45] as [number, number] },
  building: { x0: 30.0, x1: 46.0 },
  /*
   * Inside: a forest of acrow props under a low formwork soffit (crouch, and
   * pick a side of each, the middle one included), a slab opening a concrete
   * bucket drops through on a quicker clock than the skip, then out onto an
   * edge walkway under two swinging loads that do not keep time with each
   * other, and in through a low opening to the next bay.
   */
  formwork: { x0: 31.6, x1: 38.4, clear: 3.25 },
  props: [
    { x: 32.2, z: -0.42 },
    { x: 33.4, z: 0.32 },
    { x: 35.6, z: 0.0 },
    { x: 37.4, z: 0.3 },
  ],
  bucket: { x: 41.8, w: 1.0 },
  edge: { door: 46.2, x1: 60.0 },
  swings: [
    { x: 50.0, length: 4.2 },
    { x: 54.8, length: 3.4 },
  ],
  bayB: { door: 60.3, x1: 66 },
} as const;
const S = SITE;

/** One scaffold lift: standards at the lane edges, ledgers along, a brace behind. */
function ScaffoldBay({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }) {
  return (
    <group>
      {[x0, x1].flatMap((x) =>
        [-0.75, 0.75].map((z) => (
          <Block key={`${x}${z}`} x0={x - 0.03} x1={x + 0.03} y0={y0} y1={y1} z0={z - 0.03} z1={z + 0.03} material={SM.scaffold} label="a scaffold standard" />
        )),
      )}
      {[-0.75, 0.75].map((z) => (
        <Tube key={z} a={[x0, y1 - 0.2, z]} b={[x1, y1 - 0.2, z]} r={0.03} material={SM.scaffold} />
      ))}
      <Tube a={[x0, y0 + 0.1, -0.78]} b={[x1, y1 - 0.2, -0.78]} r={0.025} material={SM.scaffold} />
    </group>
  );
}

/** STAGE 7 — gate, materials, scaffold, the hoist, the walkway under the crane, the building. */
export function Construction() {
  const wy = DECK;
  return (
    <group>
      <Ground x0={-40} x1={115} y={-0.002} z0={-80} z1={36} material={M.concreteDark} />
      <Skyline x0={-40} x1={115} z={-26} seed={23} tall={32} />
      <Slab x0={-0.5} x1={S.hoist.x1} top={0} z0={-1.6} z1={1.4} thick={0.4} material={M.concreteDark} />
      <Backwall x0={-0.5} x1={S.hoist.x0} y0={0} y1={2.6} z={-1.7} material={SM.plywood} />
      <Sign position={[1.0, 1.5, -1.53]} text="DANGER  CONSTRUCTION SITE" w={2.4} h={0.4} fg="#efe9de" bg="#b5301f" />

      {/* ---- Gate and materials ---- */}
      <Doorway x={S.gate.x} floor={0} top={3.6} open={[-0.8, 0.8]} z0={-1.6} z1={1.4} wallTop={3.8} material={SM.plywood} label="the site gate" />
      <Block x0={S.bricks.x0} x1={S.bricks.x1} y0={0.15} y1={1.0} z0={-1.2} z1={S.bricks.z1} material={SM.brick} label="a pallet of bricks" />
      <Pallet position={[(S.bricks.x0 + S.bricks.x1) / 2, 0, -0.72]} collide={false} />
      <Block x0={S.bricks.x0} x1={S.bricks.x1} y0={0} y1={0.15} z0={-1.2} z1={S.bricks.z1} material={M.woodDark} label="a pallet" />
      <Block x0={S.rebar.x0} x1={S.rebar.x1} y0={0} y1={0.36} z0={S.rebar.z0} z1={0.75} material={SM.rebar} label="a bundle of rebar" />
      <Cone position={[5.0, 0, 1.1]} collide={false} />

      {/* ---- Scaffold: standards both sides, a puncheon in the lane, a low transom ---- */}
      <ScaffoldBay x0={S.standards[0]} x1={S.standards[1]} y0={0} y1={6} />
      <ScaffoldBay x0={S.standards[1]} x1={S.standards[2]} y0={0} y1={6} />
      <Block x0={S.puncheon.x - 0.03} x1={S.puncheon.x + 0.03} y0={0} y1={6} z0={S.puncheon.z - 0.03} z1={S.puncheon.z + 0.03} material={SM.scaffoldYellow} label="a scaffold support" />
      <Box position={[S.puncheon.x, 0.02, S.puncheon.z]} size={[0.2, 0.04, 0.2]} material={M.woodDark} collide={false} />
      <CrossPipe x={S.transom.x} y={S.transom.under + 0.03} r={0.03} z0={-0.78} z1={0.78} material={SM.scaffold} label="a scaffold transom" />
      <Box position={[(S.standards[0] + S.standards[2]) / 2, 3.2, 0]} size={[S.standards[2] - S.standards[0], 0.06, 1.6]} material={SM.plywood} collide={false} />

      {/* ---- Hoist up to the walkway ---- */}
      <Hoist x0={S.hoist.x0} x1={S.hoist.x1} z0={-0.9} z1={0.9} y0={0} y1={wy} speed={0.45} calls={[
          { x: 10.0, y: 0 },
          // Up on the walkway too, for the way back down.
          { x: 13.8, y: wy },
        ]} label="the hoist deck">
        <FloorMark x={S.hoist.stand} y={0.004} w={0.5} d={1.4} />
      </Hoist>
      {[-1.0, 1.0].map((z) => (
        <Block key={z} x0={S.hoist.x0 - 0.12} x1={S.hoist.x0} y0={0} y1={wy + 3} z0={z - 0.06} z1={z + 0.06} material={SM.scaffoldYellow} label="the hoist mast" />
      ))}
      <Sign position={[S.hoist.x0 - 0.13, 2.4, -0.5]} rotation={[0, -Math.PI / 2, 0]} text="STAND ON YELLOW" w={0.9} h={0.2} />

      {/* ---- The walkway: boards, rails, a timed drop and the swinging load ---- */}
      <Slab x0={S.walk.x0} x1={S.walk.x1} top={wy} z0={S.walk.z0} z1={S.walk.z1} thick={0.08} material={SM.plywood} label="the walkway" />
      <Box position={[(S.walk.x0 + S.walk.x1) / 2, wy - 0.25, 0]} size={[S.walk.x1 - S.walk.x0, 0.06, 1.0]} material={SM.scaffold} collide={false} />
      {Array.from({ length: 10 }, (_, i) => S.walk.x0 + 0.4 + i * 1.8).map((x) =>
        [-0.5, 0.5].map((z) => <Tube key={`${x}${z}`} a={[x, 0, z]} b={[x, wy, z]} r={0.03} material={SM.scaffold} />),
      )}
      <Rail x0={S.walk.x0} x1={S.walk.x1} y={wy} z={-0.5} />
      <Rail x0={S.walk.x0} x1={S.walk.x1} y={wy} z={0.5} />
      <TimedLoad x={S.drop.x} size={[S.drop.w, 0.9, 1.2]} high={wy + 4.6} low={wy + 1.9} period={10} down={3.2} travel={1.6} warn={1.8} label="the crane skip" />
      <FloorMark x={S.drop.x} y={wy} w={S.drop.w} d={0.8} />
      <Box position={[S.swing.x, wy + 9.2, -1.2]} size={[12, 0.5, 0.5]} material={M.yellow} collide={false} />
      <SwingingLoad pivot={[S.swing.x, wy + 3.35 + 4.2, 0]} length={4.2} amplitude={0.26} floorY={wy} />
      <Lamp position={[21.0, wy + 4.2, -0.9]} cable={0.4} />

      {/* ---- Into the building ---- */}
      <Slab x0={S.building.x0} x1={S.building.x1} top={wy} z0={-1.6} z1={1.4} thick={0.35} material={M.concrete} />
      <Doorway x={S.door.x} floor={wy} top={S.door.top} open={S.door.open} z0={-1.6} z1={1.4} wallTop={3.4} material={SM.scaffold} label="the scaffold opening" />
      <Backwall x0={S.building.x0} x1={S.building.x1} y0={wy} y1={wy + 3.6} z={-1.75} material={M.block} />
      {[33.2, 36.6].map((x) => (
        <Block key={x} x0={x} x1={x + 0.4} y0={wy} y1={wy + 3.4} z0={-1.6} z1={-1.2} material={M.concrete} label="a column" />
      ))}
      {/* The floor above stops where the slab opening begins — solid collidable slab */}
      <Ceiling x0={S.building.x0} x1={39.4} y={wy + 3.4} z0={-1.6} z1={1.4} thick={0.9} material={M.concrete} label="the upper floor slab" />
      <Lamp position={[35, wy + 3.3, -0.4]} cable={0.1} />

      {/* ---- Formwork: props everywhere, a soffit solidly tied to the slab above ---- */}
      <Ceiling x0={S.formwork.x0} x1={S.formwork.x1} y={wy + S.formwork.clear} z0={-1.6} z1={1.4} thick={0.22} material={SM.plywood} label="the formwork soffit" />
      <mesh position={[(S.formwork.x0 + S.formwork.x1) / 2, wy + S.formwork.clear - 0.04, 1.403]} material={M.hazard}>
        <planeGeometry args={[S.formwork.x1 - S.formwork.x0, 0.08]} />
      </mesh>
      {S.props.map((p) => (
        <group key={p.x}>
          <Block x0={p.x - 0.04} x1={p.x + 0.04} y0={wy} y1={wy + S.formwork.clear} z0={p.z - 0.04} z1={p.z + 0.04} material={SM.scaffoldYellow} label="an acrow prop" />
          <Box position={[p.x, wy + 0.01, p.z]} size={[0.18, 0.02, 0.18]} material={M.steelDark} collide={false} />
        </group>
      ))}
      <Sign position={[S.formwork.x0 + 0.4, wy + 2.2, -1.57]} text="PROPS  DO NOT REMOVE" w={1.5} h={0.22} fg="#1c1c1c" bg="#e8b021" />

      {/* ---- The pour: a bucket through the slab opening ---- */}
      <TimedLoad x={S.bucket.x} size={[S.bucket.w, 1.0, 1.0]} high={wy + 4.7} low={wy + 1.8} period={7.5} phase={3} down={2.4} travel={1.4} warn={1.6} label="the concrete bucket" />
      <FloorMark x={S.bucket.x} y={wy} w={S.bucket.w} d={0.8} />
      <Ceiling x0={39.4} x1={S.building.x1} y={wy + 3.4} z0={-1.6} z1={-0.9} thick={0.9} material={M.concrete} label="the upper floor slab" />

      {/* ---- Out onto the edge walkway, under two loads ---- */}
      <Doorway x={S.edge.door} floor={wy} top={3.2} open={[-0.5, 0.5]} z0={-1.6} z1={1.4} wallTop={3.4} material={M.block} label="the slab edge opening" />
      <Slab x0={S.edge.door} x1={S.edge.x1} top={wy} z0={S.walk.z0} z1={S.walk.z1} thick={0.08} material={SM.plywood} label="the edge walkway" />
      <Box position={[(S.edge.door + S.edge.x1) / 2, wy - 0.25, 0]} size={[S.edge.x1 - S.edge.door, 0.06, 1.0]} material={SM.scaffold} collide={false} />
      {Array.from({ length: 8 }, (_, i) => S.edge.door + 0.5 + i * 1.8).map((x) =>
        [-0.5, 0.5].map((z) => <Tube key={`e${x}${z}`} a={[x, 0, z]} b={[x, wy, z]} r={0.03} material={SM.scaffold} />),
      )}
      <Rail x0={S.edge.door} x1={S.edge.x1} y={wy} z={-0.5} />
      <Rail x0={S.edge.door} x1={S.edge.x1} y={wy} z={0.5} />
      <Box position={[(S.swings[0].x + S.swings[1].x) / 2, wy + 9.2, -1.2]} size={[10, 0.5, 0.5]} material={M.yellow} collide={false} />
      {S.swings.map((w) => (
        <SwingingLoad key={w.x} pivot={[w.x, wy + 3.35 + w.length, 0]} length={w.length} amplitude={0.26} floorY={wy} />
      ))}
      <Lamp position={[52.4, wy + 4.2, -0.9]} cable={0.4} />

      {/* ---- Bay B: in through a low opening ---- */}
      <Slab x0={S.edge.x1} x1={S.bayB.x1} top={wy} z0={-1.6} z1={1.4} thick={0.35} material={M.concrete} />
      <Doorway x={S.bayB.door} floor={wy} top={2.95} open={[-0.45, 0.45]} z0={-1.6} z1={1.4} wallTop={3.4} material={SM.scaffold} label="the bay B opening" />
      <Backwall x0={S.edge.x1} x1={S.bayB.x1} y0={wy} y1={wy + 3.6} z={-1.75} material={M.block} />
      <Ceiling x0={S.edge.x1} x1={S.bayB.x1} y={wy + 3.4} z0={-1.6} z1={1.4} thick={0.9} material={M.concrete} label="the bay ceiling" />
      <Lamp position={[63, wy + 3.3, -0.4]} cable={0.1} />
    </group>
  );
}
