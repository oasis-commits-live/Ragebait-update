import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import { Suspense, useEffect, useRef } from "react";
import { Quaternion, Vector3 } from "three";
import { audio } from "@/audio/AudioManager";
import {
  capsuleOffset,
  carryFromHands,
  carryPose,
  handsFromCarry,
  NEAR_RACK,
  runtime,
  slowMo,
  type CarryPose,
} from "@/game/runtime";
import {
  computeMazeMoveInput,
  mazeCameraBlend,
  mazeDepthLimitAt,
  stepMazeCarryYaw,
} from "@/game/maze";
import { evaluatePitHazard, isInPit } from "@/game/pitRecovery";
import { shouldWarnFall, stairDescentSpeedScale } from "@/game/stairGait";
import { input } from "@/input/InputSystem";
import { useInputSettings } from "@/input/settings";
import { ROUTE, stairSurface } from "@/levels/route";
import { footingGroups, playerGroups } from "@/physics/collisionGroups";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { sectionIndexAt } from "@/stages/meta";
import { DELIVERY } from "@/stages/delivery";
import { LAST_BUILT, ROUTE_BOUNDS, WORLD, localX, localY, stageAt } from "@/stages/world";
import { useGameStore } from "@/store/gameStore";
import { WorkerRig } from "./WorkerRig";

const approach = (value: number, target: number, step: number) =>
  value < target ? Math.min(target, value + step) : Math.max(target, value - step);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Lane centre: every stage's walkway, beams and delivery channel sit on z = 0. */
const LANE_Z = 0;

const { stairs, duct, upper } = ROUTE;
const STAIRS_END = stairs.x0 + stairs.steps * stairs.run;
const onStairsAt = (x: number) => x > stairs.x0 - 0.2 && x < STAIRS_END;
const DUCT_BOTTOM = upper.top + duct.clearance;
const G = PHYSICS.glass;
/** The pane's bottom and top edges, measured up from the lower grip in pane space. */
const EDGE_BOTTOM = -G.height / 2 - PHYSICS.carry.lowerAnchor[1];
const EDGE_TOP = G.height / 2 - PHYSICS.carry.lowerAnchor[1];
const probeFeet = new Vector3();
/** The worker's feet in the current stage's own coordinates, for its local geometry. */
const localFeet = new Vector3();
const probeEdge = new Vector3();
const probePose: CarryPose = {
  lower: new Vector3(),
  upper: new Vector3(),
  center: new Vector3(),
  quaternion: new Quaternion(),
};

/**
 * Smallest gap between the pane and the stairs below it (`under`) or the duct
 * above it (`over`), over the next `lookahead` metres of walking with the
 * current carry. Negative means it will hit.
 */
function carryGap(
  feet: Vector3,
  lift: number,
  tilt: number,
  crouch: number,
  edge: "under" | "over",
  lookahead: number,
) {
  let worst = Infinity;
  // Fine steps: the worst moment is the instant before stepping up, when the
  // leading corner meets a riser, and coarse sampling walks straight past it.
  for (let ahead = 0; ahead <= lookahead + 1e-3; ahead += 0.05) {
    const x = feet.x + ahead;
    // The capsule rides on the highest tread under its footprint.
    const y =
      ahead === 0 ? feet.y : Math.max(stairSurface(x - 0.18), stairSurface(x + 0.18), feet.y);
    carryPose(probeFeet.set(x, y, feet.z), lift, tilt, crouch, probePose);
    for (let i = 0; i <= 5; i++) {
      probeEdge
        .set((G.width * i) / 5, edge === "under" ? EDGE_BOTTOM : EDGE_TOP, 0)
        .applyQuaternion(probePose.quaternion)
        .add(probePose.lower);
      if (edge === "under") worst = Math.min(worst, probeEdge.y - stairSurface(probeEdge.x));
      else if (Math.abs(probeEdge.x - duct.x) < duct.halfWidth)
        worst = Math.min(worst, DUCT_BOTTOM - probeEdge.y);
    }
  }
  return worst;
}

/**
 * Kinematic capsule driven by Rapier's character controller. Handles stairs,
 * slopes, walls and falls, reads the carry controls and derives the grip
 * targets the glass is pulled toward.
 */
export function CharacterController() {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const airStart = useRef<number | null>(null);
  const fallWarned = useRef(false);
  const exhausted = useRef(false);
  const blockedTime = useRef(0);
  const hover = useRef(0);
  const descentPace = useRef(1);
  const lastStep = useRef(0);
  const lastProgress = useRef(-1);
  const lastSection = useRef(useGameStore.getState().section);
  const resetKey = useRef(useGameStore.getState().resetKey);
  const pose = useRef<CarryPose | null>(null);
  const spawn = useRef(runtime.spawn.clone());

  useEffect(() => {
    const c = world.createCharacterController(0.02);
    c.enableAutostep(PHYSICS.character.stepHeight, 0.12, false);
    c.enableSnapToGround(PHYSICS.character.snapDistance);
    c.setMaxSlopeClimbAngle(PHYSICS.character.maxSlope);
    c.setApplyImpulsesToDynamicBodies(true);
    c.setCharacterMass(PHYSICS.character.mass);
    controller.current = c;
    return () => {
      controller.current = null;
      world.removeCharacterController(c);
    };
  }, [world]);

  useBeforePhysicsStep(() => {
    const rb = body.current;
    const col = collider.current;
    const c = controller.current;
    const store = useGameStore.getState();
    if (!rb || !col || !c || store.resetKey !== resetKey.current) return;
    const dt = runtime.dt;
    const mv = PHYSICS.movement;
    const cp = PHYSICS.carry;
    const active = store.status === "PLAYING" || store.status === "GLASS_DAMAGED";
    const completed = store.status === "COMPLETED";
    const stage = WORLD[runtime.stageIndex];
    const holdingPane = runtime.glassIntact && (runtime.grip[0] || runtime.grip[1]);

    const localFeetX = localX(runtime.stageIndex, runtime.feet.x);
    const mazeBlend = stage.maze ? mazeCameraBlend(localFeetX, stage.maze) : 0;
    runtime.mazeBlend = mazeBlend;

    // Stagger after a hard knock briefly takes control away.
    runtime.stagger = Math.max(0, runtime.stagger - dt / PHYSICS.stagger.duration);
    const control = active ? 1 - runtime.stagger * 0.75 : 0;
    let horizontal = input.axis("moveLeft", "moveRight") * control;
    const rawDepth = input.axis("depthIn", "depthOut") * control;
    const { ix: moveX, iz: depth } = computeMazeMoveInput(horizontal, rawDepth, mazeBlend);
    horizontal = moveX;
    const crouching = active && input.held("crouch");

    // Bracing is held, and costs stamina; run dry and it needs a moment to come back.
    const br = PHYSICS.brace;
    if (runtime.stamina <= 0) exhausted.current = true;
    if (exhausted.current && runtime.stamina > 0.35) exhausted.current = false;
    runtime.bracing = active && input.held("brace") && !exhausted.current;
    runtime.stamina = runtime.bracing
      ? Math.max(0, runtime.stamina - dt / br.stamina)
      : Math.min(1, runtime.stamina + dt / br.recovery);

    // Once the pane is clamped in, the worker eases back a step to admire it.
    if (completed) {
      const backTo = DELIVERY.x - cp.gripX - 1.45;
      horizontal = runtime.feet.x > backTo ? -0.32 : 0;
    }

    const v = runtime.velocity;
    const footing = runtime.grounded ? 1 : mv.airControl;
    const load = 1 - mv.strainDrag * Math.min(1, runtime.strain);
    const careful = active && runtime.careful;
    const maxSpeed =
      mv.maxSpeed *
      (careful ? mv.careful.speed : 1) *
      (crouching ? mv.crouchSpeed : 1) *
      (runtime.bracing ? mv.braceSpeed : 1) *
      (runtime.narrow ? 0.75 : 1) *
      descentPace.current *
      (stage.coach && onStairsAt(localFeetX) ? mv.stairSpeed : 1);
    // Analog input asks for a pace; reaching it is acceleration, coming down
    // from it is braking, and turning round must first brake to a stop.
    const target = horizontal * maxSpeed;
    const reversing = target !== 0 && Math.sign(target) !== Math.sign(v.x) && Math.abs(v.x) > 0.05;
    const speeding = Math.abs(target) > Math.abs(v.x) && !reversing;
    const rate = speeding
      ? careful
        ? mv.careful.acceleration
        : mv.acceleration
      : reversing
        ? mv.reverseBraking
        : careful
          ? mv.careful.braking
          : mv.braking;
    v.x = approach(v.x, target, rate * footing * load * dt);

    // Inside the top-down maze, W/S matches A/D speed and responsiveness symmetrically.
    const depthMax = mv.depthSpeed * (careful ? 0.6 : 1) + (maxSpeed - mv.depthSpeed * (careful ? 0.6 : 1)) * mazeBlend;
    const targetZ = depth * depthMax;
    const revZ = targetZ !== 0 && Math.sign(targetZ) !== Math.sign(v.z) && Math.abs(v.z) > 0.05;
    const speedZ = Math.abs(targetZ) > Math.abs(v.z) && !revZ;
    const mazeRateZ = speedZ
      ? careful
        ? mv.careful.acceleration
        : mv.acceleration
      : revZ
        ? mv.reverseBraking
        : careful
          ? mv.careful.braking
          : mv.braking;
    const rateZ = mv.depthAcceleration + (mazeRateZ * load - mv.depthAcceleration) * mazeBlend;
    v.z = approach(v.z, targetZ, rateZ * footing * dt);

    // The pane has momentum of its own: whatever the hands pull it with, the
    // body feels in reverse. It drags on a start and carries him on at a stop.
    if (runtime.grounded && active && holdingPane) {
      const pullX = (runtime.gripPull.x * mv.loadReaction) / PHYSICS.character.mass;
      v.x -= clamp(pullX, -3, 3) * dt;
      if (mazeBlend > 0.05) {
        const pullZ = (runtime.gripPull.z * mv.loadReaction) / PHYSICS.character.mass;
        v.z -= clamp(pullZ, -3, 3) * mazeBlend * dt;
      }
    }

    // The load pulls on the worker: an off-centre pane or a wind-blown one tugs him sideways.
    if (runtime.grounded && active) {
      const bal = PHYSICS.balance;
      const offset = holdingPane ? (runtime.glassPosition.z - runtime.feet.z) * (1 - mazeBlend) : 0;
      const k = runtime.narrow ? bal.narrow : bal.wide;
      v.z += (offset * k + (runtime.windForce * bal.windShare) / PHYSICS.character.mass) * dt;
    }
    v.y = runtime.grounded ? 0 : Math.max(-20, v.y + PHYSICS.gravity * dt);

    // Back on his feet after going down: he comes round on solid ground.
    if (runtime.teleport) {
      const t = runtime.teleport;
      runtime.teleport = null;
      rb.setTranslation({ x: t.x, y: t.y + capsuleOffset, z: t.z }, true);
      rb.setNextKinematicTranslation({ x: t.x, y: t.y + capsuleOffset, z: t.z });
      runtime.player.set(t.x, t.y + capsuleOffset, t.z);
      runtime.feet.copy(t);
      runtime.grounded = true;
      runtime.narrow = false;
      runtime.airTime = 0;
      runtime.cameraSnap = true;
      v.set(0, 0, 0);
      airStart.current = null;
      fallWarned.current = false;
      return;
    }

    const pos = rb.translation();
    let dx = v.x * dt;
    let dz = v.z * dt;
    // Out of the site only with the pane in hand. One way: coming back for a
    // new pane he walks in through the same door unhindered.
    const gate = stage.gate;
    const carrying = holdingPane && !runtime.pickup;
    if (active && gate !== undefined && !carrying && pos.x <= gate && pos.x + dx > gate) {
      dx = Math.max(0, gate - pos.x);
      v.x = 0;
      store.forgotPane();
    }
    // One route, start to end: the stages' own geometry does the rest of the walling.
    if (pos.x + dx < ROUTE_BOUNDS[0] || pos.x + dx > ROUTE_BOUNDS[1]) {
      dx = 0;
      v.x = 0;
    }
    // A narrower stage ahead never pins him: stepping back toward the lane is always allowed.
    const depthLimit = stage.maze
      ? mazeDepthLimitAt(localFeetX, stage.maze)
      : (stage.depth ?? mv.depthLimit);
    if (
      Math.abs(pos.z + dz - LANE_Z) > depthLimit &&
      Math.abs(pos.z + dz - LANE_Z) > Math.abs(pos.z - LANE_Z)
    ) {
      dz = 0;
      v.z = 0;
    }
    // No downward push while grounded: snap-to-ground keeps him on the floor, and
    // any vertical component stops Rapier's autostep from climbing the stairs.
    // A rising platform under him carries him up with it (see stages/mechanisms).
    const carried = runtime.grounded ? runtime.carrier : 0;
    runtime.carrier = 0;
    // After a landing the controller can count itself grounded a few
    // centimetres up; one settling nudge puts him back on the floor without
    // a steady downward push that would stop autostep on the stairs.
    const settle = hover.current;
    hover.current = 0;
    const desired = { x: dx, y: runtime.grounded ? carried - settle : v.y * dt, z: dz };
    // Movement solves against level geometry only: a kicked cone must never
    // become a step to ride up on. The capsule body still shoves props aside.
    c.computeColliderMovement(col, desired, undefined, footingGroups);
    const m = c.computedMovement();
    const grounded = c.computedGrounded();
    // Leaning on something heavy that can move (a pallet, a cart): Rapier hands
    // it his momentum, so he keeps pressing rather than stopping dead, but
    // shoving a load that size is slow going.
    let pushing = false;
    for (let i = 0; i < c.numComputedCollisions(); i++) {
      if (c.computedCollision(i)?.collider?.parent()?.isDynamic()) pushing = true;
    }
    runtime.pushing = pushing;
    if (pushing) {
      v.x = clamp(v.x, -mv.pushSpeed, mv.pushSpeed);
      v.z = clamp(v.z, -mv.pushSpeed, mv.pushSpeed);
    }
    // Walking into a wall bleeds off speed, but only once it has truly stopped
    // him: rising counts as progress, and autostep needs a few frames of full
    // pace against a riser before it lifts him onto the tread.
    const progressed = Math.hypot(m.x, Math.max(0, m.y));
    const blocked =
      !pushing && Math.abs(desired.x) > 1e-4 && progressed - carried < Math.abs(desired.x) * 0.4;
    blockedTime.current = blocked ? blockedTime.current + dt : 0;
    if (blockedTime.current > 0.2) v.x *= 0.5;
    if (!pushing && Math.abs(desired.z) > 1e-4 && Math.abs(m.z) < Math.abs(desired.z) * 0.4)
      v.z = 0;

    let next = { x: pos.x + m.x, y: pos.y + m.y, z: pos.z + m.z };

    // Standing needs something under the body's centre: a heel on the corner of
    // a beam is not support, so the worker slips off sideways instead of hovering.
    let supported = grounded;
    // Only a landing leaves him hovering; walking into a riser must not settle.
    const landing = grounded && !runtime.grounded;
    const reach = capsuleOffset + 0.36;
    if (grounded) {
      const ray = new rapier.Ray(next, { x: 0, y: -1, z: 0 });
      const hit = world.castRay(ray, reach, true, undefined, footingGroups, col);
      if (!hit) {
        supported = false;
        v.z += Math.sign(next.z - LANE_Z || 1) * 3 * dt;
      } else {
        // Just landed on the floor directly under him but not touching it:
        // settle next step. A stair edge holding him a riser up is left alone.
        const gap = hit.timeOfImpact - (capsuleOffset - 0.02);
        if (landing && gap > 0.012 && gap < 0.1) hover.current = gap;
      }
    } else if (runtime.grounded && carried === 0) {
      // Stepping down off a stair tread: the capsule rolls past the nosing where
      // Rapier's slope check momentarily drops computedGrounded() even though the
      // next tread sits ~0.17m directly underneath. Follow that tread smoothly
      // down instead of launching into free-fall and bouncing down the flight.
      const stepRay = new rapier.Ray(next, { x: 0, y: -1, z: 0 });
      const stepHit = world.castRay(stepRay, capsuleOffset + 0.38, true, undefined, footingGroups, col);
      if (stepHit) {
        const gap = stepHit.timeOfImpact - (capsuleOffset - 0.02);
        if (gap >= -0.02 && gap <= 0.38) {
          const dropStep = Math.min(Math.max(0, gap), Math.max(1.8, Math.abs(v.x) * 1.35) * dt);
          if (dropStep > 1e-4) {
            c.computeColliderMovement(col, { x: 0, y: -dropStep, z: 0 }, undefined, footingGroups);
            const dm = c.computedMovement();
            next = { x: next.x + dm.x, y: next.y + dm.y, z: next.z + dm.z };
          }
          supported = true;
          v.y = 0;
        }
      }
    }
    // Look one step ahead when walking along x so descending stairs is taken at
    // a natural, controlled pace instead of sprinting off tread edges.
    let aheadDrop: number | null = null;
    if (supported && Math.abs(v.x) > 0.08) {
      const aheadRay = new rapier.Ray(
        { x: next.x + Math.sign(v.x) * 0.32, y: next.y, z: next.z },
        { x: 0, y: -1, z: 0 },
      );
      const aheadHit = world.castRay(aheadRay, capsuleOffset + 0.5, true, undefined, footingGroups, col);
      if (aheadHit) aheadDrop = aheadHit.timeOfImpact - capsuleOffset;
    }
    const targetPace = stairDescentSpeedScale(supported, Math.abs(v.x), aheadDrop);
    descentPace.current = approach(descentPace.current, targetPace, dt * 4.5);

    // Narrow footing: nothing under one side of the stance.
    let narrow = false;
    if (supported) {
      for (const side of [-0.3, 0.3]) {
        const ray = new rapier.Ray(
          { x: next.x, y: next.y, z: next.z + side },
          { x: 0, y: -1, z: 0 },
        );
        if (!world.castRay(ray, reach, true, undefined, footingGroups, col)) narrow = true;
      }
    }
    rb.setNextKinematicTranslation(next);
    runtime.player.set(next.x, next.y, next.z);
    runtime.feet.set(next.x, next.y - capsuleOffset, next.z);
    runtime.grounded = supported;
    runtime.narrow = narrow;

    // Remember the last verified solid footing on this stage for pit rescue.
    const inPit = isInPit(runtime.feet.y, stage.floor);
    if (supported && !narrow && carried === 0 && !inPit) {
      let solidSpan = true;
      for (const dxProbe of [-0.25, 0.25]) {
        const probe = new rapier.Ray(
          { x: next.x + dxProbe, y: next.y, z: next.z },
          { x: 0, y: -1, z: 0 },
        );
        const hit = world.castRay(probe, reach, true, undefined, footingGroups, col);
        if (!hit || Math.abs(hit.timeOfImpact - capsuleOffset) > 0.25) {
          solidSpan = false;
          break;
        }
      }
      if (solidSpan) {
        runtime.lastSafe.copy(runtime.feet);
        runtime.lastSafeStage = runtime.stageIndex;
      }
    }

    // Falls are measured from the last point of contact.
    if (supported) {
      airStart.current = null;
      runtime.airTime = 0;
      fallWarned.current = false;
    } else {
      runtime.airTime += dt;
      if (airStart.current === null) airStart.current = runtime.feet.y;
    }
    const dropped = airStart.current === null ? 0 : airStart.current - runtime.feet.y;
    const hasActivePane = runtime.glassIntact && !runtime.pickup;
    let groundBelowGap = 0;
    if (!supported) {
      const belowRay = new rapier.Ray(next, { x: 0, y: -1, z: 0 });
      const belowHit = world.castRay(
        belowRay,
        capsuleOffset + 0.65,
        true,
        undefined,
        footingGroups,
        col,
      );
      groundBelowGap = belowHit ? Math.max(0, belowHit.timeOfImpact - capsuleOffset) : Infinity;
    }
    if (
      !fallWarned.current &&
      shouldWarnFall({
        active,
        hasActivePane,
        grounded: supported,
        airTime: runtime.airTime,
        dropped,
        groundBelowGap,
      })
    ) {
      fallWarned.current = true;
      if (store.settings.slowMotion) {
        slowMo(0.4, 0.9);
        audio.slowdown();
      }
    }
    const pitAction = evaluatePitHazard({
      active,
      feetY: runtime.feet.y,
      stageFloorY: stage.floor,
      dropped,
      fallDistance: mv.fallDistance,
      hasActivePane,
    });
    if (pitAction === "fail-fall") {
      const safeDrop =
        runtime.lastSafeStage === runtime.stageIndex ? runtime.lastSafe.y - runtime.feet.y : 0;
      runtime.fallDrop = Math.max(dropped, safeDrop, 0.4);
      store.fail("fall");
    } else if (pitAction === "recover-empty") {
      audio.footstep(1);
      store.recoverFromPit();
    }

    // Each hand is raised and lowered on its own. Both together lift the pane;
    // one against the other tips it about the grips.
    if (active) {
      const handRate =
        cp.handSpeed *
        useInputSettings.getState().handSpeed *
        (input.held("fine") ? cp.fineFactor : 1);
      const h = runtime.hands;
      h[0] += input.axis("leftDown", "leftUp") * handRate * dt + input.mouseHand(0) * dt;
      h[1] += input.axis("rightDown", "rightUp") * handRate * dt + input.mouseHand(1) * dt;
      const carry = carryFromHands(h);
      runtime.lift = clamp(carry.lift, cp.liftMin, cp.liftMax);
      runtime.tilt = clamp(carry.tilt, cp.tiltMin, cp.tiltMax);
      // At the edge of his reach a hand stops instead of winding up past it.
      if (runtime.lift !== carry.lift || runtime.tilt !== carry.tilt) {
        runtime.hands = handsFromCarry(runtime.lift, runtime.tilt);
      }
    }
    runtime.crouch = approach(runtime.crouch, crouching ? 1 : 0, dt * 4);
    runtime.carryYaw = stepMazeCarryYaw({
      currentYaw: runtime.carryYaw,
      vx: holdingPane && !runtime.pickup ? v.x : 0,
      vz: holdingPane && !runtime.pickup ? v.z : 0,
      mazeBlend: holdingPane && !runtime.pickup ? mazeBlend : 0,
      dt,
    });
    pose.current = carryPose(
      runtime.feet,
      runtime.lift,
      runtime.tilt,
      runtime.crouch,
      pose.current ?? undefined,
      runtime.carryYaw,
    );
    runtime.handTargets[0].copy(pose.current.upper);
    runtime.handTargets[1].copy(pose.current.lower);
    runtime.targetQuaternion.copy(pose.current.quaternion);

    // Coaching: predict whether the pane clears the stairs, then the duct after them.
    localFeet.set(
      localX(runtime.stageIndex, runtime.feet.x),
      localY(runtime.stageIndex, runtime.feet.y),
      runtime.feet.z,
    );
    const fx = localFeet.x;
    const reminders = useInputSettings.getState().reminders;
    const slipped =
      active && runtime.glassIntact && !runtime.pickup && (!runtime.grip[0] || !runtime.grip[1]);
    if (runtime.pickup && runtime.grip[0] && runtime.grip[1]) runtime.pickup = false;
    const coaching = reminders && active && runtime.glassIntact && !slipped && !!stage.coach;
    const args = [localFeet, runtime.lift, runtime.tilt, runtime.crouch] as const;
    // The duct warning starts on the last steps, so there is time to level out,
    // but never overrides a pane that is about to strike a step. Each warning
    // clears only with real margin, so it does not flicker on the threshold.
    const onStairs = fx > stairs.x0 - 2 && fx < STAIRS_END;
    const underDuct = fx > STAIRS_END - 1 && fx < duct.x + duct.halfWidth;
    let stairsLow = false;
    if (coaching && onStairs) {
      // Judge the whole remaining climb, so the warning comes while there is
      // still time to tip the pane. The real pane rides about 8 cm below its
      // target while climbing, so the prediction keeps that in hand.
      const warned = runtime.coach === "stairs-low" || runtime.coach === "stairs-lift";
      const gap = carryGap(...args, "under", Math.min(3, STAIRS_END - fx));
      // Stepping up jolts the pane, so "clear" keeps a margin for the swing.
      stairsLow = gap < (warned ? 0.32 : 0.26);
    }
    const ductLow =
      coaching &&
      underDuct &&
      !stairsLow &&
      carryGap(...args, "over", 1.6) < (runtime.coach === "duct-low" ? 0.12 : 0.06);
    // A slipped hand is always called out: it never takes hold again unaided.
    // On the long walk back the return sign says where to go; the pickup steps wait for the rack.
    const farFromRack =
      store.flags.returning && !!runtime.rack && Math.abs(runtime.feet.x - runtime.rack.x) > NEAR_RACK;
    if (active && runtime.pickup) runtime.coach = reminders && !farFromRack ? "pickup" : "";
    else if (slipped) runtime.coach = "regrip";
    else if (!coaching) runtime.coach = "";
    // Fully tipped back and still low: the only lever left is lifting.
    else if (stairsLow)
      runtime.coach = runtime.tilt <= cp.tiltMin + 0.01 ? "stairs-lift" : "stairs-low";
    else if (ductLow) runtime.coach = "duct-low";
    // On the last steps the duct is the next thing that matters, so its all-clear wins.
    else if (underDuct) runtime.coach = "duct-ok";
    else if (onStairs) runtime.coach = "stairs-ok";
    else runtime.coach = "";

    // Footsteps follow the walk cycle.
    const speed = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4);
    if (supported && speed > 0.15) {
      runtime.stepPhase += speed * dt * mv.cadence;
      const stepIndex = Math.floor(runtime.stepPhase / Math.PI);
      if (stepIndex !== lastStep.current) {
        lastStep.current = stepIndex;
        audio.footstep(crouching ? 0.6 : 1);
      }
    }

    if (active) {
      // Walking over a seam moves him into the next stage (or back into the last), and nothing stops.
      const here = stageAt(runtime.feet.x, runtime.stageIndex);
      if (here !== runtime.stageIndex) {
        store.enterStage(here);
        lastSection.current = useGameStore.getState().section;
        lastProgress.current = -1;
        return;
      }
      const start = stage.spawn.x;
      const end = stage.install ? DELIVERY.x - cp.gripX - 0.65 : stage.exit;
      const progress = Math.floor(((runtime.feet.x - start) / (end - start)) * 100);
      if (progress !== lastProgress.current) {
        lastProgress.current = progress;
        store.updateProgress(progress);
      }
      const section = sectionIndexAt(stage, runtime.feet.x);
      if (section !== lastSection.current) {
        lastSection.current = section;
        store.enterSection(section);
      }
      // The end of the built route, pane in hand, is the end of this delivery. Without it, nothing.
      if (runtime.stageIndex === LAST_BUILT && runtime.feet.x >= stage.exit && supported) {
        if (holdingPane && !runtime.pickup) store.clearStage();
        else store.forgotPane();
      }
    }
  });

  const s = spawn.current;
  return (
    <>
      <RigidBody
        ref={body}
        type="kinematicPosition"
        colliders={false}
        position={[s.x, s.y + capsuleOffset, s.z]}
        enabledRotations={[false, false, false]}
      >
        <CapsuleCollider
          ref={collider}
          args={[PHYSICS.character.halfHeight, PHYSICS.character.radius]}
          collisionGroups={playerGroups}
        />
      </RigidBody>
      <Suspense fallback={null}>
        <WorkerRig />
      </Suspense>
    </>
  );
}
