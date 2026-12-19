/**
 * Pendant lamps that cast real light. Each hall backdrop registers where its
 * lamps hang (world coordinates, and the stage that draws them); the lights
 * themselves are a fixed pool in the Atmosphere that follows the nearest ones.
 *
 * The pool exists so the number of lights in the scene never changes: three.js
 * builds the light count into every shader, so lights coming and going with
 * the stages would recompile every material in view at each stage crossing.
 */

/** One lamp's light, as each hall lamp has always cast it. */
export const LAMP_LIGHT = { color: "#ffb15e", intensity: 9, distance: 12, decay: 1.5 } as const;

export type LitLamp = { x: number; y: number; z: number; stage: number };

/** Every registered backdrop's lamps. Read it; register through registerLamps. */
export const LAMP_SETS = new Set<readonly LitLamp[]>();

/** Adds a backdrop's lamps; returns the matching removal. */
export function registerLamps(lamps: readonly LitLamp[]) {
  LAMP_SETS.add(lamps);
  return () => void LAMP_SETS.delete(lamps);
}
