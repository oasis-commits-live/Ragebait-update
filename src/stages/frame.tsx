import { createContext, useContext } from "react";

/**
 * Where the stage being built sits in the world, and the stretch of x it owns.
 * Stage geometry is written in local coordinates inside a group at the origin;
 * mechanisms that compare against the worker, or drive kinematic bodies, need
 * the origin to convert, because the physics world is in world coordinates.
 */
export type StageFrame = { x: number; y: number; from: number; to: number; index: number };

const FREE: StageFrame = { x: 0, y: 0, from: -Infinity, to: Infinity, index: -1 };

export const StageFrameContext = createContext<StageFrame>(FREE);

export const useStageFrame = () => useContext(StageFrameContext);

/**
 * Clips a local x range to the stage's own stretch, so walls, floors and
 * backdrops never reach into the neighbouring stage. Null if nothing is left.
 */
export function clipSpan(frame: StageFrame, x0: number, x1: number): [number, number] | null {
  const a = Math.max(x0, frame.from);
  const b = Math.min(x1, frame.to);
  return b - a > 1e-3 ? [a, b] : null;
}
