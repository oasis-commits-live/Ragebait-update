/**
 * Pure stair-descent gait, grounding, fall-warning, and proximity audio helpers.
 * Kept framework-free so the rules can be verified deterministically with node:test.
 */

export interface FallWarningInput {
  active: boolean;
  hasActivePane: boolean;
  grounded: boolean;
  airTime: number;
  /** Positive vertical metres fallen since leaving the ground. */
  dropped: number;
  /**
   * Distance in metres from the character's feet down to the next solid surface
   * directly underneath (Infinity if nothing is below within probe range).
   */
  groundBelowGap: number;
}

/**
 * Only fire the slow-motion fall warning (and its whoosh SFX) when the player is
 * genuinely falling off a ledge or into a pit — never while stepping down a
 * staircase where the next tread is ~0.17–0.35m below.
 */
export function shouldWarnFall(input: FallWarningInput): boolean {
  if (!input.active || !input.hasActivePane || input.grounded) return false;
  if (input.groundBelowGap <= 0.55) return false;
  return input.airTime > 0.14 && input.dropped > 0.35;
}

export interface SoleSample {
  /** Probed surface height under the heel, or null if nothing hit within maxDrop. */
  heel: number | null;
  /** Probed surface height under the midfoot, or null if nothing hit within maxDrop. */
  mid: number | null;
  /** Probed surface height under the toe, or null if nothing hit within maxDrop. */
  toe: number | null;
  /** Current character root Y (sole level of capsule). */
  feetY: number;
  /** Max riser height a single step can climb (m). */
  stepLimit: number;
  /** Lip threshold for detecting a riser edge between heel/mid/toe (m). */
  toeLip: number;
  /** Max downward reach from feetY for a valid step surface (m). */
  maxDrop?: number;
}

export interface SoleResolution {
  /** Target world Y for the boot sole. */
  ground: number;
  /** True when only the toe reaches onto a higher step (ascending a riser). */
  riser: boolean;
  /** True when the boot is clearly descending onto a lower tread (heel overhanging upper nosing). */
  descendingStep: boolean;
  /** True when the foot is standing on solid footing inside step reach. */
  inside: boolean;
}

/**
 * Resolves the boot sole height from three downward probes (heel, mid, toe).
 *
 * Ascending: if only the toe catches a higher tread (`toe > heel + toeLip`),
 * keep the boot at `max(heel, mid)` and mark `riser = true` so the toe doesn't
 * clip into the riser nose prematurely.
 *
 * Descending: when stepping down onto a lower tread, the heel can briefly hang
 * over the upper nosing (`heel > mid + toeLip`) while `mid` and `toe` are
 * already over the lower tread. Taking `max(heel, mid, toe)` would make the
 * boot hover 17cm in mid-air above the lower tread; instead, plant the sole on
 * `max(mid, toe)` so the foot settles cleanly onto the lower step.
 */
export function resolveSoleGround(sample: SoleSample): SoleResolution {
  const { feetY, stepLimit, toeLip } = sample;
  const maxDrop = sample.maxDrop ?? 0.65;
  const clampProbe = (h: number | null): number | null => {
    if (h === null) return null;
    if (h > feetY + stepLimit) return null;
    if (h < feetY - maxDrop) return null;
    return h;
  };

  const heel = clampProbe(sample.heel);
  const mid = clampProbe(sample.mid);
  const toe = clampProbe(sample.toe);

  // All probes missed -> fall back to feetY, not grounded on a step.
  if (heel === null && mid === null && toe === null) {
    return { ground: feetY, riser: false, descendingStep: false, inside: false };
  }

  // Descending onto a lower tread: heel still catches the upper tread while
  // mid (and optionally toe) is cleanly on the lower tread.
  const heelOverUpperTread =
    heel !== null &&
    mid !== null &&
    heel - mid > toeLip &&
    (toe === null || toe <= mid + 0.05);

  if (heelOverUpperTread) {
    const lower = toe !== null ? Math.max(mid, toe) : mid;
    return {
      ground: lower,
      riser: false,
      descendingStep: true,
      inside: true,
    };
  }

  // Ascending: only the toe is on a higher tread while heel/mid are below.
  const riser =
    toe !== null &&
    heel !== null &&
    toe - heel > toeLip &&
    (mid === null || mid <= heel + toeLip);

  if (riser) {
    const base = mid !== null ? Math.max(heel, mid) : heel;
    return {
      ground: base,
      riser: true,
      descendingStep: false,
      inside: true,
    };
  }

  // General case: highest valid contact point under the sole.
  const candidates = [heel, mid, toe].filter((v): v is number => v !== null);
  const ground = Math.max(...candidates);
  const descendingStep = ground < feetY - 0.04;
  return {
    ground,
    riser: false,
    descendingStep,
    inside: true,
  };
}

/**
 * Smooths the visual root Y of the worker rig so stepping down or up discrete
 * 0.17m stair treads glides naturally instead of popping vertically in a single
 * frame, while snapping instantaneously on teleports / respawns or free-fall.
 */
export function smoothVerticalRoot(
  currentY: number,
  targetY: number,
  grounded: boolean,
  dt: number,
): number {
  const delta = targetY - currentY;
  // Teleport, stage switch, respawn, or large drop: snap immediately.
  if (Math.abs(delta) > 0.65 || !grounded) {
    return targetY;
  }
  const lambda = delta < 0 ? 22 : 26;
  const t = 1 - Math.exp(-lambda * Math.max(0, dt));
  return currentY + delta * t;
}

/**
 * Delays airborne leg-flailing animation slightly so micro-dips over stair
 * edges or uneven thresholds never make the character's legs kick wildly.
 */
export function airborneFlailFactor(grounded: boolean, airTime: number): number {
  if (grounded) return 0;
  const effective = Math.max(0, airTime - 0.18);
  return Math.min(1, effective * 4);
}

/**
 * Gates mechanism sound effects (shutters, lifts, counterweights, fire doors,
 * security gates, pallets) so stages mounted hundreds of metres away never leak
 * phantom clanks, motors, or beeps into the active stage.
 */
export function isMechanismAudible(
  playerX: number,
  playerY: number,
  mechX: number,
  mechY: number,
  maxRangeX = 14,
  maxRangeY = 8,
): boolean {
  return (
    Math.abs(playerX - mechX) <= maxRangeX &&
    Math.abs(playerY - mechY) <= maxRangeY
  );
}

/**
 * Computes a gentle speed multiplier when descending stairs so the worker's
 * stride cadence matches the 0.30m stair treads instead of launching off edges.
 */
export function stairDescentSpeedScale(
  grounded: boolean,
  horizontalSpeed: number,
  aheadDrop: number | null,
): number {
  if (!grounded || horizontalSpeed < 0.05 || aheadDrop === null) return 1;
  // Ahead probe sees a tread 0.08m..0.38m below current foot level.
  if (aheadDrop >= 0.08 && aheadDrop <= 0.38) {
    return 0.72;
  }
  return 1;
}
