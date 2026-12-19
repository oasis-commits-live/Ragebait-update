export type Point3 = { x: number; y: number; z: number };

/**
 * Margin above a stage's catch-floor surface (`stage.floor`) that still counts
 * as being down in a pit. Across all 11 stages the smallest clearance between a
 * valid walkable floor and `stage.floor` is 0.30 m (FinalDelivery), so 0.18 m
 * catches every pit floor while keeping >= 0.12 m safety margin below every
 * walkable surface.
 */
export const PIT_FLOOR_MARGIN = 0.18;

/**
 * Minimum clearance a saved ground point must have above `stageFloorY` to be
 * trusted as a respawn target.
 */
export const SAFE_FLOOR_CLEARANCE = 0.25;

/**
 * Drop below the last known safe floor that guarantees a worker coming round
 * after a breakage needs to be placed back on walkable ground, even if the pane
 * shattered mid-fall before `fallDistance` was reached.
 */
export const UNSAFE_DROP_THRESHOLD = 0.85;

/**
 * If two empty-handed pit recoveries happen within this window (seconds), fall
 * back to the stage entrance so a player holding a direction key cannot loop
 * off the same ledge.
 */
export const REPEAT_RECOVERY_WINDOW = 4;

/** True when the worker's feet are down on (or below) a stage's pit catch floor. */
export function isInPit(
  feetY: number,
  stageFloorY: number,
  margin: number = PIT_FLOOR_MARGIN,
): boolean {
  return feetY <= stageFloorY + margin;
}

/** True when a saved coordinate is finite and safely above the stage's catch floor. */
export function isSafeGroundPoint(
  point: Point3 | null | undefined,
  stageFloorY: number,
): point is Point3 {
  if (!point) return false;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
    return false;
  }
  return point.y >= stageFloorY + SAFE_FLOOR_CLEARANCE;
}

export type WalkBackCheck = {
  failureCause: string | null;
  feetY: number;
  stageFloorY: number;
  grounded: boolean;
  lastSafeY: number | null;
};

/**
 * Whether the worker needs to be placed back onto solid ground when resuming
 * after a pane breakage (`walkBack`). Covers:
 * - explicit falls or traffic strikes,
 * - landing on the pit/catch floor (even when the pane shattered mid-fall with
 *   cause `"impact"`, `"integrity"`, or `"drop"`),
 * - still being airborne when the breakage beat ends,
 * - having dropped far below the last solid footing during the breakage beat.
 */
export function shouldRespawnOnWalkBack({
  failureCause,
  feetY,
  stageFloorY,
  grounded,
  lastSafeY,
}: WalkBackCheck): boolean {
  if (failureCause === "fall" || failureCause === "struck") return true;
  if (isInPit(feetY, stageFloorY)) return true;
  if (!grounded) return true;
  if (lastSafeY !== null && lastSafeY - feetY > UNSAFE_DROP_THRESHOLD) return true;
  return false;
}

export type PitAction = "none" | "fail-fall" | "recover-empty";

export type PitStateCheck = {
  active: boolean;
  feetY: number;
  stageFloorY: number;
  dropped: number;
  fallDistance: number;
  hasActivePane: boolean;
};

/**
 * Decides what to do when the worker drops off the route or touches a pit floor
 * during live play.
 * - While carrying / still owning an intact active pane: fail with `"fall"` so
 *   the breakage plays out and `walkBack` respawns him cleanly on solid ground.
 * - While empty-handed (returning to the rack or pane already gone): recover
 *   straight back onto solid ground without a bogus "Pane lost" failure penalty.
 */
export function evaluatePitHazard({
  active,
  feetY,
  stageFloorY,
  dropped,
  fallDistance,
  hasActivePane,
}: PitStateCheck): PitAction {
  if (!active) return "none";
  const inPit = isInPit(feetY, stageFloorY);
  if (!inPit && dropped <= fallDistance) return "none";
  return hasActivePane ? "fail-fall" : "recover-empty";
}

export type RespawnChoice = {
  stageSpawn: Point3;
  lastSafe: Point3 | null;
  lastSafeStage: number;
  currentStage: number;
  stageFloorY: number;
  preferStageSpawn: boolean;
  repeatedFall?: boolean;
};

/**
 * Picks a guaranteed walkable ground coordinate for respawning the worker.
 * Prefers `stageSpawn` after a pane breakage (so the worker comes round at the
 * stage start, closer to the rack), and prefers `lastSafe` for an empty-handed
 * pit rescue unless the worker repeatedly fell in a short window or `lastSafe`
 * is missing/unsafe/from another stage.
 */
export function chooseRespawnPoint({
  stageSpawn,
  lastSafe,
  lastSafeStage,
  currentStage,
  stageFloorY,
  preferStageSpawn,
  repeatedFall = false,
}: RespawnChoice): Point3 {
  if (
    !preferStageSpawn &&
    !repeatedFall &&
    lastSafeStage === currentStage &&
    isSafeGroundPoint(lastSafe, stageFloorY)
  ) {
    return { x: lastSafe.x, y: lastSafe.y, z: lastSafe.z };
  }
  return { x: stageSpawn.x, y: stageSpawn.y, z: stageSpawn.z };
}
