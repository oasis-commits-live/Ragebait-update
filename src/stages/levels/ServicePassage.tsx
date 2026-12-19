import { Box, Lamp, Stairs, Tube } from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { SM } from "../materials";
import { FireDoor } from "../mechanisms";
import { Backwall, Block, Ceiling, CrossPipe, Doorway, FloorMark, Header, RunPipe, Sign, Slab } from "../parts";

const WALL = { z0: -1.0, z1: 1.0 };
const HIGH = 3.9;

/** Layout of the passage. Every clearance below is measured from the floor it stands on. */
export const PASSAGE = {
  plantDoor: { x: 2.0, top: 3.5 },
  pinch: { x: 4.0, open: [-0.25, 0.25] as [number, number] },
  low: { x0: 4.6, x1: 10.6, clear: 2.95, tray: -0.45, box: { x0: 7.4, x1: 8.4, z0: 0.3 } },
  doors: [
    { x: 12.6, open: [-0.7, -0.1] as [number, number] },
    { x: 16.6, open: [0.1, 0.7] as [number, number] },
  ],
  /** A pipe low enough to crouch under, then one on the floor the pane must clear. */
  overhead: { x: 19.4, under: 2.95, r: 0.14 },
  floorPipe: { x: 21.0, r: 0.12 },
  duct: { x0: 22.6, x1: 25.2, y0: 2.5, z1: -0.3 },
  cabinet: { x0: 22.8, x1: 24.6, h: 1.2, z0: 0.25 },
  /** A slot through a thick wall: low lintel, and the floor beyond it already a step up. */
  slot: { x0: 27.4, x1: 28.0, open: [-0.32, 0.32] as [number, number], clear: 2.88, step: 0.22 },
  /**
   * The slot's fire door and its release plates, one in the switch room and one
   * beyond for the way back. From the near plate the pane, carried ahead, is
   * just short of the slot: set it upright and low before pressing.
   */
  fireDoor: { x: 27.7, hold: 6, plates: [25.6, 29.6] },
  /*
   * Beyond the slot, all on its raised floor: a valve gallery (a steam pipe
   * low enough to need a crouch and a lowered pane, then a floor pipe that
   * needs it raised again, then a valve wheel and a pipe stack either side
   * of dead centre), a riser over a culvert (lift the pane for the steps,
   * stop on top, crouch and lower under the beam, down again), and a long
   * crawl under a low ceiling with a pinch door halfway along it.
   */
  valves: {
    overhead: { x: 32.4, under: 2.85, r: 0.12 },
    // Low enough to step over (his step is 0.3), high enough to catch a lowered pane.
    floor: { x: 35.0, r: 0.13 },
    wheel: { x0: 36.4, x1: 36.9, y0: 1.0, y1: 1.7, z1: -0.25 },
    stack: { x0: 37.5, x1: 37.9, h: 1.6, z0: 0.3 },
  },
  /**
   * Four 0.17 steps up from the raised floor, a flat top `flat` long, four
   * down. The beam stands far enough along the top that, with the pane lifted
   * for the steps, he reaches the top before its leading corner reaches the
   * beam: stop there, then crouch and lower.
   */
  riser: { x0: 39.0, steps: 4, top: 0.9, flat: 3.4, beam: { x: 42.6, w: 0.5, clear: 3.0 }, roof: 4.7 },
  crawl: { x0: 47.8, x1: 55.0, clear: 2.95, pinch: { x: 51.0, open: [-0.25, 0.25] as [number, number] } },
  exitDoor: { x: 59.4, top: 3.5 },
  end: 64,
} as const;
const P = PASSAGE;

/** A flickerless fluorescent fitting on the ceiling. */
function Tube4({ x, y }: { x: number; y: number }) {
  return (
    <group>
      <Box position={[x, y - 0.03, -0.2]} size={[1.2, 0.06, 0.16]} material={M.steelDark} collide={false} />
      <mesh position={[x, y - 0.07, -0.2]} material={M.bulb}>
        <boxGeometry args={[1.1, 0.03, 0.06]} />
      </mesh>
    </group>
  );
}

/** A cross wall with one opening; the passage walls either side of it are the lane edges. */
function CrossWall({ x, open, top = 3.5, floor = 0 }: { x: number; open: [number, number]; top?: number; floor?: number }) {
  return <Doorway x={x} floor={floor} top={top} open={open} z0={WALL.z0} z1={WALL.z1} wallTop={HIGH - floor} material={SM.plasterDark} label="the passage wall" />;
}

/** STAGE 6 — a pinch, a low run, offset doors, a pipe gallery, and the conduit slot. */
export function ServicePassage() {
  const slotEnd = P.slot.x1;
  const fl = P.slot.step;
  const R = P.riser;
  const riserX0 = R.x0;
  const riserTop0 = R.x0 + R.steps * 0.3;
  const riserTop1 = riserTop0 + R.flat;
  const riserEnd = riserTop1 + R.steps * 0.3;
  // The high ceiling runs on past the foot of the riser: coming down, the pane leads by two metres.
  const roofEnd = riserEnd + 1.4;
  return (
    <group>
      <Slab x0={-0.5} x1={slotEnd} top={0} z0={WALL.z0} z1={WALL.z1} thick={0.4} material={M.concreteDark} />
      <Slab x0={slotEnd} x1={P.end} top={P.slot.step} z0={WALL.z0} z1={WALL.z1} thick={0.6} material={M.concreteDark} />
      {/* Deep structural foundation plinth below the service tunnel so no floating bottom edge shows */}
      <Box position={[P.end / 2, -3.4, 0]} size={[P.end + 1, 6.0, WALL.z1 - WALL.z0 + 0.3]} material={M.concreteDark} collide={false} cast={false} />
      <Backwall x0={-0.5} x1={P.end} y0={-6.4} y1={P.riser.roof + 2.4} z={WALL.z0 - 0.15} material={SM.plasterGreen} />
      <Ceiling x0={-0.5} x1={P.low.x0} y={HIGH} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <Ceiling x0={P.low.x1} x1={P.slot.x0} y={HIGH} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <Ceiling x0={slotEnd} x1={riserX0 - 0.2} y={HIGH} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <Ceiling x0={roofEnd} x1={P.crawl.x0} y={HIGH} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <Ceiling x0={P.crawl.x1} x1={P.end} y={HIGH} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <RunPipe x0={-0.5} x1={riserX0 - 0.2} y={HIGH - 0.25} z={-0.85} r={0.07} material={SM.red} label="the sprinkler main" />
      <RunPipe x0={roofEnd} x1={P.end} y={HIGH - 0.25} z={-0.85} r={0.07} material={SM.red} label="the sprinkler main" />
      <RunPipe x0={-0.5} x1={P.end} y={0.18} z={-0.88} r={0.06} material={M.steel} collide={false} />

      {/* ---- Plant door and the pinch ---- */}
      <CrossWall x={P.plantDoor.x} open={[-0.6, 0.6]} top={P.plantDoor.top} />
      <Sign position={[P.plantDoor.x - 0.13, P.plantDoor.top + 0.2, -0.75]} rotation={[0, -Math.PI / 2, 0]} text="PLANT" w={0.5} h={0.16} />
      <CrossWall x={P.pinch.x} open={P.pinch.open} />
      <Tube4 x={3.0} y={HIGH} />

      {/* ---- The low run: crouch, keep crouching ---- */}
      <Ceiling x0={P.low.x0} x1={P.low.x1} y={P.low.clear} z0={WALL.z0} z1={WALL.z1} thick={HIGH + 1.4 - P.low.clear} material={SM.plasterDark} label="the low ceiling" />
      <mesh position={[(P.low.x0 + P.low.x1) / 2, P.low.clear + 0.05, WALL.z1 + 0.003]} material={M.hazard}>
        <planeGeometry args={[P.low.x1 - P.low.x0, 0.1]} />
      </mesh>
      <Block x0={P.low.x0} x1={P.low.x1} y0={2.35} y1={2.5} z0={WALL.z0} z1={P.low.tray} material={M.steel} label="a cable tray" />
      {[5.4, 6.6, 8.8, 9.8].map((x) => (
        <Tube key={x} a={[x, 2.42, -0.9]} b={[x, 2.42, P.low.tray]} r={0.025} material={SM.cable} />
      ))}
      <Block x0={P.low.box.x0} x1={P.low.box.x1} y0={0} y1={0.55} z0={P.low.box.z0} z1={WALL.z1} material={M.machine} label="a junction box" rounded={0.02} />
      <Lamp position={[7.6, P.low.clear, -0.6]} cable={0.02} />

      {/* ---- Offset doors ---- */}
      {P.doors.map((d) => (
        <CrossWall key={d.x} x={d.x} open={d.open} />
      ))}
      <Tube4 x={14.6} y={HIGH} />
      <Sign position={[P.doors[1].x - 0.13, 2.6, 0.4]} rotation={[0, -Math.PI / 2, 0]} text="THIS WAY" w={0.6} h={0.18} />

      {/* ---- Pipe gallery ---- */}
      <CrossPipe x={P.overhead.x} y={P.overhead.under + P.overhead.r} r={P.overhead.r} z0={WALL.z0} z1={WALL.z1} material={M.rust} label="a steam pipe" />
      <CrossPipe x={P.floorPipe.x} y={P.floorPipe.r + 0.01} r={P.floorPipe.r} z0={WALL.z0} z1={WALL.z1} material={M.blueSteel} label="a floor pipe" />
      <Block x0={P.duct.x0} x1={P.duct.x1} y0={P.duct.y0} y1={HIGH} z0={WALL.z0} z1={P.duct.z1} material={M.steel} label="the ductwork" />
      <Block x0={P.cabinet.x0} x1={P.cabinet.x1} y0={0} y1={P.cabinet.h} z0={P.cabinet.z0} z1={WALL.z1} material={M.machineDark} label="a switch cabinet" rounded={0.02} />
      <mesh position={[(P.cabinet.x0 + P.cabinet.x1) / 2, 0.8, P.cabinet.z0 - 0.003]} rotation={[0, Math.PI, 0]} material={M.tealGlow}>
        <planeGeometry args={[0.18, 0.06]} />
      </mesh>
      <Tube4 x={20.2} y={HIGH} />
      <Tube4 x={25.8} y={HIGH} />

      {/* ---- Conduit slot ---- */}
      <Block x0={P.slot.x0} x1={slotEnd} y0={0} y1={HIGH} z0={WALL.z0} z1={P.slot.open[0]} material={SM.plasterDark} label="the slot" />
      <Block x0={P.slot.x0} x1={slotEnd} y0={0} y1={HIGH} z0={P.slot.open[1]} z1={WALL.z1} material={SM.plasterDark} label="the slot" />
      <Block x0={P.slot.x0} x1={slotEnd} y0={P.slot.clear} y1={HIGH} z0={P.slot.open[0]} z1={P.slot.open[1]} material={SM.plasterDark} label="the slot lintel" />
      <mesh position={[(P.slot.x0 + slotEnd) / 2, P.slot.clear + 0.05, WALL.z1 + 0.003]} material={M.hazard}>
        <planeGeometry args={[slotEnd - P.slot.x0, 0.1]} />
      </mesh>
      <Sign position={[P.slot.x0 - 0.003, 3.2, 0]} rotation={[0, -Math.PI / 2, 0]} text="MIND THE STEP" w={0.9} h={0.2} />
      <FireDoor
        x={P.fireDoor.x}
        floor={0}
        z0={P.slot.open[0]}
        z1={P.slot.open[1]}
        clear={P.slot.clear}
        hold={P.fireDoor.hold}
        plates={[
          [P.fireDoor.plates[0], 0, 0],
          [P.fireDoor.plates[1], 0, P.slot.step],
        ]}
      />
      <FloorMark x={P.fireDoor.plates[0]} y={0} z={0.62} w={0.7} d={0.12} />
      <Sign position={[P.fireDoor.plates[0], 2.1, -0.98]} text="FIRE DOOR  RELEASE" w={1.1} h={0.2} fg="#efe9de" bg="#a8322a" />
      <mesh position={[slotEnd + 0.01, P.slot.step + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} material={M.hazard}>
        <planeGeometry args={[0.1, 1.9]} />
      </mesh>

      {/* ---- Valve gallery: low, then high, then dead centre ---- */}
      <Tube4 x={31.2} y={HIGH} />
      <CrossPipe x={P.valves.overhead.x} y={fl + P.valves.overhead.under + P.valves.overhead.r} r={P.valves.overhead.r} z0={WALL.z0} z1={WALL.z1} material={M.rust} label="a steam pipe" />
      <CrossPipe x={P.valves.floor.x} y={fl + P.valves.floor.r + 0.01} r={P.valves.floor.r} z0={WALL.z0} z1={WALL.z1} material={M.blueSteel} label="a floor pipe" />
      <Block x0={P.valves.wheel.x0} x1={P.valves.wheel.x1} y0={fl + P.valves.wheel.y0} y1={fl + P.valves.wheel.y1} z0={WALL.z0} z1={P.valves.wheel.z1} material={SM.red} label="a valve" rounded={0.04} />
      <mesh position={[(P.valves.wheel.x0 + P.valves.wheel.x1) / 2, fl + (P.valves.wheel.y0 + P.valves.wheel.y1) / 2, P.valves.wheel.z1 + 0.012]} material={M.steelDark}>
        <torusGeometry args={[0.24, 0.025, 6, 24]} />
      </mesh>
      <Block x0={P.valves.stack.x0} x1={P.valves.stack.x1} y0={fl} y1={fl + P.valves.stack.h} z0={P.valves.stack.z0} z1={WALL.z1} material={M.steel} label="a pipe stack" rounded={0.03} />
      <Tube a={[(P.valves.stack.x0 + P.valves.stack.x1) / 2, fl + P.valves.stack.h, 0.6]} b={[(P.valves.stack.x0 + P.valves.stack.x1) / 2, HIGH, 0.6]} r={0.1} material={M.steel} />
      <Sign position={[P.valves.wheel.x0 - 0.4, fl + 2.2, WALL.z0 + 0.02]} text="STEAM  DO NOT TOUCH" w={1.3} h={0.2} fg="#efe9de" bg="#a8322a" />

      {/* ---- The riser: up over the culvert, under the beam, down again ---- */}
      <Stairs x0={riserX0} y0={fl} y1={R.top} steps={R.steps} run={0.3} z0={WALL.z0} z1={WALL.z1} base={-0.4} />
      <Slab x0={riserTop0} x1={riserTop1} top={R.top} z0={WALL.z0} z1={WALL.z1} thick={R.top + 0.4} material={M.concreteDark} label="the riser" />
      <Stairs x0={riserTop1} y0={R.top} y1={fl} steps={R.steps} run={0.3} z0={WALL.z0} z1={WALL.z1} base={-0.4} />
      <Ceiling x0={riserX0 - 0.2} x1={roofEnd} y={R.roof} z0={WALL.z0} z1={WALL.z1} thick={1.4} />
      <Header x={R.beam.x} y={R.top + R.beam.clear} w={R.beam.w} h={R.roof - R.top - R.beam.clear} z0={WALL.z0} z1={WALL.z1} material={SM.plasterDark} label="the riser beam" />
      <Sign position={[riserX0 - 0.13, fl + 3.0, 0]} rotation={[0, -Math.PI / 2, 0]} text="MIND YOUR HEAD" w={1.0} h={0.2} fg="#1c1c1c" bg="#e8b021" />
      <Lamp position={[riserTop0 + 0.6, R.roof, -0.6]} cable={0.2} />

      {/* ---- The crawl: a low ceiling, a pinch door halfway, a box to keep off ---- */}
      <Ceiling x0={P.crawl.x0} x1={P.crawl.x1} y={fl + P.crawl.clear} z0={WALL.z0} z1={WALL.z1} thick={HIGH + 1.4 - fl - P.crawl.clear} material={SM.plasterDark} label="the low ceiling" />
      <mesh position={[(P.crawl.x0 + P.crawl.x1) / 2, fl + P.crawl.clear + 0.05, WALL.z1 + 0.003]} material={M.hazard}>
        <planeGeometry args={[P.crawl.x1 - P.crawl.x0, 0.1]} />
      </mesh>
      <Block x0={P.crawl.x0} x1={P.crawl.x1} y0={fl + 2.35} y1={fl + 2.5} z0={WALL.z0} z1={P.low.tray} material={M.steel} label="a cable tray" />
      <CrossWall x={P.crawl.pinch.x} open={P.crawl.pinch.open} top={P.crawl.clear} floor={fl} />
      <Block x0={53.2} x1={54.2} y0={fl} y1={fl + 0.55} z0={0.3} z1={WALL.z1} material={M.machine} label="a junction box" rounded={0.02} />
      <Lamp position={[49.4, fl + P.crawl.clear, -0.6]} cable={0.02} />
      <Lamp position={[53.6, fl + P.crawl.clear, -0.6]} cable={0.02} />

      {/* ---- Out to the site ---- */}
      <Tube4 x={57.0} y={HIGH} />
      <Doorway x={P.exitDoor.x} floor={P.slot.step} top={P.exitDoor.top} open={[-0.7, 0.7]} z0={WALL.z0} z1={WALL.z1} wallTop={HIGH - P.slot.step} material={SM.plasterDark} label="the site door" />
      <Sign position={[P.exitDoor.x - 0.13, P.slot.step + P.exitDoor.top + 0.2, 0]} rotation={[0, -Math.PI / 2, 0]} text="SITE  HARD HATS" w={1.2} h={0.22} fg="#1c1c1c" bg="#e8b021" />
      <mesh position={[P.end - 2, P.slot.step + 1.8, 0]} rotation={[0, -Math.PI / 2, 0]} material={M.windowCool}>
        <planeGeometry args={[2, 3.4]} />
      </mesh>
    </group>
  );
}
