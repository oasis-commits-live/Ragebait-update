const deg = Math.PI / 180;

/** Central tuning file. Every gameplay-relevant physical value lives here. */
export const PHYSICS = {
  /**
   * Largest simulation substep; frames are split so slow motion and low frame
   * rates stay stable. The grips sit 0.65 behind the pane's centre and its yaw
   * inertia is small, so explicit spring damping needs 120 Hz to stay stable.
   */
  maxSubstep: 1 / 120,
  gravity: -9.81,
  glass: {
    /** Taller than the worker and a little over half his height wide, as in the key art. */
    width: 1.3,
    height: 2.5,
    thickness: 0.05,
    mass: 14,
    linearDamping: 0.12,
    angularDamping: 0.18,
    restitution: 0.05,
    friction: 0.7,
  },
  character: {
    /** Capsule sized to the imported worker's torso: 1.72 tall, 0.2 radius. */
    halfHeight: 0.66,
    radius: 0.2,
    stepHeight: 0.3,
    snapDistance: 0.36,
    maxSlope: 50 * deg,
    /** Mass used when the worker shoves loose props out of his way. */
    mass: 80,
  },
  movement: {
    /** A loaded walk: about 0.8 s to full pace. */
    acceleration: 2.6,
    maxSpeed: 1.95,
    /** Easing off; the pane's momentum through the grip adds to the stopping distance. */
    braking: 2.5,
    /** Reversing must first kill the pace you have: braking, a little harder. */
    reverseBraking: 2.9,
    airControl: 0.3,
    depthSpeed: 1.0,
    depthAcceleration: 2.6,
    depthLimit: 0.7,
    crouchSpeed: 0.55,
    /** Top speed while leaning on a heavy movable load (a pallet, a cart). */
    pushSpeed: 0.38,
    braceSpeed: 0.5,
    /** Careful footing: a short, slow, precise step that stops dead. */
    careful: { speed: 0.42, acceleration: 0.75, braking: 1.5 },
    /** Stairs are taken at a steadier pace with a pane in hand. */
    stairSpeed: 0.7,
    /** A strained grip makes every change of pace sluggish. */
    strainDrag: 0.45,
    /** Share of the hands' pull on the pane felt back through the worker's body. */
    loadReaction: 0.85,
    /** Falling further than this is fatal. */
    fallDistance: 1.3,
    /** Walk-cycle phase advance per unit travelled; sets stride length to about 0.7. */
    cadence: 4.6,
  },
  /**
   * The worker grips the pane's trailing edge: his right (near) hand low, his
   * left (far) hand half a metre higher. Each hand is raised and lowered on
   * its own: together they lift, against each other they tip the pane.
   */
  carry: {
    /** Lower grip in pane-local space, on the rear edge, 0.2 above the bottom corner. */
    lowerAnchor: [-0.65, -1.05],
    /** Upper grip, 0.5 higher on the same edge. */
    upperAnchor: [-0.65, -0.55],
    /** Rear edge distance in front of the worker's feet. */
    gripX: 0.4,
    liftRest: 1.12,
    liftMin: 0.72,
    liftMax: 1.32,
    /** Positive tilt leans the top of the pane away from the worker. */
    tiltRest: 12 * deg,
    /** Tipping the top back raises the leading edge: the stairs need about 10 degrees of it. */
    tiltMin: -15 * deg,
    tiltMax: 38 * deg,
    /** Hand travel at full input, metres per second. */
    handSpeed: 0.7,
    /** Tilt per metre of height difference between the hands. */
    handLever: 45 * deg,
    /** Hand speed while holding fine control. */
    fineFactor: 0.35,
    crouchDrop: 0.28,
  },
  grip: {
    /** The pane's centre sits 0.85 in front of the grips, so the hands work as a stiff couple. */
    stiffness: 4200,
    damping: 170,
    maxForce: 900,
    /**
     * Hands clamp the edge: they cancel the load's own moment (gravity
     * feedforward) and add a capped corrective twist toward the intended pose.
     * Everything they produce counts against maxTorque.
     */
    torqueStiffness: 520,
    torqueDamping: 42,
    maxTorque: 240,
    lossDistance: 0.45,
    lossTime: 0.2,
    /** Holding past the limit this long makes the upper hand slip. */
    overloadTime: 1.1,
    /** A slipped hand only takes hold again when the player reaches for the edge. */
    regripDistance: 0.2,
    regripMaxSpeed: 1.5,
  },
  brace: {
    forceBoost: 1.3,
    torqueBoost: 2.2,
    spinDamping: 30,
    /** Seconds of continuous bracing from a full reserve. */
    stamina: 2.6,
    recovery: 4.5,
  },
  balance: {
    /** Sideways pull per metre of load offset on narrow footing, and on wide floors. */
    narrow: 3.2,
    wide: 0.6,
    /** Share of the wind load on the pane that shoves the worker. */
    windShare: 0.3,
  },
  stagger: { threshold: 6, duration: 0.45, kick: 0.9 },
  damage: {
    /** Point speeds below this make no sound at all. */
    contactSpeed: 0.35,
    /** Point speeds below this do no damage. */
    threshold: 0.9,
    scale: 24,
    exponent: 1.55,
    cornerSensitivity: 1.25,
    crushForce: 2600,
    crushScale: 0.003,
    crushCooldown: 0.2,
    impactCooldown: 0.08,
    postFailShatterSpeed: 2.2,
  },
  /** The ventilation hall fan blows toward the camera. Wind is applied as plate drag. */
  wind: {
    start: 27.6,
    end: 33.0,
    ramp: 1.2,
    maxSpeed: 13,
    airDensity: 1.2,
    drag: 1.15,
    /** Wind screens between the fan and the walkway; each leaves this much draught. */
    shelters: [
      [27.5, 28.7],
      [31.6, 32.8],
    ] as const,
    shelterFactor: 0.2,
    /** How far ahead the warning lamp forecasts a gust. */
    forecast: 1.1,
  },
  delivery: {
    x: 43,
    /** Top of the rubber channel the pane is lowered into. */
    channelHeight: 0.55,
    channelWidth: 0.12,
    tolerance: 0.15,
    depthTolerance: 0.05,
    seatTolerance: 0.07,
    maxTilt: 6 * deg,
    maxSpeed: 0.25,
    holdTime: 1.6,
  },
} as const;

export type Spawn = { x: number; y: number; z: number };

/** Development builds accept ?start=x,y to spawn anywhere in a stage for testing. */
function devStart(): Spawn | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const param = new URLSearchParams(window.location.search).get("start");
  if (!param) return null;
  const [x, y] = param.split(",").map(Number);
  return Number.isFinite(x) ? { x, y: Number.isFinite(y) ? y : 0, z: 0 } : null;
}

export const DEV_START: Spawn | null = devStart();

/** Development builds accept ?stage=N so the menu's start button opens that stage. */
export const DEV_STAGE: number | null = (() => {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const n = Number(new URLSearchParams(window.location.search).get("stage"));
  return Number.isInteger(n) && n > 0 ? n : null;
})();
