import {
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  LineBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Group,
} from "three";
import { audio } from "@/audio/AudioManager";
import { bandIndex, fragility } from "@/game/integrity";
import { GRIP_ANCHORS, cameraKick, runtime, slowMo } from "@/game/runtime";
import { windSpeed } from "@/game/wind";
import { input } from "@/input/InputSystem";
import { ROUTE, stairSurface } from "@/levels/route";
import { glassGroups } from "@/physics/collisionGroups";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { DELIVERY } from "@/stages/delivery";
import { WORLD, localX, localY, stageAt } from "@/stages/world";
import { useGameStore, type FailureCause } from "@/store/gameStore";
import { buildCrackGeometry, type Crack } from "./cracks";
import { ShatterSystem, type ShatterSnapshot } from "./ShatterSystem";

const G = PHYSICS.glass;
const HW = G.width / 2;
const HH = G.height / 2;

const paneMaterial = new MeshPhysicalMaterial({
  color: "#ecfff9",
  transmission: 0.86,
  // A faint self-tint keeps the pane reading pale teal even against dark backdrops.
  emissive: "#86d8c6",
  emissiveIntensity: 0.12,
  thickness: 0.08,
  roughness: 0.03,
  ior: 1.52,
  metalness: 0,
  attenuationColor: new Color("#8fd6c8"),
  attenuationDistance: 1.8,
  specularIntensity: 1,
  clearcoat: 1,
  clearcoatRoughness: 0.05,
  envMapIntensity: 1.6,
});
const edgeMaterial = new MeshStandardMaterial({
  color: "#8bd0c2",
  emissive: "#2c6a60",
  emissiveIntensity: 0.45,
  roughness: 0.15,
  metalness: 0.1,
  transparent: true,
  opacity: 0.92,
});
const bottomEdgeMaterial = new MeshStandardMaterial({
  color: "#4f8a80",
  roughness: 0.25,
  metalness: 0.15,
});
const gripPadMaterial = new MeshStandardMaterial({ color: "#2b2f36", roughness: 0.85 });
const crackMaterial = new LineBasicMaterial({ color: "#f6ffff", transparent: true, opacity: 0.9 });
const sheenMaterial = new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    void main(){
      float d = vUv.x * 0.9 + vUv.y * 0.62;
      float a = exp(-pow((d - 0.62) / 0.07, 2.0)) * 0.13
              + exp(-pow((d - 0.82) / 0.022, 2.0)) * 0.2
              + exp(-pow((d - 0.30) / 0.03, 2.0)) * 0.06;
      float edge = smoothstep(0.0, 0.03, vUv.x) * smoothstep(0.0, 0.03, 1.0 - vUv.x)
                 * smoothstep(0.0, 0.02, vUv.y) * smoothstep(0.0, 0.02, 1.0 - vUv.y);
      gl_FragColor = vec4(vec3(0.92, 1.0, 0.98) * a * edge, 1.0);
    }`,
});

// Candidate impact points: corners (more fragile), edge midpoints and centre.
// Local +x is the leading side (away from the grips), -x the rear the worker holds.
const PROBES = [
  { p: new Vector3(-HW, -HH, 0), corner: true, part: "rear bottom corner" },
  { p: new Vector3(HW, -HH, 0), corner: true, part: "leading bottom corner" },
  { p: new Vector3(-HW, HH, 0), corner: true, part: "rear top corner" },
  { p: new Vector3(HW, HH, 0), corner: true, part: "leading top corner" },
  { p: new Vector3(0, -HH, 0), corner: false, part: "bottom edge" },
  { p: new Vector3(0, HH, 0), corner: false, part: "top edge" },
  { p: new Vector3(-HW, 0, 0), corner: false, part: "rear edge" },
  { p: new Vector3(HW, 0, 0), corner: false, part: "leading edge" },
  { p: new Vector3(0, 0, 0), corner: false, part: "face" },
];
/** Existing cracks this close to a new blow weaken the glass there. */
const WEAK_RADIUS = 0.45;
const STAIRS_END = ROUTE.stairs.x0 + ROUTE.stairs.steps * ROUTE.stairs.run;

/** What the pane hit, for the incident report: a named obstacle, or a best guess from where. */
function contactLabel(named: string | null, dynamic: boolean, point: Vector3) {
  if (named) return named;
  if (dynamic) return "a loose prop";
  const lx = localX(runtime.stageIndex, point.x);
  if (
    WORLD[runtime.stageIndex].coach &&
    lx > ROUTE.stairs.x0 - 0.1 &&
    lx < STAIRS_END &&
    localY(runtime.stageIndex, point.y) < stairSurface(lx) + 0.25
  )
    return "the stairs";
  if (point.y < runtime.feet.y + 0.25) return "the floor";
  return "the structure";
}
const UP = new Vector3(0, 1, 0);
const NORMAL = new Vector3(0, 0, 1);
const BOTTOM = new Vector3(0, -HH, 0);
const AREA = G.width * G.height;

const t = {
  pos: new Vector3(),
  quat: new Quaternion(),
  err: new Quaternion(),
  inv: new Quaternion(),
  lin: new Vector3(),
  ang: new Vector3(),
  prevLin: new Vector3(),
  prevAng: new Vector3(),
  world: new Vector3(),
  r: new Vector3(),
  vp: new Vector3(),
  force: new Vector3(),
  torque: new Vector3(),
  other: new Vector3(),
  dir: new Vector3(),
  normal: new Vector3(),
  grip: new Vector3(),
  hit: new Vector3(),
  contact: new Vector3(),
  local: new Vector3(),
};

const pointVelocity = (lin: Vector3, ang: Vector3, r: Vector3, out: Vector3) =>
  out.crossVectors(ang, r).add(lin);

export function GlassController() {
  const body = useRef<RapierRigidBody>(null);
  const visual = useRef<Group>(null);
  // A pane carried in from the last stage keeps every crack it had.
  const [cracks, setCracks] = useState<Crack[]>(() => runtime.stageCracks.slice());
  const [snapshot, setSnapshot] = useState<ShatterSnapshot | null>(null);
  const shattered = useRef(false);
  const lastImpact = useRef(-1);
  const lastCrush = useRef(-1);
  const windTick = useRef(0);
  const warned = useRef(false);
  const lastStress = useRef(0);
  const resetKey = useRef(useGameStore.getState().resetKey);
  // A new pane in the rack remounts this one: the old pane's callbacks must go quiet.
  const paneKey = useRef(useGameStore.getState().paneKey);
  // Set by resetRuntime: in the worker's hands, or standing in the stage's rack.
  const start = useMemo(
    () => ({ position: runtime.glassPosition.clone(), quaternion: runtime.glassQuaternion.clone() }),
    [],
  );
  const crackGeometry = useMemo(() => buildCrackGeometry(cracks), [cracks]);
  const cracksRef = useRef(cracks);
  cracksRef.current = cracks;
  useEffect(() => {
    if (isCurrent()) runtime.cracks = cracks;
  }, [cracks]);
  useEffect(() => () => crackGeometry.dispose(), [crackGeometry]);
  useEffect(() => {
    runtime.glassObject = visual.current;
    return () => {
      if (runtime.glassObject === visual.current) runtime.glassObject = null;
    };
  }, [snapshot]);

  const isCurrent = () => {
    const s = useGameStore.getState();
    return s.resetKey === resetKey.current && s.paneKey === paneKey.current;
  };

  const shatter = useCallback(() => {
    if (shattered.current) return;
    shattered.current = true;
    runtime.glassIntact = false;
    runtime.grip = [false, false];
    cameraKick(1, 1);
    if (useGameStore.getState().settings.slowMotion) slowMo(0.25, 1.5);
    audio.shatter();
    input.rumble(1, 1, 420);
    setSnapshot({
      position: runtime.glassPosition.clone(),
      quaternion: runtime.glassQuaternion.clone(),
      linvel: runtime.glassLinvel.clone(),
      angvel: runtime.glassAngvel.clone(),
      impact: runtime.impactLocal.clone(),
    });
  }, []);

  useEffect(
    () =>
      useGameStore.subscribe((s) => {
        if (
          s.resetKey === resetKey.current &&
          s.paneKey === paneKey.current &&
          s.status === "FAILED" &&
          s.integrity <= 0
        )
          shatter();
      }),
    [shatter],
  );

  const loseGrip = (i: number) => {
    runtime.grip[i] = false;
    runtime.gripTimer[i] = 0;
    runtime.lastGripLoss = runtime.time;
    audio.slip();
    input.rumble(0.25, 0.7, 160);
    cameraKick(0.2, 0.55);
    if (useGameStore.getState().settings.slowMotion) slowMo(0.45, 0.75);
  };

  useBeforePhysicsStep(() => {
    const rb = body.current;
    if (!rb || shattered.current || !isCurrent()) return;
    rb.resetForces(true);
    rb.resetTorques(true);
    const store = useGameStore.getState();
    const dt = runtime.dt;
    const gp = PHYSICS.grip;
    const tr = rb.translation();
    const rq = rb.rotation();
    const lv = rb.linvel();
    const av = rb.angvel();
    t.pos.set(tr.x, tr.y, tr.z);
    t.quat.set(rq.x, rq.y, rq.z, rq.w);
    t.lin.set(lv.x, lv.y, lv.z);
    t.ang.set(av.x, av.y, av.z);
    t.prevLin.copy(t.lin);
    t.prevAng.copy(t.ang);
    runtime.glassPosition.copy(t.pos);
    runtime.glassQuaternion.copy(t.quat);
    runtime.glassLinvel.copy(t.lin);
    runtime.glassAngvel.copy(t.ang);
    if (runtime.installed) return;

    const active = store.status === "PLAYING" || store.status === "GLASS_DAMAGED";
    const holding = store.status !== "FAILED" && store.status !== "COMPLETED";
    const fBoost = runtime.bracing ? PHYSICS.brace.forceBoost : 1;
    const tBoost = runtime.bracing ? PHYSICS.brace.torqueBoost : 1;
    let strain = 0;
    let hands = 0;
    t.grip.set(0, 0, 0);
    runtime.gripPull.set(0, 0, 0);

    // Each hand is a capped spring-damper pulling its grip point toward the hand.
    for (let i = 0; i < 2; i++) {
      t.world.copy(GRIP_ANCHORS[i]).applyQuaternion(t.quat).add(t.pos);
      runtime.anchors[i].copy(t.world);
      const target = runtime.handTargets[i];
      const dist = t.world.distanceTo(target);
      if (!holding) {
        runtime.grip[i] = false;
        continue;
      }
      if (runtime.grip[i]) {
        runtime.gripTimer[i] = dist > gp.lossDistance ? runtime.gripTimer[i] + dt : 0;
        if (runtime.gripTimer[i] > gp.lossTime && active) loseGrip(i);
      } else if (
        // A slipped hand never takes hold by itself: the player has to reach for the edge.
        active &&
        input.held("regrip") &&
        dist < gp.regripDistance &&
        t.lin.length() < gp.regripMaxSpeed
      ) {
        runtime.grip[i] = true;
        runtime.gripTimer[i] = 0;
      }
      if (!runtime.grip[i]) continue;
      hands++;
      t.grip.add(t.world);
      t.r.copy(t.world).sub(t.pos);
      pointVelocity(t.lin, t.ang, t.r, t.vp).sub(runtime.velocity);
      t.force
        .copy(target)
        .sub(t.world)
        .multiplyScalar(gp.stiffness * fBoost)
        .addScaledVector(t.vp, -gp.damping);
      const max = gp.maxForce * fBoost;
      strain = Math.max(strain, t.force.length() / max);
      t.force.clampLength(0, max);
      rb.addForceAtPoint(t.force, t.world, true);
      runtime.gripPull.add(t.force);
    }

    // The hands also clamp the edge: a capped twist toward the intended pose on
    // every axis. Two points on one edge cannot stop the pane swinging about that
    // edge, so this is what keeps it from flapping like a door in the wind.
    if (hands > 0) {
      t.err.copy(runtime.targetQuaternion).multiply(t.inv.copy(t.quat).invert());
      if (t.err.w < 0) t.err.set(-t.err.x, -t.err.y, -t.err.z, -t.err.w);
      const w = Math.min(1, t.err.w);
      const s = Math.sqrt(1 - w * w);
      const angle = 2 * Math.acos(w);
      if (s > 1e-5) t.torque.set(t.err.x / s, t.err.y / s, t.err.z / s).multiplyScalar(angle);
      else t.torque.set(0, 0, 0);
      t.torque
        .multiplyScalar(gp.torqueStiffness * tBoost)
        .addScaledVector(t.ang, -gp.torqueDamping);
      // The weight hangs 0.85 in front of the grip; the wrists hold that moment.
      // One hand alone can only manage half of it, so the pane sags and swings.
      t.r.copy(t.pos).sub(t.grip.divideScalar(hands));
      const weight = G.mass * -PHYSICS.gravity * (hands / 2);
      t.torque.x += -t.r.z * weight;
      t.torque.z += t.r.x * weight;
      const cap = gp.maxTorque * tBoost * (hands / 2);
      strain = Math.max(strain, t.torque.length() / cap);
      t.torque.clampLength(0, cap);
      rb.addTorque(t.torque, true);
      if (runtime.bracing) {
        const k = PHYSICS.brace.spinDamping;
        rb.addTorque({ x: -t.ang.x * k, y: -t.ang.y * k, z: -t.ang.z * k }, true);
      }
    }
    runtime.strain += (Math.min(1.25, strain) - runtime.strain) * Math.min(1, dt * 12);
    if (runtime.strain > 0.92 && holding)
      audio.creak(runtime.strain * fragility(store.integrity).damage);
    if (runtime.strain > 1 && active) input.rumble(0.12, 0.3, 90);
    // Critically weakened glass ticks and pings as it is jostled.
    if (active && store.integrity < 25 && runtime.realTime - lastStress.current > 0.35) {
      const jostle = Math.max(runtime.strain - 0.6, (t.ang.length() - 1.2) / 2);
      if (jostle > 0) {
        lastStress.current = runtime.realTime;
        audio.stress(Math.min(1, jostle + (25 - store.integrity) / 25));
      }
    }

    // Holding past the limit for too long: the upper hand slips first.
    runtime.overload =
      active && strain > 1 ? runtime.overload + dt : Math.max(0, runtime.overload - dt * 2);
    if (runtime.overload > gp.overloadTime) {
      runtime.overload = 0;
      const slip = runtime.grip[0] ? 0 : 1;
      if (runtime.grip[slip]) loseGrip(slip);
    }

    // Wind: plate drag on the face of the pane from the relative air speed.
    const wp = PHYSICS.wind;
    const stage = WORLD[runtime.stageIndex];
    const speed = windSpeed(runtime.time, t.pos.x, stage.wind);
    runtime.wind = speed / wp.maxSpeed;
    runtime.windForecast = windSpeed(runtime.time + wp.forecast, t.pos.x, stage.wind) / wp.maxSpeed;
    t.normal.copy(NORMAL).applyQuaternion(t.quat);
    const vn = (speed - t.lin.z) * t.normal.z - t.lin.x * t.normal.x - t.lin.y * t.normal.y;
    const drag = 0.5 * wp.airDensity * wp.drag * AREA * vn * Math.abs(vn);
    t.force.copy(t.normal).multiplyScalar(drag);
    runtime.windForce = speed > 0.05 ? t.force.z : 0;
    if (speed > 0.05) rb.addForce(t.force, true);
    if (runtime.windForecast > 0.55 && runtime.wind < 0.4 && !warned.current) {
      warned.current = true;
      if (active) audio.gustWarning(1);
    } else if (runtime.windForecast < 0.3) warned.current = false;
    if (++windTick.current % 6 === 0) audio.setWind(runtime.wind * 1.1);

    // Delivery: centred over the channel, upright, square, seated and still.
    const d = PHYSICS.delivery;
    const channel = DELIVERY.channel;
    const upright = t.dir.copy(UP).applyQuaternion(t.quat).y > Math.cos(d.maxTilt);
    const facing = Math.abs(t.normal.z) > 0.97;
    const bottom = t.dir.copy(BOTTOM).applyQuaternion(t.quat).add(t.pos).y;
    const checks = runtime.installChecks;
    checks.centred = Math.abs(t.pos.x - DELIVERY.x) < d.tolerance && Math.abs(t.pos.z) < d.depthTolerance;
    checks.upright = upright && facing;
    checks.seated = Math.abs(bottom - channel) < d.seatTolerance;
    checks.still = t.lin.length() < d.maxSpeed && t.ang.length() < 0.4;
    runtime.installNear = !!stage.install && active && Math.abs(t.pos.x - DELIVERY.x) < 2.2;
    const placed =
      !!stage.install &&
      active &&
      checks.centred && checks.upright && checks.seated && checks.still;
    runtime.installProgress = placed
      ? Math.min(1, runtime.installProgress + dt / d.holdTime)
      : Math.max(0, runtime.installProgress - dt * 1.5);
    if (runtime.installProgress >= 1 && active) {
      // Clamps engage: the pane is locked where it sits and the hands let go.
      runtime.installed = true;
      runtime.grip = [false, false];
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      rb.lockTranslations(true, true);
      rb.lockRotations(true, true);
      audio.install();
      input.rumble(0.35, 0.2, 140);
      if (store.settings.slowMotion) slowMo(0.55, 0.8);
      store.complete();
    }

    // Fallen past the catch floor under wherever the pane is, which after a breakage is the
    // rack at the site office, not the stage the worker is standing in.
    if (t.pos.y < WORLD[stageAt(t.pos.x)].floor - 4.3) {
      if (active) store.fail("drop");
      shatter();
    }
  });

  const handleImpact = (
    otherVel: Vector3 | null,
    massShare: number,
    named: string | null,
    dynamic: boolean,
    contact: Vector3 | null,
  ) => {
    if (shattered.current || !isCurrent() || runtime.installed) return;
    const now = runtime.time;
    if (now - lastImpact.current < PHYSICS.damage.impactCooldown) return;
    const dmg = PHYSICS.damage;
    let best = 0;
    let bestProbe = PROBES[8];
    let corner = false;
    const bestPoint = t.local;
    if (contact) {
      // The solver's contact point: judge the blow by how fast that point of
      // the pane was moving, and name the part it lies on.
      t.r.copy(contact).sub(t.pos);
      pointVelocity(t.prevLin, t.prevAng, t.r, t.vp);
      if (otherVel) t.vp.sub(otherVel);
      best = t.vp.length();
      bestPoint.copy(t.r).applyQuaternion(t.inv.copy(t.quat).invert());
      bestPoint.set(
        Math.max(-HW, Math.min(HW, bestPoint.x)),
        Math.max(-HH, Math.min(HH, bestPoint.y)),
        0,
      );
      let nearest = Infinity;
      for (const probe of PROBES) {
        const d = probe.p.distanceTo(bestPoint);
        if (d < nearest) {
          nearest = d;
          bestProbe = probe;
        }
      }
      corner = bestProbe.corner && nearest < 0.3;
    } else
      for (const probe of PROBES) {
        t.r.copy(probe.p).applyQuaternion(t.quat);
        pointVelocity(t.prevLin, t.prevAng, t.r, t.vp);
        if (otherVel) t.vp.sub(otherVel);
        const s = t.vp.length();
        // Prefer leading points: those moving toward where they are.
        const lead = t.r.lengthSq() > 0 ? t.vp.dot(t.dir.copy(t.r).normalize()) * 0.15 : 0;
        if (s + lead > best) {
          best = s + lead;
          bestProbe = probe;
          corner = probe.corner;
          bestPoint.copy(probe.p);
        }
      }
    // A light cone gives way; it cannot hit the pane as hard as a wall would.
    best *= massShare;
    if (best < dmg.contactSpeed) return;
    lastImpact.current = now;
    runtime.impactLocal.copy(bestPoint);
    const store = useGameStore.getState();
    const active = store.status === "PLAYING" || store.status === "GLASS_DAMAGED";
    if (!active) {
      if (store.status === "FAILED" && best > dmg.postFailShatterSpeed) shatter();
      return;
    }
    // Weakened glass: a lower threshold and dearer hits as integrity falls, and
    // dearer still where cracks already run. All of it is a pure function of
    // the pane's history, so the same hit always costs the same.
    const weak = fragility(store.integrity);
    const threshold = dmg.threshold * weak.threshold;
    if (best < threshold) {
      audio.tap(best);
      return;
    }
    const nearby = cracksRef.current.filter(
      (c) => Math.hypot(c.x - bestPoint.x, c.y - bestPoint.y) < WEAK_RADIUS,
    ).length;
    const amount =
      dmg.scale *
      Math.pow(best - threshold, dmg.exponent) *
      (corner ? dmg.cornerSensitivity : 1) *
      weak.damage *
      Math.min(1.75, 1 + 0.25 * nearby);
    t.hit.copy(bestPoint).applyQuaternion(t.quat).add(t.pos);
    runtime.lastHit = {
      label: contactLabel(named, dynamic, t.hit),
      part: bestProbe.part,
      speed: best,
      amount,
      before: store.integrity,
      time: now,
    };
    audio.impact(amount);
    if (amount > 4) audio.crack(amount);
    input.rumble(
      Math.min(1, amount / 25),
      Math.min(1, 0.3 + amount / 20),
      120 + Math.min(260, amount * 8),
    );
    // Dropping into a worse band drives a long run of cracks from the blow.
    const crossed =
      store.integrity - amount > 0 &&
      bandIndex(store.integrity - amount) > bandIndex(store.integrity);
    if (amount > 2) {
      setCracks((c) => [
        ...c,
        {
          x: bestPoint.x * 0.94,
          y: bestPoint.y * 0.96,
          severity: amount,
          seed: c.length * 131 + Math.floor(amount * 7),
        },
        ...(crossed
          ? [
              {
                x: bestPoint.x * 0.8,
                y: bestPoint.y * 0.82,
                severity: 16 + 8 * bandIndex(store.integrity - amount),
                seed: c.length * 131 + 977,
              },
            ]
          : []),
      ]);
    }
    runtime.lastDamageTime = now;
    cameraKick(amount / 35, amount > 8 ? 0.5 : 0);
    if (amount >= PHYSICS.stagger.threshold) {
      // The knock travels back through the arms: the worker rocks on his heels,
      // away from whatever the pane ran into.
      const dir = Math.sign(t.prevLin.x - (otherVel?.x ?? 0)) || 1;
      runtime.stagger = 1;
      runtime.staggerDir = -dir;
      runtime.velocity.x -= dir * PHYSICS.stagger.kick;
    }
    if (amount > 14 && store.settings.slowMotion && amount < store.integrity) slowMo(0.35, 0.6);
    const cause: FailureCause =
      !runtime.grip[0] && !runtime.grip[1] ? "drop" : amount > 45 ? "impact" : "integrity";
    store.damage(amount, cause);
  };

  if (snapshot) return <ShatterSystem snapshot={snapshot} />;

  return (
    <RigidBody
      ref={body}
      position={start.position.toArray()}
      quaternion={start.quaternion.toArray() as [number, number, number, number]}
      colliders={false}
      linearDamping={G.linearDamping}
      angularDamping={G.angularDamping}
      canSleep={false}
      ccd
      onCollisionEnter={(payload) => {
        const other = payload.other.rigidBody;
        const named = (other?.userData as { label?: string } | undefined)?.label ?? null;
        let ov: Vector3 | null = null;
        let share = 1;
        if (other && !other.isFixed()) {
          const v = other.linvel();
          ov = t.other.set(v.x, v.y, v.z);
          if (other.isDynamic()) {
            const m = other.mass();
            share = Math.min(1, m / (m + G.mass) + 0.08);
          }
        }
        const m = payload.manifold;
        let contact: Vector3 | null = null;
        if (m && m.numSolverContacts() > 0) {
          const p = m.solverContactPoint(0);
          contact = t.contact.set(p.x, p.y, p.z);
        }
        handleImpact(ov, share, named, !!other?.isDynamic(), contact);
      }}
      onContactForce={(payload) => {
        if (shattered.current || !isCurrent() || runtime.installed) return;
        const dmg = PHYSICS.damage;
        const f = payload.totalForceMagnitude;
        if (f < dmg.crushForce || runtime.time - lastCrush.current < dmg.crushCooldown) return;
        lastCrush.current = runtime.time;
        const store = useGameStore.getState();
        const amount = (f - dmg.crushForce) * dmg.crushScale * fragility(store.integrity).damage;
        const other = payload.other.rigidBody;
        const named = (other?.userData as { label?: string } | undefined)?.label ?? null;
        runtime.lastHit = {
          label: contactLabel(named, !!other?.isDynamic(), runtime.glassPosition),
          part: "pinned pane",
          speed: runtime.glassLinvel.length(),
          amount,
          before: store.integrity,
          time: runtime.time,
        };
        audio.creak(1);
        input.rumble(0.5, 0.2, 120);
        runtime.lastDamageTime = runtime.time;
        store.damage(amount, "integrity");
      }}
    >
      <CuboidCollider
        args={[HW, HH, G.thickness / 2]}
        mass={G.mass}
        friction={G.friction}
        restitution={G.restitution}
        collisionGroups={glassGroups}
      />
      <group ref={visual}>
        <mesh material={paneMaterial} castShadow>
          <boxGeometry args={[G.width, G.height, G.thickness]} />
        </mesh>
        <mesh position={[0, 0, G.thickness / 2 + 0.002]} material={sheenMaterial}>
          <planeGeometry args={[G.width, G.height]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * (HW - 0.0175), 0, 0]} material={edgeMaterial}>
            <boxGeometry args={[0.035, G.height, G.thickness + 0.008]} />
          </mesh>
        ))}
        <mesh position={[0, HH - 0.0175, 0]} material={edgeMaterial}>
          <boxGeometry args={[G.width, 0.035, G.thickness + 0.008]} />
        </mesh>
        <mesh position={[0, -HH + 0.03, 0]} material={bottomEdgeMaterial} castShadow>
          <boxGeometry args={[G.width, 0.06, G.thickness + 0.012]} />
        </mesh>
        {/* Rubber edge protector where the hands grip */}
        <mesh position={[-HW + 0.01, -0.8, 0]} material={gripPadMaterial}>
          <boxGeometry args={[0.05, 0.7, G.thickness + 0.03]} />
        </mesh>
        {cracks.length > 0 && (
          <>
            <lineSegments
              geometry={crackGeometry}
              material={crackMaterial}
              position={[0, 0, G.thickness / 2 + 0.004]}
            />
            <lineSegments
              geometry={crackGeometry}
              material={crackMaterial}
              position={[0, 0, -G.thickness / 2 - 0.004]}
            />
          </>
        )}
      </group>
    </RigidBody>
  );
}
