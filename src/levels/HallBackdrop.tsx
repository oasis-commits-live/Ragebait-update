import { Sparkles } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import {
  Crate,
  Haze,
  Lamp,
  LightShaft,
  Machine,
  Mezzanine,
  PipeRun,
  Rack,
  Steam,
  SteelColumn,
  Truss,
  type V3,
  WindowGrid,
} from "@/components/Environment/Kit";
import { M } from "@/components/Environment/materials";
import { registerLamps } from "@/game/lamps";
import { useStageFrame } from "@/stages/frame";
import { FLOOR } from "./route";

const X0 = -36;
const X1 = 64;
/** The front row of pendants, the ones that light the walkway: every 7 m, 7.6 m up. */
const LIT_ROW = { step: 7, from: X0 + 3, y: 7.6, z: -2.2 };
const span = (step: number, from = X0, to = X1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** Clamps an axis-aligned pipe route into [a, b], dropping legs that collapse to nothing. */
function clipRun(points: V3[], a: number, b: number) {
  const out: V3[] = [];
  for (const [x, y, z] of points) {
    const p: V3 = [Math.min(b, Math.max(a, x)), y, z];
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > 1e-3) out.push(p);
  }
  return out.length > 1 ? out : null;
}

/**
 * The cavernous hall behind and below the route: deep blue haze, steel
 * structure, stacked mezzanines and rows of warm pendant lamps. A stage that
 * only owns part of the hall passes the stretch it owns; everything keeps its
 * place, the rest is left out, and each cut end is closed with a wall.
 */
export function HallBackdrop(props: { x0?: number; x1?: number }) {
  // By default a stage owns the part of the hall inside its own stretch of the route.
  const frame = useStageFrame();
  const x0 = Math.max(X0, props.x0 ?? frame.from);
  const x1 = Math.min(X1, props.x1 ?? frame.to);
  const mid = (x0 + x1) / 2;
  const len = x1 - x0;
  const inside = (x: number, pad = 0) => x >= x0 - pad && x <= x1 + pad;
  const along = (step: number, from = X0, to = X1) => span(step, from, to).filter((x) => inside(x));
  const deck = (a: number, b: number) => {
    const lo = Math.max(a, x0);
    const hi = Math.min(b, x1);
    return hi - lo > 1 ? [lo, hi] : null;
  };
  const decks = [
    { x0: -16, x1: 10, y: 2.4, z: -9, depth: 3, seed: 3 },
    { x0: 14, x1: 40, y: 2.4, z: -9, depth: 3, seed: 5 },
    { x0: -10, x1: 22, y: 6.6, z: -9.5, depth: 2.6, seed: 7 },
    { x0: 28, x1: 58, y: 6.6, z: -9.5, depth: 2.6, seed: 9 },
    { x0: -20, x1: 60, y: 4.2, z: -15.5, depth: 3, seed: 11 },
    ...[44, 50, 56].map((x, i) => ({ x0: x - 2.5, x1: x + 2.5, y: 2.4, z: -8.8, depth: 3, seed: 30 + i })),
  ];
  const pipes: { points: V3[]; r: number; material?: typeof M.rust }[] = [
    {
      points: [
        [X0, 8.4, -5.6],
        [18, 8.4, -5.6],
        [18, 12.2, -5.6],
        [X1, 12.2, -5.6],
      ],
      r: 0.28,
    },
    {
      points: [
        [X0, 10.6, -6.4],
        [36, 10.6, -6.4],
        [36, 10.6, -2.8],
        [36, 6.4, -2.8],
      ],
      r: 0.22,
      material: M.rust,
    },
    {
      points: [
        [-8, FLOOR, -6],
        [-8, 5.2, -6],
        [4, 5.2, -6],
      ],
      r: 0.18,
    },
  ];
  // The front row's light comes from the Atmosphere's lamp pool (see game/lamps).
  const lit = useMemo(
    () =>
      span(LIT_ROW.step, LIT_ROW.from)
        .filter((x) => x >= x0 && x <= x1)
        .map((x) => ({ x: frame.x + x, y: frame.y + LIT_ROW.y, z: LIT_ROW.z, stage: frame.index })),
    [frame, x0, x1],
  );
  useEffect(() => registerLamps(lit), [lit]);
  return (
    <group>
      {/* Hall floor far below the walkway */}
      <mesh
        position={[mid, FLOOR, -12]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={M.pitFloor}
        receiveShadow
      >
        <planeGeometry args={[len, 62]} />
      </mesh>

      {/* Back wall with tall daylight windows (no separation cap walls across stage seams) */}
      <mesh position={[mid, 6.2, -27]} material={M.wallHall}>
        <planeGeometry args={[len, 28]} />
      </mesh>
      {span(13, X0 + 6).map(
        (x, i) =>
          inside(x, -4) && (
            <WindowGrid
              key={x}
              position={[x, 9.5, -26.9]}
              w={8}
              h={i % 2 ? 7 : 8.5}
              cols={6}
              rows={5}
              material={i % 3 === 1 ? M.windowDim : M.windowCool}
            />
          ),
      )}
      {along(13, X0 + 9).map((x) => (
        <LightShaft
          key={`s${x}`}
          position={[x, 4.5, -20]}
          rotation={[0, 0, 0.45]}
          size={[3.2, 18]}
          opacity={0.07}
        />
      ))}

      {/* Roof: trusses and skylight strips */}
      <mesh position={[mid, 15.2, -12]} rotation={[Math.PI / 2, 0, 0]} material={M.steelDark}>
        <planeGeometry args={[len, 48]} />
      </mesh>
      {[-4.6, -11, -18, -24].map((z) => (
        <Truss key={z} x0={x0} x1={x1} y={14.4} z={z} depth={1.4} />
      ))}
      {along(6).map((x) => (
        <mesh key={`r${x}`} position={[x, 14.2, -12]} material={M.steelDark}>
          <boxGeometry args={[0.14, 0.2, 26]} />
        </mesh>
      ))}
      {span(14, X0 + 4).map(
        (x) =>
          inside(x, -2.5) && (
            <mesh
              key={`sk${x}`}
              position={[x, 15.1, -14]}
              rotation={[Math.PI / 2, 0, 0]}
              material={M.windowDim}
            >
              <planeGeometry args={[5, 9]} />
            </mesh>
          ),
      )}

      {/* Structural columns at three depths */}
      {along(8, X0 + 2).map((x) => (
        <SteelColumn key={`a${x}`} x={x} z={-4.6} y0={FLOOR} height={18} material={M.steel} />
      ))}
      {along(8, X0 + 6).map((x) => (
        <SteelColumn key={`b${x}`} x={x} z={-11} y0={FLOOR} height={18} material={M.steelDark} />
      ))}
      {along(8, X0 + 2).map((x) => (
        <SteelColumn key={`c${x}`} x={x} z={-18} y0={FLOOR} height={18} material={M.steelDark} />
      ))}

      {/* Mezzanines full of stock */}
      {decks.map((d) => {
        const r = deck(d.x0, d.x1);
        return (
          r && (
            <Mezzanine
              key={`${d.x0}-${d.y}`}
              x0={r[0]}
              x1={r[1]}
              y={d.y}
              z={d.z}
              depth={d.depth}
              seed={d.seed}
            />
          )
        );
      })}
      {span(5.2, X0 + 2, X1 - 4).map(
        (x, i) =>
          inside(x, -2.3) && (
            <Rack key={`k${x}`} x={x} z={-21} seed={20 + i} levels={5} y0={FLOOR} width={4.6} />
          ),
      )}

      {/* Overhead pipework */}
      {pipes.map((p, i) => {
        const points = clipRun(p.points, x0, x1);
        return points && <PipeRun key={i} points={points} r={p.r} material={p.material} />;
      })}

      {/* Floor-level machinery and stock in the hall below */}
      {[-12, -3, 7, 17, 29, 39, 52].map(
        (x, i) =>
          inside(x, -1) && (
            <Machine
              key={`m${x}`}
              position={[x, FLOOR, -6.6 - (i % 2)]}
              size={[2, 1.6 + (i % 3) * 0.4, 1.2]}
            />
          ),
      )}
      {[-15, -1, 15, 27, 47].map(
        (x, i) =>
          inside(x, -0.6) && (
            <Crate
              key={`c${x}`}
              position={[x, FLOOR, -5.5 - (i % 2) * 0.6]}
              size={1.1}
              rotationY={i * 0.4}
              collide={false}
            />
          ),
      )}
      {[-6, 19, 41].map(
        (x, i) =>
          inside(x) && (
            <Steam
              key={`st${x}`}
              position={[x, FLOOR, [-8, -12, -7][i]]}
              height={[6, 7, 6][i]}
              scale={[3, 3.4, 3][i]}
            />
          ),
      )}

      {/* Warm pendant lamps in rows receding into the haze */}
      {along(7, X0 + 3).map((x) => (
        <Lamp key={`l1${x}`} position={[x, 8.6, -2.2]} cable={6} glow={2.6} />
      ))}
      {along(6, X0 + 1).map((x) => (
        <Lamp key={`l2${x}`} position={[x, 10.4, -7.5]} cable={4} glow={3} />
      ))}
      {along(6, X0 + 4).map((x) => (
        <Lamp key={`l3${x}`} position={[x, 11.4, -14]} cable={3} scale={1.15} glow={3.4} />
      ))}
      {along(7, X0 + 2).map((x) => (
        <Lamp key={`l4${x}`} position={[x, 12, -20]} cable={2.4} scale={1.3} glow={3.8} />
      ))}

      {/* Layered atmospheric haze */}
      <Haze position={[mid, 1.5, -3.2]} size={[len, 9]} color="#8c93cf" opacity={0.16} />
      <Haze position={[mid, 2.5, -7.4]} size={[len, 14]} color="#8790cc" opacity={0.24} />
      <Haze position={[mid, 4, -13]} size={[len, 20]} color="#7f88c6" opacity={0.4} />
      <Haze position={[mid, 5, -19.5]} size={[len, 24]} color="#7a83c2" opacity={0.5} />
      <Sparkles
        count={Math.max(20, Math.round((160 * len) / (X1 - X0)))}
        scale={[len, 9, 10]}
        position={[mid, 4, -3]}
        size={2.2}
        speed={0.15}
        opacity={0.45}
        color="#ffe0b0"
      />
    </group>
  );
}
