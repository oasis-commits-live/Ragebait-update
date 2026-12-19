import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chooseRespawnPoint,
  evaluatePitHazard,
  isInPit,
  isSafeGroundPoint,
  shouldRespawnOnWalkBack,
} from "./pitRecovery.ts";

/**
 * Lowest valid walkable surface (local y) vs catch-floor height (`meta.floor`)
 * for all 11 built stages, verifying zero false positives on walkable floors
 * and 100% detection on every pit catch floor.
 */
const STAGE_CLEARANCES = [
  { name: "Briefing", lowestWalkable: 0, floor: -0.4 },
  { name: "Warehouse", lowestWalkable: 0, floor: -3.2 },
  { name: "LoadingDock", lowestWalkable: 0, floor: -1.2 },
  { name: "Staircase", lowestWalkable: 0, floor: -3.2 },
  { name: "BackAlley", lowestWalkable: 0, floor: -3.4 },
  { name: "Street", lowestWalkable: 0, floor: -0.6 },
  { name: "ServicePassage", lowestWalkable: 0, floor: -0.6 },
  { name: "Construction", lowestWalkable: 0, floor: -0.4 },
  { name: "Unfinished", lowestWalkable: 0, floor: -3.0 },
  { name: "Rooftop", lowestWalkable: 0, floor: -6.9 },
  { name: "FinalDelivery", lowestWalkable: -1.7, floor: -2.0 },
] as const;

describe("isInPit", () => {
  it("detects catch floors across all 11 stages without false positives on walkable ground", () => {
    for (const s of STAGE_CLEARANCES) {
      assert.equal(
        isInPit(s.lowestWalkable, s.floor),
        false,
        `${s.name}: lowest walkable floor (${s.lowestWalkable}) must not be treated as a pit`,
      );
      assert.equal(
        isInPit(s.floor, s.floor),
        true,
        `${s.name}: catch floor (${s.floor}) must be detected as a pit`,
      );
      assert.equal(
        isInPit(s.floor + 0.05, s.floor),
        true,
        `${s.name}: slight capsule offset above catch floor must still be detected as a pit`,
      );
    }
  });

  it("works in world coordinates with vertical stage offsets (e.g. Staircase / Rooftop)", () => {
    const worldOffsetY = 3.47;
    const worldFloor = -3.2 + worldOffsetY;
    assert.equal(isInPit(worldFloor + 0.02, worldFloor), true);
    assert.equal(isInPit(5.17 + worldOffsetY, worldFloor), false);
    assert.equal(isInPit(0 + worldOffsetY, worldFloor), false);
  });
});

describe("shouldRespawnOnWalkBack", () => {
  it("respawns when glass shatters mid-fall before fallDistance is reached (primary Staircase pit bug)", () => {
    for (const cause of ["impact", "integrity", "drop"] as const) {
      assert.equal(
        shouldRespawnOnWalkBack({
          failureCause: cause,
          feetY: -3.2,
          stageFloorY: -3.2,
          grounded: true,
          lastSafeY: 5.17,
        }),
        true,
        `cause=${cause} at Staircase pit floor must respawn to solid ground`,
      );
    }
  });

  it("respawns if still falling when walkBack runs after an impact break near a pit edge", () => {
    assert.equal(
      shouldRespawnOnWalkBack({
        failureCause: "impact",
        feetY: 2.1,
        stageFloorY: -3.2,
        grounded: false,
        lastSafeY: 5.17,
      }),
      true,
    );
  });

  it("respawns on explicit fall or struck failures", () => {
    assert.equal(
      shouldRespawnOnWalkBack({
        failureCause: "fall",
        feetY: 0,
        stageFloorY: -3.2,
        grounded: true,
        lastSafeY: 0,
      }),
      true,
    );
    assert.equal(
      shouldRespawnOnWalkBack({
        failureCause: "struck",
        feetY: 0,
        stageFloorY: -0.6,
        grounded: true,
        lastSafeY: 0,
      }),
      true,
    );
  });

  it("does not teleport when glass breaks normally on solid ground (preserves walk-back loop)", () => {
    assert.equal(
      shouldRespawnOnWalkBack({
        failureCause: "impact",
        feetY: 5.17,
        stageFloorY: -3.2,
        grounded: true,
        lastSafeY: 5.17,
      }),
      false,
    );
  });
});

describe("evaluatePitHazard", () => {
  it("fails with fall when carrying an intact pane and dropping past fallDistance or reaching pit floor", () => {
    assert.equal(
      evaluatePitHazard({
        active: true,
        feetY: 3.5,
        stageFloorY: -3.2,
        dropped: 1.4,
        fallDistance: 1.3,
        hasActivePane: true,
      }),
      "fail-fall",
    );
    // Shallow pit (e.g. Construction 0 -> -0.4) where dropped < fallDistance
    assert.equal(
      evaluatePitHazard({
        active: true,
        feetY: -0.4,
        stageFloorY: -0.4,
        dropped: 0.4,
        fallDistance: 1.3,
        hasActivePane: true,
      }),
      "fail-fall",
    );
  });

  it("recovers cleanly without failure penalty when empty-handed in a pit", () => {
    assert.equal(
      evaluatePitHazard({
        active: true,
        feetY: -3.2,
        stageFloorY: -3.2,
        dropped: 0,
        fallDistance: 1.3,
        hasActivePane: false,
      }),
      "recover-empty",
    );
    assert.equal(
      evaluatePitHazard({
        active: true,
        feetY: 3.5,
        stageFloorY: -3.2,
        dropped: 1.5,
        fallDistance: 1.3,
        hasActivePane: false,
      }),
      "recover-empty",
    );
  });

  it("returns none during normal play on walkable stairs or when paused/failed", () => {
    assert.equal(
      evaluatePitHazard({
        active: true,
        feetY: 5.17,
        stageFloorY: -3.2,
        dropped: 0.2,
        fallDistance: 1.3,
        hasActivePane: true,
      }),
      "none",
    );
    assert.equal(
      evaluatePitHazard({
        active: false,
        feetY: -3.2,
        stageFloorY: -3.2,
        dropped: 8.3,
        fallDistance: 1.3,
        hasActivePane: true,
      }),
      "none",
    );
  });
});

describe("chooseRespawnPoint", () => {
  const stageSpawn = { x: 14.4, y: 0, z: 0 };
  const lastSafe = { x: 63.3, y: 5.17, z: 0 };

  it("prefers stageSpawn after pane breakage", () => {
    assert.deepEqual(
      chooseRespawnPoint({
        stageSpawn,
        lastSafe,
        lastSafeStage: 3,
        currentStage: 3,
        stageFloorY: -3.2,
        preferStageSpawn: true,
      }),
      stageSpawn,
    );
  });

  it("prefers lastSafe for an empty-handed rescue on the same stage", () => {
    assert.deepEqual(
      chooseRespawnPoint({
        stageSpawn,
        lastSafe,
        lastSafeStage: 3,
        currentStage: 3,
        stageFloorY: -3.2,
        preferStageSpawn: false,
      }),
      lastSafe,
    );
  });

  it("falls back to stageSpawn if repeated fall, different stage, or unsafe lastSafe", () => {
    assert.deepEqual(
      chooseRespawnPoint({
        stageSpawn,
        lastSafe,
        lastSafeStage: 3,
        currentStage: 3,
        stageFloorY: -3.2,
        preferStageSpawn: false,
        repeatedFall: true,
      }),
      stageSpawn,
    );
    assert.deepEqual(
      chooseRespawnPoint({
        stageSpawn,
        lastSafe,
        lastSafeStage: 2,
        currentStage: 3,
        stageFloorY: -3.2,
        preferStageSpawn: false,
      }),
      stageSpawn,
    );
    assert.deepEqual(
      chooseRespawnPoint({
        stageSpawn,
        lastSafe: { x: 64.5, y: -3.15, z: 0.4 },
        lastSafeStage: 3,
        currentStage: 3,
        stageFloorY: -3.2,
        preferStageSpawn: false,
      }),
      stageSpawn,
    );
  });

  it("validates safe ground points against NaN and catch floor clearance", () => {
    assert.equal(isSafeGroundPoint({ x: 10, y: 0, z: 0 }, -0.4), true);
    assert.equal(isSafeGroundPoint({ x: 10, y: -0.35, z: 0 }, -0.4), false);
    assert.equal(isSafeGroundPoint({ x: Number.NaN, y: 5, z: 0 }, -3.2), false);
    assert.equal(isSafeGroundPoint(null, -3.2), false);
  });
});
