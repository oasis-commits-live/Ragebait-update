/**
 * Shared layout of the walkable route. Every section reads from here so the
 * blocks, beams and stairs always meet exactly.
 */
export const FLOOR = -3.2;

export const ROUTE = {
  bay: { x0: -6.5, x1: 9.2, top: 0 },
  beam1: { x0: 9.2, x1: 12.6, y: 0, width: 0.42 },
  landing: { x0: 12.6, x1: 15.4, top: 0 },
  stairs: { x0: 15.4, steps: 8, run: 0.38, top: 1.6 },
  upper: { x0: 18.44, x1: 22.2, top: 1.6 },
  /**
   * Low duct over the mezzanine: its underside sits `clearance` above the upper
   * floor. A pane carried at rest slips under; one still tipped back from the
   * stairs does not.
   */
  duct: { x: 20.4, halfWidth: 0.4, clearance: 3.45 },
  beam2: { x0: 22.2, x1: 26.2, y: 1.6, width: 0.4 },
  vent: { x0: 26.2, x1: 31.2, top: 1.6 },
  ventLow: { x0: 31.2, x1: 34.4, top: 1.3 },
  beam3: { x0: 34.4, x1: 37.4, y: 1.3, width: 0.36 },
  station: { x0: 37.4, x1: 48.6, top: 1.3 },
} as const;

/** Height of the walkable surface around the mezzanine stairs (treads are flat). */
export function stairSurface(x: number) {
  const { landing, stairs } = ROUTE;
  const rise = (stairs.top - landing.top) / stairs.steps;
  if (x < stairs.x0) return landing.top;
  const step = Math.floor((x - stairs.x0) / stairs.run);
  if (step >= stairs.steps) return stairs.top;
  return landing.top + rise * (step + 1);
}
