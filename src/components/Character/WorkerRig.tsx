import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useMemo, useRef } from "react";
import {
  MathUtils,
  Quaternion,
  Vector3,
  type Bone,
  type Group,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { angleDiff } from "@/game/maze";
import { GRIP_ANCHORS, runtime } from "@/game/runtime";
import { airborneFlailFactor, resolveSoleGround, smoothVerticalRoot } from "@/game/stairGait";
import { pointer } from "@/input/InputSystem";
import { footingGroups } from "@/physics/collisionGroups";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { useGameStore } from "@/store/gameStore";
import { repairSkinWeights } from "./skinRepair";

/*
 * The imported worker: a single skinned mesh on a 22-bone rig, 2.2 units tall,
 * modelled facing +z. The rig stands at the capsule's feet turned to face +x,
 * so his left side (bones ending in L) is the far side, away from the camera.
 *
 * Everything is procedural: two-bone IK puts the hands on the pane's real grip
 * points, the legs plant on whatever the feet raycast hits, and the spine,
 * neck and head react to load, balance, wind and impacts.
 */

const MODEL_URL = `${import.meta.env.BASE_URL}models/worker.glb`;
useGLTF.preload(MODEL_URL);

const BONES = [
  "Root",
  "Hips",
  "Spine",
  "Chest",
  "Neck",
  "Head",
  "ShoulderL",
  "UpperArmL",
  "ForearmL",
  "HandL",
  "ShoulderR",
  "UpperArmR",
  "ForearmR",
  "HandR",
  "ThighL",
  "ShinL",
  "FootL",
  "ToeL",
  "ThighR",
  "ShinR",
  "FootR",
  "ToeR",
] as const;
type BoneName = (typeof BONES)[number];
type Rig = Record<BoneName, Bone>;

type Tips = { handEndL: number[]; handEndR: number[] };
const FALLBACK_TIPS: Tips = {
  handEndL: [0.3055, 0.8322, -0.0163],
  handEndR: [-0.3069, 0.8322, -0.0163],
};

/** Rig joint heights we rely on, measured from the model in its rest pose. */
const SHOULDER_HEIGHT = 1.538;
const HEAD_FRONT = 0.33;
const ANKLE_HEIGHT = 0.186;
const TOE_FORWARD = 0.19;
const STANCE = 0.12;
const STRIDE = 0.3;
const PALM = 0.085;
/** Wrist to fingertip. */
const HAND_LENGTH = 0.2;
/** The furthest a hand bends at the wrist from its relaxed line along the forearm. */
const WRIST_BEND = 1.1;

/*
 * The head, cap and all, as an ellipsoid in the Head bone's space (its rest
 * rotation is identity, so these are the model's axes): centre and semi-axes
 * from the mesh's head vertices. Hands are kept outside it.
 */
const HEAD_CENTER = new Vector3(0, 0.205, 0.06);
const HEAD_AXES = new Vector3(0.215, 0.245, 0.27);

/* Feet: how far above the feet the ground is probed from (above any step he
 * could climb), and where the heel and toe of the boot are from the ankle. */
const FOOT_PROBE = 0.45;
const HEEL_BACK = 0.1;
const TOE_REACH = 0.25;
/** Highest surface a foot may stand on, above his feet: a step he could climb, no more. */
const FOOT_STEP = PHYSICS.character.stepHeight + 0.05;
/**
 * A toe more than this above the rest of the boot is over the next riser, not
 * on its tread. Cobbles and dock plates are lower: the boot just rides them.
 */
const TOE_LIP = 0.1;

/*
 * The title screen: he stands turned three-quarters toward the camera and
 * follows the cursor with his head, neck and a little of his chest, for as
 * long as it keeps moving. Put it on him and he leans back, palms up.
 */
const TITLE_TURN = 0.62;
const CURSOR_ATTENTION_MS = 4000;
const cursorTmp = {
  eye: new Vector3(),
  a: new Vector3(),
  b: new Vector3(),
  n: new Vector3(),
  d: new Vector3(),
  look: new Vector3(),
};

const tmp = {
  a: new Vector3(),
  b: new Vector3(),
  c: new Vector3(),
  d: new Vector3(),
  e: new Vector3(),
  q: new Quaternion(),
  q2: new Quaternion(),
  dir: new Vector3(),
  pole: new Vector3(),
  normal: new Vector3(),
  move: new Vector3(),
  fwd: new Vector3(),
  left: new Vector3(),
};
const Z = new Vector3(0, 0, 1);

/** Rotates a rest-aligned bone so its child joint points at a world target. */
function aim(bone: Bone, childRest: Vector3, target: Vector3, weight = 1) {
  bone.updateWorldMatrix(true, false);
  const p = bone.getWorldPosition(tmp.a);
  const parent = bone.parent as Object3D;
  const inv = parent.getWorldQuaternion(tmp.q).invert();
  const dir = tmp.dir.subVectors(target, p);
  if (dir.lengthSq() < 1e-8) return;
  dir.normalize().applyQuaternion(inv);
  tmp.q2.setFromUnitVectors(childRest, dir);
  if (weight < 1) bone.quaternion.identity().slerp(tmp.q2, weight);
  else bone.quaternion.copy(tmp.q2);
  bone.updateWorldMatrix(false, false);
}

/** Classic two-bone IK: places the middle joint on the pole side, then aims both bones. */
function solveTwoBone(
  upper: Bone,
  lower: Bone,
  end: Bone,
  target: Vector3,
  pole: Vector3,
  rest: { upper: Vector3; lower: Vector3; a: number; b: number },
) {
  upper.updateWorldMatrix(true, false);
  const root = upper.getWorldPosition(tmp.b);
  const toTarget = tmp.c.subVectors(target, root);
  const dist = MathUtils.clamp(toTarget.length(), 0.05, rest.a + rest.b - 1e-3);
  const axis = toTarget.normalize();
  const cos = MathUtils.clamp(
    (rest.a * rest.a + dist * dist - rest.b * rest.b) / (2 * rest.a * dist),
    -1,
    1,
  );
  const sin = Math.sqrt(1 - cos * cos);
  const bend = tmp.d.subVectors(pole, root);
  bend.addScaledVector(axis, -bend.dot(axis));
  if (bend.lengthSq() < 1e-8) bend.set(0, -1, 0);
  bend.normalize();
  const joint = tmp.e
    .copy(root)
    .addScaledVector(axis, rest.a * cos)
    .addScaledVector(bend, rest.a * sin);
  const reach = tmp.pole.copy(root).addScaledVector(axis, dist);
  aim(upper, rest.upper, joint.clone());
  aim(lower, rest.lower, reach.clone());
  end.updateWorldMatrix(false, false);
}

const damp = (from: number, to: number, rate: number, dt: number) =>
  MathUtils.damp(from, to, rate, dt);

/** A probe that started inside something taller than a step: the foot cannot go there. */
const INSIDE = Number.POSITIVE_INFINITY;

const headTmp = { p: new Vector3(), q: new Vector3() };

/**
 * Pushes a world point out of the head ellipsoid, to `margin` beyond its surface.
 * Returns true when it had to move.
 */
function keepOutOfHead(head: Bone, point: Vector3, margin: number) {
  const p = head.worldToLocal(headTmp.p.copy(point)).sub(HEAD_CENTER);
  const q = headTmp.q.set(
    p.x / (HEAD_AXES.x + margin),
    p.y / (HEAD_AXES.y + margin),
    p.z / (HEAD_AXES.z + margin),
  );
  const len = q.length();
  if (len >= 1) return false;
  if (len < 1e-5) q.set(0, 1, 0);
  else q.divideScalar(len);
  p.set(q.x * (HEAD_AXES.x + margin), q.y * (HEAD_AXES.y + margin), q.z * (HEAD_AXES.z + margin));
  point.copy(head.localToWorld(p.add(HEAD_CENTER)));
  return true;
}

export function WorkerRig() {
  const gltf = useGLTF(MODEL_URL);
  const { world, rapier } = useRapier();
  const root = useRef<Group>(null);

  const rig = useMemo(() => {
    const scene = cloneSkinned(gltf.scene);
    const bones = {} as Rig;
    const tips = (gltf.userData?.tips as Tips | undefined) ?? FALLBACK_TIPS;
    scene.traverse((o) => {
      if ((o as Bone).isBone && BONES.includes(o.name as BoneName))
        bones[o.name as BoneName] = o as Bone;
      const mesh = o as SkinnedMesh;
      if (mesh.isSkinnedMesh) {
        repairSkinWeights(mesh, {
          L: new Vector3(...tips.handEndL),
          R: new Vector3(...tips.handEndR),
        });
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        const mat = mesh.material as MeshStandardMaterial;
        mat.envMapIntensity = 0.55;
        mat.roughness = 0.74;
      }
    });
    const rest = Object.fromEntries(BONES.map((n) => [n, bones[n].position.clone()])) as Record<
      BoneName,
      Vector3
    >;
    const unit = (v: Vector3) => v.clone().normalize();
    const limb = (a: BoneName, b: BoneName) => ({
      upper: unit(rest[a]),
      lower: unit(rest[b]),
      a: rest[a].length(),
      b: rest[b].length(),
    });
    // Hand tips in each hand bone's own space (rest rotations are identity).
    const handJoint = (side: "L" | "R") => {
      const p = new Vector3();
      let o: Object3D | null = bones[`Hand${side}`];
      while (o && o !== bones.Root) {
        p.add(o.position);
        o = o.parent;
      }
      return p;
    };
    const handTip = {
      L: new Vector3(...tips.handEndL).sub(handJoint("L")).normalize(),
      R: new Vector3(...tips.handEndR).sub(handJoint("R")).normalize(),
    };
    return {
      scene,
      bones,
      rest,
      handTip,
      arm: { L: limb("ForearmL", "HandL"), R: limb("ForearmR", "HandR") },
      leg: { L: limb("ShinL", "FootL"), R: limb("ShinR", "FootR") },
      clavicle: { L: unit(rest.UpperArmL), R: unit(rest.UpperArmR) },
      foot: { L: unit(rest.ToeL), R: unit(rest.ToeR) },
    };
  }, [gltf]);

  const sm = useRef({
    walk: 0,
    lean: 0.1,
    roll: 0,
    drop: 0,
    legDrop: 0,
    back: 0,
    yaw: 0,
    /** Which way he faces along the route, +1 or -1, and the turned heading easing toward it. */
    face: 1,
    heading: Math.PI / 2,
    /** 0 arms at his sides, 1 hands up at the pane: eased, so they never snap. */
    reach: 0,
    lookYaw: 0,
    lookPitch: 0,
    ground: [0, 0] as [number, number],
    visualY: null as number | null,
    /** 0..1: how much of the title-screen pose is in, eased so Start blends out of it. */
    menu: 0,
    /** 0..1: the cursor is on him and he is backing off from it. */
    shy: 0,
    /** The last click on him that he has already flinched at. */
    poked: -Infinity,
    /** How far each planted boot has eased back off a riser in front of it. */
    toeBack: [0, 0] as [number, number],
    flinch: 0,
    endTime: -1,
  });

  const ray = useMemo(() => new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }), [rapier]);

  useFrame((state, delta) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05) * Math.max(0.2, runtime.timeScale);
    const s = sm.current;
    const { bones: B, rest } = rig;
    const store = useGameStore.getState();
    const failed = store.status === "FAILED";
    const done = store.status === "COMPLETED";
    const feet = runtime.feet;
    const v = runtime.velocity;
    const time = state.clock.elapsedTime;

    // ---- Reset to bind pose ----
    for (const n of BONES) {
      B[n].quaternion.identity();
      B[n].position.copy(rest[n]);
    }

    // ---- Body placement ----
    const speed = Math.hypot(v.x, v.z);
    s.walk = damp(
      s.walk,
      runtime.grounded ? Math.min(1, speed / PHYSICS.movement.maxSpeed) : 0,
      8,
      dt,
    );
    // Facing: with the pane in his hands he always faces down the route, toward
    // its leading edge. Empty-handed he turns to face where he walks: back
    // toward the rack after a breakage, and round to the pane once he is at it.
    const gripping = runtime.glassIntact && (runtime.grip[0] || runtime.grip[1]);
    const g0 = runtime.glassPosition;
    if (done || gripping) s.face = 1;
    else if (!failed && Math.abs(v.x) > 0.25) s.face = Math.sign(v.x);
    else if (!failed && runtime.pickup && Math.abs(g0.x - feet.x) > 0.3) s.face = Math.sign(g0.x - feet.x);
    // The turn swings through facing the camera, never with his back to it.
    // On the title he stands turned partway toward it, to watch the cursor.
    const menu = store.status === "MENU";
    s.menu = damp(s.menu, menu ? 1 : 0, 4, dt);
    const inMaze = runtime.mazeBlend > 0.05 || Math.abs(runtime.carryYaw) > 0.001;
    let targetHeading = (s.face * Math.PI) / 2 - (menu ? TITLE_TURN : 0);
    if (!menu && inMaze) {
      if (gripping) {
        targetHeading = Math.PI / 2 + runtime.carryYaw;
      } else if (!failed && speed > 0.15) {
        targetHeading = Math.atan2(v.x, v.z);
      }
    }
    s.heading += angleDiff(s.heading, targetHeading) * (1 - Math.exp(-(menu ? 3 : 8) * dt));
    const fwd = tmp.fwd.set(Math.sin(s.heading), 0, Math.cos(s.heading));
    // His left: the far side of the lane while he faces down the route.
    const left = tmp.left.set(fwd.z, 0, -fwd.x);
    // A slight turn toward depth steps in side-view; disabled when 2D carryYaw handles facing.
    s.yaw = damp(
      s.yaw,
      MathUtils.clamp(-v.z * 0.25 * fwd.x, -0.22, 0.22) * (1 - runtime.mazeBlend),
      6,
      dt,
    );
    if (s.visualY === null || Math.abs(feet.y - s.visualY) > 0.65) {
      s.visualY = feet.y;
      s.ground[0] = feet.y;
      s.ground[1] = feet.y;
      s.legDrop = 0;
    } else {
      s.visualY = smoothVerticalRoot(s.visualY, feet.y, runtime.grounded, dt);
    }
    g.position.set(feet.x, s.visualY, feet.z);
    g.rotation.set(0, s.heading + s.yaw, 0);

    // Hips drop for crouching and to bring the shoulders within reach of low grips.
    const lowGrip = runtime.handTargets[1].y - feet.y;
    const reachDrop = Math.max(0, SHOULDER_HEIGHT - 0.06 - (lowGrip + 0.42));
    const carrying = runtime.glassIntact && !done && (runtime.grip[0] || runtime.grip[1]);
    const wantDrop = Math.min(0.42, Math.max(runtime.crouch * 0.26, carrying ? reachDrop : 0));
    s.drop = damp(s.drop, wantDrop, 7, dt);

    // ---- Title screen: the cursor has his attention ----
    const cam = state.camera;
    let cursorLook: Vector3 | null = null;
    let over = false;
    if (menu && pointer.inside && performance.now() - pointer.movedAt < CURSOR_ATTENTION_MS) {
      const eye = cursorTmp.eye.set(feet.x, feet.y + 1.85 - s.drop, feet.z);
      // Is it on him? A box on screen from his boots to his cap, his width.
      const base = cursorTmp.a.set(feet.x, feet.y + 0.1, feet.z).project(cam);
      const crown = cursorTmp.b.set(feet.x, feet.y + 2.2 - s.drop, feet.z).project(cam);
      const aspect = state.size.width / Math.max(1, state.size.height);
      const tall = crown.y - base.y;
      over =
        pointer.y > base.y &&
        pointer.y < crown.y + tall * 0.05 &&
        Math.abs((pointer.x - (base.x + crown.x) / 2) * aspect) < tall * 0.17;
      // He looks at whatever is under the cursor a metre or so in front of
      // him, so from where you sit his eyes are on it.
      const toCam = cursorTmp.n.subVectors(cam.position, eye).normalize();
      const dir = cursorTmp.d.set(pointer.x, pointer.y, 0.5).unproject(cam).sub(cam.position).normalize();
      const denom = dir.dot(toCam);
      if (Math.abs(denom) > 1e-3) {
        const plane = cursorTmp.a.copy(eye).addScaledVector(toCam, 1.1).sub(cam.position);
        const t = plane.dot(toCam) / denom;
        if (t > 0) cursorLook = cursorTmp.look.copy(cam.position).addScaledVector(dir, t);
      }
    }
    s.shy = damp(s.shy, over ? 1 : 0, over ? 7 : 2.5, dt);
    // A click on him: a start, as if someone had tapped the glass.
    if (menu && over && pointer.tapAt > s.poked && performance.now() - pointer.tapAt < 300) {
      s.poked = pointer.tapAt;
      s.flinch = 1;
    }

    // Lean: forward under the load, deeper when squatting, back when the pane nears his face.
    const paneUp = tmp.a.set(0, 1, 0).applyQuaternion(runtime.glassQuaternion);
    const headY = feet.y + 1.95 - s.drop;
    const edgeFwd =
      (runtime.anchors[1].x - feet.x) * fwd.x +
      (runtime.anchors[1].z - feet.z) * fwd.z +
      (paneUp.y > 0.2
        ? ((headY - runtime.anchors[1].y) * (paneUp.x * fwd.x + paneUp.z * fwd.z)) / paneUp.y
        : 0.5);
    const clearance = edgeFwd - (HEAD_FRONT + s.lean * 0.6);
    s.back = damp(s.back, carrying ? MathUtils.clamp((0.1 - clearance) * 2.2, 0, 0.4) : 0, 6, dt);
    const accelLean = MathUtils.clamp((v.x * fwd.x + v.z * fwd.z) * 0.05, -0.08, 0.1);
    const strain = runtime.strain;
    const leanTarget =
      (carrying ? 0.1 : 0.04) +
      s.drop * 0.55 +
      accelLean +
      strain * 0.07 -
      s.back -
      s.shy * 0.13 +
      (failed ? 0.25 : 0);
    s.lean = damp(s.lean, leanTarget, 5, dt);

    // Balance: lean the torso against a load that is pulling him sideways.
    const offsetZ = runtime.glassIntact ? (g0.z - feet.z) * (1 - runtime.mazeBlend) : 0;
    const rollTarget = MathUtils.clamp(offsetZ * 0.5 + runtime.windForce * 0.0012, -0.3, 0.3);
    s.roll = damp(s.roll, carrying ? rollTarget : 0, 5, dt);
    s.flinch = Math.max(runtime.stagger, s.flinch - dt * 3);

    // ---- Gait ----
    // The left boot is furthest forward at sin(phase) = 1, the right at -1 (see
    // the legs below). The pelvis turns with the leading leg and the shoulders
    // turn against it, so each arm swings forward with the opposite leg. The hips
    // ride highest over the supporting foot, shift over it, and dip a little on
    // the side that swings through.
    const phase = runtime.stepPhase;
    const stride = Math.sin(phase);
    /** +1 at the left foot's mid-stance, -1 at the right's. */
    const support = -Math.cos(phase);
    const bob = 0.022 * s.walk * Math.cos(2 * phase);
    /** How far his shoulders turn with the walk, which his head takes back out. */
    const shoulderTurn = 0.05 * s.walk * stride;
    B.Hips.position.y = rest.Hips.y - s.drop - s.legDrop - 0.02 * s.walk + bob;
    B.Hips.position.x = rest.Hips.x + 0.022 * s.walk * support;
    B.Hips.position.z = rest.Hips.z - s.drop * 0.18;
    B.Hips.rotation.set(0.05 * s.drop, -0.08 * s.walk * stride, 0.03 * s.walk * support);

    const breath = Math.sin(time * (1.6 + strain * 1.4)) * 0.012 * (1 + strain);
    const tremble = strain > 0.7 ? Math.sin(time * 37) * 0.008 * (strain - 0.7) * 3 : 0;
    const flinch = s.flinch * Math.sin(Math.min(1, s.flinch) * Math.PI) * 0.3;
    B.Spine.rotation.set(s.lean * 0.5 - flinch * 0.5, 0.1 * s.walk * stride, -s.roll * 0.5);
    // On the title his chest takes a share of the turn toward the cursor.
    B.Chest.rotation.set(
      s.lean * 0.45 + breath + tremble - flinch,
      0.03 * s.walk * stride + s.lookYaw * 0.3 * s.menu,
      -s.roll * 0.6 + tremble,
    );

    // ---- Head look ----
    let look: Vector3;
    if (failed) look = tmp.b.set(g0.x, Math.max(feet.y - 1, g0.y - 1), g0.z);
    else if (done) look = tmp.b.set(g0.x, g0.y + 0.4, g0.z);
    else if (carrying && (strain > 0.75 || runtime.stagger > 0.1))
      look = tmp.b.copy(runtime.anchors[1]);
    else if (carrying)
      look = tmp.b.set(
        g0.x + fwd.x * 0.6 + v.x * 0.4,
        feet.y + 1.0 + (runtime.narrow ? -0.6 : 0),
        runtime.mazeBlend > 0.05 ? g0.z + fwd.z * 0.6 + v.z * 0.3 : g0.z * 0.5,
      );
    // On the title: the cursor on him gets a straight look back at you; a
    // moving cursor is followed; left alone, he looks out at you now and then,
    // and back toward the job.
    else if (menu && s.shy > 0.5) look = tmp.b.copy(cam.position);
    else if (menu && cursorLook) look = tmp.b.copy(cursorLook);
    else if (menu && Math.sin(time * 0.42) > -0.3) look = tmp.b.copy(cam.position);
    // Empty-handed: eyes on the way ahead, a little down at his footing.
    else
      look = tmp.b.set(
        feet.x + fwd.x * 2.4 + v.x * 0.4,
        feet.y + 1.1 + (runtime.narrow ? -0.6 : 0),
        feet.z + fwd.z * 2.4,
      );
    const local = g.worldToLocal(tmp.c.copy(look));
    const hx = local.x;
    const hy = local.y - (1.75 - s.drop);
    const hz = local.z;
    // With his chest helping on the title, his head can turn further.
    const yawLimit = 0.6 + 0.35 * s.menu;
    const yaw = MathUtils.clamp(Math.atan2(hx, Math.max(0.05, hz)), -yawLimit, yawLimit);
    const pitch = MathUtils.clamp(-Math.atan2(hy, Math.hypot(hx, hz)), -0.45, 0.55);
    const lookRate = cursorLook ? 8 : 5;
    s.lookYaw = damp(s.lookYaw, yaw, lookRate, dt);
    s.lookPitch = damp(s.lookPitch, pitch, lookRate, dt);
    const torsoPitch = s.lean * 0.95 - flinch * 1.5;
    // The turn is shared out so no one joint twists far, and it comes before the
    // nod ("YXZ"): a head turned toward you and looking up stays level, rather
    // than nodding about his shoulders' axis and rolling onto one side.
    B.Neck.rotation.set(
      (s.lookPitch - torsoPitch) * 0.4 - s.back * 0.5,
      s.lookYaw * (0.45 - 0.1 * s.menu) - shoulderTurn,
      s.roll * 0.4,
      "YXZ",
    );
    B.Head.rotation.set(
      (s.lookPitch - torsoPitch) * 0.6 - s.back * 0.6,
      s.lookYaw * (0.55 - 0.2 * s.menu),
      s.roll * 0.3,
      "YXZ",
    );

    g.updateMatrixWorld(true);

    // ---- Legs: stride along the direction of travel, planted by raycast ----
    const moving = tmp.move.set(v.x, 0, v.z);
    if (moving.lengthSq() > 1e-4) moving.normalize();
    else moving.set(0, 0, 0);
    /** 1 walking the way he faces, -1 backing up, 0 stepping sideways. */
    const along = moving.dot(fwd);
    /** Heel and toe roll through each step, only walking forward. */
    const footRoll = s.walk * Math.max(0, along);
    const legs = [
      { side: "L" as const, sign: 1, offset: 0 },
      { side: "R" as const, sign: -1, offset: Math.PI },
    ];
    const ankles: Vector3[] = [];
    /** Each boot's lift off the ground, apart from its heel peeling up. */
    const lifts: number[] = [];
    const descending: boolean[] = [];
    let excess = 0;
    // Ground height under one point, from above any step he could climb onto.
    const probe = (x: number, z: number) => {
      ray.origin = { x, y: feet.y + FOOT_PROBE, z };
      const hit = world.castRay(ray, FOOT_PROBE + 0.65, true, undefined, footingGroups);
      if (!hit) return Number.NEGATIVE_INFINITY;
      if (hit.timeOfImpact < 1e-3) return INSIDE;
      return feet.y + FOOT_PROBE - hit.timeOfImpact;
    };
    // What the whole boot would stand on with its ankle at (x, z): handles
    // ascending risers without clipping, and descending treads without hovering
    // when the heel briefly overhangs the upper nosing.
    const sole = (x: number, z: number) => {
      const heel = probe(x - fwd.x * HEEL_BACK, z - fwd.z * HEEL_BACK);
      const mid = probe(x, z);
      const toe = probe(x + fwd.x * TOE_REACH, z + fwd.z * TOE_REACH);
      if (heel === INSIDE || mid === INSIDE || toe === INSIDE) {
        return { g: INSIDE, riser: false, descendingStep: false };
      }
      const res = resolveSoleGround({
        heel: Number.isFinite(heel) ? heel : null,
        mid: Number.isFinite(mid) ? mid : null,
        toe: Number.isFinite(toe) ? toe : null,
        feetY: feet.y,
        stepLimit: FOOT_STEP,
        toeLip: TOE_LIP,
        maxDrop: 0.65,
      });
      if (!res.inside && Math.max(heel, mid, toe) > feet.y + FOOT_STEP) {
        return { g: INSIDE, riser: false, descendingStep: false };
      }
      return { g: res.ground, riser: res.riser, descendingStep: res.descendingStep };
    };
    legs.forEach((leg, i) => {
      const ph = phase + leg.offset;
      const stride = STRIDE * s.walk;
      // His left foot sits on his left: the far side while he faces down the route.
      const footAt = (k: number): [number, number] => [
        feet.x + moving.x * stride * k + fwd.x * 0.02 + left.x * leg.sign * STANCE,
        feet.z + left.z * leg.sign * STANCE + moving.z * stride * k,
      ];
      let [fx, fz] = footAt(Math.sin(ph));
      const lift = Math.max(0, Math.cos(ph)) * 0.13 * s.walk;
      // The heel peels up before the boot pushes off behind him.
      const heelUp = 0.05 * footRoll * Math.max(0, -Math.sin(ph)) ** 3;
      let ground = feet.y;
      let isDesc = false;
      if (runtime.grounded) {
        // A stride into a wall or a box too tall to step on is pulled back
        // toward him until the boot is clear of it, rather than through it.
        let at = sole(fx, fz);
        for (const k of [0.5, 0]) {
          if (at.g !== INSIDE) break;
          [fx, fz] = footAt(Math.sin(ph) * k);
          at = sole(fx, fz);
        }
        // Standing right up against it, the boot itself reaches past his body:
        // it draws back until the toe is clear instead of sitting in the face.
        for (const back of [0.05, 0.1, 0.15]) {
          if (at.g !== INSIDE) break;
          const bx = fx - fwd.x * back;
          const bz = fz - fwd.z * back;
          const tryAt = sole(bx, bz);
          if (tryAt.g === INSIDE) continue;
          [fx, fz, at] = [bx, bz, tryAt];
        }
        // A planted boot with only its toe over a riser eases back onto its own
        // tread, flat, instead of hovering at the next one or poking into it.
        const swinging = Math.cos(ph) > 0 && s.walk > 0.05;
        let back = 0;
        if (at.riser && !swinging) {
          for (const b of [0.07, 0.14]) {
            const tryAt = sole(fx - fwd.x * b, fz - fwd.z * b);
            if (tryAt.g === INSIDE || tryAt.riser) continue;
            back = b;
            break;
          }
        }
        s.toeBack[i] = damp(s.toeBack[i], back, 20, dt);
        if (s.toeBack[i] > 0.002) {
          const bx = fx - fwd.x * s.toeBack[i];
          const bz = fz - fwd.z * s.toeBack[i];
          const tryAt = sole(bx, bz);
          if (tryAt.g !== INSIDE) [fx, fz, at] = [bx, bz, tryAt];
        }
        ground = at.g === INSIDE ? feet.y : at.g;
        isDesc = at.descendingStep;
        // Swinging toward a higher step: lift the foot to it early, so it
        // goes over the edge, not into the riser. Swinging toward a lower
        // step: lower smoothly toward the landing tread as the swing finishes.
        if (swinging) {
          const [lx, lz] = footAt(1);
          const landing = sole(lx, lz).g;
          if (landing !== INSIDE) {
            if (landing > ground) ground = landing;
            else if (landing < ground - 0.05) {
              const progress = MathUtils.clamp((Math.sin(ph) + 1) * 0.5, 0, 1);
              ground = MathUtils.lerp(ground, landing, progress * progress);
              isDesc = true;
            }
          }
        }
      }
      // Track upward steps briskly and downward treads cleanly without hovering.
      s.ground[i] = damp(s.ground[i], ground, ground > s.ground[i] ? 45 : 30, dt);
      const air = airborneFlailFactor(runtime.grounded, runtime.airTime);
      const flail = air * Math.sin(time * 9 + leg.offset) * 0.12;
      const stepLift = isDesc ? lift * 0.65 : lift;
      const ankle = new Vector3(
        fx + flail * fwd.x + left.x * leg.sign * air * 0.06,
        s.ground[i] + ANKLE_HEIGHT + stepLift + heelUp + air * 0.18,
        fz + flail * fwd.z + left.z * leg.sign * air * 0.06,
      );
      ankles.push(ankle);
      lifts.push(stepLift + air * 0.18);
      descending.push(isDesc);
      const thigh = B[`Thigh${leg.side}`];
      thigh.updateWorldMatrix(true, false);
      const hip = thigh.getWorldPosition(tmp.a);
      const reach = rig.leg[leg.side].a + rig.leg[leg.side].b - 0.01;
      excess = Math.max(excess, hip.distanceTo(ankle) - reach);
    });
    // Lower the hips just enough when a foot reaches down to a lower step,
    // without compounding previous frames' drop into a deep squat.
    const wantLegDrop = MathUtils.clamp(excess > 0 ? s.legDrop + excess : s.legDrop * 0.4, 0, 0.24);
    s.legDrop = damp(s.legDrop, wantLegDrop, wantLegDrop > s.legDrop ? 16 : 12, dt);
    g.updateMatrixWorld(true);
    legs.forEach((leg, i) => {
      const thigh = B[`Thigh${leg.side}`];
      thigh.updateWorldMatrix(true, false);
      const hip = thigh.getWorldPosition(new Vector3());
      // Knees point the way he faces.
      const pole = tmp.pole.set(
        hip.x + fwd.x + left.x * leg.sign * 0.12,
        hip.y - 0.2,
        hip.z + fwd.z + left.z * leg.sign * 0.12,
      );
      solveTwoBone(
        thigh,
        B[`Shin${leg.side}`],
        B[`Foot${leg.side}`],
        ankles[i],
        pole.clone(),
        rig.leg[leg.side],
      );
      // Keep the boot flat on the ground it stands on, with natural heel-toe
      // roll on flat ground and flatter forefoot landing when stepping down stairs.
      const toeUp =
        (descending[i] ? 0.01 : 0.05) * footRoll * Math.max(0, Math.sin(phase + leg.offset)) ** 4;
      const toe = tmp.c.set(
        ankles[i].x + fwd.x * TOE_FORWARD + left.x * leg.sign * 0.02,
        s.ground[i] + 0.06 + lifts[i] * (descending[i] ? 0.2 : 0.4) + toeUp,
        ankles[i].z + fwd.z * TOE_FORWARD + left.z * leg.sign * 0.02,
      );
      aim(B[`Foot${leg.side}`], rig.foot[leg.side], toe.clone());
    });

    // ---- Arms ----
    const pane = runtime.glassObject;
    const normal = tmp.normal.copy(Z).applyQuaternion(runtime.glassQuaternion);
    const arms = [
      { side: "L" as const, index: 0, sign: 1 },
      { side: "R" as const, index: 1, sign: -1 },
    ];
    if (done && s.endTime < 0) s.endTime = time;
    if (!done) s.endTime = -1;
    const since = done ? time - s.endTime : 0;
    // The hands come up only to hold the pane, or to take it when he is right at
    // the rack facing it. Everywhere else he walks with his arms at his sides.
    const atRack =
      runtime.glassIntact &&
      runtime.pickup &&
      fwd.x > 0.5 &&
      Math.abs(g0.x - feet.x) < 2.1 &&
      Math.abs(g0.z - feet.z) < 0.9;
    s.reach = damp(s.reach, gripping || atRack ? 1 : 0, gripping ? 12 : 4.5, dt);
    for (const arm of arms) {
      const shoulder = B[`Shoulder${arm.side}`];
      const upper = B[`UpperArm${arm.side}`];
      upper.updateWorldMatrix(true, false);
      const sh = upper.getWorldPosition(new Vector3());
      const palm = new Vector3();
      // The way the fingers point, when a pose needs more than the hand relaxed
      // along the forearm, and how far into that pose he is.
      let posed: { dir: Vector3; weight: number } | null = null;
      // A natural walk: each arm swings with the opposite leg, so the right arm
      // comes forward with the left boot, at sin(phase) = 1. The arms hang from
      // the shoulders with the elbows a little soft, swing further forward than
      // back, and bend more at the elbow on the way forward.
      const step = -arm.sign * stride * along;
      const forward = Math.max(0, step) * s.walk;
      const swing = 0.06 + (step > 0 ? 0.42 : 0.3) * step * s.walk;
      const armLength =
        (0.99 - 0.055 * forward) * (rig.arm[arm.side].a + rig.arm[arm.side].b) + PALM;
      const hang = tmp.e
        .copy(sh)
        .addScaledVector(fwd, Math.sin(swing) * armLength)
        .addScaledVector(left, arm.sign * 0.06);
      hang.y -= Math.cos(swing) * armLength;
      const holding = runtime.glassIntact && !done && pane && (gripping || s.reach > 0.002);
      if (holding) {
        // Palms on opposite faces of the trailing edge: right hand near side, left hand far side.
        pane.updateWorldMatrix(true, false);
        palm.copy(GRIP_ANCHORS[arm.index]).applyMatrix4(pane.matrixWorld);
        palm.addScaledVector(normal, -arm.sign * 0.04);
        if (!runtime.grip[arm.index] && runtime.pickup) {
          // Not yet holding: the hands sit where the player is steering them,
          // so lining them up with the grip pads is something you can see.
          palm.copy(runtime.handTargets[arm.index]).addScaledVector(normal, -arm.sign * 0.04);
        } else if (!runtime.grip[arm.index]) {
          // Lost grip: grasping after the pane, as far as the arm will go.
          const reach = rig.arm[arm.side].a + rig.arm[arm.side].b + PALM;
          const to = tmp.c.subVectors(palm, sh);
          if (to.length() > reach) palm.copy(sh).addScaledVector(to.normalize(), reach);
          palm.y += Math.sin(time * 14 + arm.index) * 0.04;
        }
        // Raising them to the pane, or letting them fall back to his sides.
        if (!gripping && s.reach < 0.999) palm.lerpVectors(hang, palm, s.reach);
      } else if (failed) {
        // Hands to the head, the universal gesture of a broken pane: palms on
        // the sides of the cap above the ears (within reach, unlike its crown),
        // fingers up and back along it.
        B.Head.updateWorldMatrix(true, false);
        palm.set(arm.sign * 0.25, 0.27, 0.02);
        B.Head.localToWorld(palm);
        posed = {
          dir: new Vector3(-arm.sign * 0.42, 0.85, -0.3)
            .normalize()
            .applyQuaternion(B.Head.getWorldQuaternion(tmp.q)),
          weight: 1,
        };
      } else if (done && arm.side === "R" && since > 0.5 && since < 2.6) {
        // A small fist pump for the near hand.
        const pump = Math.min(1, (since - 0.5) * 3) * (1 + Math.sin(since * 9) * 0.08);
        palm.set(feet.x + 0.12, feet.y + 1.45 + 0.75 * pump, feet.z + 0.32);
      } else if (done && arm.side === "L") {
        palm.set(feet.x + 0.06, feet.y + 1.02, feet.z - 0.3);
      } else {
        palm.copy(hang);
        // The cursor on him on the title: "easy now". Hands up in front of his
        // chest, fingers up, palms toward you and each other.
        if (s.shy > 0.01) {
          const guard = tmp.c
            .copy(sh)
            .addScaledVector(fwd, 0.32)
            .addScaledVector(left, arm.sign * 0.07);
          guard.y -= 0.1;
          palm.lerp(guard, s.shy);
          posed = {
            dir: new Vector3()
              .addScaledVector(fwd, 0.4)
              .addScaledVector(left, arm.sign * 0.12)
              .setY(0.9)
              .normalize(),
            weight: s.shy,
          };
        }
      }
      // Clavicle protraction: the shoulder rolls forward toward a reach.
      aim(
        shoulder,
        rig.clavicle[arm.side],
        tmp.c
          .copy(palm)
          .add(
            tmp.d.set(
              left.x * arm.sign * 0.35,
              0.25,
              left.z * arm.sign * 0.35 + (palm.z - sh.z) * 0.2,
            ),
          ),
        0.22,
      );
      // Never into his own head, whatever the pose asks for.
      keepOutOfHead(B.Head, palm, 0.035);
      upper.updateWorldMatrix(true, false);
      const shoulderPos = upper.getWorldPosition(new Vector3());
      const toPalm = new Vector3().subVectors(palm, shoulderPos).normalize();
      const handDir = posed ? toPalm.clone().lerp(posed.dir, posed.weight).normalize() : toPalm;
      const wrist = palm.clone().addScaledVector(handDir, -PALM);
      keepOutOfHead(B.Head, wrist, 0.045);
      // Elbows out and back from the way he faces.
      const pole = new Vector3(
        shoulderPos.x - fwd.x * 0.35 + left.x * arm.sign * 0.55,
        shoulderPos.y - 0.55,
        shoulderPos.z - fwd.z * 0.35 + left.z * arm.sign * 0.55,
      );
      solveTwoBone(
        upper,
        B[`Forearm${arm.side}`],
        B[`Hand${arm.side}`],
        wrist,
        pole,
        rig.arm[arm.side],
      );
      const hand = B[`Hand${arm.side}`];
      hand.updateWorldMatrix(true, false);
      const wristPos = hand.getWorldPosition(new Vector3());
      // Relaxed, the hand carries on along the forearm as it was modelled. On the
      // pane it lines up from the shoulder and the fingers wrap forward over the
      // edge; a pose turns it its own way.
      const relaxed = rig.handTip[arm.side]
        .clone()
        .applyQuaternion(B[`Forearm${arm.side}`].getWorldQuaternion(tmp.q));
      const hold = holding ? s.reach : 0;
      const aimDir = relaxed.clone().lerp(toPalm, hold);
      if (posed) aimDir.lerp(posed.dir, posed.weight);
      const wrap = 0.25 * hold * (1 - (posed?.weight ?? 0));
      aimDir
        .normalize()
        .addScaledVector(tmp.d.set(fwd.x, -0.67, fwd.z), wrap)
        .normalize();
      // However a pose asks for it, the wrist bends only so far.
      const bend = Math.acos(MathUtils.clamp(aimDir.dot(relaxed), -1, 1));
      if (bend > WRIST_BEND) {
        const across = tmp.d
          .copy(aimDir)
          .addScaledVector(relaxed, -aimDir.dot(relaxed))
          .normalize();
        aimDir
          .copy(relaxed)
          .multiplyScalar(Math.cos(WRIST_BEND))
          .addScaledVector(across, Math.sin(WRIST_BEND));
      }
      const fingers = wristPos.clone().addScaledVector(aimDir, 0.12);
      // The fingertips stay outside the head too: the hand turns out rather than in.
      const tip = wristPos.clone().addScaledVector(fingers.clone().sub(wristPos).normalize(), HAND_LENGTH);
      if (keepOutOfHead(B.Head, tip, 0.015)) fingers.copy(tip);
      aim(hand, rig.handTip[arm.side], fingers);
    }
  }, 0.2);

  return (
    <group ref={root}>
      <primitive object={rig.scene} />
    </group>
  );
}
