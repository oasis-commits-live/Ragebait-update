import { STAGES, type StageMeta } from "./meta";

/**
 * The built stages laid end to end as one continuous route. Each stage keeps
 * its own local coordinates; its origin is chosen so that the floor where it
 * begins continues the floor where the previous one ends. Everything outside
 * the stage geometry (physics, camera, HUD, store) works in world coordinates.
 */

export type Origin = { x: number; y: number };

/** Stages with geometry, which must be the first ones: the route ends where they do. */
export const BUILT = (() => {
  let n = 0;
  while (n < STAGES.length && STAGES[n].join) n++;
  return n;
})();
export const LAST_BUILT = BUILT - 1;

export const ORIGINS: Origin[] = (() => {
  const out: Origin[] = [{ x: 0, y: 0 }];
  for (let i = 1; i < BUILT; i++) {
    const prev = STAGES[i - 1].join!;
    const next = STAGES[i].join!;
    const o = out[i - 1];
    out.push({ x: o.x + prev.to - next.from, y: o.y + prev.outY - next.inY });
  }
  return out;
})();

const shift = (m: StageMeta, o: Origin): StageMeta => ({
  ...m,
  spawn: { ...m.spawn, x: m.spawn.x + o.x, y: m.spawn.y + o.y },
  exit: m.exit + o.x,
  bounds: [m.bounds[0] + o.x, m.bounds[1] + o.x],
  floor: m.floor + o.y,
  rail: m.rail.map((f) => ({ ...f, x: f.x + o.x })),
  reveal: m.reveal && [m.reveal[0] + o.x, m.reveal[1] + o.y, m.reveal[2]],
  sections: m.sections.map((s) => ({ ...s, x: s.x + o.x })),
  wind: m.wind?.map((w) => ({
    ...w,
    start: w.start + o.x,
    end: w.end + o.x,
    shelters: w.shelters.map(([a, b]) => [a + o.x, b + o.x] as const),
  })),
  rest: m.rest && { ...m.rest, x: m.rest.x + o.x, y: m.rest.y + o.y },
  gate: m.gate === undefined ? undefined : m.gate + o.x,
  menu: m.menu && { ...m.menu, x: m.menu.x + o.x, y: m.menu.y + o.y },
});

/** Stage data in world coordinates. Stages beyond the built route keep their local frame. */
export const WORLD: StageMeta[] = STAGES.map((m, i) => shift(m, ORIGINS[i] ?? { x: 0, y: 0 }));

/** World x where each built stage begins; stage 0 has no seam before it. */
const SEAMS = ORIGINS.map((o, i) => o.x + STAGES[i].join!.from);

/** The whole walkable route, start to end. */
export const ROUTE_BOUNDS: [number, number] = [WORLD[0].bounds[0], WORLD[LAST_BUILT].bounds[1]];

/**
 * The stage a world x belongs to. Given the current stage, it waits until the
 * worker is clearly past a seam before switching, so standing on one does not flicker.
 */
export function stageAt(x: number, current = -1, margin = 0.3) {
  if (current >= 0 && current < BUILT) {
    const lo = current === 0 ? -Infinity : SEAMS[current] - margin;
    const hi = current === LAST_BUILT ? Infinity : SEAMS[current + 1] + margin;
    if (x >= lo && x < hi) return current;
  }
  let index = 0;
  for (let i = 1; i < BUILT; i++) if (x >= SEAMS[i]) index = i;
  return index;
}

/** A world point in stage `index`'s own coordinates (x and y only; depth is shared). */
export const localX = (index: number, x: number) => x - (ORIGINS[index]?.x ?? 0);
export const localY = (index: number, y: number) => y - (ORIGINS[index]?.y ?? 0);
