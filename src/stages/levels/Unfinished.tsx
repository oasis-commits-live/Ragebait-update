import { Box, Lamp, Stairs, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { CounterweightLift } from "../mechanisms";
import { Backwall, Block, Bumps, Ceiling, Doorway, Ground, Header, Sign, Skyline, Slab } from "../parts";

/** Underside of the roof slab over this floor; its top is the roof. */
const SOFFIT = 3.6;
const ROOF = 3.9;
/** The ground floor, through every hole: the yard outside is at the same height. */
const BELOW = -3.0;
const Z = { z0: -1.6, z1: 1.0 };

/**
 * The building the scaffold leads into. y = 0 is the slab the walkway arrives
 * on; the ground floor is at BELOW. The route crosses the floor, rides a
 * counterweighted shaft platform across the hoistway and climbs the site stair
 * to the roof door.
 */
export const SHELL = {
  columns: [
    { x0: 2.0, x1: 2.4, z0: -0.7, z1: -0.3 },
    { x0: 4.8, x1: 5.2, z0: 0.2, z1: 0.6 },
    { x0: 7.4, x1: 7.8, z0: -0.55, z1: -0.15 },
  ],
  door: { x: 11.4, lintel: 3.2, notch: 1.8, open: [-0.8, 0.6] as [number, number], prop: [-0.62, -0.52] as [number, number] },
  ply: { x0: 13.8, x1: 19.8, z0: -0.1 },
  /** Skip rails behind the lane, the skip's start and where its weight meets the cradle. */
  rail: { x0: 20.6, x1: 25.0, z: -0.8 },
  skip: 21.4,
  load: 24.3,
  shaft: { x0: 25.4, x1: 28.0 },
  stair: { x0: 29.4, steps: 23, run: 0.3 },
  /** The stairwell opens this far before the first step, so the pane can be raised for the climb. */
  well: 1.4,
  /** Headroom under the stair housing roof: a pane carried high up the stair stands about 3.6 above the feet. */
  housing: 4.2,
  /** A downstand beam on the roof landing, past the head of the stair, measured from the landing. */
  beam: { x: 38.8, clear: 3.0 },
  roofDoor: { x: 39.9, top: 3.2 },
  end: 40.5,
} as const;
const S = SHELL;

/** STAGE 8 — columns, a propped doorway, plywood over a hole, the counterweight shaft, the site stair. */
export function Unfinished() {
  const stairEnd = S.stair.x0 + S.stair.steps * S.stair.run;
  return (
    <group>
      {/* Just under the floor slab below, so the two surfaces never fight. */}
      <Ground x0={-48} x1={96} y={BELOW - 0.002} z0={-80} z1={36} material={M.concreteDark} />
      <Skyline x0={-48} x1={96} y0={BELOW} z={-26} seed={29} tall={42} />
      {/* The ground floor, seen through every hole, plus foundation skirt beneath */}
      <Slab x0={-0.5} x1={S.end} top={BELOW} z0={Z.z0} z1={Z.z1} thick={0.5} material={M.concreteDark} label="the floor below" />
      <Box position={[S.end / 2, BELOW - 2.6, (Z.z0 + Z.z1) / 2]} size={[S.end + 1, 4.4, Z.z1 - Z.z0 + 0.2]} material={M.blockDark} collide={false} cast={false} />
      <Backwall x0={-0.5} x1={S.end} y0={BELOW - 2} y1={ROOF + S.housing + 0.9} z={-1.75} material={M.block} />
      {[6, 12, 19].map((x) => (
        <Block key={x} x0={x} x1={x + 0.4} y0={BELOW} y1={0} z0={-1.2} z1={-0.8} material={M.concrete} label="a column" />
      ))}

      {/* ---- Slab and columns ---- */}
      <Slab x0={-0.5} x1={S.ply.x0} top={0} z0={Z.z0} z1={Z.z1} thick={0.3} material={M.concrete} label="the slab edge" />
      <Ceiling x0={-0.5} x1={S.stair.x0 - S.well} y={SOFFIT} z0={Z.z0} z1={Z.z1} thick={ROOF - SOFFIT} material={M.concrete} label="the slab above" />
      {S.columns.map((c, i) => (
        <group key={i}>
          <Block x0={c.x0} x1={c.x1} y0={0} y1={SOFFIT} z0={c.z0} z1={c.z1} material={M.concrete} label="a column" />
          <Tube a={[c.x0 - 0.02, 0.1, c.z1 + 0.02]} b={[c.x0 - 0.02, SOFFIT - 0.1, c.z1 + 0.02]} r={0.012} material={SM.rebar} />
        </group>
      ))}
      <Box position={[6.4, 0.002, 0.95]} size={[13, 0.004, 0.08]} material={M.hazard} collide={false} />
      <Lamp position={[6.4, SOFFIT, -0.6]} cable={0.4} />

      {/* ---- Propped doorway: wide low down, narrow up top, an acrow prop in it ---- */}
      <Block x0={S.door.x - 0.12} x1={S.door.x + 0.12} y0={0} y1={SOFFIT} z0={Z.z0} z1={S.door.open[0]} material={SM.brickPale} label="the half-built wall" />
      <Block x0={S.door.x - 0.12} x1={S.door.x + 0.12} y0={0} y1={SOFFIT} z0={S.door.open[1]} z1={Z.z1} material={SM.brickPale} label="the half-built wall" />
      <Block x0={S.door.x - 0.12} x1={S.door.x + 0.12} y0={S.door.notch} y1={SOFFIT} z0={0.0} z1={S.door.open[1]} material={SM.brickPale} label="the half-built wall" />
      <Block x0={S.door.x - 0.12} x1={S.door.x + 0.12} y0={S.door.lintel} y1={SOFFIT} z0={S.door.open[0]} z1={0.0} material={M.concreteDark} label="the lintel" />
      <Block x0={S.door.x - 0.05} x1={S.door.x + 0.05} y0={0} y1={S.door.lintel} z0={S.door.prop[0]} z1={S.door.prop[1]} material={M.orange} label="an acrow prop" />

      {/* ---- Temporary floor: plywood over the hole, the back half open ---- */}
      <Slab x0={S.ply.x0} x1={S.ply.x1} top={0} z0={S.ply.z0} z1={Z.z1} thick={0.04} material={SM.plywood} label="the plywood" />
      <Bumps x0={S.ply.x0 + 0.3} x1={S.ply.x1 - 0.3} top={0} count={5} seed={61} max={0.045} z0={S.ply.z0} z1={Z.z1} material={SM.plywood} />
      {[14.4, 15.8, 17.2, 18.6].map((x) => (
        <Box key={x} position={[x, -0.15, -0.3]} size={[0.12, 0.25, 2.6]} material={M.woodDark} collide={false} />
      ))}
      <Box position={[(S.ply.x0 + S.ply.x1) / 2, 0.002, S.ply.z0 + 0.03]} size={[S.ply.x1 - S.ply.x0, 0.004, 0.06]} material={M.hazard} collide={false} />
      <Sign position={[16.8, 1.4, -1.58]} text="HOLE  KEEP TO BOARDS" w={1.8} h={0.3} fg="#efe9de" bg="#b5301f" />

      {/* ---- The landing, the skip rails and the counterweight shaft ---- */}
      <Slab x0={S.ply.x1} x1={S.shaft.x0} top={0} z0={Z.z0} z1={Z.z1} thick={0.3} material={M.concrete} label="the slab edge" />
      <CounterweightLift
        // Flush with both landings: any gap would let the worker's footing ray fall through.
        x0={S.shaft.x0}
        x1={S.shaft.x1}
        y0={BELOW}
        y1={0}
        rail={S.rail}
        skip={S.skip}
        load={S.load}
        label="the shaft platform"
      />
      <Sign position={[22.6, 1.45, -1.58]} text="COUNTERWEIGHT  MIN 150 KG ON CRADLE" w={2.6} h={0.28} fg="#14161c" bg="#e9b63a" />
      <Sign position={[24.6, 0.9, -1.58]} text="CRADLE" w={0.8} h={0.2} fg="#efe9de" bg="#2f3b52" />
      {[S.shaft.x0, S.shaft.x1].map((x) => (
        <Box key={x} position={[x, 0.004, 0]} size={[0.08, 0.008, 1.8]} material={M.hazard} collide={false} />
      ))}
      <Block x0={S.shaft.x0} x1={S.shaft.x1} y0={BELOW} y1={SOFFIT} z0={Z.z0} z1={-0.92} material={M.block} label="the shaft wall" />
      {[S.shaft.x0 - 0.1, S.shaft.x1].map((x) => (
        <Block key={x} x0={x} x1={x + 0.1} y0={0} y1={SOFFIT} z0={-0.92} z1={-0.82} material={SM.scaffoldYellow} label="the shaft guide" />
      ))}
      <Lamp position={[26.7, SOFFIT, -0.5]} cable={0.2} />

      {/* ---- Site stair up to the roof, a beam at its head ---- */}
      <Slab x0={S.shaft.x1} x1={S.stair.x0} top={0} z0={Z.z0} z1={Z.z1} thick={0.3} material={M.concrete} label="the slab edge" />
      <Stairs x0={S.stair.x0} y0={0} y1={ROOF} steps={S.stair.steps} run={S.stair.run} z0={-0.9} z1={0.9} base={BELOW} />
      <Tube a={[S.stair.x0, 1.0, 0.95]} b={[stairEnd, ROOF + 1.0, 0.95]} r={0.03} material={SM.scaffoldYellow} />
      <Slab x0={stairEnd} x1={S.end} top={ROOF} z0={Z.z0} z1={Z.z1} thick={ROOF - BELOW} material={M.concrete} label="the roof landing" />
      <Header x={S.beam.x} y={ROOF + S.beam.clear} w={0.45} h={S.housing - S.beam.clear} z0={Z.z0} z1={Z.z1} material={M.concrete} label="a downstand beam" />
      {/* The stair housing: walls and a thick roof over the stairwell */}
      <Ceiling x0={S.stair.x0 - S.well} x1={S.end} y={ROOF + S.housing} z0={Z.z0} z1={Z.z1} thick={0.85} material={M.concrete} />
      <Block x0={S.stair.x0 - S.well - 0.2} x1={S.stair.x0 - S.well} y0={ROOF} y1={ROOF + S.housing + 0.85} z0={Z.z0} z1={Z.z1} material={M.blockDark} label="the stair housing" />
      <Doorway x={S.roofDoor.x} floor={ROOF} top={S.roofDoor.top} open={[-0.6, 0.6]} z0={Z.z0} z1={Z.z1} wallTop={S.housing} material={M.blockDark} label="the roof door" />
      <Sign position={[S.roofDoor.x - 0.13, ROOF + S.roofDoor.top + 0.25, 0]} rotation={[0, -Math.PI / 2, 0]} text="ROOF ACCESS" w={1.0} h={0.22} fg="#efe9de" bg="#2f6e3a" />
      <Lamp position={[33.4, ROOF + S.housing - 0.1, -0.5]} cable={0.1} />
      <Lamp position={[37.4, ROOF + S.housing - 0.1, -0.5]} cable={0.1} />
    </group>
  );
}
