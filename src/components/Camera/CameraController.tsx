import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, type PerspectiveCamera, Vector3 } from "three";
import {
  BOARDS,
  ENDING,
  INTRO,
  cameraFocus,
  endingPhase,
  sampleRail,
  type RailFrame,
} from "@/game/cinematics";
import { runtime } from "@/game/runtime";
import { PHYSICS } from "@/physics/PhysicsConfig";
import { DELIVERY } from "@/stages/delivery";
import { WORLD } from "@/stages/world";
import { useGameStore } from "@/store/gameStore";

const rail: RailFrame = { x: 0, yaw: 0, pitch: 0, dist: 7.4, fov: 38, lift: 0 };
const focus = new Vector3();
const camPos = new Vector3();
const shotPos = new Vector3();
const shotLook = new Vector3();
const lookAt = new Vector3();
const center = new Vector3();
const boardFocus = new Vector3();

const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Seconds the camera takes to glide from the title shot down into play. */
const TITLE_GLIDE = 2.4;
/** A slightly long lens for the title: closer on him, the room compressed behind. */
const TITLE_FOV = 36;

/**
 * The title screen's shot: low and in front of him, the worker on the right
 * third against the office window's cold light, the dark corner of the office
 * behind the logo, and the order pinned up just out of frame to the right.
 */
function titleShot(feet: Vector3, t: number, pos: Vector3, look: Vector3) {
  const drift = Math.sin(t * 0.11) * 0.16;
  const breathe = Math.sin(t * 0.07) * 0.12;
  pos.set(feet.x + 1.4 + drift, feet.y + 0.85, 4.6 - breathe);
  look.set(feet.x - 1.6 + drift * 0.5, feet.y + 1.55, -1.0);
}

/** Spherical offset around a focus point: yaw swings around y, pitch raises. */
function orbit(center: Vector3, yaw: number, pitch: number, dist: number, out: Vector3) {
  return out.set(
    center.x - Math.sin(yaw) * Math.cos(pitch) * dist,
    center.y + Math.sin(pitch) * dist,
    center.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
}

/**
 * The director. Gameplay framing rides a rail of per-section shots, always
 * holding the worker and the whole pane; cinematics blend in over it for the
 * intro, zone reveals, near misses, failure and the final install.
 */
export function CameraController() {
  const { camera } = useThree();
  const cam = camera as PerspectiveCamera;
  const st = useRef({
    init: false,
    yaw: 0.1,
    pitch: 0.03,
    dist: 7.6,
    fov: 38,
    focus: new Vector3(0, 1.6, 0),
    look: new Vector3(0, 1.6, 0),
    groundY: 0,
    mazeBlend: 0,
    reveal: { id: -1, start: -100, stage: 0 },
    /** The ending shot last framed: a change is a hard cut, not a glide. */
    shot: "",
  });

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    const store = useGameStore.getState();
    const status = store.status;
    const feet = runtime.feet;
    const pane = runtime.glassPosition;
    const now = runtime.realTime;

    // ---- Gameplay framing ----
    const stage = WORLD[runtime.stageIndex];
    sampleRail(feet.x, rail, stage.rail);
    if (runtime.grounded) s.groundY = feet.y;
    // Hold height while falling: the drop should read as a drop.
    const baseY = runtime.grounded ? feet.y : Math.max(feet.y, s.groundY - 0.8);
    const snap = runtime.cameraSnap;
    if (snap) {
      runtime.cameraSnap = false;
      s.groundY = feet.y;
    }
    // Silky cinematic blend into/out of the overhead top-down maze camera.
    s.mazeBlend = !s.init || snap ? runtime.mazeBlend : MathUtils.damp(s.mazeBlend, runtime.mazeBlend, 2.2, dt);
    const mb = s.mazeBlend;

    const lead = MathUtils.clamp(runtime.velocity.x * 0.35, -0.5, 0.8);
    const leadZ = MathUtils.clamp(runtime.velocity.z * 0.35, -0.8, 0.8);
    // The pane shares the frame when it is in his hands or close by, never from a rack far behind.
    const held = runtime.glassIntact && (runtime.grip[0] || runtime.grip[1]);
    const apart = Math.hypot(pane.x - feet.x, pane.y - feet.y, pane.z - feet.z);
    const paneWeight = held
      ? 0.45
      : (runtime.glassIntact ? 0.45 : 0.2) * MathUtils.clamp(1 - (apart - 2.5) / 3, 0, 1);
    const sideFocusX = MathUtils.lerp(feet.x + 0.4, pane.x, paneWeight) + lead;
    const mazeFocusX = MathUtils.lerp(feet.x, pane.x, paneWeight * 0.55) + lead;
    const sideFocusY = MathUtils.lerp(baseY + 1.35, Math.max(baseY + 0.6, pane.y), paneWeight * 0.7) + rail.lift;
    const mazeFocusY = baseY + 1.2;
    const sideFocusZ = feet.z * 0.5 - 0.1;
    const mazeFocusZ = MathUtils.lerp(feet.z, pane.z, paneWeight * 0.55) + leadZ;
    focus.set(
      MathUtils.lerp(sideFocusX, mazeFocusX, mb),
      MathUtils.lerp(sideFocusY, mazeFocusY, mb),
      MathUtils.lerp(sideFocusZ, mazeFocusZ, mb),
    );

    // Stage reveal: a brief steer toward the stage's main problem as its title card shows.
    const card = store.stageCard;
    if (card && card.id !== s.reveal.id) s.reveal = { id: card.id, start: now, stage: card.stage };
    const rt = now - s.reveal.start;
    const target = WORLD[s.reveal.stage]?.reveal;
    const revealW =
      mb < 0.08 && target && rt < 2.8 ? Math.sin(Math.min(1, rt / 2.8) * Math.PI) * 0.32 : 0;
    if (revealW > 0 && target) focus.lerp(center.set(target[0], target[1], target[2]), revealW);

    const punch = runtime.punch;
    runtime.punch = Math.max(0, punch - dt * 1.6);
    const sideDist =
      rail.dist * (1 - punch * 0.14) + revealW * 2.2 + (runtime.glassIntact ? 0 : 0.6);
    const targetYaw = MathUtils.lerp(rail.yaw, 0, mb);
    const targetPitch = MathUtils.lerp(rail.pitch, 1.24, mb);
    const targetDist = MathUtils.lerp(sideDist, 16.5, mb);
    const k = 1 - Math.exp(-dt * (1.6 + mb * 1.0));
    s.yaw += (targetYaw - s.yaw) * k;
    s.pitch += (targetPitch - s.pitch) * k;
    s.dist += (targetDist - s.dist) * (1 - Math.exp(-dt * 2.4));
    const fovTarget = MathUtils.lerp(rail.fov - punch * 4, 42, mb);
    if (!s.init || snap) {
      s.focus.copy(focus);
      s.yaw = targetYaw;
      s.pitch = targetPitch;
      s.dist = targetDist;
    }
    s.focus.x = MathUtils.damp(s.focus.x, focus.x, 3.2, dt);
    s.focus.y = MathUtils.damp(s.focus.y, focus.y, 2.3, dt);
    s.focus.z = MathUtils.damp(s.focus.z, focus.z, 2.8, dt);
    orbit(s.focus, s.yaw, s.pitch, s.dist, camPos);
    const look = lookAt.copy(s.focus);
    let fov = fovTarget;
    let bokeh = MathUtils.lerp(4.5, 0.4, mb);
    let weight = 0;

    // ---- Cinematic shots ----
    const sinceTitle = now - runtime.titleOut;
    if (status === "MENU") {
      titleShot(feet, now, shotPos, shotLook);
      weight = 1;
      fov = TITLE_FOV;
      bokeh = 3.5;
    } else if ((status === "PLAYING" || status === "GLASS_DAMAGED") && sinceTitle < TITLE_GLIDE) {
      // Start pressed: the title shot hands over to the play rail in one move, no cut.
      titleShot(feet, runtime.titleOut, shotPos, shotLook);
      weight = 1 - ease(sinceTitle / TITLE_GLIDE);
      fov = TITLE_FOV;
    } else if (status === "INTRO") {
      const t = runtime.realTime - runtime.cineStart;
      if (t < INTRO.establish) {
        // High over the hall, drifting along the route toward the far station.
        const p = ease(t / INTRO.establish);
        shotPos.set(feet.x - 5 + p * 9, feet.y + 8.5 - p * 1.6, 15 - p * 2);
        shotLook.set(feet.x + 16 + p * 6, feet.y + 0.4, -2);
        fov = 42;
        bokeh = 1.5;
      } else {
        // Low, in front of him and through the glass: meet the worker.
        const p = ease((t - INTRO.establish) / (INTRO.hero - INTRO.establish));
        shotPos.set(feet.x + 3.3 - p * 0.7, feet.y + 0.75 + p * 0.3, 3.0 + p * 1.0);
        shotLook.set(feet.x + 0.3, feet.y + 1.65, 0);
        fov = 34;
        bokeh = 6;
      }
      weight = 1 - ease((t - INTRO.hero) / (INTRO.settle - INTRO.hero));
      if (t >= INTRO.settle) store.beginPlay();
    } else if (status === "FAILED") {
      // Push in on the glass and drift around it while the shards settle.
      const t = runtime.realTime - runtime.cineStart;
      const p = ease(t / 2.2);
      center.set(pane.x, Math.max(baseY + 0.4, pane.y - 0.4), pane.z);
      shotLook.copy(center);
      orbit(center, rail.yaw + 0.25 + t * 0.06, 0.12 + p * 0.1, 6.2 - p * 1.2, shotPos);
      weight = ease(t / 0.8);
      fov = 36;
      bokeh = 6;
    } else if (status === "COMPLETED") {
      const ph = endingPhase(runtime.realTime - runtime.cineStart);
      if (ph.kind === "install") {
        // Swing round in front for the reveal: his face, the installed pane, a slow push-in.
        const p = ease(ph.t / 3.4);
        center.set((feet.x + pane.x) / 2 + 0.2, feet.y + 1.5, 0);
        shotLook.copy(center);
        orbit(center, MathUtils.lerp(rail.yaw, -0.62, p), 0.04 + p * 0.06, 6.8 - p * 1.4, shotPos);
        weight = ease(ph.t / 1.2);
        fov = 36;
        bokeh = 5.5;
        runtime.cineFocus = null;
        runtime.endingLight = false;
        store.setEndingView(null);
      } else if (ph.kind === "board") {
        // The storyboard: each place he carried it through, empty now, held a moment.
        const board = BOARDS[ph.index];
        const m = WORLD[board.stage];
        const r = m.reveal ?? [(m.bounds[0] + m.bounds[1]) / 2, m.spawn.y + 1, 0];
        boardFocus.set(r[0], r[1], r[2]);
        const p = ph.t / ENDING.board;
        shotPos.set(r[0] - 2.4 + p * 1.6, r[1] + 2.1 - p * 0.35, r[2] + 9.6 - p * 0.9);
        shotLook.set(r[0] + p * 0.7, r[1] + 0.3, r[2]);
        weight = 1;
        fov = 42;
        bokeh = 0.8;
        runtime.cineFocus = boardFocus;
        runtime.endingLight = false;
        store.setEndingView(board.stage);
      } else {
        // Back at his window, and on through it: past the pane he fitted, out over the city.
        const p = ease(ph.kind === "window" ? ph.t / ENDING.window : 1);
        const floor = DELIVERY.channel - PHYSICS.delivery.channelHeight;
        shotPos.set(DELIVERY.x + 0.1, floor + 1.5 + p * 0.55, 3.9 - p * 4.7);
        // Over the rooftops to the horizon, not into the next building.
        shotLook.set(DELIVERY.x + 0.1 + p * 0.6, floor + 1.45 + p * 0.5, -8 - p * 50);
        weight = 1;
        fov = 40 - p * 5;
        bokeh = 1.2;
        runtime.cineFocus = null;
        runtime.endingLight = true;
        store.setEndingView(null);
      }
      const shot = ph.kind === "board" ? `board${ph.index}` : ph.kind === "install" ? "install" : "window";
      if (shot !== s.shot) {
        // Storyboard cuts are hard cuts: no glide between places.
        if (s.shot && shot !== "install") {
          camera.position.copy(shotPos);
          s.look.copy(shotLook);
          s.fov = fov;
        }
        s.shot = shot;
      }
    }
    if (status !== "COMPLETED") s.shot = "";

    if (weight > 0) {
      camPos.lerp(shotPos, weight);
      look.lerp(shotLook, weight);
    }
    if (!s.init || snap) {
      camera.position.copy(camPos);
      s.look.copy(look);
      s.fov = fov;
      s.init = true;
    }
    // Cuts between intro shots are soft; everything else rides the damped rail.
    const follow = status === "INTRO" || status === "MENU" ? 3.2 : 6;
    camera.position.x = MathUtils.damp(camera.position.x, camPos.x, follow, dt);
    camera.position.y = MathUtils.damp(camera.position.y, camPos.y, follow * 0.8, dt);
    camera.position.z = MathUtils.damp(camera.position.z, camPos.z, follow * 0.7, dt);
    s.look.x = MathUtils.damp(s.look.x, look.x, follow + 0.6, dt);
    s.look.y = MathUtils.damp(s.look.y, look.y, follow * 0.8, dt);
    s.look.z = MathUtils.damp(s.look.z, look.z, follow * 0.8, dt);
    s.fov = MathUtils.damp(s.fov, fov, 3, dt);
    if (Math.abs(cam.fov - s.fov) > 0.01) {
      cam.fov = s.fov;
      cam.updateProjectionMatrix();
    }

    runtime.shake = Math.max(0, runtime.shake - dt * 2.2);
    const amount = store.settings.cameraShake ? runtime.shake * runtime.shake * 0.12 : 0;
    const time = state.clock.elapsedTime;
    camera.lookAt(
      s.look.x + Math.sin(time * 47) * amount,
      s.look.y + Math.sin(time * 39 + 1.3) * amount,
      s.look.z,
    );
    // Dutch angle: strain and wind tip the horizon a little; a stagger rocks it.
    const playing = status === "PLAYING" || status === "GLASS_DAMAGED";
    const roll = playing
      ? runtime.strain * 0.018 +
        runtime.windForce * 0.00012 +
        runtime.stagger * Math.sin(time * 18) * 0.02
      : 0;
    camera.rotateZ(roll);

    cameraFocus.point.copy(weight > 0.5 ? shotLook : s.focus);
    cameraFocus.bokeh = MathUtils.lerp(MathUtils.lerp(4.5, 0.4, mb), bokeh, weight);
  }, 0.3);
  return null;
}
