import {
  GustLamps,
  IndustrialFan,
  WindScreen,
  WindStreaks,
} from "@/components/Environment/Hazards";
import {
  Box,
  ConcreteRun,
  Cone,
  IBeam,
  Machine,
  PipeRun,
  Railing,
  Steam,
} from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { FLOOR, ROUTE } from "./route";

/** SECTION 4 — the ventilation hall, where a huge fan shoves the pane sideways. */
export function VentHall() {
  const { vent, ventLow, beam3 } = ROUTE;
  return (
    <group>
      <ConcreteRun x0={vent.x0} x1={vent.x1} top={vent.top} height={vent.top - FLOOR} />
      <ConcreteRun x0={ventLow.x0} x1={ventLow.x1} top={ventLow.top} height={ventLow.top - FLOOR} />
      <IBeam x0={beam3.x0 - 0.3} x1={beam3.x1 + 0.3} y={beam3.y} width={beam3.width} />

      {/* Fan wall */}
      <Box
        position={[30.3, 3, -3.9]}
        size={[7.4, 12.4, 0.5]}
        material={M.wallHall}
        collide={false}
      />
      <IndustrialFan position={[30.3, vent.top + 2.3, -3.45]} radius={1.75} />
      <GustLamps position={[30.3, vent.top + 5.05, -3.3]} />

      {/* Wind screens: shelter between the surges */}
      {PHYSICS.wind.shelters.map(([a, b]) => (
        <WindScreen key={a} x0={a} x1={b} y={a < ventLow.x0 ? vent.top : ventLow.top} z={-1.15} />
      ))}
      <WindStreaks
        x0={PHYSICS.wind.start}
        x1={PHYSICS.wind.end}
        y0={vent.top + 0.4}
        y1={vent.top + 4.5}
      />
      <Railing
        points={[
          [26.6, vent.top],
          [28.4, vent.top],
        ]}
        z={1.18}
      />
      <Railing
        points={[
          [32.0, ventLow.top],
          [34.3, ventLow.top],
        ]}
        z={1.18}
      />
      <Cone position={[31.6, ventLow.top, -1.0]} />

      {/* Pit below the final beam */}
      <PipeRun
        points={[
          [33.6, FLOOR + 0.6, 0.3],
          [38.2, FLOOR + 0.6, 0.3],
        ]}
        r={0.2}
      />
      <PipeRun
        points={[
          [33.8, FLOOR + 1.4, -0.7],
          [35.6, FLOOR + 1.4, -0.7],
          [35.6, FLOOR + 2.6, -0.7],
          [38.2, FLOOR + 2.6, -0.7],
        ]}
        r={0.13}
        material={M.rust}
      />
      <Machine position={[36.1, FLOOR, 0.9]} size={[1.2, 1.1, 0.8]} />
      <Steam position={[35.2, FLOOR, -0.2]} height={4.5} scale={1.8} />
    </group>
  );
}
