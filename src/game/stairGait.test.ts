import assert from "node:assert/strict";
import test from "node:test";
import {
  airborneFlailFactor,
  isMechanismAudible,
  resolveSoleGround,
  shouldWarnFall,
  smoothVerticalRoot,
  stairDescentSpeedScale,
} from "./stairGait";

test("shouldWarnFall suppresses slow-mo whoosh when descending stairs (ground within 0.55m)", () => {
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: true,
      grounded: false,
      airTime: 0.25,
      dropped: 0.45,
      groundBelowGap: 0.17,
    }),
    false,
  );
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: true,
      grounded: false,
      airTime: 0.25,
      dropped: 0.5,
      groundBelowGap: 0.55,
    }),
    false,
  );
});

test("shouldWarnFall triggers on genuine open drops into a pit or off a ledge", () => {
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: true,
      grounded: false,
      airTime: 0.2,
      dropped: 0.45,
      groundBelowGap: 1.8,
    }),
    true,
  );
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: true,
      grounded: false,
      airTime: 0.2,
      dropped: 0.45,
      groundBelowGap: Infinity,
    }),
    true,
  );
});

test("shouldWarnFall does not trigger when grounded, empty-handed, or inactive", () => {
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: false,
      grounded: false,
      airTime: 0.3,
      dropped: 1.0,
      groundBelowGap: 3.0,
    }),
    false,
  );
  assert.equal(
    shouldWarnFall({
      active: true,
      hasActivePane: true,
      grounded: true,
      airTime: 0.3,
      dropped: 1.0,
      groundBelowGap: 3.0,
    }),
    false,
  );
  assert.equal(
    shouldWarnFall({
      active: false,
      hasActivePane: true,
      grounded: false,
      airTime: 0.3,
      dropped: 1.0,
      groundBelowGap: 3.0,
    }),
    false,
  );
});

test("resolveSoleGround plants boot on lower tread instead of hovering when heel hangs over upper nosing", () => {
  const res = resolveSoleGround({
    heel: 1.17,
    mid: 1.0,
    toe: 1.0,
    feetY: 1.17,
    stepLimit: 0.32,
    toeLip: 0.06,
  });
  assert.equal(res.ground, 1.0);
  assert.equal(res.descendingStep, true);
  assert.equal(res.riser, false);
  assert.equal(res.inside, true);
});

test("resolveSoleGround supports reaching down more than 0.40m onto a lower stair tread", () => {
  const res = resolveSoleGround({
    heel: 0.66,
    mid: 0.66,
    toe: 0.66,
    feetY: 1.17,
    stepLimit: 0.32,
    toeLip: 0.06,
  });
  assert.equal(res.ground, 0.66);
  assert.equal(res.descendingStep, true);
  assert.equal(res.inside, true);
});

test("resolveSoleGround detects ascending riser when only toe reaches higher step", () => {
  const res = resolveSoleGround({
    heel: 1.0,
    mid: 1.0,
    toe: 1.17,
    feetY: 1.0,
    stepLimit: 0.32,
    toeLip: 0.06,
  });
  assert.equal(res.ground, 1.0);
  assert.equal(res.riser, true);
  assert.equal(res.descendingStep, false);
});

test("resolveSoleGround climbs cleanly once mid and toe are on upper tread", () => {
  const res = resolveSoleGround({
    heel: 1.0,
    mid: 1.17,
    toe: 1.17,
    feetY: 1.0,
    stepLimit: 0.32,
    toeLip: 0.06,
  });
  assert.equal(res.ground, 1.17);
  assert.equal(res.riser, false);
  assert.equal(res.inside, true);
});

test("smoothVerticalRoot smoothly interpolates 0.17m stair steps and snaps on teleports", () => {
  const stepDown = smoothVerticalRoot(1.17, 1.0, true, 1 / 60);
  assert.ok(stepDown < 1.17 && stepDown > 1.0, `expected smooth drop, got ${stepDown}`);

  const teleport = smoothVerticalRoot(1.17, 5.0, true, 1 / 60);
  assert.equal(teleport, 5.0);

  const airborne = smoothVerticalRoot(1.17, 1.0, false, 1 / 60);
  assert.equal(airborne, 1.0);
});

test("airborneFlailFactor stays 0 during brief stair micro-dips and ramps on true falls", () => {
  assert.equal(airborneFlailFactor(true, 0.5), 0);
  assert.equal(airborneFlailFactor(false, 0.05), 0);
  assert.equal(airborneFlailFactor(false, 0.18), 0);
  assert.ok(airborneFlailFactor(false, 0.3) > 0.4);
  assert.equal(airborneFlailFactor(false, 0.6), 1);
});

test("isMechanismAudible silences distant stages and allows nearby mechanisms", () => {
  assert.equal(isMechanismAudible(10, 2, 18, 2.5), true);
  assert.equal(isMechanismAudible(10, 2, 120, 2), false);
  assert.equal(isMechanismAudible(10, 2, 10, 15), false);
});

test("stairDescentSpeedScale gently moderates walking speed only when stepping down a stair", () => {
  assert.equal(stairDescentSpeedScale(true, 1.8, 0.17), 0.72);
  assert.equal(stairDescentSpeedScale(true, 1.8, 0.0), 1);
  assert.equal(stairDescentSpeedScale(true, 1.8, 0.8), 1);
  assert.equal(stairDescentSpeedScale(false, 1.8, 0.17), 1);
});
