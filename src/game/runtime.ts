import { Quaternion, Vector3, type Object3D } from "three";
import type { Crack } from "@/components/Glass/cracks";
import { PHYSICS, type Spawn } from "@/physics/PhysicsConfig";

const C = PHYSICS.carry;
const UP = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const qYaw = new Quaternion();
const qTilt = new Quaternion();

/**
 * Mutable per-frame simulation state shared between physics callbacks, the
 * renderer and lightweight HUD readouts. Kept outside React to avoid rerenders.
 *
 * Hand index 0 is the worker's left hand: far side, upper grip.
 * Hand index 1 is his right hand: near side, lower grip.
 */
export type CarryCoach =
  | ""
  | "stairs-low"
  | "stairs-lift"
  | "stairs-ok"
  | "duct-low"
  | "duct-ok"
  | "regrip"
  | "pickup";

/** Something the worker can operate where he stands, shown as a prompt. */
export type Interactable = { id: string; label: string; progress?: number };

/** A pane resting in a rack: the feet position, lift and tilt at which the grips meet it. */
export type RestPose = { x: number; y: number; z: number; lift: number; tilt: number };

/** Last blow the pane took, kept so a failure can say exactly what happened. */
export type Hit = {
  label: string;
  part: string;
  speed: number;
  amount: number;
  /** Integrity just before this blow. */
  before: number;
  time: number;
};

export const runtime = {
  /** Simulated seconds since the attempt began (slows down in slow motion). */
  time: 0,
  /** Size of the substep currently being simulated. */
  dt: PHYSICS.maxSubstep,
  /** Unscaled seconds of frame time (clamped per frame), used for slow motion and cinematics. */
  realTime: 0,
  /** realTime when the current cinematic (intro, failure, install) began. */
  cineStart: 0,
  timeScale: 1,
  slowScale: 1,
  slowUntil: 0,
  spawn: new Vector3(),
  /** The stage the worker is in; physics systems read their stage data through it. */
  stageIndex: 0,
  /** True until the worker first takes hold of a pane that started in a rack. */
  pickup: false,
  /** Where the waiting pane stands, for telling the worker how far off it is. */
  rack: null as Vector3 | null,
  /** When the title screen handed over to play: the camera glides from the title shot from here. */
  titleOut: -100,
  /** During the ending's storyboards: the place being shown, so the lights follow the shot. */
  cineFocus: null as Vector3 | null,
  /** The ending's long look out of the window: warm, far light over the whole city. */
  endingLight: false,
  /** Set to move the worker at the next physics step (coming round after a fall). */
  teleport: null as Vector3 | null,
  /** Last verified solid ground position on the route, for pit recovery. */
  lastSafe: new Vector3(),
  /** Stage index that `lastSafe` belongs to. */
  lastSafeStage: -1,
  /** realTime of the last empty-handed pit recovery, to break fall loops. */
  lastPitRecovery: -100,
  /** Set on teleport so the camera cuts straight to the respawned worker. */
  cameraSnap: false,
  /** Upward travel of a moving platform under the worker this substep. */
  carrier: 0,
  /** The mechanism the worker can operate right now, if any. */
  interact: null as Interactable | null,
  /** Cracks on the pane now, and as it was when this stage began (restored on a restart). */
  cracks: [] as Crack[],
  stageCracks: [] as Crack[],
  player: new Vector3(),
  feet: new Vector3(),
  velocity: new Vector3(),
  grounded: true,
  /** True while leaning on something heavy that can move. */
  pushing: false,
  /** True while standing on footing narrower than the worker's stance. */
  narrow: false,
  airTime: 0,
  crouch: 0,
  /**
   * Each hand's height offset from its rest grip, in metres. Raising both lifts
   * the pane; raising one while lowering the other tips it about the grips.
   */
  hands: [0, 0] as [number, number],
  /** Lift and tilt that result from the two hands, derived every step. */
  lift: C.liftRest as number,
  tilt: C.tiltRest as number,
  /** Top-down maze camera blend (0 = side-view rail, 1 = full overhead top-down). */
  mazeBlend: 0,
  /** 2D carry yaw in radians around +Y (0 = +X, +PI/2 = -Z / North) used inside the maze. */
  carryYaw: 0,
  /** Careful footing: a slower, finer gait the player toggles. */
  careful: false,
  /** 0..1 while a controller restart is being held. */
  restartHold: 0,
  grip: [true, true] as [boolean, boolean],
  gripTimer: [0, 0] as [number, number],
  overload: 0,
  /** Where each hand wants its grip point to be. */
  handTargets: [new Vector3(), new Vector3()] as [Vector3, Vector3],
  /** Where each grip point on the pane actually is. */
  anchors: [new Vector3(), new Vector3()] as [Vector3, Vector3],
  /** Orientation the hands are trying to hold the pane at. */
  targetQuaternion: new Quaternion(),
  strain: 0,
  /** Sum of the hands' pull on the pane this step; the worker feels the opposite. */
  gripPull: new Vector3(),
  /** Contextual carry coaching for the stairs and the low duct; empty elsewhere. */
  coach: "" as CarryCoach,
  bracing: false,
  stamina: 1,
  stepPhase: 0,
  glassPosition: new Vector3(),
  glassQuaternion: new Quaternion(),
  glassLinvel: new Vector3(),
  glassAngvel: new Vector3(),
  glassIntact: true,
  /** Rendered pane, so the hands follow its interpolated pose exactly. */
  glassObject: null as Object3D | null,
  /** Wind strength at the pane, 0..1, and the forecast the warning lamp shows. */
  wind: 0,
  windForecast: 0,
  /** Sideways wind load on the pane in newtons (positive toward the camera). */
  windForce: 0,
  /**
   * Openings that blow only while something lets air through them, 0..1 by
   * name; a gated wind zone (see stages/meta) is still unless its gate is open.
   */
  windGates: {} as Record<string, number>,
  shake: 0,
  /** Camera punch-in, 0..1, decays on its own. */
  punch: 0,
  stagger: 0,
  staggerDir: 0,
  installProgress: 0,
  installed: false,
  /** Live checklist for the install, valid while the pane is near the station. */
  installNear: false,
  installChecks: { centred: false, upright: false, seated: false, still: false },
  lastDamageTime: -100,
  lastGripLoss: -100,
  impactLocal: new Vector3(),
  lastHit: null as Hit | null,
  /** Height of the fall that ended the run, for the incident report. */
  fallDrop: 0,
};

/** Within this many metres of the rack, the pickup coaching takes over from the return sign. */
export const NEAR_RACK = 3;

/** Grip points on the pane's trailing edge: [0] left hand (upper), [1] right hand (lower). */
export const GRIP_ANCHORS = [
  new Vector3(C.upperAnchor[0], C.upperAnchor[1], 0),
  new Vector3(C.lowerAnchor[0], C.lowerAnchor[1], 0),
] as const;

export const capsuleOffset = PHYSICS.character.halfHeight + PHYSICS.character.radius + 0.02;

export type CarryPose = {
  lower: Vector3;
  upper: Vector3;
  center: Vector3;
  quaternion: Quaternion;
};

/** Pane pose the worker's grip is aiming for, from his feet, lift, tilt, crouch and optional 2D yaw. */
export function carryPose(
  feet: Vector3,
  lift: number,
  tilt: number,
  crouch: number,
  out?: CarryPose,
  yaw = 0,
): CarryPose {
  const pose = out ?? {
    lower: new Vector3(),
    upper: new Vector3(),
    center: new Vector3(),
    quaternion: new Quaternion(),
  };
  if (Math.abs(yaw) > 1e-4) {
    qYaw.setFromAxisAngle(UP, yaw);
    qTilt.setFromAxisAngle(Z, -tilt);
    pose.quaternion.copy(qYaw).multiply(qTilt);
    pose.lower.set(
      feet.x + Math.cos(yaw) * C.gripX,
      feet.y + lift - crouch * C.crouchDrop,
      feet.z - Math.sin(yaw) * C.gripX,
    );
  } else {
    pose.quaternion.setFromAxisAngle(Z, -tilt);
    pose.lower.set(feet.x + C.gripX, feet.y + lift - crouch * C.crouchDrop, feet.z);
  }
  pose.center
    .set(-C.lowerAnchor[0], -C.lowerAnchor[1], 0)
    .applyQuaternion(pose.quaternion)
    .add(pose.lower);
  pose.upper
    .set(C.upperAnchor[0], C.upperAnchor[1], 0)
    .applyQuaternion(pose.quaternion)
    .add(pose.center);
  return pose;
}

/** Lift and tilt from the two hand offsets: the pane pivots about the midpoint between the grips. */
export function carryFromHands(hands: readonly [number, number]) {
  return {
    lift: C.liftRest + (hands[0] + hands[1]) / 2,
    // Raising the left (upper) hand above the right tips the top back.
    tilt: C.tiltRest - C.handLever * (hands[0] - hands[1]),
  };
}

/** The hand offsets that produce a given lift and tilt; used to stop hands winding past a limit. */
export function handsFromCarry(lift: number, tilt: number): [number, number] {
  const sum = 2 * (lift - C.liftRest);
  const diff = (C.tiltRest - tilt) / C.handLever;
  return [(sum + diff) / 2, (sum - diff) / 2];
}

/** Briefly slows the simulation; the strongest request wins. */
export function slowMo(scale: number, seconds: number) {
  const until = runtime.realTime + seconds;
  if (runtime.realTime < runtime.slowUntil && scale > runtime.slowScale) return;
  runtime.slowScale = scale;
  runtime.slowUntil = until;
}

export function cameraKick(shake: number, punch = 0) {
  runtime.shake = Math.min(1, runtime.shake + shake);
  runtime.punch = Math.min(1, Math.max(runtime.punch, punch));
}

export function resetRuntime(spawn?: Spawn, rest?: RestPose) {
  const r = runtime;
  if (spawn) r.spawn.set(spawn.x, spawn.y, spawn.z);
  const s = r.spawn;
  r.teleport = null;
  r.lastSafe.copy(s);
  r.lastSafeStage = r.stageIndex;
  r.lastPitRecovery = -100;
  r.cameraSnap = true;
  r.cineFocus = null;
  r.endingLight = false;
  r.time = 0;
  r.dt = PHYSICS.maxSubstep;
  r.timeScale = 1;
  r.slowScale = 1;
  r.slowUntil = 0;
  r.feet.copy(s);
  r.player.set(s.x, s.y + capsuleOffset, s.z);
  r.velocity.set(0, 0, 0);
  r.grounded = true;
  r.narrow = false;
  r.pushing = false;
  r.airTime = 0;
  r.crouch = 0;
  r.hands = [0, 0];
  r.lift = C.liftRest;
  r.tilt = C.tiltRest;
  r.mazeBlend = 0;
  r.carryYaw = 0;
  r.careful = false;
  r.restartHold = 0;
  r.grip = rest ? [false, false] : [true, true];
  r.pickup = !!rest;
  r.carrier = 0;
  r.interact = null;
  r.cracks = r.stageCracks.slice();
  r.gripTimer = [0, 0];
  r.overload = 0;
  r.strain = 0;
  r.gripPull.set(0, 0, 0);
  r.coach = "";
  r.bracing = false;
  r.stamina = 1;
  r.stepPhase = 0;
  const pose = carryPose(s, r.lift, r.tilt, 0);
  r.handTargets[0].copy(pose.upper);
  r.handTargets[1].copy(pose.lower);
  r.targetQuaternion.copy(pose.quaternion);
  // The pane starts in his hands, or standing in a rack for him to take.
  r.rack = null;
  if (rest) placePane(rest);
  else setPane(pose);
  r.shake = 0;
  r.punch = 0;
  r.stagger = 0;
  r.staggerDir = 0;
  r.fallDrop = 0;
}

/** A fresh, whole pane at `pose`, with nothing left over from the last one. */
function setPane(pose: CarryPose) {
  const r = runtime;
  r.anchors[0].copy(pose.upper);
  r.anchors[1].copy(pose.lower);
  r.glassPosition.copy(pose.center);
  r.glassQuaternion.copy(pose.quaternion);
  r.glassLinvel.set(0, 0, 0);
  r.glassAngvel.set(0, 0, 0);
  r.glassIntact = true;
  r.wind = 0;
  r.windForecast = 0;
  r.windForce = 0;
  r.installProgress = 0;
  r.installed = false;
  r.installNear = false;
  r.installChecks = { centred: false, upright: false, seated: false, still: false };
  r.lastDamageTime = -100;
  r.lastGripLoss = -100;
  r.impactLocal.set(0, 0, 0);
  r.lastHit = null;
}

/**
 * Stands a new pane in a rack for the worker to come and take, without
 * touching the worker himself: he keeps his place, and has to walk to it.
 */
export function placePane(rest: RestPose) {
  const r = runtime;
  setPane(carryPose(new Vector3(rest.x, rest.y, rest.z), rest.lift, rest.tilt, 0));
  r.rack = new Vector3(rest.x, rest.y, rest.z);
  r.cracks = [];
  r.stageCracks = [];
  r.grip = [false, false];
  r.gripTimer = [0, 0];
  r.pickup = true;
  r.overload = 0;
  r.strain = 0;
  r.gripPull.set(0, 0, 0);
  r.hands = [0, 0];
  r.lift = C.liftRest;
  r.tilt = C.tiltRest;
}
