import { Vector3 } from "three";

/**
 * Camera rail: framing keyed by how far along the route the worker is.
 * yaw > 0 swings the camera behind him (looking ahead), yaw < 0 in front of
 * him (showing his face); pitch > 0 raises it to look down; lift raises the
 * point of interest; dist and fov set the shot size.
 */
export type RailFrame = {
  x: number;
  yaw: number;
  pitch: number;
  dist: number;
  fov: number;
  lift: number;
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Camera rails are per stage (see stages/meta); each needs at least two frames. */
export function sampleRail(x: number, out: RailFrame, rail: readonly RailFrame[]) {
  let i = 0;
  while (i < rail.length - 2 && x > rail[i + 1].x) i++;
  const a = rail[i];
  const b = rail[i + 1];
  const t = smooth(Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x))));
  out.x = x;
  out.yaw = a.yaw + (b.yaw - a.yaw) * t;
  out.pitch = a.pitch + (b.pitch - a.pitch) * t;
  out.dist = a.dist + (b.dist - a.dist) * t;
  out.fov = a.fov + (b.fov - a.fov) * t;
  out.lift = a.lift + (b.lift - a.lift) * t;
  return out;
}

/** Intro beats, in seconds of real time. */
export const INTRO = { establish: 2.8, hero: 5.4, settle: 6.6 };

/** Shared with post-processing: where the lens is focused and how soft the background is. */
export const cameraFocus = { point: new Vector3(0, 1.5, 0), bokeh: 4.5 };

/**
 * The ending, in seconds of real time from the install. The clamps close and
 * he steps back; then a storyboard of every place the pane was carried
 * through, empty now; then the long look through the window he fitted; then
 * the delivery note.
 */
export const ENDING = { install: 4.2, board: 2.8, window: 15, fade: 1.6 };

/** One storyboard panel: a place on the route and a line for it. */
export type Board = { stage: number; line: string };

export const BOARDS: readonly Board[] = [
  { stage: 0, line: "07:42. One pane, one order, no spares." },
  { stage: 1, line: "Your hands did not agree. You taught them to." },
  { stage: 2, line: "A shutter that stayed up only while you held it." },
  { stage: 3, line: "Every corner looked the same. The glass remembered every one." },
  { stage: 4, line: "Every step up was a step the glass did not want to take." },
  { stage: 5, line: "The shortcut was not shorter. It never is." },
  { stage: 6, line: "A whole street of people. Not one saw what you carried." },
  { stage: 7, line: "Built for cables. You made it fit anyway." },
  { stage: 8, line: "The crane would not wait, so you learned to." },
  { stage: 9, line: "A building that does not exist yet. You crossed it all the same." },
  { stage: 10, line: "The wind had all day. So did you." },
];

/** The closing lines over the window, each with the second it appears. */
export const CLOSING: readonly { at: number; text: string }[] = [
  { at: 1.2, text: "Tomorrow, someone will sit here and look out at the city." },
  { at: 4.8, text: "They will not see the glass." },
  { at: 7.6, text: "That is the whole point of glass." },
  { at: 10.6, text: "Most careful work is like that. Done well, it disappears." },
];

export const ENDING_TOTAL = ENDING.install + BOARDS.length * ENDING.board + ENDING.window;

export type EndingPhase =
  | { kind: "install"; t: number }
  | { kind: "board"; index: number; t: number }
  | { kind: "window"; t: number }
  | { kind: "card"; t: number };

/** Where the ending is, `t` seconds after the install. */
export function endingPhase(t: number): EndingPhase {
  if (t < ENDING.install) return { kind: "install", t };
  const b = t - ENDING.install;
  if (b < BOARDS.length * ENDING.board) {
    const index = Math.floor(b / ENDING.board);
    return { kind: "board", index, t: b - index * ENDING.board };
  }
  const w = b - BOARDS.length * ENDING.board;
  if (w < ENDING.window) return { kind: "window", t: w };
  return { kind: "card", t: w - ENDING.window };
}
