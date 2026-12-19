/**
 * Pure layout, camera-blend, steering, and solvability logic for Stage 3
 * ("The Storage Maze") placed directly before The Staircase.
 *
 * Kept pure (no Three.js or React imports) so every invariant—path continuity,
 * corridor clearance for the 1.3 m glass pane, smooth camera transitions, and
 * 2D WASD steering—is unit-tested directly under node:test.
 */

export type MazeWall = {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  height?: number;
  kind?: "wall" | "rack" | "partition";
  label?: string;
};

export type MazeZone = {
  /** Local X where the camera begins gliding up into top-down view. */
  entryStart: number;
  /** Local X where the camera reaches full top-down view. */
  entryEnd: number;
  /** Local X where the camera begins gliding back down to side view. */
  exitStart: number;
  /** Local X where the camera returns fully to side view. */
  exitEnd: number;
  /** Maximum |z| allowed in the maze arena. */
  arenaDepth: number;
  /** Maximum |z| allowed in the entry/exit corridors. */
  corridorDepth: number;
  /** Local X span of the open arena (between entry and exit walls). */
  arenaX0: number;
  arenaX1: number;
};

/**
 * Storage Maze dimensions in local stage coordinates:
 * - Entry hall from Loading Dock: x = 0..6, z = -1.6..1.6
 * - Open Storage Maze arena: x = 6..32, z = -7.6..7.6 (26 m x 15.2 m)
 * - Exit hall into The Staircase: x = 32..38, z = -1.6..1.6
 */
export const MAZE_ZONE: MazeZone = {
  entryStart: 0.8,
  entryEnd: 5.8,
  exitStart: 31.8,
  exitEnd: 36.8,
  arenaDepth: 7.2,
  corridorDepth: 1.25,
  arenaX0: 6.0,
  arenaX1: 32.0,
};

export const MAZE_WALL_HEIGHT = 3.25;
export const MAZE_WALL_THICK = 0.48;

/**
 * Perimeter + interior partitions of the Storage Maze.
 *
 * Layout (top-down, -Z = North/Up on screen, +Z = South/Down on screen,
 * +X = East/Right toward The Staircase):
 *
 *   Entrance at (6, 0) -> forced North around Partition 1 (x=10.2)
 *   -> East along North gallery (z=-5.2) past a tempting South dead-end bay
 *   -> South down central avenue (x=17.4, between P2 & P3)
 *   -> West/South jog around Partition 4 (z=+2.8)
 *   -> East along South corridor (z=+5.2)
 *   -> North up East return lane (x=28.6) -> Exit at (32, 0)
 *
 * Every corridor is >= 3.2 m clear width so the worker + 1.3 m glass pane
 * can steer cleanly through turns, while rushing or swinging wide hits walls.
 */
export const MAZE_WALLS: readonly MazeWall[] = [
  // ---- Outer perimeter walls enclosing the entire arena ----
  { id: "north-outer", x0: 5.5, x1: 32.5, z0: -8.0, z1: -7.5, kind: "wall", label: "the north warehouse wall" },
  { id: "south-outer", x0: 5.5, x1: 32.5, z0: 7.5, z1: 8.0, height: 1.55, kind: "wall", label: "the south warehouse wall" },
  // West perimeter (split around the z = -1.6..1.6 entrance)
  { id: "west-north", x0: 5.5, x1: 6.0, z0: -7.5, z1: -1.6, kind: "wall", label: "the maze entry wall" },
  { id: "west-south", x0: 5.5, x1: 6.0, z0: 1.6, z1: 7.5, height: 1.85, kind: "wall", label: "the maze entry wall" },
  // East perimeter (split around the z = -1.6..1.6 exit)
  { id: "east-north", x0: 32.0, x1: 32.5, z0: -7.5, z1: -1.6, kind: "wall", label: "the maze exit wall" },
  { id: "east-south", x0: 32.0, x1: 32.5, z0: 1.6, z1: 7.5, height: 1.85, kind: "wall", label: "the maze exit wall" },

  // ---- Interior maze partitions ----
  // P1: Entry baffle at x = 10.2, blocking straight East and sending player North (z < -3.4)
  { id: "p1-baffle", x0: 10.0, x1: 10.5, z0: -3.2, z1: 4.0, kind: "rack", label: "a storage partition" },
  // P1b: South-west pocket blocker creating a readable dead-end decoy if player turns South first
  { id: "p1-decoy", x0: 10.5, x1: 15.2, z0: 3.5, z1: 4.0, kind: "partition", label: "a storage partition" },
  // P2: Central-north spine at x = 15.2, extending down from North wall? No—attached to middle so player goes East over it (z=-7.5..-3.2) then South!
  { id: "p2-center", x0: 15.0, x1: 15.5, z0: -3.6, z1: 3.5, kind: "rack", label: "a storage rack" },
  // P3: North-east wall attached to North outer wall at x = 20.6, forcing player South down x = 15.5..20.6
  { id: "p3-north", x0: 20.4, x1: 20.9, z0: -7.5, z1: 0.6, kind: "partition", label: "a maze wall" },
  // P4: South-central divider extending up from South outer wall at x = 20.4..26.0? Wait: keep path open at z = 0.6..7.5!
  // Let's place P4 horizontally at z = 3.2..3.7 from x = 15.5..17.6? Even cleaner:
  // P4: Central-east horizontal bar at z = 0.1..0.6 from x = 20.9..27.4 so player must go South to z = +4.2..+7.5, then East past x = 27.4, then North!
  { id: "p4-mid-bar", x0: 20.9, x1: 27.4, z0: 0.1, z1: 0.6, kind: "rack", label: "a storage rack" },
  // P5: South-east spur attached to South wall at x = 26.2? No—put a north-east baffle attached to P4 going North-East to create an S-turn before exit!
  // Let's place P5 vertical at x = 26.9..27.4 from z = -4.0..0.1 (dead-end trap if you turn left too early, and channels the exit lane cleanly at x = 27.4..32.0!)
  { id: "p5-east-baffle", x0: 26.9, x1: 27.4, z0: -3.8, z1: 0.1, kind: "partition", label: "a maze wall" },
  // P6: South-west-center chicane spur from South outer wall at x = 15.0..15.5, z = 4.0..7.5 (closes off the SW decoy cleanly so the player MUST go North first!)
  { id: "p6-sw-close", x0: 15.0, x1: 15.5, z0: 3.5, z1: 7.5, kind: "wall", label: "a storage partition" },
  // P7: South-east chicane spur from South outer wall at x = 23.6..24.1, z = 4.2..7.5 (gentle corner obstacle requiring a clean S-steer around z = 0.6..4.2)
  { id: "p7-se-spur", x0: 23.6, x1: 24.1, z0: 4.2, z1: 7.5, kind: "partition", label: "a maze divider" },
];

/** Guaranteed clear solution waypoints (local x, z) from stage entry to stage exit. */
export const MAZE_SOLUTION_WAYPOINTS: readonly [number, number][] = [
  [1.0, 0.0],
  [8.0, 0.0],
  [8.0, -5.4],
  [17.9, -5.4],
  [17.9, 5.4],
  [21.4, 5.4],
  [21.4, 2.4],
  [26.2, 2.4],
  [29.7, 2.4],
  [29.7, 0.0],
  [35.0, 0.0],
];

/** Smooth C1 cubic Hermite interpolation in [0, 1]. */
export function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes the cinematic top-down camera blend factor in [0, 1] for a given
 * stage-local X coordinate inside a maze zone.
 * - 0 before `entryStart` and after `exitEnd` (normal side-view rail)
 * - Smoothly ramps 0 -> 1 across [entryStart, entryEnd]
 * - Holds 1.0 across [entryEnd, exitStart]
 * - Smoothly ramps 1 -> 0 across [exitStart, exitEnd]
 */
export function mazeCameraBlend(localX: number, zone: MazeZone = MAZE_ZONE): number {
  if (localX <= zone.entryStart || localX >= zone.exitEnd) return 0;
  if (localX < zone.entryEnd) {
    return smoothstep01((localX - zone.entryStart) / (zone.entryEnd - zone.entryStart));
  }
  if (localX > zone.exitStart) {
    return 1 - smoothstep01((localX - zone.exitStart) / (zone.exitEnd - zone.exitStart));
  }
  return 1;
}

/**
 * Dynamic |z| movement limit at localX so the worker is framed cleanly in the
 * entry/exit corridors while having full North-South mobility in the maze arena.
 */
export function mazeDepthLimitAt(localX: number, zone: MazeZone = MAZE_ZONE): number {
  if (localX >= zone.arenaX0 - 0.15 && localX <= zone.arenaX1 + 0.15) {
    return zone.arenaDepth;
  }
  return zone.corridorDepth;
}

/**
 * Shortest signed angular difference from `from` to `to`, wrapped to [-PI, PI].
 */
export function angleDiff(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Smoothly updates the 2D carry yaw (radians around +Y, 0 = facing +X,
 * +PI/2 = facing -Z / North) while inside the maze, and smoothly realigns
 * to 0 as the player leaves the maze into side-view stages.
 */
export function stepMazeCarryYaw(opts: {
  currentYaw: number;
  vx: number;
  vz: number;
  mazeBlend: number;
  dt: number;
  turnRate?: number;
}): number {
  const { currentYaw, vx, vz, mazeBlend, dt, turnRate = 4.2 } = opts;
  const speed = Math.hypot(vx, vz);
  const k = 1 - Math.exp(-turnRate * Math.max(0, dt));

  if (mazeBlend <= 0.08) {
    const next = currentYaw + angleDiff(currentYaw, 0) * (1 - Math.exp(-6.5 * Math.max(0, dt)));
    return Math.abs(next) < 1e-4 ? 0 : next;
  }

  // In transition corridors (mazeBlend < 0.55), gently bias back toward facing +X if moving mostly along X.
  if (speed < 0.12) {
    if (mazeBlend < 0.45) {
      return currentYaw + angleDiff(currentYaw, 0) * (k * 0.5);
    }
    return currentYaw;
  }

  const desired = Math.atan2(-vz, vx);
  return currentYaw + angleDiff(currentYaw, desired) * k;
}

/**
 * Normalizes WASD input into a unit-capped 2D velocity vector inside the maze
 * so diagonal travel never exceeds single-axis speed.
 */
export function computeMazeMoveInput(horizontal: number, depth: number, mazeBlend: number) {
  if (mazeBlend <= 0.01) {
    return { ix: horizontal, iz: depth };
  }
  const len = Math.hypot(horizontal, depth);
  if (len <= 1) return { ix: horizontal, iz: depth };
  const scale = 1 + (1 / len - 1) * mazeBlend;
  return { ix: horizontal * scale, iz: depth * scale };
}

/**
 * Checks whether a circle of radius `radius` centered at (x, z) overlaps any
 * wall in `walls`. Used by unit tests to verify the solution path is clear.
 */
export function pointHitsWall(
  x: number,
  z: number,
  radius: number,
  walls: readonly MazeWall[] = MAZE_WALLS,
): MazeWall | null {
  for (const w of walls) {
    const cx = Math.max(w.x0, Math.min(w.x1, x));
    const cz = Math.max(w.z0, Math.min(w.z1, z));
    if (Math.hypot(x - cx, z - cz) < radius) return w;
  }
  return null;
}

/**
 * Checks whether the polyline `waypoints` maintains at least `clearance` radius
 * from every wall along every segment.
 */
export function verifyMazePathClear(
  waypoints: readonly [number, number][] = MAZE_SOLUTION_WAYPOINTS,
  clearance = 1.15,
  walls: readonly MazeWall[] = MAZE_WALLS,
): { ok: boolean; blockedAt?: { x: number; z: number; wallId: string } } {
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x0, z0] = waypoints[i];
    const [x1, z1] = waypoints[i + 1];
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / 0.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      const hit = pointHitsWall(x, z, clearance, walls);
      if (hit) return { ok: false, blockedAt: { x, z, wallId: hit.id } };
    }
  }
  return { ok: true };
}
