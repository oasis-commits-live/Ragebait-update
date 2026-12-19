import type { RailFrame } from "@/game/cinematics";
import { MAZE_ZONE, type MazeZone } from "@/game/maze";

/**
 * Pure data for every stage of the delivery. Physics systems, the camera, the
 * HUD and the store all read from here; the geometry lives in each stage's
 * component (see ./registry). Coordinates here are local to each stage; ./world
 * places the built stages end to end as one continuous route and gives the
 * same data in world coordinates.
 */

export type Lighting = {
  fog: string;
  near: number;
  far: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  key: string;
  keyIntensity: number;
  lamp: number;
  rim: string;
  rimIntensity: number;
};

/** One stretch of wind along x: a deterministic gust times a shape over the route. */
export type WindZone = {
  start: number;
  end: number;
  ramp: number;
  maxSpeed: number;
  /** Sheltered stretches, each leaving `shelterFactor` of the draught. */
  shelters: readonly (readonly [number, number])[];
  shelterFactor: number;
  /** Shifts the gust clock, so two zones need not surge together. */
  phase?: number;
  /** Blows only as far as the named gate in runtime.windGates is open (a louvre, a damper). */
  gate?: string;
  /** A machine's draught, not the weather: it blows at full speed without gusting. */
  steady?: boolean;
};

export type Section = { x: number; name: string; line?: string };

/**
 * Where a stage meets its neighbours, in its own coordinates: the walkable
 * floor begins at `from` (height `inY`) and ends at `to` (height `outY`). The
 * next stage is placed so its `from` floor continues this stage's `to` floor.
 */
export type Join = { from: number; to: number; inY: number; outY: number };

export type StageMeta = {
  id: string;
  /** Short name for the HUD and cards. */
  name: string;
  /** One line under the title card. */
  brief: string;
  /** Narrator line on entering the stage. */
  line: string;
  spawn: { x: number; y: number; z: number };
  /** Feet x at the far end of the stage, for progress. The last built stage ends the route here. */
  exit: number;
  bounds: [number, number];
  /** Present on stages with geometry: where this stretch of route joins the next. */
  join?: Join;
  /** Half-width of the depth lane the worker may step within. */
  depth?: number;
  /** Height of the catch floor far below the route. */
  floor: number;
  /** Index into the audio ambience presets. */
  ambience: number;
  light: Lighting;
  rail: RailFrame[];
  /** What the camera briefly steers toward as the title card shows. */
  reveal?: [number, number, number];
  sections: Section[];
  wind?: WindZone[];
  /** Final stage: the pane is installed into the glazing channel. */
  install?: boolean;
  /** Stairs-and-duct coaching applies (the mezzanine stairs live in this stage). */
  coach?: boolean;
  /**
   * The pane starts resting in a rack instead of in the worker's hands: feet
   * position, lift and tilt describe where his grips must go to take it.
   */
  rest?: { x: number; y: number; z: number; lift: number; tilt: number };
  /**
   * Feet x the worker cannot walk past, heading forward, unless the pane is in
   * his hands: the way out of the site is barred to empty hands.
   */
  gate?: number;
  /** Where the main menu poses the worker, if this stage is the menu backdrop. */
  menu?: { x: number; y: number; z: number };
  /** Top-down 2D maze zone parameters (smooth overhead camera & symmetrical WASD steering). */
  maze?: MazeZone;
};

const f = (x: number, yaw: number, pitch: number, dist: number, lift = 0, fov = 38): RailFrame => ({
  x,
  yaw,
  pitch,
  dist,
  fov,
  lift,
});

const WAREHOUSE: Lighting = {
  fog: "#5a62a4",
  near: 7,
  far: 32,
  hemiSky: "#9aa5e2",
  hemiGround: "#3f3c46",
  hemi: 0.95,
  key: "#ffc287",
  keyIntensity: 3.0,
  lamp: 1,
  rim: "#8fa6ff",
  rimIntensity: 0.9,
};

export const STAGES: StageMeta[] = [
  {
    id: "briefing",
    name: "Briefing",
    brief: "Read the order. Take the pane. Learn what your hands do.",
    line: "Order 0417. One pane, one window, most of the city in between.",
    spawn: { x: 1.2, y: 0, z: 0 },
    exit: 27.2,
    bounds: [0.4, 29],
    join: { from: -1.5, to: 28.6, inY: 0, outY: 0 },
    floor: -0.4,
    ambience: 1,
    light: {
      fog: "#4c5078",
      near: 8,
      far: 34,
      hemiSky: "#c7c3dc",
      hemiGround: "#3d3a40",
      hemi: 1.0,
      key: "#ffd29e",
      keyIntensity: 2.7,
      lamp: 1.25,
      rim: "#97a9ff",
      rimIntensity: 0.85,
    },
    rail: [
      f(0, 0.05, 0.05, 7.2, 0.1),
      f(8.5, 0.1, 0.1, 7.4, -0.1),
      f(13, 0.16, 0.05, 7.6),
      f(22, 0.1, 0.05, 7.6, 0.2),
      f(28, 0.1, 0.05, 7.6),
    ],
    reveal: [11.2, 1.4, -0.6],
    sections: [
      { x: 0, name: "Site office" },
      { x: 7.2, name: "Glass rack", line: "Lower both hands to the grip pads, then hold G to take hold." },
      { x: 13.4, name: "Practice yard", line: "Same pane all the way. Whatever happens to it here comes with you." },
      { x: 24.5, name: "Warehouse door" },
    ],
    rest: { x: 10.2, y: 0, z: -0.62, lift: 0.84, tilt: 0 },
    gate: 25.9,
  },
  {
    id: "warehouse",
    name: "The Warehouse",
    brief: "Racks, a pallet in the wrong place, and the pipe everyone ducks.",
    line: "Aisle four. Someone has left a pallet exactly where you need to be.",
    spawn: { x: -33, y: 0, z: 0 },
    exit: 14.4,
    bounds: [-33.8, 15.6],
    join: { from: -34.5, to: 16.6, inY: 0, outY: 0 },
    floor: -3.2,
    ambience: 0,
    light: WAREHOUSE,
    menu: { x: 0, y: 0, z: 0 },
    rail: [
      f(-34, 0.1, 0.05, 7.6),
      f(-28, 0.14, 0.12, 7.4, -0.1),
      f(-22, 0.24, 0.3, 7.8, -0.35),
      f(-17, 0.16, 0.14, 7.6, -0.1),
      f(-12, 0.14, 0.08, 7.6, 0.1),
      f(-7, 0.1, 0.06, 7.4, 0.1),
      f(3.6, 0.08, -0.02, 7.2, 0.2),
      f(6.4, 0.12, 0.04, 7.2, 0.15),
      f(9.6, 0.15, 0.22, 7.8, -0.25),
      f(14, 0.12, 0.1, 7.6),
    ],
    reveal: [-20.8, 0.6, -0.4],
    sections: [
      { x: -34, name: "Aisle four" },
      { x: -28.8, name: "Narrow gap", line: "Racking both sides, and a beam at each end. Elbows in." },
      {
        x: -24.4,
        name: "Pallet bay",
        line: "Pallets do not move themselves. Shoulders do.",
      },
      { x: -15, name: "Stacks" },
      { x: -10, name: "Dock door", line: "A doorway, half full of shelving. Naturally." },
      { x: -5.6, name: "Loading floor" },
      { x: 8.6, name: "The beam", line: "Narrow beam. Long drop. Steady." },
    ],
  },
  {
    id: "loading-bay",
    name: "The Loading Bay",
    brief: "Out on the dock. The shutter only stays up while you pump it.",
    line: "Fresh air. Uneven ground. A shutter with a mind of its own.",
    spawn: { x: 1, y: 1.2, z: 0 },
    exit: 35.2,
    bounds: [0.2, 37],
    join: { from: -1.5, to: 40, inY: 1.2, outY: 0.74 },
    floor: -1.2,
    ambience: 2,
    light: {
      fog: "#7c6f99",
      near: 10,
      far: 46,
      hemiSky: "#f0b892",
      hemiGround: "#4a3a3a",
      hemi: 1.1,
      key: "#ffb276",
      keyIntensity: 3.1,
      lamp: 0.6,
      rim: "#a3b6ff",
      rimIntensity: 1.0,
    },
    rail: [
      f(0, 0.12, 0.08, 7.8),
      f(9, 0.14, 0.1, 7.8),
      f(13, 0.2, 0.18, 8.2, -0.2),
      f(19, 0.14, 0.06, 7.6, 0.1),
      f(23, 0.22, 0.06, 8.4, 0.3),
      f(26, 0.2, 0.06, 8.6, 0.4),
      f(29, 0.12, 0.05, 7.8, 0.2),
      f(36, 0.1, 0.05, 7.6),
    ],
    reveal: [28.2, 2.4, -0.2],
    sections: [
      { x: 0, name: "Dock edge" },
      { x: 4.6, name: "Dock plates", line: "Uneven plates. Keep both hands where they are." },
      { x: 11, name: "Ramp" },
      { x: 14.2, name: "The yard", line: "Mind the mirror. Trucks never fold them in." },
      {
        x: 22,
        name: "Shutter",
        line: "Pump it up, then walk. It will not wait for you.",
      },
      { x: 28.6, name: "Goods in" },
    ],
  },
  {
    id: "storage-maze",
    name: "The Storage Maze",
    brief: "Overhead view. Four bays of tight turns. Every wall remembers the glass.",
    line: "Storage maze. Use W A S D to steer through the bays — mind every corner.",
    spawn: { x: 1.2, y: 0, z: 0 },
    exit: 36.8,
    bounds: [0.3, 37.6],
    join: { from: 0, to: 38, inY: 0, outY: 0 },
    depth: MAZE_ZONE.arenaDepth,
    floor: -2.6,
    ambience: 0,
    maze: MAZE_ZONE,
    light: {
      fog: "#485175",
      near: 24,
      far: 74,
      hemiSky: "#b8c3eb",
      hemiGround: "#3b3a44",
      hemi: 1.15,
      key: "#ffd4a0",
      keyIntensity: 3.1,
      lamp: 1.15,
      rim: "#98aeff",
      rimIntensity: 0.85,
    },
    rail: [
      f(0, 0.1, 0.05, 7.6),
      f(6, 0.04, 0.08, 8.2),
      f(19, 0.0, 0.08, 8.4),
      f(32, 0.06, 0.08, 8.2),
      f(38, 0.14, 0.08, 7.8),
    ],
    reveal: [18, 2.0, 0],
    sections: [
      { x: 0, name: "Storage entry", line: "The camera rises. Use W A S D to steer cleanly through the bays." },
      { x: 6, name: "Bay A", line: "Wide enough for the pane, if you turn before the corner." },
      { x: 16, name: "Bay B" },
      { x: 26, name: "Bay C", line: "One last turn, then straight out to the stairs." },
      { x: 32.5, name: "Staircase hall" },
    ],
  },
  {
    id: "staircase",
    name: "The Staircase",
    brief: "Pipes over the stairs, people on them, a door that will not wait, and the fire stair.",
    line: "Stairs. With a pane of glass. Several flights of them. Then several more.",
    spawn: { x: 13.2, y: 0, z: 0 },
    exit: 71.0,
    bounds: [12.7, 72.4],
    // The corridor out sits at the foot of flight G: 1.6 + (10 + 12 + 5 - 10 - 8 + 12 - 10) * 0.17.
    join: { from: 12.6, to: 73, inY: 0, outY: 3.47 },
    floor: -3.2,
    ambience: 3,
    coach: true,
    light: {
      fog: "#3f4763",
      near: 7,
      far: 28,
      hemiSky: "#8f9cc2",
      hemiGround: "#2e2c33",
      hemi: 0.85,
      key: "#ffdcb0",
      keyIntensity: 2.6,
      lamp: 1.35,
      rim: "#8aa2ff",
      rimIntensity: 0.8,
    },
    rail: [
      f(13, 0.2, 0.08, 7.8),
      f(17.0, 0.3, 0.14, 8.2, 0.25),
      f(20.0, 0.1, -0.02, 7.3, 0.35),
      f(24.5, 0.24, 0.16, 8.0, 0.3),
      f(28, 0.16, 0.06, 7.8, 0.3),
      f(31, 0.26, 0.14, 8.2, 0.35),
      f(35.2, 0.12, 0.02, 7.6, 0.2),
      f(38, 0.18, 0.08, 8.0, 0.3),
      f(42.4, 0.12, 0.2, 8.2, 0),
      f(48, 0.1, 0.06, 7.8, 0.1),
      f(52.2, 0.16, 0.16, 8.0, 0.1),
      f(55.4, 0.12, 0.04, 7.6, 0.2),
      f(59.4, 0.24, 0.14, 8.2, 0.35),
      f(62.6, 0.14, 0.06, 7.8, 0.3),
      f(65.6, 0.1, 0.16, 8.2, 0),
      f(70.4, 0.1, 0.06, 7.8, 0.1),
    ],
    reveal: [33, 6.4, 0],
    sections: [
      { x: 13, name: "Mezzanine stairs" },
      {
        x: 22.4,
        name: "Stairwell",
        line: "A pipe across the first flight. Tip it back for the steps, and lift no higher than you must.",
      },
      { x: 27, name: "Landing", line: "The next flight is behind that wall. Get on the right side of it." },
      { x: 29.6, name: "Second flight", line: "Front lane, and a duct halfway up. The same squeeze, for longer." },
      {
        x: 33.0,
        name: "Plant room",
        line: "Someone comes and goes from the plant room. Let them by, then stop, crouch, level it, go.",
      },
      { x: 34.4, name: "Soffit" },
      { x: 38.4, name: "Back flight", line: "Narrower. Mind the wall." },
      {
        x: 41.6,
        name: "Way down",
        line: "Back lane, crouch, keep it low for the door at the bottom. And the caretaker uses these stairs too.",
      },
      {
        x: 47.4,
        name: "Fire stair",
        line: "The fire stair door is on a closer. Stand the pane up, press the release, and go.",
      },
      {
        x: 53.4,
        name: "Low header",
        line: "Tip the top away from you to get under it. Then the front lane, before the pier.",
      },
      { x: 57.6, name: "Third flight", line: "Front lane only. Tip it back before the first step, not on it." },
      {
        x: 61.2,
        name: "Top landing",
        line: "A beam, then the back lane down past a hose reel. The stringer is waist high. The drop is not.",
      },
      { x: 66.8, name: "Exit door" },
    ],
  },
  {
    id: "back-alley",
    name: "The Back Alley",
    brief: "Bins, cables, and a cart in the only gap.",
    line: "Shortcut through the alley. What could go wrong.",
    spawn: { x: 1, y: 0, z: 0 },
    exit: 41.5,
    bounds: [0.3, 43.2],
    join: { from: -0.5, to: 44, inY: 0, outY: 0 },
    floor: -3.4,
    ambience: 4,
    light: {
      fog: "#2c3149",
      near: 7,
      far: 30,
      hemiSky: "#7181b4",
      hemiGround: "#2a2630",
      hemi: 0.8,
      key: "#ffb36a",
      keyIntensity: 2.6,
      lamp: 1.5,
      rim: "#6ad6ff",
      rimIntensity: 1.1,
    },
    rail: [
      f(0, 0.12, 0.06, 7.6),
      f(10, 0.14, 0.02, 7.4, 0.25),
      f(16, 0.2, 0.08, 7.8, 0.15),
      f(22, 0.26, 0.24, 8.2, -0.25),
      f(30, 0.16, 0.06, 7.6, 0.15),
      f(37, 0.1, 0.04, 7.4, 0.2),
    ],
    reveal: [23.6, 0.6, 0],
    sections: [
      { x: 0, name: "Cobbles" },
      { x: 8.6, name: "Cables", line: "Someone's broadband. At head height. Of course." },
      { x: 14.4, name: "Air conditioning" },
      { x: 20.4, name: "Cart", line: "It rolls. Where it rolls to is up to you." },
      { x: 29.6, name: "Service door" },
    ],
  },
  {
    id: "street",
    name: "The Street",
    brief: "Everyone walks at their own pace. None of them is yours.",
    line: "The street. People. Vans. Absolutely nobody looking where they are going.",
    spawn: { x: 1, y: 0.15, z: 0 },
    exit: 47.6,
    bounds: [0.3, 48.6],
    join: { from: -0.5, to: 48.6, inY: 0.15, outY: 0.15 },
    depth: 1.6,
    floor: -0.6,
    ambience: 5,
    light: {
      fog: "#a7b2c6",
      near: 13,
      far: 62,
      hemiSky: "#e1e8f4",
      hemiGround: "#56504a",
      hemi: 1.2,
      key: "#fff0d8",
      keyIntensity: 3.2,
      lamp: 0.35,
      rim: "#bccaff",
      rimIntensity: 0.8,
    },
    rail: [
      f(0, 0.1, 0.06, 7.8, 0.1),
      f(10, 0.16, 0.1, 8.4, 0.1),
      f(18, 0.22, 0.12, 9.0, 0.1),
      f(25, 0.14, 0.08, 8.0, 0.2),
      f(31, 0.2, 0.18, 8.8, 0),
      f(38, 0.16, 0.2, 9.0, -0.1),
      f(45, 0.1, 0.06, 7.8),
    ],
    reveal: [36.5, 1.2, 1.2],
    sections: [
      { x: 0, name: "Pavement" },
      {
        x: 5.4,
        name: "Market",
        line: "Two stalls and one lane between them. Nobody steps aside. Let them through, then go.",
      },
      { x: 15.8, name: "Car park", line: "Amber light, barrier up: the van is backing out. Again." },
      {
        x: 20.6,
        name: "Parked van",
        line: "Lamp post by the railing, then a van door open across the pavement. In, then out.",
      },
      {
        x: 29.6,
        name: "Roadworks",
        line: "Pavement closed. One footway through the works, one way at a time. Wait at the line for the green man.",
      },
      { x: 42.6, name: "Side passage", line: "Mind the sign bracket. It is lower than it looks." },
    ],
  },
  {
    id: "service-passage",
    name: "The Service Passage",
    brief: "Low, tight, and full of pipes at every height but yours.",
    line: "The service passage. Built for cables, not for people, and certainly not for glass.",
    spawn: { x: 1, y: 0, z: 0 },
    exit: 60.4,
    bounds: [0.3, 64],
    join: { from: -0.5, to: 64, inY: 0, outY: 0.22 },
    floor: -0.6,
    ambience: 3,
    light: {
      fog: "#2f362f",
      near: 6,
      far: 24,
      hemiSky: "#aac6b2",
      hemiGround: "#2c2e2a",
      hemi: 0.85,
      key: "#eaf6d8",
      keyIntensity: 2.4,
      lamp: 1.4,
      rim: "#80d2b2",
      rimIntensity: 0.7,
    },
    rail: [
      f(0, 0.1, 0.04, 7.2, 0.1),
      f(8, 0.12, 0.0, 7.0, 0.2),
      f(14, 0.18, 0.04, 7.4, 0.1),
      f(21, 0.1, 0.0, 7.0, 0.15),
      f(28, 0.16, 0.06, 7.4, 0.1),
      f(33.6, 0.12, 0.04, 7.2, 0.1),
      f(37.2, 0.16, 0.02, 7.0, 0.15),
      f(41, 0.2, 0.14, 7.6, 0.4),
      f(45.6, 0.12, 0.04, 7.2, 0.1),
      f(50, 0.1, 0.0, 6.8, 0.1),
      f(55, 0.14, 0.04, 7.2, 0.1),
      f(60, 0.1, 0.04, 7.2),
    ],
    reveal: [14.6, 1.8, -0.4],
    sections: [
      { x: 0, name: "Plant door" },
      { x: 3.2, name: "The pinch", line: "Dead centre, or not at all." },
      { x: 4.6, name: "Low run", line: "Crouch. Keep crouching. Your knees will forgive you eventually." },
      { x: 11.8, name: "Offset doors", line: "The door is never where the corridor is." },
      {
        x: 18.2,
        name: "Pipe gallery",
        line: "A pipe above and a pipe below. Stand the pane up straight to fit between them.",
      },
      {
        x: 22.4,
        name: "Switch room",
        line: "The slot has a fire door on a timer. Get the pane upright and low first, then step on the release.",
      },
      { x: 26.4, name: "Conduit slot", line: "Through before it shuts. Its sensor sees you, not the glass." },
      {
        x: 30.6,
        name: "Valve gallery",
        line: "Low, then high, then down the middle. Three pipes, three different answers.",
      },
      {
        x: 38.2,
        name: "Riser",
        line: "Steps up, a beam on top, steps down. Lift for the steps, stop at the top, then duck.",
      },
      // Called as he comes off the riser: the pane reaches the low ceiling two metres ahead of him.
      { x: 44.2, name: "The crawl", line: "Seven metres of low ceiling, and a door in the middle that is narrower than you." },
      { x: 56, name: "Site door" },
    ],
  },
  {
    id: "construction",
    name: "The Construction Site",
    brief: "Ride the hoist, keep under the scaffold, time the crane, the bucket and both loads.",
    line: "Hard hats are mandatory. Panes of glass are, apparently, also fine.",
    spawn: { x: 1, y: 0, z: 0 },
    exit: 62.0,
    bounds: [0.3, 64],
    join: { from: -0.5, to: 66, inY: 0, outY: 3.0 },
    floor: -0.4,
    ambience: 6,
    light: {
      fog: "#b6c0cd",
      near: 13,
      far: 62,
      hemiSky: "#e4edf7",
      hemiGround: "#6a5f50",
      hemi: 1.25,
      key: "#fff2dc",
      keyIntensity: 3.4,
      lamp: 0.3,
      rim: "#ffd59a",
      rimIntensity: 0.7,
    },
    rail: [
      f(0, 0.12, 0.08, 7.8),
      f(7, 0.16, 0.12, 8.2, 0.1),
      f(12.4, 0.22, 0.18, 9.4, 0.6),
      f(17.5, 0.12, 0.2, 8.6, 0.2),
      f(24, -0.1, 0.0, 8.8, 0.7, 40),
      f(29, 0.12, 0.14, 8.2, 0.1),
      f(34.6, 0.14, 0.04, 7.4, 0.1),
      f(41.4, 0.1, 0.12, 8.6, 0.5),
      f(47.6, 0.12, 0.1, 8.4, 0.3),
      f(52.4, -0.08, 0.0, 8.8, 0.7, 40),
      f(58, 0.1, 0.1, 8.2, 0.2),
      f(63, 0.1, 0.06, 7.8),
    ],
    reveal: [13.6, 3.0, 0],
    sections: [
      { x: 0, name: "Site gate" },
      { x: 3.0, name: "Materials" },
      { x: 5.2, name: "Scaffold", line: "A tube across the top, a pole in the middle. Low, then aside." },
      {
        x: 9.8,
        name: "Hoist",
        line: "Stand on the yellow, stand still, and hold. Keep the pane clear of the boards.",
      },
      { x: 13.4, name: "Walkway" },
      {
        x: 16.0,
        name: "Crane skip",
        line: "It comes down, it waits, it goes up. Be under it only while it is up.",
      },
      { x: 21.6, name: "Swinging load", line: "Steel on a cable. Duck under it, or time it." },
      { x: 29.4, name: "Scaffold door" },
      {
        x: 31.2,
        name: "Formwork",
        line: "Props everywhere and a soffit at crouching height. Pick a side of each one, the middle one too.",
      },
      { x: 39.0, name: "The pour", line: "The bucket keeps a quicker clock than the skip. Watch it drop once before you go." },
      { x: 45.6, name: "Edge walkway", line: "Two loads now, and they do not keep time with each other." },
      { x: 59.6, name: "Bay B" },
    ],
  },
  {
    id: "unfinished",
    name: "The Unfinished Building",
    brief: "Columns, a floor with holes in it, and a platform that only rises for something heavier than you.",
    line: "The building itself. Or what will one day be the building.",
    spawn: { x: 1, y: 0, z: 0 },
    exit: 39.9,
    bounds: [0.3, 40.5],
    // The roof landing at the head of the site stair: the roof slab's top.
    join: { from: -0.5, to: 40.5, inY: 0, outY: 3.9 },
    floor: -3.0,
    ambience: 7,
    light: {
      fog: "#8d8984",
      near: 9,
      far: 38,
      hemiSky: "#d8d0c4",
      hemiGround: "#4a4640",
      hemi: 1.0,
      key: "#ffe5c2",
      keyIntensity: 3.0,
      lamp: 0.8,
      rim: "#a8b9ff",
      rimIntensity: 0.7,
    },
    rail: [
      f(0, 0.12, 0.08, 7.8),
      f(8, 0.18, 0.12, 8.0, 0.1),
      f(14, 0.14, 0.24, 8.4, -0.2),
      f(20.5, 0.2, 0.2, 8.4, -0.15),
      f(24, 0.24, 0.26, 8.8, -0.45),
      f(28.5, 0.16, 0.08, 8.0, 0.3),
      f(33, 0.2, 0.02, 8.2, 0.6),
      f(38, 0.1, 0.05, 7.6, 0.2),
      f(40.5, 0.1, 0.05, 7.6),
    ],
    reveal: [26.7, -1.0, 0],
    sections: [
      { x: 0, name: "Columns", line: "Columns where you are, never where you expect." },
      { x: 10.8, name: "Propped door", line: "Wide at the bottom, narrow at the top, and a prop in the middle of it." },
      { x: 13.8, name: "Temporary floor", line: "Plywood over the hole. Only the plywood is floor." },
      {
        x: 19.8,
        name: "The skip",
        line: "The platform hangs on a counterweight. The cradle wants more than you weigh. The skip of blocks does not.",
      },
      { x: 25.0, name: "Lift shaft", line: "Level with the slab. Step on, step off. Do not look down." },
      {
        x: 28.6,
        name: "Site stair",
        line: "Twenty-three steps. Lift high and tip the top back, or the leading edge finds every one of them.",
      },
      { x: 36.4, name: "Roof door", line: "A beam across the landing. Low and level under it, then out." },
    ],
  },
  {
    id: "rooftop",
    name: "The Rooftop",
    brief: "Wind, a ledge in the plant room's exhaust, and one narrow gangway to the next building.",
    line: "The roof. The wind has been waiting all day for this.",
    spawn: { x: 1, y: 0, z: 0 },
    exit: 43.0,
    bounds: [0.3, 44.8],
    join: { from: -0.5, to: 45.4, inY: 0, outY: 0 },
    floor: -6.9,
    ambience: 8,
    light: {
      fog: "#3a3f6d",
      near: 11,
      far: 56,
      hemiSky: "#8d90d2",
      hemiGround: "#2d2a3a",
      hemi: 0.95,
      key: "#ff9f6c",
      keyIntensity: 2.9,
      lamp: 0.7,
      rim: "#7fa0ff",
      rimIntensity: 1.2,
    },
    rail: [
      f(0, 0.12, 0.08, 7.8),
      f(6, 0.16, 0.06, 7.8, 0.2),
      f(12.5, 0.32, 0.1, 8.6, 0.3),
      f(19, 0.18, 0.08, 8.0, 0.2),
      f(22, 0.2, 0.14, 9.2, 0.3),
      f(27, 0.14, 0.22, 8.6, -0.1),
      f(32, 0.12, 0.3, 8.4, -0.3),
      f(37, 0.12, 0.2, 8.0, -0.1),
      f(43, 0.1, 0.06, 7.6),
    ],
    reveal: [27.6, 1.4, -0.4],
    sections: [
      { x: 0, name: "Water tanks" },
      { x: 9.6, name: "Plant deck", line: "Ventilation units. Big ones. Hide behind the screens when the lamps go red." },
      { x: 17.4, name: "Dishes" },
      {
        x: 20.4,
        name: "Dampers",
        line: "The plant room breathes out across the ledge, and no pane survives that. The air has to go somewhere: send it up the stack.",
      },
      { x: 23.4, name: "Ledge", line: "Red lamp, air coming out. Green lamp, none. Plate three is in the alcove." },
      {
        x: 34.0,
        name: "Gangway",
        line: "One gangway. Two buildings. A rail on one side only. The windsock fills a second before the gap does.",
      },
      { x: 37.4, name: "Stair housing" },
    ],
    wind: [
      {
        start: 11,
        end: 16.4,
        ramp: 1.2,
        maxSpeed: 13,
        shelters: [
          [10.9, 12.1],
          [14.6, 15.8],
        ],
        shelterFactor: 0.2,
      },
      // The plant room exhaust: one louvre at a time, depending on the dampers (see ExhaustDampers).
      {
        start: 24.2,
        end: 26.0,
        ramp: 0.4,
        maxSpeed: 13,
        shelters: [],
        shelterFactor: 1,
        steady: true,
        gate: "roof-louvre-1",
      },
      {
        start: 26.6,
        end: 28.2,
        ramp: 0.4,
        maxSpeed: 13,
        shelters: [],
        shelterFactor: 1,
        steady: true,
        gate: "roof-louvre-2",
      },
      {
        start: 31.8,
        end: 33.4,
        ramp: 0.4,
        maxSpeed: 13,
        shelters: [],
        shelterFactor: 1,
        steady: true,
        gate: "roof-louvre-3",
      },
      {
        start: 34.0,
        end: 37.0,
        ramp: 0.8,
        maxSpeed: 9.5,
        shelters: [],
        shelterFactor: 1,
        phase: 3.4,
      },
    ],
  },
  {
    id: "final-delivery",
    name: "Final Delivery",
    brief: "The client's floor: a gate, an office full of other people's things, one last opening, the frame.",
    line: "The client's building. The window is waiting. Nobody else is.",
    spawn: { x: 0.6, y: 0, z: 0 },
    exit: Infinity,
    bounds: [0.3, 58],
    // Down the stair from the roof housing to the client's floor (see stages/delivery).
    join: { from: -0.5, to: 58.5, inY: 0, outY: -1.7 },
    floor: -2.0,
    ambience: 9,
    install: true,
    light: {
      fog: "#8e9bbd",
      near: 9,
      far: 40,
      hemiSky: "#e6eaf8",
      hemiGround: "#4c4a52",
      hemi: 1.15,
      key: "#fff0dc",
      keyIntensity: 3.0,
      lamp: 0.95,
      rim: "#b4c4ff",
      rimIntensity: 0.8,
    },
    rail: [
      f(0, 0.12, 0.1, 7.6, 0.1),
      f(3, 0.16, 0.16, 7.8, -0.2),
      f(8, 0.12, 0.04, 7.2, 0.15),
      f(13.5, 0.2, 0.14, 8.0, 0),
      f(17.5, 0.14, 0.08, 7.6, 0.1),
      f(21.4, 0.12, 0.06, 7.4, 0.1),
      f(25.2, 0.16, 0.08, 7.6, 0.1),
      f(29.4, 0.1, 0.04, 7.4, 0.1),
      f(33.2, 0.14, 0.06, 7.6, 0.1),
      f(37.8, 0.1, 0.02, 7.0, 0.15),
      f(41.2, 0.08, 0.0, 6.8, 0.2),
      f(44.6, 0.08, 0.02, 7.0, 0.2),
      f(48, 0.12, 0.06, 7.4, 0.1),
      f(51.5, 0.06, 0.05, 7.0, 0.1),
    ],
    reveal: [52.2, -0.2, 0],
    sections: [
      { x: 0, name: "Stair down", line: "Down to the client's floor. Going down, it is the other edge you tip." },
      { x: 7.0, name: "Reception", line: "Carpet, a pendant at head height, and a vase that costs more than you." },
      { x: 13.2, name: "Security gate", line: "The gate swings toward you. Badge in, then give it room." },
      {
        x: 19.6,
        name: "Hot desks",
        line: "Screens on booms, right at pane height. And somebody's chair, exactly where they left it.",
      },
      {
        x: 26.4,
        name: "The cleaner",
        line: "The cleaner has right of way. Wait until they go, or use the one gap in the cabinets.",
      },
      { x: 36.6, name: "Meeting rooms", line: "Glass either side, and a bulkhead in the middle. Theirs is not the glass that matters." },
      { x: 43.6, name: "The opening", line: "Upright. Low. Exactly through the middle." },
      {
        x: 47.4,
        name: "The frame",
        line: "Slide it to the far mullion, stand it straight, lower it into the channel. Then hold still.",
      },
    ],
  },
];

export const LAST_STAGE = STAGES.length - 1;

export function sectionIndexAt(stage: StageMeta, x: number) {
  let index = 0;
  for (let i = 0; i < stage.sections.length; i++) if (x >= stage.sections[i].x) index = i;
  return index;
}
