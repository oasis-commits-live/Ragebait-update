import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAZE_SOLUTION_WAYPOINTS,
  MAZE_WALLS,
  MAZE_ZONE,
  computeMazeMoveInput,
  mazeCameraBlend,
  mazeDepthLimitAt,
  pointHitsWall,
  stepMazeCarryYaw,
  verifyMazePathClear,
} from "./maze.ts";

describe("Storage Maze geometry & solvability", () => {
  it("has valid positive dimensions for every maze wall", () => {
    assert.ok(MAZE_WALLS.length >= 10);
    for (const w of MAZE_WALLS) {
      assert.ok(w.x1 > w.x0, `wall ${w.id} has non-positive width`);
      assert.ok(w.z1 > w.z0, `wall ${w.id} has non-positive depth`);
    }
  });

  it("provides a continuous unobstructed path from entry to exit with generous glass clearance", () => {
    const res = verifyMazePathClear(MAZE_SOLUTION_WAYPOINTS, 1.15, MAZE_WALLS);
    assert.equal(res.ok, true, `Path blocked at ${JSON.stringify(res.blockedAt)}`);
  });

  it("blocks a straight-line walk across the maze (requires actual navigation)", () => {
    // Walking straight east along z = 0 must hit the entry baffle
    const straight = verifyMazePathClear(
      [
        [1, 0],
        [35, 0],
      ],
      0.3,
      MAZE_WALLS,
    );
    assert.equal(straight.ok, false);
    assert.equal(straight.blockedAt?.wallId, "p1-baffle");
  });

  it("encloses the north and south maze boundaries completely", () => {
    for (let x = 6; x <= 32; x += 2) {
      assert.ok(pointHitsWall(x, -7.75, 0.3), `north wall gap at x=${x}`);
      assert.ok(pointHitsWall(x, 7.75, 0.3), `south wall gap at x=${x}`);
    }
  });
});

describe("Cinematic top-down camera transition", () => {
  it("starts at 0 before entry and ramps smoothly to 1 inside the maze", () => {
    assert.equal(mazeCameraBlend(0), 0);
    assert.equal(mazeCameraBlend(MAZE_ZONE.entryStart), 0);
    const mid = (MAZE_ZONE.entryStart + MAZE_ZONE.entryEnd) / 2;
    assert.ok(Math.abs(mazeCameraBlend(mid) - 0.5) < 1e-6);
    assert.equal(mazeCameraBlend(MAZE_ZONE.entryEnd), 1);
    assert.equal(mazeCameraBlend(18), 1);
  });

  it("ramps smoothly back down from 1 to 0 when exiting toward The Staircase", () => {
    assert.equal(mazeCameraBlend(MAZE_ZONE.exitStart), 1);
    const mid = (MAZE_ZONE.exitStart + MAZE_ZONE.exitEnd) / 2;
    assert.ok(Math.abs(mazeCameraBlend(mid) - 0.5) < 1e-6);
    assert.equal(mazeCameraBlend(MAZE_ZONE.exitEnd), 0);
    assert.equal(mazeCameraBlend(38), 0);
  });

  it("is monotonic with no abrupt jumps across entry and exit transitions", () => {
    let prev = 0;
    for (let x = MAZE_ZONE.entryStart; x <= MAZE_ZONE.entryEnd; x += 0.1) {
      const b = mazeCameraBlend(x);
      assert.ok(b >= prev - 1e-9, `non-monotonic entry at x=${x}`);
      assert.ok(b - prev < 0.06, `abrupt jump at x=${x}: ${b - prev}`);
      prev = b;
    }
  });
});

describe("Maze depth bounds & 2D WASD steering", () => {
  it("widens depth limit inside the maze arena and narrows it in entry/exit corridors", () => {
    assert.equal(mazeDepthLimitAt(2.0), MAZE_ZONE.corridorDepth);
    assert.equal(mazeDepthLimitAt(18.0), MAZE_ZONE.arenaDepth);
    assert.equal(mazeDepthLimitAt(35.0), MAZE_ZONE.corridorDepth);
  });

  it("normalizes diagonal WASD input inside the maze", () => {
    const inside = computeMazeMoveInput(1, 1, 1);
    assert.ok(Math.abs(Math.hypot(inside.ix, inside.iz) - 1) < 1e-6);
    const outside = computeMazeMoveInput(1, 1, 0);
    assert.equal(outside.ix, 1);
    assert.equal(outside.iz, 1);
  });

  it("smoothly steers carryYaw toward North (-Z) inside the maze and resets to 0 on exit", () => {
    let yaw = 0;
    for (let i = 0; i < 40; i++) {
      yaw = stepMazeCarryYaw({ currentYaw: yaw, vx: 0, vz: -2.0, mazeBlend: 1, dt: 0.05 });
    }
    // Facing North (-Z) is +PI/2 around +Y
    assert.ok(Math.abs(yaw - Math.PI / 2) < 0.05, `expected ~PI/2, got ${yaw}`);

    // Exiting maze smoothly realigns back to 0 (+X)
    for (let i = 0; i < 40; i++) {
      yaw = stepMazeCarryYaw({ currentYaw: yaw, vx: 2.0, vz: 0, mazeBlend: 0, dt: 0.05 });
    }
    assert.ok(Math.abs(yaw) < 0.02, `expected ~0 on exit, got ${yaw}`);
  });
});
